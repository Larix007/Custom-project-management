// From what was typed, pasted or filled to the cells to write: each text is
// read by its column, a cell that cannot be changed or an entry that cannot
// be read is refused with its reason — the other cells are still written —
// and a value that is already there is not written again (R-APP-31).
import { sameValue } from '../../../domain/data/values';
import { buildReport, type EditReport } from './report';
import type { CellEdit, CellRefusal, EditAnswer, EditBatch, EditKind, GridColumn } from './types';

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

export interface ReadEdits<R> {
  edits: CellEdit<R>[];
  /** One sentence per entry that could not be read. */
  problems: string[];
  /** Cells that cannot be changed and were left as they were. */
  locked: number;
  /** Cells that already held the value. */
  unchanged: number;
  /** Every cell left out, with its reason: the locked ones and the unreadable entries. */
  refusals: CellRefusal[];
}

/**
 * Reads the texts of a gesture. `lockedReason` is the sentence of a cell that
 * cannot be changed and gives no reason of its own.
 */
export function buildEdits<R>(requests: readonly EditRequest<R>[], rowId: (row: R) => string, lockedReason = ''): ReadEdits<R> {
  const batch: ReadEdits<R> = { edits: [], problems: [], locked: 0, unchanged: 0, refusals: [] };
  for (const request of requests) {
    const state = editableState(request.column, request.row);
    if (state !== true) {
      batch.locked += 1;
      batch.refusals.push({ rowId: rowId(request.row), columnId: request.column.id, reason: state.length > 0 ? state : lockedReason });
      continue;
    }
    const entry = request.column.parse ? request.column.parse(request.text, request.row) : { ok: true as const, value: request.text };
    if (!entry.ok) {
      batch.problems.push(entry.problem);
      batch.refusals.push({ rowId: rowId(request.row), columnId: request.column.id, reason: entry.problem });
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

/** The text an editor starts from, and a fill continues. */
export function cellEditText<R>(column: GridColumn<R>, row: R): string {
  return column.editText ? column.editText(row) : cellText(column, row);
}

/** The shown text of a cell. */
export function cellText<R>(column: GridColumn<R>, row: R): string {
  if (column.text) return column.text(row);
  const value = column.value(row);
  return value === null || value === undefined ? '' : String(value);
}

export interface GestureOptions<R> {
  rowId(row: R): string;
  /** The hosting view: writes the batch in one transaction and answers with the cells it refused. */
  onEdit?(batch: EditBatch<R>): EditAnswer;
  /** The sentence of a cell that cannot be changed and gives no reason of its own. */
  lockedReason: string;
  clipped?: number;
  skipped?: number;
}

/**
 * ONE gesture of the user, from the texts to the report: the texts are read,
 * the cells that can be written are sent to the hosting view in one batch
 * (one transaction, one history entry), and its refusals join those of the
 * grid in the report. Clearing skips the cells that cannot be changed without
 * a word, unless none of the cells could be cleared.
 */
export function performGesture<R>(requests: readonly EditRequest<R>[], kind: EditKind, options: GestureOptions<R>): EditReport {
  const clearing = kind === 'clear' || kind === 'cut';
  const open = clearing ? requests.filter((request) => editableState(request.column, request.row) === true) : requests;
  // Nothing can be cleared: one refusal says why instead of a silent key.
  const asked = clearing && open.length === 0 ? requests.slice(0, 1) : open;
  const read = buildEdits(asked, options.rowId, options.lockedReason);
  let answered: readonly CellRefusal[] = [];
  let more: { asked?: boolean; said?: string; written?: number } = {};
  if (read.edits.length > 0) {
    const answer = options.onEdit ? options.onEdit({ kind, edits: read.edits }) : undefined;
    const sent = new Set(read.edits.map((edit) => `${edit.rowId}\u0001${edit.columnId}`));
    if (answer) more = { asked: answer.asked, said: answer.report, written: answer.written };
    // An answer about a cell that was not in the batch counts for nothing.
    answered = (answer?.refusals ?? []).filter((refusal) => sent.has(`${refusal.rowId}\u0001${refusal.columnId}`));
  }
  return buildReport({
    kind, sent: read.edits.length, unchanged: read.unchanged, local: read.refusals, answered, clipped: options.clipped, skipped: options.skipped, ...more,
  });
}
