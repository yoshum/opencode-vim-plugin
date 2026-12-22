import type { TextareaRenderable } from "@opentui/core"
import { textPositions } from "./text-position"

export function snapshotText(editor: TextareaRenderable) {
  const text = editor.plainText
  return { text, cursor: textPositions(editor, text).toIndex(editor.cursorOffset) }
}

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

  previousIndex(index?: number) {
    const { toOffset, toIndex } = this.positions
    const offset = index === undefined ? this.editor.cursorOffset : toOffset(index)
    return toIndex(Math.max(0, offset - 1))
  }

  nextIndex(index?: number) {
    const { toIndex, indexAtOrAfter } = this.positions
    if (index !== undefined) return indexAtOrAfter(index + 1)
    const offset = this.editor.cursorOffset
    return indexAtOrAfter(toIndex(offset) + 1, offset + 1)
  }

  setSelection(start: number, end: number) {
    const { toOffset } = this.positions
    this.editorView.setSelection(toOffset(start), toOffset(end), this.editor.selectionBg, this.editor.selectionFg)
  }

  getSelection() {
    const selection = this.editorView.getSelection()
    if (!selection) return null
    const { toIndex } = this.positions
    return { start: toIndex(selection.start), end: toIndex(selection.end) }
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
