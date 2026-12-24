// How an amount is shared between the months of a window (Tracker Dom_Spread):
// all on the first month, all on the last, or over every month in proportion
// to the days the first and the last cover. Amounts are whole cents; the
// parts always add up to the total (R-BUD-31..34).
import { monthEnd, monthKey, monthKeyStart, monthKeysBetween, partsOf, type IsoDate, type MonthKey } from '../util/dates';
import { balanceParts, splitByWeights, splitCents, type Cents } from '../util/money';

/** The four ways of spreading; a pack names its list values and ties them to these by roles. */
export type SpreadKind = 'start' | 'end' | 'even' | 'manual';

export interface SpreadWindow {
  /** The first and the last day the amount covers. */
  start: IsoDate;
  end: IsoDate;
}

/** The months of a window, first to last; none when the window is upside down. */
export function windowMonths(span: SpreadWindow): MonthKey[] {
  return monthKeysBetween(monthKey(span.start), monthKey(span.end));
}

/** R-BUD-31, R-BUD-32: the months a mode puts money on: the first, the last, or all of them. */
export function modeMonths(first: MonthKey, last: MonthKey, kind: SpreadKind): MonthKey[] {
  if (first > last) return [];
  if (kind === 'start') return [first];
  if (kind === 'end') return [last];
  return monthKeysBetween(first, last);
}

/** R-BUD-33: `count` even shares truncated to the cent, the remainder on the last. */
export const shares = (total: Cents, count: number): Cents[] => splitCents(total, count);

const daysIn = (month: MonthKey): number => partsOf(monthEnd(monthKeyStart(month))).d;

/**
 * R-BUD-32 (V-265): the total over the months from `start` to `end`, each
 * weighing the share of its days the window covers: the first month from the
 * start day to its end (`countsRemainingDays`; read literally, the day number),
 * the last up to the end day, the months between a whole month. One month
 * takes it all. Weights on a common denominator, each part truncated to the
 * cent, the cents left on the last month.
 */
export function weightedShares(total: Cents, start: IsoDate, end: IsoDate, countsRemainingDays = true): Cents[] {
  const months = monthKeysBetween(monthKey(start), monthKey(end));
  if (months.length === 0) return [];
  if (months.length === 1) return [total];
  const firstDays = daysIn(months[0]!);
  const lastDays = daysIn(months[months.length - 1]!);
  const startDay = partsOf(start).d;
  const firstCovered = countsRemainingDays ? firstDays - startDay + 1 : startDay;
  const lastCovered = partsOf(end).d;
  const weights = months.map((_, i) => (i === 0 ? firstCovered * lastDays : i === months.length - 1 ? lastCovered * firstDays : firstDays * lastDays));
  return splitByWeights(total, weights);
}

/** R-BUD-34: parts brought back to a total, none below zero (the cents of a conversion). */
export const balancedParts = balanceParts;

/** The amounts of a year of months, summed (the yearly columns). */
export function yearShares(amounts: ReadonlyMap<MonthKey, Cents>): Map<number, Cents> {
  const years = new Map<number, Cents>();
  for (const [month, amount] of amounts) {
    const year = Number(month.slice(0, 4));
    years.set(year, (years.get(year) ?? 0) + amount);
  }
  return years;
}
