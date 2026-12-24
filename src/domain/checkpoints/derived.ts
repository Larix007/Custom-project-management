// A derived checkpoint (the Milestones of the Tracker, port of Dom_Gates): its
// state is never stored, it is read from the work items of its scope. A
// checkpoint names a closing type (the item that dates and closes it) and the
// types it requires. Pure: statuses come already read through their roles,
// dates as ISO days, the "due soon" window from the options of the pack.
import { toDayNumber, type IsoDate } from '../util/dates';
import { clean, normalizeCode } from '../util/text';

/** R-PLN-56: the states, in the order they are listed (C-PLN-48). */
export const DERIVED_STATES = ['late', 'soon', 'undated', 'open', 'none', 'done'] as const;
export type DerivedState = (typeof DERIVED_STATES)[number];
/** R-PLN-57, C-PLN-49: how a required type reads, in priority order. */
export type RequiredState = 'missing' | 'unjustified' | 'closed' | 'overrun' | 'open';
/** C-PLN-54: the sort order of a checkpoint without one, and its upper bound. */
export const NO_SORT_ORDER = 999999;

/** R-PLN-57: the codes of a list: split on ";" and ",", upper case, trimmed, each once, in order. */
export function splitCodes(value: unknown): string[] {
  const parts = Array.isArray(value) ? value : String(value ?? '').split(/[;,]/);
  const out: string[] = [];
  for (const part of parts) {
    const code = clean(part).toUpperCase();
    if (code !== '' && !out.includes(code)) out.push(code);
  }
  return out;
}
/** R-PLN-54: whole codes, case ignored. */
export const holdsCode = (list: unknown, code: unknown): boolean => splitCodes(list).includes(clean(code).toUpperCase());

/** A checkpoint of a template, as the evaluation reads it. */
export interface DerivedDef {
  id: string;
  name: string;
  /** Evaluated on the items of the project itself; otherwise once per line under it. */
  root: boolean;
  /** The type whose items close and date the checkpoint; '' when it has none (R-PLN-55). */
  closing: string;
  required: string[];
  sort: number;
}
export function derivedDef(id: string, name: string, root: boolean, closing: unknown, required: unknown, sort?: unknown): DerivedDef {
  const order = Number(sort);
  return {
    id, name, root, closing: clean(closing).toUpperCase(), required: splitCodes(required),
    sort: sort === null || sort === undefined || sort === '' || !Number.isFinite(order) ? NO_SORT_ORDER : Math.max(0, Math.min(NO_SORT_ORDER, order)),
  };
}

/** A work item as a checkpoint reads it. */
export interface ScopeItem {
  type: string;
  closed: boolean;
  cancelled: boolean;
  /** A cancellation is justified when its reason is written. */
  justified: boolean;
  end: IsoDate | null;
  completedOn: IsoDate | null;
  /** The line under the project the item lives on; '' on the project itself. */
  line: string;
}

export interface DerivedRow {
  def: DerivedDef;
  project: string;
  line: string;
  state: DerivedState;
  date: IsoDate | null;
  daysLate: number;
  total: number;
  closedCount: number;
  closed: string[];
  missing: string[];
  unjustified: string[];
  overrun: string[];
}

/** R-PLN-56: no closing item, Done, Undated, Late, Due Soon (the bound included), Open. */
export function stateOf(hasClosing: boolean, closed: boolean, date: IsoDate | null, today: IsoDate, soonDays: number): DerivedState {
  if (!hasClosing) return 'none';
  if (closed) return 'done';
  if (!date) return 'undated';
  const left = toDayNumber(date) - toDayNumber(today);
  return left < 0 ? 'late' : left <= soonDays ? 'soon' : 'open';
}
/** R-PLN-59: Late first, Done last. */
export const stateRank = (state: DerivedState): number => DERIVED_STATES.indexOf(state) + 1;

const later = (a: IsoDate | null, b: IsoDate | null): IsoDate | null => (!a ? b : !b ? a : a >= b ? a : b);

/** R-PLN-55..57: one checkpoint on the items of one scope (a project, or one of its lines). */
export function evaluateIn(def: DerivedDef, project: string, line: string, scope: readonly ScopeItem[], today: IsoDate, soonDays: number): DerivedRow {
  const of = (code: string): ScopeItem[] => (code === '' ? [] : scope.filter((item) => clean(item.type).toUpperCase() === code));
  const closing = of(def.closing);
  // R-PLN-55: closed when ALL its closing items are; dated by the LATEST of them (Completed On when closed, else the forecast).
  const allClosed = closing.length > 0 && closing.every((item) => item.closed);
  let date: IsoDate | null = null;
  for (const item of closing) date = later(date, item.closed && item.completedOn ? item.completedOn : item.end);
  const state = stateOf(closing.length > 0, allClosed, date, today, soonDays);
  const row: DerivedRow = {
    def, project, line, state, date, daysLate: state === 'late' && date ? toDayNumber(today) - toDayNumber(date) : 0,
    total: def.required.length, closedCount: 0, closed: [], missing: [], unjustified: [], overrun: [],
  };
  for (const code of def.required) {
    const items = of(code);
    if (items.length === 0) row.missing.push(code);
    else if (items.every((item) => item.closed)) {
      row.closedCount++;
      row.closed.push(code);
      // R-PLN-57: a cancellation counts as closed, and is listed when nothing justifies it.
      if (items.some((item) => item.cancelled && !item.justified)) row.unjustified.push(code);
    } else if (date && code !== def.closing && items.some((item) => !item.closed && item.end !== null && item.end > date!)) row.overrun.push(code);
  }
  return row;
}

/** R-PLN-57: Missing, Cancelled without justification, Closed, Open due after the checkpoint, Open. */
export function requiredStateOf(row: DerivedRow, code: string): RequiredState {
  const key = clean(code).toUpperCase();
  if (row.missing.includes(key)) return 'missing';
  if (row.unjustified.includes(key)) return 'unjustified';
  if (row.closed.includes(key)) return 'closed';
  return row.overrun.includes(key) ? 'overrun' : 'open';
}

/**
 * R-PLN-54: the checkpoints of a project. Those of the project on its own items, then, for each line
 * (the listed ones first, then those only an item names; compared without case nor spaces, the first
 * spelling kept), every other checkpoint.
 */
export function evaluateProject(
  defs: readonly DerivedDef[], project: string, lines: readonly string[], items: readonly ScopeItem[], today: IsoDate, soonDays: number,
): DerivedRow[] {
  if (defs.length === 0) return [];
  const names = new Map<string, string>();
  const scopes = new Map<string, ScopeItem[]>([['', []]]);
  const scopeOf = (line: string): ScopeItem[] => {
    const key = normalizeCode(line);
    if (key === '') return scopes.get('')!;
    if (!names.has(key)) { names.set(key, line); scopes.set(key, []); }
    return scopes.get(key)!;
  };
  for (const line of lines) scopeOf(line);
  for (const item of items) scopeOf(item.line).push(item);
  const rows = defs.filter((def) => def.root).map((def) => evaluateIn(def, project, '', scopes.get('')!, today, soonDays));
  const under = defs.filter((def) => !def.root);
  for (const [key, name] of names) for (const def of under) rows.push(evaluateIn(def, project, name, scopes.get(key)!, today, soonDays));
  return rows;
}

export const countState = (rows: readonly DerivedRow[], state: DerivedState): number => rows.filter((row) => row.state === state).length;
/** R-PLN-58: how many distinct (project, line, type) a list of the rows names. */
export function countDistinct(rows: readonly DerivedRow[], list: 'missing' | 'unjustified' | 'overrun'): number {
  const seen = new Set<string>();
  for (const row of rows) for (const code of row[list]) seen.add(`${row.project}|${normalizeCode(row.line)}|${code}`);
  return seen.size;
}

/** R-PLN-59: by state, then the latest first among the late, else by date (undated last), project, line, sort order, received order. */
export function sortRows<T extends DerivedRow>(rows: readonly T[]): T[] {
  const number = (value: number): string => String(Math.max(0, Math.min(NO_SORT_ORDER * 10, value))).padStart(8, '0');
  const key = (row: T, index: number): string => [
    stateRank(row.state),
    row.state === 'late' ? number(NO_SORT_ORDER - row.daysLate) : row.date ? number(toDayNumber(row.date)) : number(NO_SORT_ORDER * 10),
    normalizeCode(row.project), normalizeCode(row.line), number(row.def.sort), number(index),
    // The separator sorts before every character (Dom_Gates.SORT_KEY_SEPARATOR): "P-1" comes before "P-10".
  ].join('\u0000');
  return rows.map((row, index) => ({ row, key: key(row, index) })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).map((entry) => entry.row);
}

/** R-PLN-61: the required types of a row that can be created from it: missing, known, active, and of the level of the checkpoint. */
export function creatableCodes(row: DerivedRow, typeOf: (code: string) => { active: boolean; root: boolean } | undefined): string[] {
  return row.missing.filter((code) => {
    const type = typeOf(code);
    return type !== undefined && type.active && type.root === row.def.root;
  });
}

/**
 * F-PLN-46: the project whose template was just chosen: the only one that follows another template than
 * before (a new project included). None when nothing changed, when the template was taken away, or when
 * several changed at once (a load, an import, a batch assignment: nothing to announce project by project).
 */
export function chosenTemplate(before: ReadonlyMap<string, string>, now: ReadonlyMap<string, string>): string | undefined {
  const changed = [...now].filter(([project, template]) => (before.get(project) ?? '') !== template);
  return changed.length === 1 && changed[0]![1] !== '' ? changed[0]![0] : undefined;
}
