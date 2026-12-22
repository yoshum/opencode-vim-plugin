import type { TextareaRenderable } from "@opentui/core"

const identity = { toIndex: (offset: number) => offset, toOffset: (index: number) => index }

// Vim spans use UTF-16 indices. OpenTUI offsets count cells, plus one per newline.
// A position inside a grapheme belongs to its first cell.
export function textPositions(editor: TextareaRenderable, text = editor.plainText) {
  if (!/[^\x20-\x7e\n]/.test(text)) {
    return { ...identity, indexAtOrAfter: (index: number) => Math.min(index, text.length) }
  }

  const maxWidth = Math.max(2, editor.editBuffer.getTabWidth())
  const limit = text.length * maxWidth
  // A separately inserted zero-width suffix can be absent from every cell range.
  const rangeLength = editor.getTextRange(0, limit).length
  function toIndex(offset: number) {
    return rangeLength - editor.getTextRange(offset, limit).length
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

  // Deletion consumes zero-width characters up to the next cursor position.
  // Inside a wide character, several cells can map to the same string index.
  function indexAtOrAfter(index: number, offset = toOffset(index)) {
    let current = toIndex(offset)
    while (current < index && current < rangeLength) current = toIndex(++offset)
    return current
  }

  return { toIndex, toOffset, indexAtOrAfter }
}
