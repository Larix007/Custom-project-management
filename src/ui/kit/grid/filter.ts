// Per-column filters of a grid (architecture § 8 bis B): a check-list of the
// values shown, conditions on a text, a number or a date (one or two, joined
// by "and" / "or"), the empty cells, and the state (colour) a conditional
// format gives to a cell. Pure; the sort of the rows lives in sort.ts.
import type { FieldKind } from '../../../domain/model/schema';
import { foldText } from '../../../domain/records/listing';
import { parseDateEntry } from '../../../domain/util/dates';
import { parseNumber } from '../../../domain/util/numbers';
import { compareTexts } from './sort';

export { compareCells, sortRows, toggleSort, type GridSort } from './sort';

export type ConditionType = 'text' | 'number' | 'date';
export type ConditionOp =
  | 'contains' | 'notContains' | 'equals' | 'notEquals' | 'startsWith' | 'endsWith'
  | 'eq' | 'ne' | 'gt' | 'ge' | 'lt' | 'le' | 'between'
  | 'blank' | 'notBlank';

export interface ConditionRule {
  op: ConditionOp;
  /** What the user typed: a text, a number, a date; unused by `blank` and `notBlank`. */
  value?: string;
  /** The upper bound of `between`. */
  value2?: string;
}

export type ColumnFilter =
  /** Keeps the rows whose shown text is one of these; "" stands for an empty cell. */
  | { kind: 'values'; values: string[] }
  /** Keeps the dates in the range, bounds included; `blanks` keeps the empty cells too. */
  | { kind: 'date'; from?: string; to?: string; blanks?: boolean }
  | { kind: 'text'; contains: string }
  /** One or two conditions on the text, the number or the date of the cell. */
  | { kind: 'condition'; type: ConditionType; rules: ConditionRule[]; join?: 'and' | 'or' }
  /** Keeps the cells whose conditional format has one of these states; "" stands for no state. */
  | { kind: 'state'; states: string[] };

export type Filters = Record<string, ColumnFilter>;

export interface CellAccess<R> {
  /** The text shown in the cell. */
  text(row: R, columnId: string): string;
  /** The stored value (dates as yyyy-mm-dd, numbers as numbers). */
  value(row: R, columnId: string): unknown;
  /** The state the conditional format gives to the cell, if any. */
  state?(row: R, columnId: string): string | undefined;
}

export const TEXT_OPS: readonly ConditionOp[] = ['contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith', 'blank', 'notBlank'];
export const NUMBER_OPS: readonly ConditionOp[] = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'between', 'blank', 'notBlank'];
export const DATE_OPS: readonly ConditionOp[] = ['eq', 'lt', 'le', 'gt', 'ge', 'between', 'blank', 'notBlank'];

/** The kind of condition a column offers, from the kind of its values. */
export function conditionTypeOf(kind: FieldKind): ConditionType {
  if (kind === 'integer' || kind === 'number' || kind === 'money' || kind === 'percent') return 'number';
  return kind === 'date' || kind === 'timestamp' ? 'date' : 'text';
}

const needsNoValue = (op: ConditionOp): boolean => op === 'blank' || op === 'notBlank';

function isRuleActive(rule: ConditionRule): boolean {
  if (needsNoValue(rule.op)) return true;
  return (rule.value ?? '').trim().length > 0;
}

export function isFilterActive(filter: ColumnFilter | undefined): boolean {
  if (!filter) return false;
  switch (filter.kind) {
    case 'values': case 'state': return true;
    case 'date': return Boolean(filter.from) || Boolean(filter.to) || filter.blanks === false;
    case 'text': return filter.contains.trim().length > 0;
    case 'condition': return filter.rules.some(isRuleActive);
  }
}

type Test = (text: string, value: unknown, state: string | undefined) => boolean;

const isBlank = (text: string, value: unknown): boolean =>
  value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0) || (typeof value === 'string' && text.trim() === '');

function compareOp(op: ConditionOp, order: number): boolean {
  switch (op) {
    case 'eq': return order === 0;
    case 'ne': return order !== 0;
    case 'gt': return order > 0;
    case 'ge': return order >= 0;
    case 'lt': return order < 0;
    case 'le': return order <= 0;
    default: return false;
  }
}

function textRule(rule: ConditionRule): Test {
  const wanted = foldText(rule.value ?? '').trim();
  switch (rule.op) {
    case 'notContains': return (text) => !foldText(text).includes(wanted);
    case 'equals': return (text) => foldText(text).trim() === wanted;
    case 'notEquals': return (text) => foldText(text).trim() !== wanted;
    case 'startsWith': return (text) => foldText(text).trim().startsWith(wanted);
    case 'endsWith': return (text) => foldText(text).trim().endsWith(wanted);
    default: return (text) => foldText(text).includes(wanted);
  }
}

function numberRule(rule: ConditionRule): Test {
  const bound = parseNumber(rule.value ?? '');
  const upper = parseNumber(rule.value2 ?? '');
  // A bound that is not a number keeps nothing: the panel says the entry is not read.
  if (bound === null) return () => false;
  return (_text, value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    if (rule.op === 'between') return value >= bound && (upper === null || value <= upper);
    return compareOp(rule.op, value - bound);
  };
}

function dateRule(rule: ConditionRule): Test {
  const bound = parseDateEntry((rule.value ?? '').trim());
  const upper = parseDateEntry((rule.value2 ?? '').trim());
  if (bound === null) return () => false;
  return (_text, value) => {
    if (typeof value !== 'string' || value.length < 10) return false;
    const day = value.slice(0, 10);
    if (rule.op === 'between') return day >= bound && (upper === null || day <= upper);
    return compareOp(rule.op, day < bound ? -1 : day > bound ? 1 : 0);
  };
}

function ruleTest(type: ConditionType, rule: ConditionRule): Test {
  if (rule.op === 'blank') return isBlank;
  if (rule.op === 'notBlank') return (text, value) => !isBlank(text, value);
  const test = type === 'number' ? numberRule(rule) : type === 'date' ? dateRule(rule) : textRule(rule);
  // A condition on a value never keeps an empty cell, except "does not contain" and "is not".
  const keepsBlank = rule.op === 'notContains' || rule.op === 'notEquals' || rule.op === 'ne';
  return (text, value, state) => (isBlank(text, value) ? keepsBlank : test(text, value, state));
}

/** The test of a filter, prepared once for all the rows. */
export function compileFilter(filter: ColumnFilter): Test {
  switch (filter.kind) {
    case 'values': {
      const kept = new Set(filter.values);
      return (text) => kept.has(text.trim());
    }
    case 'state': {
      const kept = new Set(filter.states);
      return (_text, _value, state) => kept.has(state ?? '');
    }
    case 'text': {
      const wanted = foldText(filter.contains);
      return (text) => foldText(text).includes(wanted);
    }
    case 'date':
      return (_text, value) => {
        if (value === null || value === undefined || value === '') return filter.blanks !== false && !filter.from && !filter.to;
        const date = String(value).slice(0, 10);
        if (filter.from && date < filter.from) return false;
        if (filter.to && date > filter.to) return false;
        return true;
      };
    case 'condition': {
      const tests = filter.rules.filter(isRuleActive).map((rule) => ruleTest(filter.type, rule));
      if (tests.length === 0) return () => true;
      return filter.join === 'or'
        ? (text, value, state) => tests.some((test) => test(text, value, state))
        : (text, value, state) => tests.every((test) => test(text, value, state));
    }
  }
}

export function passesFilter(filter: ColumnFilter, text: string, value: unknown, state?: string): boolean {
  return compileFilter(filter)(text, value, state);
}

/** The rows that pass every active filter. */
export function applyFilters<R>(rows: readonly R[], filters: Filters, access: CellAccess<R>): R[] {
  const active = Object.entries(filters).filter(([, filter]) => isFilterActive(filter))
    .map(([columnId, filter]) => ({ columnId, test: compileFilter(filter), needsState: filter.kind === 'state' }));
  if (active.length === 0) return rows.slice();
  return rows.filter((row) => active.every(({ columnId, test, needsState }) =>
    test(access.text(row, columnId), access.value(row, columnId), needsState ? access.state?.(row, columnId) : undefined)));
}

export interface DistinctValue {
  text: string;
  count: number;
}

function ordered(counts: Map<string, number>): DistinctValue[] {
  return Array.from(counts, ([text, count]) => ({ text, count })).sort((a, b) => {
    if (a.text === '' || b.text === '') return a.text === '' ? (b.text === '' ? 0 : -1) : 1;
    return compareTexts(a.text, b.text);
  });
}

/** The distinct texts of a column with the number of rows of each, the empty one first, then in natural order. */
export function distinctValues<R>(rows: readonly R[], columnId: string, access: CellAccess<R>): DistinctValue[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const text = access.text(row, columnId).trim();
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return ordered(counts);
}

/** The distinct states (conditional formats) of a column with the number of rows of each; "" is "no state". */
export function distinctStates<R>(rows: readonly R[], columnId: string, access: CellAccess<R>): DistinctValue[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const state = access.state?.(row, columnId) ?? '';
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  return ordered(counts);
}

/** The filters with one column's filter set, or removed when none is given. */
export function withFilter(filters: Filters, columnId: string, filter: ColumnFilter | undefined): Filters {
  const next = { ...filters };
  if (filter) next[columnId] = filter;
  else delete next[columnId];
  return next;
}

/** The filters without the one of a column: the values that column offers are those the OTHER filters keep. */
export function filtersWithout(filters: Filters, columnId: string): Filters {
  return withFilter(filters, columnId, undefined);
}
