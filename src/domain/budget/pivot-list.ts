// What a cell of a pivot view adds up (Tracker Dom_BudgetAdjust.CellEntries,
// Dom_ForecastEdit.ListEntries, Bmx_CellList; R-BUD-46): the entries of the
// row that fall in the column, the largest amount first, then — for a month
// of a row of work items — the items of the row with nothing that month, at
// 0, so that each can be opened. Pure.
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { windowOfColumns, type PeriodColumn } from './columns';

export interface Contribution {
  /** The work item the amount comes from ('' for an amount typed above the items). */
  item: string;
  month: MonthKey | null;
  amount: Cents;
}

/** True when an entry of this month is counted in the column (as rowAmounts counts it). `column` null = the total of the row: every entry once. */
export function inColumn(month: MonthKey | null, column: PeriodColumn | null, columns: readonly PeriodColumn[]): boolean {
  if (column === null) return true;
  if (column.kind === 'notDated') return month === null;
  if (month === null) return false;
  if (column.kind !== 'before' && column.kind !== 'after') return !!column.start && !!column.end && month >= column.start && month <= column.end;
  const counted = columns.some((other) => other.kind !== 'yearTotal' && !!other.start && !!other.end && month >= other.start && month <= other.end);
  if (counted) return false;
  const span = windowOfColumns(columns);
  const after = !!span && month > span.end;
  return column.kind === 'after' ? after : !after;
}

/**
 * R-BUD-46: the entries a cell adds up that are not 0, sorted by amount,
 * largest first (a stable sort: equal amounts keep the order of the entries).
 */
export function cellContributions<E extends Contribution>(entries: readonly E[], column: PeriodColumn | null, columns: readonly PeriodColumn[]): E[] {
  return entries
    .filter((entry) => entry.amount !== 0 && inColumn(entry.month, column, columns))
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.amount - a.entry.amount || a.index - b.index)
    .map(({ entry }) => entry);
}

/**
 * R-BUD-46 (Dom_ForecastEdit.ListEntries): for a monthly cell, the items of
 * the row with nothing in that month follow the others, at 0, in the order
 * of the entries of the row — each can be opened from the list.
 */
export function withIdleItems<E extends Contribution>(listed: readonly E[], rowEntries: readonly E[], column: PeriodColumn | null): (E | Contribution)[] {
  if (!column || column.kind !== 'month') return [...listed];
  const seen = new Set(listed.map((entry) => entry.item));
  const idle: Contribution[] = [];
  for (const entry of rowEntries) {
    if (entry.item === '' || seen.has(entry.item)) continue;
    seen.add(entry.item);
    idle.push({ item: entry.item, month: column.start, amount: 0 });
  }
  return [...listed, ...idle];
}
