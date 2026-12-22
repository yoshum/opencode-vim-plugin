import { afterEach, describe, expect, test } from "bun:test"
import { TextareaRenderable } from "@opentui/core"
import { createTestRenderer, type TestRenderer } from "@opentui/core/testing"
import { createRoot } from "solid-js"
import { createVimHandler, type VimEvent } from "./handler"
import { createVimState } from "./state"

const renderers: TestRenderer[] = []
const disposers: Array<() => void> = []

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
  for (const renderer of renderers.splice(0)) renderer.destroy()
})

async function setup(text: string, offset = 0, width = 60) {
  const { renderer } = await createTestRenderer({ width, height: 8 })
  renderers.push(renderer)
  const textarea = new TextareaRenderable(renderer, {
    id: `display-motion-${renderers.length}`,
    width,
    height: 6,
    initialValue: text,
  })
  renderer.root.add(textarea)
  textarea.cursorOffset = offset

  const handler = createRoot((dispose) => {
    disposers.push(dispose)
    const state = createVimState({ enabled: () => true, initial: () => "normal" })
    return createVimHandler({
      enabled: () => true,
      state,
      textarea: () => textarea,
      submit() {},
      scroll() {},
      jump(action) {
        if (action === "top") textarea.gotoBufferHome()
        if (action === "bottom") textarea.gotoBufferEnd()
      },
    })
  })

  function press(name: string, options: Partial<VimEvent> = {}) {
    const event: VimEvent = {
      name,
      sequence: options.sequence ?? name,
      raw: options.raw ?? options.sequence ?? name,
      shift: options.shift ?? false,
      ctrl: options.ctrl ?? false,
      meta: options.meta ?? false,
      super: options.super ?? false,
      preventDefault() {},
    }
    expect(handler.handleKey(event)).toBe(true)
  }

  return { textarea, press }
}

describe("display motion column intent", () => {
  test("keeps logical end intent through $gj", async () => {
    const { textarea, press } = await setup(`short\n${"A".repeat(30)}`, 0, 20)

    press("$")
    press("g")
    press("j")

    expect(textarea.cursorOffset).toBe(25)
  })

  test("clears logical end intent when gg resolves", async () => {
    const { textarea, press } = await setup("abc\nlonger")

    press("$")
    press("g")
    press("g")
    press("j")

    expect(textarea.cursorOffset).toBe(4)
  })

  test("keeps display-line end intent through g$gj", async () => {
    const { textarea, press } = await setup("A".repeat(40), 0, 20)

    press("g")
    press("$")
    press("g")
    press("j")

    expect(textarea.cursorOffset).toBe(39)
  })
})

describe("Unicode prompt motions", () => {
  for (const zero of ["\u200b", "\u2060", "\ufeff"]) {
    const code = zero.charCodeAt(0).toString(16).toUpperCase()
    test(`h crosses U+${code} in one step`, async () => {
      const { textarea, press } = await setup("foo" + zero + "bar baz")
      press("$")
      for (let column = 8; column >= 0; column--) {
        press("h")
        expect(textarea.cursorOffset).toBe(column)
      }
    })

    test(`b crosses U+${code} to reach the previous word`, async () => {
      const { textarea, press } = await setup("foo" + zero + "bar baz")
      press("$")
      for (const column of [7, 3, 0]) {
        press("b")
        expect(textarea.cursorOffset).toBe(column)
      }
    })
  }

  test("moves between whole characters in a mixed-width prompt", async () => {
    const { textarea, press } = await setup("a日本b")
    for (const [key, column] of [["l", 1], ["l", 3], ["l", 5], ["l", 5], ["h", 3]] as const) {
      press(key)
      expect(textarea.visualCursor.visualCol).toBe(column)
    }
  })

  test("escape and $ stay on the final full-width character", async () => {
    const { textarea, press } = await setup("")
    press("i")
    textarea.insertText("日本語")
    press("escape")
    expect(textarea.cursorOffset).toBe(4)
    press("l")
    expect(textarea.cursorOffset).toBe(4)
    press("0")
    press("$")
    expect(textarea.cursorOffset).toBe(4)
  })

  test("counts combining sequences and emoji as single characters", async () => {
    const { textarea, press } = await setup("e\u0301👩‍💻a")
    press("2")
    press("l")
    expect(textarea.cursorOffset).toBe(3)
    press("h")
    expect(textarea.cursorOffset).toBe(1)
  })

  test("j and k preserve the display column across mixed-width lines", async () => {
    const { textarea, press } = await setup("日a\nabc\n日本語", 2)
    press("j")
    expect(textarea.visualCursor.visualCol).toBe(2)
    press("j")
    expect(textarea.visualCursor.visualCol).toBe(2)
    press("k")
    expect(textarea.visualCursor.visualCol).toBe(2)
  })

  test("g$ and g0 stop at the edges of a wrapped line", async () => {
    const { textarea, press } = await setup("日本語".repeat(8), 0, 10)
    press("g")
    press("$")
    expect(textarea.cursorOffset).toBe(8)
    press("g")
    press("j")
    expect(textarea.cursorOffset).toBe(18)
    press("g")
    press("0")
    expect(textarea.cursorOffset).toBe(10)
  })

  test("x deletes the character under the cursor after a wide character", async () => {
    const { textarea, press } = await setup("日本語", 2)
    press("x")
    expect(textarea.plainText).toBe("日語")
    expect(textarea.cursorOffset).toBe(2)
    press("p")
    expect(textarea.plainText).toBe("日語本")
  })

  test("visual yank selects whole characters and pastes them unchanged", async () => {
    const { textarea, press } = await setup("日本語")
    press("v")
    press("l")
    expect(textarea.editorView.getSelection()).toMatchObject({ start: 0, end: 4 })
    press("y")
    press("$")
    press("p")
    expect(textarea.plainText).toBe("日本語日本")
  })

  test("character edits keep multi-unit graphemes intact", async () => {
    const { textarea, press } = await setup("日👩‍💻e\u0301", 2)
    press("x")
    expect(textarea.plainText).toBe("日e\u0301")
    press("p")
    expect(textarea.plainText).toBe("日e\u0301👩‍💻")
    press("v")
    press("h")
    press("d")
    expect(textarea.plainText).toBe("日")
  })

  test("G stops on the last character of a nonempty final line", async () => {
    const { textarea, press } = await setup("a\n日本語")
    press("G")
    expect(textarea.cursorOffset).toBe(6)
  })

  test("dot repeats an insertion before a matching character at the new cursor", async () => {
    const { textarea, press } = await setup("日ab", 2)
    press("i")
    textarea.insertText("a")
    press("escape")
    press("$")
    press(".")
    expect(textarea.plainText).toBe("日aaab")
    expect(textarea.cursorOffset).toBe(4)
    press("u")
    expect(textarea.plainText).toBe("日aab")
    expect(textarea.cursorOffset).toBe(4)
    press("r", { ctrl: true })
    expect(textarea.plainText).toBe("日aaab")
    expect(textarea.cursorOffset).toBe(4)
  })

  test("g$ stops on the current wrapped row when the viewport has scrolled", async () => {
    const { textarea, press } = await setup("日".repeat(100), 100, 10)
    press("g")
    press("$")
    expect(textarea.cursorOffset).toBe(108)
  })
})

test("visual r replaces each grapheme once and preserves line breaks", async () => {
  const { textarea, press } = await setup("👩‍💻👍\ne\u0301x")
  for (const key of "vjrz") press(key)
  expect(textarea.plainText).toBe("zz\nzx")
})

for (const [text, keys, column] of [
  ["cafe\u0301 bar", "w", 5],
  ["cafe\u0301 bar", "ee", 7],
  ["1️⃣ foo", "w", 3],
  ["foo 👍 bar", "eee", 9],
  ["foo 👍 bar", "EEE", 9],
  ["foo 👍 bar", "WW", 7],
] as const) {
  test(`${keys} moves past whole graphemes in ${text}`, async () => {
    const { textarea, press } = await setup(text)
    for (const key of keys) press(key)
    expect(textarea.cursorOffset).toBe(column)
  })
}

test("repeating t skips the same match after a multi-unit grapheme", async () => {
  const { textarea, press } = await setup("a👍xbx")
  for (const key of "tx") press(key)
  expect(textarea.cursorOffset).toBe(1)
  press(";")
  expect(textarea.cursorOffset).toBe(4)
})
