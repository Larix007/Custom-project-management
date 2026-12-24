// The snapshot of the computed scenario a version of the baseline holds
// (Tracker Dom_Baseline, V-223, V-232, V-253): one row per item and month, one
// per item for what is not dated, one per adjustment (under its type, in the
// reserved category, on no line), and what the cancelled items already cost.
// A draft is updated in place: the rows already right stay, the others are
// rewritten, added or removed (R-PLN-37, R-BUD-81). Amounts are cents.
import type { ScenarioNature } from '../budget/options';
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { clean } from '../util/text';
import type { SayVersion } from './messages';

/** Which dimensions play a part in a snapshot, by their keys. */
export interface SnapshotRules {
  /** The dimension an adjustment keeps (Tracker: Budget Type); '' when the pack has none. */
  type: string;
  /** The dimension whose reserved value holds the adjustments; '' when the pack has none. */
  category: string;
  /** The reserved value of that dimension. */
  adjustment: string;
  /** The dimension of the line; '' when the pack has none. */
  line: string;
  /** The dimension of the work item. */
  item: string;
}

/** An entry a snapshot is taken from. */
export interface SnapshotSource {
  nature: ScenarioNature;
  dims: Record<string, string>;
  month: MonthKey | null;
  amount: Cents;
  /** Set on an adjustment (of the total or of a subtotal). */
  adjustment?: boolean;
}

/** A row of a version: where it sits, its month (null: not dated), its amount, and whether it was taken from the forecast. */
export interface SnapshotRow {
  dims: Record<string, string>;
  month: MonthKey | null;
  amount: Cents;
  derived: boolean;
}

const dim = (dims: Record<string, string>, key: string): string => (key === '' ? '' : clean(dims[key]));
const isAdjustment = (rules: SnapshotRules, source: Pick<SnapshotSource, 'dims' | 'adjustment'>): boolean =>
  source.adjustment === true || (rules.category !== '' && rules.adjustment !== '' && dim(source.dims, rules.category).toUpperCase() === rules.adjustment.toUpperCase());

/**
 * R-PLN-37: the row of a version an entry of the computed scenario becomes;
 * null when it gives none: another scenario, an amount of 0 at the cent, an
 * entry without item that is no adjustment, an adjustment without a month.
 */
export function snapshotRow(rules: SnapshotRules, source: SnapshotSource): SnapshotRow | null {
  if (source.nature !== 'computed' || source.amount === 0) return null;
  const adjustment = isAdjustment(rules, source);
  if (adjustment && source.month === null) return null;
  if (!adjustment && dim(source.dims, rules.item) === '') return null;
  const dims: Record<string, string> = {};
  for (const key of Object.keys(source.dims)) dims[key] = adjustment || key === rules.line ? '' : clean(source.dims[key]);
  if (adjustment) {
    if (rules.type !== '') dims[rules.type] = dim(source.dims, rules.type);
    if (rules.category !== '') dims[rules.category] = rules.adjustment;
  }
  return { dims, month: source.month, amount: source.amount, derived: true };
}

/**
 * What pairs a row of a draft with a row of the snapshot: an item by its id
 * and its month ("not dated" for none); an adjustment by its type and its
 * month; '' for any other row (an amount typed above an item): never kept.
 */
export function snapshotKey(rules: SnapshotRules, row: Pick<SnapshotRow, 'dims' | 'month'>): string {
  const item = dim(row.dims, rules.item);
  if (item !== '') return `A|${item}|${row.month ?? 'not dated'}`;
  if (row.month === null) return '';
  const reserved = rules.category === '' || dim(row.dims, rules.category).toUpperCase() === rules.adjustment.toUpperCase();
  return reserved && dim(row.dims, rules.line) === '' ? `J|${dim(row.dims, rules.type).toUpperCase()}|${row.month}` : '';
}

export function sameRow(a: SnapshotRow, b: SnapshotRow): boolean {
  if (a.month !== b.month || a.amount !== b.amount || a.derived !== b.derived) return false;
  const keys = new Set([...Object.keys(a.dims), ...Object.keys(b.dims)]);
  for (const key of keys) if (clean(a.dims[key]) !== clean(b.dims[key])) return false;
  return true;
}

export interface StoredRow { id: string; row: SnapshotRow }
export interface SnapshotPlan { updates: StoredRow[]; additions: SnapshotRow[]; removals: string[] }

/** What to change in a draft: nothing for a row already right; a key held by several rows or targets pairs them in order. */
export function planSnapshot(rules: SnapshotRules, stored: readonly StoredRow[], targets: readonly SnapshotRow[]): SnapshotPlan {
  const plan: SnapshotPlan = { updates: [], additions: [], removals: [] };
  const byKey = new Map<string, StoredRow[]>();
  for (const held of stored) {
    const key = snapshotKey(rules, held.row);
    if (key === '') plan.removals.push(held.id);
    else byKey.set(key, [...(byKey.get(key) ?? []), held]);
  }
  for (const target of targets) {
    const key = snapshotKey(rules, target);
    const found = key === '' ? undefined : byKey.get(key)?.shift();
    if (!found) plan.additions.push(target);
    else if (!sameRow(found.row, target)) plan.updates.push({ id: found.id, row: target });
  }
  for (const rows of byKey.values()) for (const held of rows) plan.removals.push(held.id);
  return plan;
}

/** The rows to remove take the rows to add: the table keeps its size (Dom_ForecastCopy.Recycle). */
export function recycle(plan: SnapshotPlan): SnapshotPlan {
  const taken = Math.min(plan.additions.length, plan.removals.length);
  return {
    updates: [...plan.updates, ...plan.removals.slice(0, taken).map((id, index) => ({ id, row: plan.additions[index]! }))],
    additions: plan.additions.slice(taken), removals: plan.removals.slice(taken),
  };
}

/**
 * V-253: what the cancelled items already cost is spent: one source per item,
 * month, type and category, the sum of their actuals, in the order they are
 * first met. An amount on a line or above the item is not taken.
 */
export function cancelledActuals(rules: SnapshotRules, actuals: readonly SnapshotSource[], isCancelled: (item: string) => boolean): SnapshotSource[] {
  const sums = new Map<string, SnapshotSource>();
  for (const entry of actuals) {
    const item = dim(entry.dims, rules.item);
    if (entry.nature !== 'actual' || item === '' || dim(entry.dims, rules.line) !== '' || entry.month === null || !isCancelled(item)) continue;
    const key = [item, entry.month, dim(entry.dims, rules.type).toUpperCase(), dim(entry.dims, rules.category).toUpperCase()].join('|');
    const held = sums.get(key);
    if (held) held.amount += entry.amount;
    else sums.set(key, { nature: 'computed', dims: { ...entry.dims }, month: entry.month, amount: entry.amount });
  }
  return [...sums.values()];
}

export interface SnapshotTotals {
  lines: number;
  total: Cents;
  notDated: Cents;
  notDatedItems: number;
  cancelled: Cents;
  cancelledItems: number;
}

/** The report of Start Revision (updating false) and of Update Draft (true). */
export function snapshotReport(say: SayVersion, money: (cents: Cents) => string, version: number, updating: boolean, totals: SnapshotTotals, noRateText = ''): string {
  let report = say(updating ? 'VER_REPORT_UPDATE' : 'VER_REPORT_START', { version }) + say('VER_REPORT_LINES', { lines: totals.lines, total: money(totals.total) });
  if (totals.notDatedItems > 0) report += `\n\n${say('VER_REPORT_NOT_DATED', { amount: money(totals.notDated), count: totals.notDatedItems })}`;
  if (totals.cancelledItems > 0) report += `\n\n${say('VER_REPORT_CANCELLED', { amount: money(totals.cancelled), count: totals.cancelledItems })}`;
  // The items left out for want of a rate, as the budget names them (15 at most).
  if (noRateText !== '') report += `\n\n${noRateText}.`;
  return `${report}\n\n${say('VER_REPORT_END')}`;
}
