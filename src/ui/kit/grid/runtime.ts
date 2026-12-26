// What the handlers of the grid (keys, pointer, clipboard, fill) share: the
// model of what is drawn, the selection, the open editor, and the few things
// they can do. Built by the component at each render; the handlers are plain
// functions of it, one file per concern.
import type { Translate } from '../context';
import type { PasteTarget } from './clipboard';
import type { EditRequest } from './edits';
import type { Cell, Range, Selection } from './selection';
import type { EditKind, GridProps, MenuTarget } from './types';
import type { GridModel } from './use-grid-model';

export interface EditingCell {
  row: number;
  col: number;
  text: string;
  /** Opened by F2 or a double click (the value is kept) rather than by typing a character. */
  selectAll: boolean;
}

export interface GridRuntime<R> {
  props: GridProps<R>;
  t: Translate;
  model: GridModel<R>;
  /** False when the caller gave no `onEdit`: nothing can be written. */
  writable: boolean;
  selection: Selection;
  hasSelection: boolean;
  setSelection(next: Selection): void;
  editing: EditingCell | null;
  startEdit(cell: Cell, replaceWith?: string): void;
  /** Keeps what the editor holds; false when the entry is refused (the editor stays open). `fill` writes it in every selected cell. */
  commitEdit(text?: string, fill?: boolean): boolean;
  stopEdit(): void;
  /** ONE gesture: reads the texts, emits the batch, shows the report. True when nothing was refused. */
  write(requests: readonly EditRequest<R>[], kind: EditKind, extra?: { clipped?: number; skipped?: number }): boolean;
  /** Display cells → requests on records; the cells of group rows are counted as skipped. */
  requestsOf(targets: readonly PasteTarget[]): { requests: EditRequest<R>[]; skipped: number };
  /** One line told to the user (a cell that cannot be edited says why). */
  say(message: string): void;
  /** One line for screen readers only. */
  announce(message: string): void;
  focus(): void;
  /** Escape was the last key typed on a cell: Tab leaves the grid. */
  leaving: { current: boolean };
  scroller(): HTMLDivElement | null;
  /** Rows and columns a "page" key moves by. */
  pageRows: number;
  pageCols: number;
  /** The cells a fill being dragged would write. */
  fillPreview: Range | null;
  setFillPreview(range: Range | null): void;
  openFilter(columnId: string): void;
  openFind(): void;
  openColumns(): void;
  openMenu(at: { x: number; y: number }, target: MenuTarget): void;
  toggleGroup(key: string): void;
}
