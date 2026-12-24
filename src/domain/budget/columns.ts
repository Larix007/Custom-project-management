// The sliding period columns of a budget grid (Tracker Dom_BudgetGrid.BuildColumns,
// R-BUD-63..66): months detailed one by one from the current month, the years
// after as one column each, the past grouped by year on demand; what falls
// outside the window is shown in "before", "after" and "not dated" columns so
// that the total of a row holds every entry once.
import { addMonthsToKey, type MonthKey } from '../util/dates';
import type { Cents } from '../util/money';

export type ColumnKind = 'month' | 'annual' | 'yearTotal' | 'past' | 'before' | 'after' | 'notDated';

export interface PeriodColumn {
  kind: ColumnKind;
  /** The month of a monthly column; the year of the others. */
  year: number;
  start: MonthKey | null;
  end: MonthKey | null;
  /** "Remaining 2027": a year that also has monthly columns. */
  remaining?: boolean;
  /** Shorter than its title says. */
  partial?: boolean;
}

export interface ColumnInput {
  from: MonthKey;
  to: MonthKey;
  /** Months detailed one by one; below 1 = 12. */
  detailed: number;
  pastByYear: boolean;
  current: MonthKey;
}

export const DEFAULT_DETAILED_MONTHS = 12;
const yearOf = (month: MonthKey): number => Number(month.slice(0, 4));
const monthOf = (month: MonthKey): number => Number(month.slice(5, 7));
const key = (year: number, month: number): MonthKey => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}` as MonthKey;
const least = (a: MonthKey, b: MonthKey): MonthKey => (a < b ? a : b);

/** R-BUD-63: the columns of the period; none when `to` is before `from`. */
export function buildColumns(input: ColumnInput): PeriodColumn[] {
  const { from, to, current } = input;
  const result: PeriodColumn[] = [];
  if (to < from) return result;
  const detailed = input.detailed < 1 ? DEFAULT_DETAILED_MONTHS : Math.floor(input.detailed);
  let cursor = from;
  let lastDetailed = addMonthsToKey(current, detailed - 1);
  // A project that starts in the future still gets its detailed months.
  const minDetailed = addMonthsToKey(from, detailed - 1);
  if (lastDetailed < minDetailed) lastDetailed = minDetailed;
  if (input.pastByYear) {
    const beforeCurrent = addMonthsToKey(current, -1);
    const lastPast = least(beforeCurrent, to);
    if (from <= lastPast) {
      for (let y = yearOf(from); y <= yearOf(lastPast); y++) {
        const start = from > key(y, 1) ? from : key(y, 1);
        const uncut = least(key(y, 12), beforeCurrent);
        const end = least(uncut, to);
        if (end >= start) result.push({ kind: 'past', year: y, start, end, partial: start > key(y, 1) || end < uncut });
      }
    }
    if (cursor < current) cursor = current;
  }
  let monthly = 0;
  while (cursor <= to && cursor <= lastDetailed) {
    result.push({ kind: 'month', year: yearOf(cursor), start: cursor, end: cursor });
    monthly += 1;
    cursor = addMonthsToKey(cursor, 1);
  }
  if (cursor > to) return result;
  const firstYear = yearOf(cursor);
  for (let y = firstYear; y <= yearOf(to); y++) {
    const start = y === firstYear ? cursor : key(y, 1);
    const end = yearOf(to) === y ? to : key(y, 12);
    // The fractional year: monthly columns AND an annual one. It alone gets a total of the whole year.
    const fractional = monthly > 0 && y === firstYear && monthOf(cursor) > 1;
    result.push({ kind: 'annual', year: y, start, end, remaining: fractional, partial: end < key(y, 12) });
    if (fractional) result.push({ kind: 'yearTotal', year: y, start: key(y, 1), end: key(y, 12) });
  }
  return result;
}

export interface ColumnWords { remaining: string; total: string; past: string; partial: string; before: string; after: string; notDated: string }
export const COLUMN_WORDS: ColumnWords = { remaining: 'Remaining ', total: 'Total ', past: 'Past ', partial: ' (partial)', before: 'Before', after: 'After', notDated: 'Not dated' };

/** The header of a column; a monthly column is headed by its month (the caller formats it). */
export function columnHeader(column: PeriodColumn, monthText: (month: MonthKey) => string, words: ColumnWords = COLUMN_WORDS): string {
  switch (column.kind) {
    case 'month': return monthText(column.start!);
    case 'annual': return `${column.remaining ? words.remaining : ''}${column.year}${column.partial ? words.partial : ''}`;
    case 'yearTotal': return `${words.total}${column.year}`;
    case 'past': return `${words.past}${column.year}${column.partial ? words.partial : ''}`;
    case 'before': return words.before;
    case 'after': return words.after;
    default: return words.notDated;
  }
}

/** The window the columns cover once: from the first to the last month of the columns that are not a year total. */
export function windowOfColumns(columns: readonly PeriodColumn[]): { start: MonthKey; end: MonthKey } | null {
  let start: MonthKey | null = null;
  let end: MonthKey | null = null;
  for (const column of columns) {
    if (column.kind === 'yearTotal' || !column.start || !column.end) continue;
    if (start === null || column.start < start) start = column.start;
    if (end === null || column.end > end) end = column.end;
  }
  return start && end ? { start, end } : null;
}

export interface Amount { month: MonthKey | null; amount: Cents }

export interface RowAmounts {
  /** One cell per column given: null when no entry falls in it (empty is not zero). */
  cells: (Cents | null)[];
  before: Cents | null;
  after: Cents | null;
  notDated: Cents | null;
  /** R-BUD-66: every entry once: the columns but the year totals, plus before, after and not dated. */
  total: Cents | null;
}

/** R-BUD-65, R-BUD-66: the amounts of a row by column. */
export function rowAmounts(entries: readonly Amount[], columns: readonly PeriodColumn[]): RowAmounts {
  const span = windowOfColumns(columns);
  const cells: (Cents | null)[] = columns.map(() => null);
  const result: RowAmounts = { cells, before: null, after: null, notDated: null, total: null };
  for (const entry of entries) {
    result.total = (result.total ?? 0) + entry.amount;
    if (entry.month === null) { result.notDated = (result.notDated ?? 0) + entry.amount; continue; }
    let counted = false;
    columns.forEach((column, i) => {
      if (!column.start || !column.end || entry.month! < column.start || entry.month! > column.end) return;
      cells[i] = (cells[i] ?? 0) + entry.amount;
      if (column.kind !== 'yearTotal') counted = true;
    });
    // A month only a year total covers still counts before or after: the total of the row holds each entry once.
    if (!counted) {
      if (span && entry.month > span.end) result.after = (result.after ?? 0) + entry.amount;
      else result.before = (result.before ?? 0) + entry.amount;
    }
  }
  return result;
}

/** R-BUD-65: the outside columns to show: only those where a row holds an amount that is not 0. */
export function outsideColumns(rows: readonly RowAmounts[]): PeriodColumn[] {
  const shown = (pick: (row: RowAmounts) => Cents | null): boolean => rows.some((row) => (pick(row) ?? 0) !== 0);
  const extra: PeriodColumn[] = [];
  if (shown((row) => row.before)) extra.push({ kind: 'before', year: 0, start: null, end: null });
  if (shown((row) => row.after)) extra.push({ kind: 'after', year: 0, start: null, end: null });
  if (shown((row) => row.notDated)) extra.push({ kind: 'notDated', year: 0, start: null, end: null });
  return extra;
}

/** R-BUD-64: true when the period gives more columns than a grid may show. */
export const tooManyColumns = (columns: readonly PeriodColumn[], max: number | undefined): boolean => max !== undefined && max > 0 && columns.length > max;
