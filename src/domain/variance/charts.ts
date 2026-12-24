// The series of the two charts of the report (a web addition to the original):
// the S-curve of the planned value, the earned value and the actual cost month
// after month, and the variance at completion by value of a dimension. Data
// only: the screen draws them.
import { addMonthsToKey, type MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { noTotals, type SlotTotals, type VarEntry } from './entries';
import { varianceAtCompletion } from './lines';

export interface CurvePoint {
  month: MonthKey;
  /** Cumulated at the end of the month; null where the measure stops (EV and AC after the status month). */
  pv: Cents | null;
  ev: Cents | null;
  ac: Cents | null;
}

/** The most months a curve draws: beyond, the oldest are dropped. */
export const CURVE_MONTHS_MAX = 120;

/** The months of the curve: from the first dated amount of the baseline or of the actual to the last one, the status month included. */
export function curveMonths(entries: readonly VarEntry[], statusMonth: MonthKey): MonthKey[] {
  let first: MonthKey | null = null;
  let last: MonthKey = statusMonth;
  for (const entry of entries) {
    if (!entry.month || entry.slot === 'forecast') continue;
    if (first === null || entry.month < first) first = entry.month;
    if (entry.month > last) last = entry.month;
  }
  if (first === null) return [];
  if (first > statusMonth) first = statusMonth;
  const months: MonthKey[] = [];
  for (let month = first; month <= last && months.length < 1200; month = addMonthsToKey(month, 1)) months.push(month);
  return months.slice(-CURVE_MONTHS_MAX);
}

export interface BarDatum extends SlotTotals {
  key: string;
  label: string;
  /** BAC - EAC: negative = overrun. */
  variance: Cents;
}

/** The three amounts and the variance at completion of each value of a dimension that carries an entry, in the order given. */
export function varianceBars(entries: readonly VarEntry[], dimension: string, order: (values: string[]) => string[], label: (value: string) => string): BarDatum[] {
  const sums = new Map<string, { value: string; totals: SlotTotals }>();
  for (const entry of entries) {
    const value = (entry.dims[dimension] ?? '').trim();
    const key = value.toUpperCase();
    let sum = sums.get(key);
    if (!sum) sums.set(key, (sum = { value, totals: noTotals() }));
    sum.totals[entry.slot] += entry.amount;
  }
  const byValue = new Map([...sums.values()].map((sum) => [sum.value, sum.totals]));
  return order([...byValue.keys()]).map((value) => {
    const totals = byValue.get(value) ?? noTotals();
    return { key: value, label: value === '' ? label('') : label(value), ...totals, variance: varianceAtCompletion(totals.baseline, totals.forecast) };
  });
}
