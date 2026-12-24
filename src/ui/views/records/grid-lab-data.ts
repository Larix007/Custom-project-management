// The generated table of the grid workbench (#/dev/grid): any number of rows
// and columns, every value computed from its row and column numbers, so that
// 50,000 × 200 cells cost no memory. What the user changes is kept aside,
// gesture by gesture, to be undone. Pure.
import type { FieldKind } from '../../../domain/model/schema';
import { addDays, type IsoDate } from '../../../domain/util/dates';

export interface LabColumn {
  id: string;
  title: string;
  kind: FieldKind;
  band?: string;
  /** Computed, never editable. */
  locked?: boolean;
  choices?: readonly string[];
}

export const LAB_STATES: readonly string[] = ['To do', 'In progress', 'Blocked', 'Done'];
const LEAD: readonly LabColumn[] = [
  { id: 'id', title: 'No', kind: 'integer', locked: true },
  { id: 'name', title: 'Name', kind: 'text' },
  { id: 'state', title: 'State', kind: 'list', choices: LAB_STATES },
  { id: 'due', title: 'Due', kind: 'date' },
  { id: 'amount', title: 'Amount', kind: 'money' },
  { id: 'qty', title: 'Quantity', kind: 'integer' },
  { id: 'progress', title: 'Progress', kind: 'percent' },
  { id: 'done', title: 'Checked', kind: 'bool' },
];
// Four kinds that read a number side by side (a block of numbers pastes over them), then a date.
const CYCLE: readonly FieldKind[] = ['number', 'money', 'integer', 'text', 'date'];
const BAND_SIZE = 10;
const EPOCH = '2024-01-01' as IsoDate;

/** The columns of a table of that width: the typed ones first, then numbered ones under bands of ten. */
export function labColumns(count: number): LabColumn[] {
  const columns = LEAD.slice(0, Math.min(count, LEAD.length)).map((column) => ({ ...column }));
  for (let index = columns.length; index < count; index++) {
    const kind = CYCLE[(index - LEAD.length) % CYCLE.length]!;
    columns.push({ id: `c${index}`, title: `${kind[0]!.toUpperCase()}${kind.slice(1)} ${index}`, kind, band: `Band ${Math.floor((index - LEAD.length) / BAND_SIZE) + 1}` });
  }
  return columns;
}

/** A number that looks random but only depends on its two arguments. */
export function scramble(row: number, col: number): number {
  let x = (Math.imul(row + 1, 0x9e3779b1) ^ Math.imul(col + 7, 0x85ebca6b)) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d) >>> 0;
  x ^= x >>> 12;
  return x >>> 0;
}

/** The value a cell holds before anyone changes it. */
export function labBaseValue(row: number, column: LabColumn, col: number): unknown {
  const n = scramble(row, col);
  switch (column.id) {
    case 'id': return row + 1;
    case 'name': return `Item ${String(row + 1).padStart(5, '0')}`;
    case 'state': return LAB_STATES[n % LAB_STATES.length]!;
    case 'progress': return (n % 21) * 5;
    case 'done': return n % 3 === 0;
    default: break;
  }
  switch (column.kind) {
    case 'money': return (n % 2000000) + 100;
    case 'integer': return n % 500;
    case 'number': return Math.round((n % 100000) / 7) / 100;
    case 'date': return addDays(EPOCH, n % 730);
    // One text in twelve is empty: the edge keys and the blank filter have something to find.
    default: return n % 12 === 0 ? '' : `${String.fromCharCode(65 + (n % 26))}${String.fromCharCode(97 + ((n >>> 5) % 26))}-${n % 1000}`;
  }
}

export interface LabChange {
  row: number;
  columnId: string;
  before: unknown;
  after: unknown;
}

export interface LabGesture {
  label: string;
  changes: LabChange[];
}

export interface LabState {
  /** What was changed, by `row:columnId`. */
  values: ReadonlyMap<string, unknown>;
  /** One entry per gesture of the user. */
  history: readonly LabGesture[];
}

export const EMPTY_LAB: LabState = { values: new Map(), history: [] };

export const labKey = (row: number, columnId: string): string => `${row}:${columnId}`;

/** Writes the cells of ONE gesture: one history entry, whatever the number of cells. */
export function labWrite(state: LabState, label: string, changes: readonly LabChange[]): LabState {
  if (changes.length === 0) return state;
  const values = new Map(state.values);
  for (const change of changes) values.set(labKey(change.row, change.columnId), change.after);
  return { values, history: [...state.history, { label, changes: changes.slice() }] };
}

/** Takes the last gesture back, whole. */
export function labUndo(state: LabState): LabState {
  const last = state.history[state.history.length - 1];
  if (!last) return state;
  const values = new Map(state.values);
  for (const change of last.changes) values.set(labKey(change.row, change.columnId), change.before);
  return { values, history: state.history.slice(0, -1) };
}
