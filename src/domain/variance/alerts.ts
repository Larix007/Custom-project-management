// The monthly variance and its alerts (R-VAR-38..41): one line per month that
// carries an amount, the gap between the forecast and the actual, and the
// months flagged because that gap is over a threshold — an amount OR a
// percentage of the forecast, strictly above, on amounts in whole cents.
import { parseDecimal, RATE_DECIMALS } from '../util/decimal';
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { noTotals, type Slot, type SlotTotals } from './entries';

/** One amount of a month, as the monthly variance reads it. */
export interface MonthRecord {
  slot: Slot;
  month: MonthKey | null;
  amount: Cents;
}

export interface MonthRow extends SlotTotals {
  month: MonthKey;
  /** Forecast - Actual: positive = less was spent than forecast. */
  gap: Cents;
  /** R-VAR-39: the month can be judged. */
  eligible: boolean;
  flagged: boolean;
}

/** The thresholds: an amount in cents, a percentage of the forecast as an exact decimal (10 places); 0 = off. */
export interface AlertLimits {
  amount: Cents;
  percent: bigint;
}

const SCALE = 10n ** BigInt(RATE_DECIMALS);
const abs = (value: number): number => (value < 0 ? -value : value);

/** R-VAR-39: a month is judged when it is before the current one, or is the current one AND carries an actual. */
export function isEligible(month: MonthKey | null, current: MonthKey, hasActual: boolean): boolean {
  if (!month) return false;
  return month < current || (month === current && hasActual);
}

/** R-VAR-40: |forecast - actual| strictly over the amount, OR strictly over the percentage of |forecast| (a forecast of 0 is judged on the amount alone). */
export function isFlagged(forecast: Cents, actual: Cents, limits: AlertLimits): boolean {
  const gap = abs(forecast - actual);
  if (limits.amount > 0 && gap > limits.amount) return true;
  const base = abs(forecast);
  return limits.percent > 0n && base > 0 && BigInt(gap) * 100n * SCALE > BigInt(base) * limits.percent;
}

/** R-VAR-38: the months that carry an amount, the oldest first; what is not dated is left out. */
export function monthRows(records: readonly MonthRecord[], current: MonthKey, limits: AlertLimits): MonthRow[] {
  const months = new Map<MonthKey, SlotTotals & { hasActual: boolean }>();
  for (const record of records) {
    if (!record.month) continue;
    let sums = months.get(record.month);
    if (!sums) months.set(record.month, (sums = { ...noTotals(), hasActual: false }));
    sums[record.slot] += record.amount;
    if (record.slot === 'actual' && record.amount !== 0) sums.hasActual = true;
  }
  return [...months.keys()].sort().map((month) => {
    const sums = months.get(month)!;
    const eligible = isEligible(month, current, sums.hasActual);
    return {
      month, baseline: sums.baseline, forecast: sums.forecast, actual: sums.actual, gap: sums.forecast - sums.actual,
      eligible, flagged: eligible && isFlagged(sums.forecast, sums.actual, limits),
    };
  });
}

export const flaggedCount = (rows: readonly MonthRow[]): number => rows.filter((row) => row.flagged).length;

/** R-VAR-38: what is not dated, by slot; null when everything carries a month. */
export function undatedTotals(records: readonly MonthRecord[]): SlotTotals | null {
  let found: SlotTotals | null = null;
  for (const record of records) if (!record.month) (found ??= noTotals())[record.slot] += record.amount;
  return found;
}

/**
 * R-VAR-41: a threshold as stored: never written → the default; empty → 0
 * (off); a number of 0 or more → itself; anything else → the default.
 */
export function limitOf(stored: unknown, fallback: number): number {
  if (stored === undefined) return fallback;
  if (stored === null || (typeof stored === 'string' && stored.trim() === '')) return 0;
  const number = typeof stored === 'number' ? stored : typeof stored === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(stored) ? Number(stored) : NaN;
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

/**
 * R-VAR-41: a threshold as typed: empty → 0 (off); a number of 0 or more,
 * spaces between thousands accepted; `undefined` when it is refused (a
 * negative number, a text, "30,000" which reads two ways).
 */
export function typedLimit(typed: unknown): number | undefined {
  const text = String(typed ?? '').trim();
  if (text === '') return 0;
  const compact = text.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^\d+([.]\d+)?$/.test(compact)) return undefined;
  return Number(compact);
}

/** The limits as the rule reads them: the amount in cents, the percentage as an exact decimal. */
export function alertLimits(amountCents: number, percent: number | string): AlertLimits {
  const exact = parseDecimal(percent);
  return { amount: amountCents > 0 ? Math.round(amountCents) : 0, percent: exact !== null && exact > 0n ? exact : 0n };
}

/** R-VAR-45: which thresholds the legend names. */
export type LegendRule = 'off' | 'amount' | 'percent' | 'both';
export const legendRule = (limits: AlertLimits): LegendRule => (limits.amount > 0 ? (limits.percent > 0n ? 'both' : 'amount') : limits.percent > 0n ? 'percent' : 'off');
