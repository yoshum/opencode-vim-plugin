import type { TextareaRenderable } from "@opentui/core"
import { textPositions } from "./text-position"

// The Vim core uses string indices for cursorOffset and spans. Keep the host
// editor live so edits made outside Vim are visible to the next motion.
export class VimTextarea {
  constructor(readonly editor: TextareaRenderable) {}

  get plainText() {
    return this.editor.plainText
  }

  get editorView() {
    return this.editor.editorView
  }

  get positions() {
    return textPositions(this.editor)
  }

  get cursorOffset() {
    return this.positions.toIndex(this.editor.cursorOffset)
  }

  set cursorOffset(index: number) {
    this.editor.cursorOffset = this.positions.toOffset(index)
  }

  get nextIndex() {
    const offset = this.editor.cursorOffset
    const index = this.cursorOffset
    if (index === this.plainText.length) return index
    return index + this.editor.getTextRange(offset, offset + 1).length
  }

  deleteRange(start: number, end: number) {
    const positions = this.positions
    const from = this.editor.editBuffer.offsetToPosition(positions.toOffset(start))
    const to = this.editor.editBuffer.offsetToPosition(positions.toOffset(end))
    if (!from || !to) return false
    this.editor.deleteRange(from.row, from.col, to.row, to.col)
    return true
  }

  insertText(text: string) {
    this.editor.insertText(text)
  }
}
