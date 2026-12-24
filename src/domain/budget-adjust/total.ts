// Tier 1 (Tracker Dom_BudgetAdjust, V-222): the total of the computed scenario
// typed for a month. The adjustment holds the difference between the total
// typed and the total computed without it; one per project, type and month.
// Typed under every type (scope ALL) or under one type; the total typed is
// kept as its target, and the adjustment is "off target" as soon as its scope
// no longer adds up to it (R-BUD-51). Amounts are integer cents: no tolerance.
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { clean } from '../util/text';
import { isAllScope, isTotalAdjustment, resolveType, same, totalKey, type AdjEntry, type AdjustRules } from './model';

/** A stored adjustment of the computed total. */
export interface AdjRecord {
  id: string;
  type: string;
  month: MonthKey;
  amount: Cents;
  /** The total typed; null when none can be read. */
  target: Cents | null;
  /** The scope it was typed under: the "all" scope or a type. */
  scope: string;
  reason: string;
  updatedBy: string;
  /** An ISO stamp, '' when unknown. */
  updatedOn: string;
}

/** R-BUD-47: the scope stored: ALL, else the type typed under, else the own type of the adjustment. */
export function resolveScope(rules: AdjustRules, scope: unknown, type: string): string {
  if (clean(scope) !== '' && same(scope, rules.scopes.all)) return rules.scopes.all;
  return resolveType(rules, scope) || resolveType(rules, type) || clean(type);
}

/** The entry an adjustment record counts as, wherever the computed scenario counts. */
export function recordEntry(rules: AdjustRules, record: AdjRecord): AdjEntry {
  return { id: record.id, nature: 'computed', type: record.type, category: rules.adjustment, line: '', item: '', month: record.month, amount: record.amount, adjustment: 'total' };
}

export const recordOf = (records: readonly AdjRecord[], type: string, month: MonthKey): AdjRecord | undefined =>
  records.find((record) => same(record.type, type) && record.month === month);
export const recordById = (records: readonly AdjRecord[], id: string): AdjRecord | undefined => records.find((record) => record.id === id);
export const monthRecords = (records: readonly AdjRecord[], month: MonthKey): AdjRecord[] => records.filter((record) => record.month === month);
/** R-BUD-49: the adjustment of the month typed under every type (one per month). */
export const allScopeRecord = (rules: AdjustRules, records: readonly AdjRecord[], month: MonthKey): AdjRecord | undefined =>
  records.find((record) => record.month === month && same(record.scope, rules.scopes.all));

/**
 * R-BUD-49: the type of a total typed under every type: the one of the
 * adjustment already typed there; else the first type that holds none while
 * the types before it do; else the first type.
 */
export function typeUnderAll(rules: AdjustRules, records: readonly AdjRecord[], month: MonthKey): string {
  const held = allScopeRecord(rules, records, month);
  if (held) return held.type;
  // The Tracker offers the second type only when the first one alone holds an adjustment.
  return rules.types.find((type) => !recordOf(records, type, month)) ?? rules.types[0] ?? '';
}

export const uniqueKey = totalKey;

/**
 * R-BUD-48: what a scope adds up to in a month: every entry of the computed
 * scenario of that month (what is not dated never counts), of every type or
 * of one, less the adjustment of the computed total of `excludedType` (the
 * adjustments of the subtotals always count).
 */
export function scopeTotal(rules: AdjustRules, entries: Iterable<AdjEntry>, month: MonthKey, scope: unknown, excludedType: string | null = null): Cents {
  const all = isAllScope(rules, scope);
  let total = 0;
  for (const entry of entries) {
    if (entry.nature !== 'computed' || entry.month === null || entry.month !== month) continue;
    if (!all && !same(entry.type, scope)) continue;
    // A pack without types keeps one adjustment per month, of no type: it is left out of its own base like any other.
    if (excludedType !== null && (excludedType !== '' || rules.types.length === 0) && isTotalAdjustment(entry) && same(entry.type, excludedType)) continue;
    total += entry.amount;
  }
  return total;
}

/** R-BUD-48: the total computed without the adjustment of `type`, under the filter the total was typed in. */
export const baseTotal = (rules: AdjustRules, entries: Iterable<AdjEntry>, month: MonthKey, filter: unknown, type: string): Cents =>
  scopeTotal(rules, entries, month, filter, type);
export const difference = (typed: Cents, base: Cents): Cents => typed - base;
/** R-BUD-48: a blank, or the base itself, removes the adjustment. */
export const removes = (blank: boolean, typed: Cents, base: Cents): boolean => blank || difference(typed, base) === 0;

export type TotalProblem = 'ADJ_NEEDS_TYPE' | 'ADJ_NEEDS_MONTH' | 'ADJ_SCOPE_INVALID' | 'ADJ_REASON_REQUIRED';

/** R-BUD-47: why an adjustment of the computed total cannot be written, in the order of the Tracker. */
export function writeProblem(rules: AdjustRules, type: unknown, month: MonthKey | null, scope: unknown, reason: unknown, removing: boolean): TotalProblem | null {
  if (rules.types.length > 0 && resolveType(rules, type) === '') return 'ADJ_NEEDS_TYPE';
  if (month === null) return 'ADJ_NEEDS_MONTH';
  if (removing) return null;
  if (!isAllScope(rules, scope) && resolveType(rules, scope) === '') return 'ADJ_SCOPE_INVALID';
  if (clean(scope) === '') return 'ADJ_SCOPE_INVALID';
  return clean(reason) === '' ? 'ADJ_REASON_REQUIRED' : null;
}

/** R-BUD-51: the scope no longer adds up to the total typed. An adjustment without a target is never judged. */
export function isOffTarget(rules: AdjustRules, record: AdjRecord, entries: Iterable<AdjEntry>): boolean {
  return record.target !== null && scopeTotal(rules, entries, record.month, record.scope) !== record.target;
}

/** The total row shows the mark of an adjustment typed under the filter on display. */
function paintsTotal(rules: AdjustRules, record: AdjRecord, filter: unknown): boolean {
  return isAllScope(rules, filter) ? same(record.scope, rules.scopes.all) : same(record.scope, filter);
}

/**
 * R-BUD-51, F-BUD-31: the months to mark: "TYPE|yyyy-mm" for the adjustment
 * line of the type, "|yyyy-mm" for the total row when the adjustment was
 * typed under the filter on display.
 */
export function offTargetMonths(rules: AdjustRules, records: readonly AdjRecord[], entries: readonly AdjEntry[], filter: unknown): Set<string> {
  const marked = new Set<string>();
  for (const record of records) {
    if (!isOffTarget(rules, record, entries)) continue;
    marked.add(`${record.type.toUpperCase()}|${record.month}`);
    if (paintsTotal(rules, record, filter)) marked.add(`|${record.month}`);
  }
  return marked;
}

/** A column is marked when a month of its span is (the columns outside the period never are). */
export function markFlags(columns: readonly { months: readonly MonthKey[]; outside?: boolean }[], marked: ReadonlySet<string>, prefix: string): boolean[] {
  return columns.map((column) => !column.outside && column.months.some((month) => marked.has(`${prefix.toUpperCase()}|${month}`)));
}

/** The adjustments off target, by month (stable). */
export function offTargets(rules: AdjustRules, records: readonly AdjRecord[], entries: readonly AdjEntry[]): AdjRecord[] {
  return records.filter((record) => isOffTarget(rules, record, entries)).map((record, index) => ({ record, index }))
    .sort((a, b) => (a.record.month < b.record.month ? -1 : a.record.month > b.record.month ? 1 : a.index - b.index)).map((held) => held.record);
}

/**
 * R-BUD-50: typing the total of one type moves the total of every type: the
 * adjustment typed under every type (of another type, on target until now)
 * then shows off target. Null when nothing is pushed off.
 */
export function pushedOff(rules: AdjustRules, records: readonly AdjRecord[], entries: readonly AdjEntry[], month: MonthKey, filter: unknown, newTotal: Cents): { record: AdjRecord; afterAll: Cents } | null {
  if (isAllScope(rules, filter)) return null;
  const record = allScopeRecord(rules, records, month);
  if (!record || same(record.type, filter) || record.target === null || isOffTarget(rules, record, entries)) return null;
  const afterAll = scopeTotal(rules, entries, month, rules.scopes.all) - scopeTotal(rules, entries, month, filter) + newTotal;
  return afterAll === record.target ? null : { record, afterAll };
}

/**
 * The improvement over the Tracker (drift made explicit): what "recalculate"
 * proposes for an adjustment off target: the amount that brings its scope
 * back to the total typed. Nothing changes until the user accepts it.
 */
export function recalculated(rules: AdjustRules, record: AdjRecord, entries: readonly AdjEntry[]): { drift: Cents; amount: Cents } | null {
  if (record.target === null) return null;
  const now = scopeTotal(rules, entries, record.month, record.scope);
  return now === record.target ? null : { drift: now - record.target, amount: record.amount + (record.target - now) };
}
