import type { TextareaRenderable } from "@opentui/core"

const identity = { toIndex: (offset: number) => offset, toOffset: (index: number) => index }

// Vim spans use UTF-16 indices. OpenTUI offsets count cells, plus one per newline.
// A position inside a grapheme belongs to its first cell.
export function textPositions(editor: TextareaRenderable) {
  const text = editor.plainText
  if (!/[^\x20-\x7e\n]/.test(text)) return identity

  const maxWidth = Math.max(2, editor.editBuffer.getTabWidth())
  function toIndex(offset: number) {
    return text.length - editor.getTextRange(offset, text.length * maxWidth).length
  }

  function toOffset(index: number) {
    // OpenTUI includes a whole grapheme even when a range ends inside it.
    // Find the last offset whose prefix doesn't include the target character.
    let lo = 0
    let hi = Math.min(index, text.length) * maxWidth
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2)
      if (editor.editBuffer.offsetToPosition(mid) && editor.getTextRange(0, mid).length <= index) lo = mid
      else hi = mid - 1
    }
    return lo
  }

  return { toIndex, toOffset }
}
