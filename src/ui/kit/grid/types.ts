// The contract of the generic grid: columns described by the caller, rows of
// any shape. The grid knows nothing of entities or of the store.
import type { ComponentChildren } from 'preact';
import type { FieldKind } from '../../../core/model/schema';
import type { Choice } from '../choices';

/** What a typed text reads as: a value, or the sentence that says why it is refused. */
export type GridEntry = { ok: true; value: unknown } | { ok: false; problem: string };

export interface GridColumn<R> {
  id: string;
  title: string;
  /** Drives the alignment, the editor and the kind of filter. */
  kind: FieldKind;
  width?: number;
  /** Consecutive columns of the same band share a header cell above their titles. */
  band?: string;
  bandColor?: string;
  /** The stored value: sorting, date filters, totals, "same value" check. */
  value(row: R): unknown;
  /** The text shown and copied; the value as a string by default. */
  text?(row: R): string;
  /** The text placed in the editor; the shown text by default. */
  editText?(row: R): string;
  /** Custom content of the cell (pill, progress bar); the text is still what is copied and filtered. */
  render?(row: R, text: string): ComponentChildren;
  /** `false` or a reason (shown when the user tries): the cell cannot be changed. Columns are read-only by default. */
  editable?: boolean | ((row: R) => boolean | string);
  /** Reads a typed or pasted text; without it the text itself is the value. */
  parse?(typed: string, row: R): GridEntry;
  /** Choices of a list or reference cell: the editor is a searchable list. */
  choices?(row: R): readonly Choice[];
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  filterable?: boolean;
  /** Depth of the row in a tree, shown as an indent of this column. */
  indent?(row: R): number;
}

/** One cell to write: the grid has read the entry; the caller writes it in ONE gesture. */
export interface CellEdit<R> {
  row: R;
  rowId: string;
  columnId: string;
  value: unknown;
}

export type CommitKind = 'edit' | 'paste' | 'clear' | 'toggle';

export interface GridView {
  shown: number;
  total: number;
  filtered: boolean;
  sorted: boolean;
}

export interface AddRowSpec {
  placeholder: string;
  /** Creates a row from the text typed; returns the refusal to show, or nothing when it is created. */
  onAdd(text: string): string | void;
  /** Reason why nothing can be added here (read-only): the row is shown greyed. */
  disabled?: string;
}

export interface GridProps<R> {
  columns: readonly GridColumn<R>[];
  rows: readonly R[];
  rowId(row: R): string;
  /** Accessible name of the table. */
  label: string;
  /** Number of leading columns that stay in place when scrolling sideways. */
  frozenCount?: number;
  rowHeight?: number;
  /** Shows the row-selection gutter. Default true. */
  selectable?: boolean;
  /** Column sort and filters offered in the header. Default true. */
  sortable?: boolean;
  filterable?: boolean;
  /**
   * Writes the cells in one gesture (an edit, a paste of a block, a cleared
   * range). Returns the refusal to show, or nothing when everything is written.
   */
  onCommit?(edits: CellEdit<R>[], kind: CommitKind): string | void;
  /** A refused entry or paste, to be shown by the caller. */
  onProblem?(message: string): void;
  /** The rows touched by the selection, and the row of the active cell. */
  onSelectionChange?(rowIds: string[], activeRowId: string | null): void;
  /** Moves the active row from outside (previous / next of a drawer). */
  activeRowId?: string | null;
  /** Enter or double click on a cell that is not editable. */
  onOpenRow?(row: R): void;
  onContextMenu?(at: { x: number; y: number }, rowIds: string[]): void;
  /** Create in place: a last line where typing a name and Enter adds a row. */
  addRow?: AddRowSpec;
  /** Actions shown at the end of the row, on the row the user reads. */
  rowActions?(row: R): ComponentChildren;
  /** Conditional styles: class names computed from the row and the column. */
  cellClass?(row: R, column: GridColumn<R>): string | undefined;
  rowClass?(row: R): string | undefined;
  emptyText?: string;
  onViewChange?(view: GridView): void;
  testId?: string;
}
