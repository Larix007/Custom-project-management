// The contract of the generic grid (architecture § 8 bis B): columns
// described by the caller, rows of any shape. The grid knows nothing of
// entities or of the store: it never writes. Each gesture (typing, paste,
// fill, clear, cut) is emitted as ONE batch of edits to the hosting view,
// which maps it to a use case and answers cell by cell.
import type { ComponentChildren } from 'preact';
import type { MenuItem } from '../../../application/commands';
import type { SheetTable } from '../../../application/ports/tables';
import type { FieldKind } from '../../../domain/model/schema';
import type { IsoDate } from '../../../domain/util/dates';
import type { Choice } from '../choices';
import type { AggregateKind } from './aggregate';
import type { EditReport } from './report';
import type { ColumnPin, GridViewState } from './view-state';

/** What a typed text reads as: a value, or the sentence that says why it is refused. */
export type GridEntry = { ok: true; value: unknown } | { ok: false; problem: string };

/** What the editor of a cell receives when a column brings its own. */
export interface CellEditorContext<R> {
  row: R;
  /** The text being edited and how to change it. */
  text: string;
  setText(text: string): void;
  /** Keeps this text and closes the editor. */
  commit(text: string): void;
  cancel(): void;
}

export interface GridColumn<R> {
  id: string;
  title: string;
  /** Drives the alignment, the renderer, the editor and the kind of filter. */
  kind: FieldKind;
  width?: number;
  /** Consecutive columns of the same band share a header cell above their titles. */
  band?: string;
  bandColor?: string;
  /** The stored value: sorting, conditions of filters, totals, "same value" check. */
  value(row: R): unknown;
  /** The text shown and copied; the value as a string by default. */
  text?(row: R): string;
  /** The text placed in the editor and continued by a fill; the shown text by default. */
  editText?(row: R): string;
  /** Custom content of the cell (pill, progress bar); the text is still what is copied and filtered. */
  render?(row: R, text: string): ComponentChildren;
  /** A custom editor; the kind of the column picks one otherwise. */
  editor?(context: CellEditorContext<R>): ComponentChildren;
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
  /** Frozen on a side unless the view says otherwise. */
  pin?: ColumnPin;
  /** Not shown unless the view says otherwise. */
  hidden?: boolean;
  /** The subtotal shown in group rows; by default the sum of amounts and numbers. `false`: none. */
  aggregate?: AggregateKind | false;
  /** `false`: a fill repeats the cells instead of continuing a series. By default text, number and date kinds continue. */
  series?: boolean;
}

/** One cell to write: the grid has read the entry; the caller writes the batch in ONE gesture. */
export interface CellEdit<R> {
  row: R;
  rowId: string;
  columnId: string;
  value: unknown;
}

export type EditKind = 'edit' | 'paste' | 'fill' | 'clear' | 'cut' | 'toggle';

/** One gesture of the user: every cell it changes, to be written in one transaction (one history entry). */
export interface EditBatch<R> {
  kind: EditKind;
  edits: CellEdit<R>[];
}

/** A cell the use case did not write, and why. */
export interface CellRefusal {
  rowId: string;
  columnId: string;
  reason: string;
}

/**
 * The answer of the hosting view: the cells it refused; every other cell of the batch was written.
 * `asked`: a window is open (a question, a reason) and nothing is written yet: the grid says nothing, the view tells what it did.
 * `report`: how the view words what the gesture did, in place of the lines of the grid ("0 cell(s) updated.\nCells skipped:…").
 * `written`: how many cells were really written, when it is not "the others" (a gesture that is all or nothing, a cell left as it was).
 */
export type EditAnswer = void | { refusals: readonly CellRefusal[]; asked?: boolean; report?: string; written?: number };

/** The conditional format of a cell. */
export interface CellFormat {
  /** A named state ("late", "done"): filters can keep the cells of a state; drawn as `grid__cell--<tone>` when the kit knows it. */
  tone?: string;
  /** How the state is named in the filter panel and to a screen reader. */
  label?: string;
  color?: string;
  background?: string;
  bold?: boolean;
}

export interface GridView {
  shown: number;
  total: number;
  filtered: boolean;
  sorted: boolean;
}

export interface AddRowSpec {
  placeholder: string;
  /** The rows have no name to type (an entry of a ledger): the line is a button that opens their form. */
  onOpen?(): void;
  /** Creates a row from the text typed; returns the refusal to show, or nothing when it is created. */
  onAdd(text: string): string | void;
  /** Where the rows typed go when a place was asked (under a row): the line takes the focus when it changes, Escape on an empty line gives it up. */
  place?: { key: string; onLeave(): void };
  /** Reason why nothing can be added here (read-only): the row is shown greyed. */
  disabled?: string;
}

/** Where a context menu was asked. */
export interface MenuTarget {
  rowIds: string[];
  /** The column of the cell under the pointer; null on the gutter. */
  columnId: string | null;
}

export type ExportFormat = 'csv' | 'xlsx';

/** What the grid can be asked to do from outside (commands of the registry, a toolbar). */
export const GRID_ACTIONS = [
  'copy', 'cut', 'paste', 'clear', 'fillDown', 'fillRight', 'selectAll', 'find', 'clearFilters', 'columns', 'autoFit', 'exportCsv', 'exportXlsx',
] as const;
export type GridActionId = (typeof GRID_ACTIONS)[number];

export interface GridApi {
  /** `true`, or why the action cannot run now. */
  can(action: GridActionId): true | string;
  run(action: GridActionId): void;
  focus(): void;
  /** The cells of the selection, by row and column as displayed; `wholeRow` when the range spans every column (a selected row). */
  selectedCells?(): SelectedCell[];
}
export interface SelectedCell {
  rowId: string;
  columnId: string;
  wholeRow: boolean;
}

/** The rows as displayed (filtered, sorted, grouped): the id of each data row, null for a line that is not one (the header of a group). */
export interface GridDisplay {
  rowIds: (string | null)[];
  rowHeight: number;
  headerHeight: number;
}

export interface RowOutline<R> {
  /** Depth of the row (0 at the top): a row sits under the nearest row above it that is less deep. */
  depth(row: R): number;
  /** A row that keeps its place whatever the sort and the filters (a grand total): above or under the others. */
  pinned?(row: R): 'top' | 'bottom' | undefined;
}

export interface GridFeatures {
  /** Fill handle, Ctrl+D, Ctrl+R, Ctrl+Enter. */
  fill: boolean;
  /** Grouping of rows with subtotals. */
  group: boolean;
  /** Ctrl+F. */
  find: boolean;
  /** Reorder, hide and freeze columns; freeze rows; density. */
  columns: boolean;
}

/**
 * A grid placed inside a window or a panel rather than filling a page: it is as tall as its rows, up to
 * `maxRows` (then it scrolls), and shows no status bar unless `status` asks for one or a filter is on.
 * Everything else is the same grid: selection, copy, sort, filters, find, columns, export (context menu, header menu, keys).
 */
export interface EmbeddedGrid {
  /** Rows shown before the grid scrolls. Default 10. */
  maxRows?: number;
  /** Always shows the status bar (count, aggregates of the selection, tools). */
  status?: boolean;
}

export interface GridProps<R> {
  columns: readonly GridColumn<R>[];
  rows: readonly R[];
  rowId(row: R): string;
  /** Accessible name of the table. */
  label: string;
  /** Number of leading columns frozen on the left unless the view says otherwise. */
  frozenCount?: number;
  /** Height of a row at normal density. */
  rowHeight?: number;
  /** Shows the row-selection gutter. Default true. */
  selectable?: boolean;
  /** Column sort and filters offered in the header. Default true. */
  sortable?: boolean;
  filterable?: boolean;
  /** Each is on unless set to false. */
  features?: Partial<GridFeatures>;
  /**
   * The rows form an outline (a tree, a pivot with its sub-totals, a report with its grand total): the sort orders
   * siblings under their parent, a filter keeps the rows a match sits under, a pinned row keeps its place. Rows the
   * user groups by a column are a flat list again, until the grouping is removed.
   */
  outline?: RowOutline<R>;
  /**
   * The state of the view (columns, sort, filters, grouping, frozen, density).
   * With `onViewStateChange` the caller owns it (saved views); without it the grid keeps its own.
   */
  viewState?: GridViewState;
  /** `spelled`: what the state replaced, every column written out - it tells a width changed from a column frozen. */
  onViewStateChange?(state: GridViewState, spelled?: GridViewState): void;
  /**
   * A grid that keeps its own state remembers it under this key, for the user in use (kit context `gridStates`):
   * columns, sort, grouping and density are found again the next time; an embedded grid forgets its filters.
   */
  stateKey?: string;
  /** Compact, as tall as its rows: the grid of a window or of a panel. */
  embedded?: boolean | EmbeddedGrid;
  /**
   * ONE call per gesture with every cell it changes. The caller writes them
   * through its use case, in one transaction, and answers with the cells it
   * refused. Without it the grid is read-only.
   */
  onEdit?(batch: EditBatch<R>): EditAnswer;
  /** What a gesture did (cells written, refusals grouped by reason); the grid shows it by itself too. */
  onReport?(report: EditReport): void;
  /** A message that is not the report of a gesture (a cell that cannot be edited says why). */
  onProblem?(message: string): void;
  /** The rows touched by the selection, and the row of the active cell. */
  onSelectionChange?(rowIds: string[], activeRowId: string | null): void;
  /** The active cell, each time it moves: what a hosting view takes as "the selected thing" for its commands. */
  onActiveCellChange?(rowId: string | null, columnId: string | null): void;
  /** Moves the active row from outside (previous / next of a drawer). */
  activeRowId?: string | null;
  /**
   * Moves the active cell from outside, once per `token` (a record shown from another view). A row
   * or a column that is not displayed (filtered, hidden) is told through `onMissing`: nothing moves.
   */
  activeCell?: { rowId: string; columnId: string; token: number; onMissing?(what: 'row' | 'column'): void } | null;
  /** Double click on a cell that is not editable, or the "open" key (Ctrl+Enter has another meaning). */
  onOpenRow?(row: R): void;
  /** The lines of the context menu of the cells, read from the command registry by the caller; the grid shows the menu. Without it the menu holds the gestures of the grid. */
  menuItems?(target: MenuTarget): readonly MenuItem[];
  onMenuRun?(id: string, target: MenuTarget): void;
  /** The line that heads the context menu ("Read-only: …"). */
  menuHeader?: string;
  /** Create in place: a last line where typing a name and Enter adds a row. */
  addRow?: AddRowSpec;
  /** Actions shown at the end of the row, on the row the user reads; on every row with `rowActionsShown: 'always'`. */
  rowActions?(row: R): ComponentChildren;
  rowActionsShown?: 'hover' | 'always';
  /** Width of the column of the row actions. */
  rowActionsWidth?: number;
  /** Attributes of a data row (`data-…`), for what reads the page: a script, a style. */
  rowAttributes?(row: R): Record<string, string | undefined>;
  /** Conditional format: the state and the colours of a cell computed from its row. */
  format?(row: R, column: GridColumn<R>): CellFormat | undefined;
  /** Today's date: what "today", "today+14" mean in the conditional formats the user writes. */
  today?: IsoDate;
  /** Lines the hosting view adds at the top of the menu of a column header (right click), and what runs them. */
  headerMenuItems?(columnId: string): readonly MenuItem[];
  onHeaderMenuRun?(id: string, columnId: string): void;
  /** Conditional styles as class names. */
  cellClass?(row: R, column: GridColumn<R>): string | undefined;
  rowClass?(row: R): string | undefined;
  /** Long texts go over several lines inside the row instead of being cut: give `rowHeight` the room they need (reference tables of a document). */
  wrap?: boolean;
  emptyText?: string;
  onViewChange?(view: GridView): void;
  /** Receives what is displayed (rows filtered, sorted and grouped; columns shown, in order) to be saved as a file. Without it the kit context saves the file (`exportTable`). */
  onExport?(table: SheetTable, format: ExportFormat): void;
  /** The grid hands over what it can be asked to do when it gets the focus, and null when it goes away. */
  onApi?(api: GridApi | null): void;
  /** What is displayed, in order, and how tall: a companion pane (the timeline of a chart) draws its own rows beside those of the grid. */
  onDisplay?(display: GridDisplay): void;
  testId?: string;
}
