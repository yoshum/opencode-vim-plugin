import { expect, test } from "bun:test"
import { TextareaRenderable } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { textPositions } from "./text-position"

test("text indices round-trip through OpenTUI cursor positions after edits", async () => {
  const { renderer } = await createTestRenderer({ width: 60, height: 8 })
  try {
    const editor = new TextareaRenderable(renderer, { id: "positions" })
    renderer.root.add(editor)
    for (const characters of [["a", "b"], ["日", "a", "\t", "本", "\n", "e\u0301", "👩‍💻", "語"]]) {
      editor.setText(characters.join(""))
      editor.gotoBufferHome()
      const positions = textPositions(editor)
      let index = 0
      for (const character of characters) {
        expect(positions.toOffset(index)).toBe(editor.cursorOffset)
        expect(positions.toIndex(editor.cursorOffset)).toBe(index)
        editor.moveCursorRight()
        index += character.length
      }
      expect(positions.toOffset(index)).toBe(editor.cursorOffset)
      expect(positions.toIndex(editor.cursorOffset)).toBe(index)
    }
  } finally {
    renderer.destroy()
  }
})
