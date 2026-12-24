// From what was typed or pasted to the cells to write: each text is read by
// its column, locked cells are left alone, a value that is already there is
// not written again (R-APP-31), and one unreadable entry refuses the whole
// batch (a paste is one gesture: all or nothing).
import { sameValue } from '../../../core/store/values';
import type { CellEdit, GridColumn } from './types';

/** `true`, or why the cell cannot be changed ("" when no reason is given). */
export function editableState<R>(column: GridColumn<R>, row: R): true | string {
  const editable = typeof column.editable === 'function' ? column.editable(row) : column.editable ?? false;
  if (editable === true) return true;
  return typeof editable === 'string' ? editable : '';
}

export interface EditRequest<R> {
  row: R;
  column: GridColumn<R>;
  text: string;
}

export interface EditBatch<R> {
  edits: CellEdit<R>[];
  /** One sentence per entry that could not be read. */
  problems: string[];
  /** Cells that cannot be changed and were left as they were. */
  locked: number;
  /** Cells that already held the value. */
  unchanged: number;
}

export function buildEdits<R>(requests: readonly EditRequest<R>[], rowId: (row: R) => string): EditBatch<R> {
  const batch: EditBatch<R> = { edits: [], problems: [], locked: 0, unchanged: 0 };
  for (const request of requests) {
    if (editableState(request.column, request.row) !== true) {
      batch.locked += 1;
      continue;
    }
    const entry = request.column.parse ? request.column.parse(request.text, request.row) : { ok: true as const, value: request.text };
    if (!entry.ok) {
      batch.problems.push(entry.problem);
      continue;
    }
    if (sameValue(request.column.value(request.row), entry.value)) {
      batch.unchanged += 1;
      continue;
    }
    batch.edits.push({ row: request.row, rowId: rowId(request.row), columnId: request.column.id, value: entry.value });
  }
  return batch;
}

/** The shown text of a cell. */
export function cellText<R>(column: GridColumn<R>, row: R): string {
  if (column.text) return column.text(row);
  const value = column.value(row);
  return value === null || value === undefined ? '' : String(value);
}
