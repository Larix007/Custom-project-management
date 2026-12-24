// Earned value at the status month (R-VAR-26..35), as the Tracker computes
// it: the progress of a work item is ESTIMATED from the time elapsed in its
// window (or entered, when the pack names a field for it); the planned value
// reads a planned window rebuilt from the months of the baseline and the way
// the item spreads its cost. The perimeters differ from one measure to the
// other on purpose: they are reproduced as they are (see each rule).
import type { SpreadKind, SpreadWindow } from '../budget/spread';
import { addDays, addMonths, diffDays, monthEnd, monthKey, monthKeyStart, monthsBetween, monthStart, parseDate, type IsoDate, type MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import type { VarEntry } from './entries';
import { addFrac, compareFrac, frac, ONE, roundFrac, scale, ZERO, type Frac } from './frac';

/** R-VAR-26: the last full month before today. */
export const defaultStatusMonth = (today: IsoDate): MonthKey => monthKey(addDays(monthStart(today), -1));
export const effectiveStatusMonth = (chosen: MonthKey | null, today: IsoDate): MonthKey => chosen ?? defaultStatusMonth(today);

/**
 * R-VAR-26: a status month as typed: empty (the default), "yyyy-mm" or
 * "yyyy/m" (a year of 4 digits from 1900), or any date (its month).
 * `undefined` when it does not read.
 */
export function typedStatusMonth(typed: unknown): MonthKey | null | undefined {
  const text = String(typed ?? '').trim();
  if (text === '') return null;
  const found = /^(\d{4})[-/](\d{1,2})$/.exec(text);
  if (found) {
    const year = Number(found[1]);
    const month = Number(found[2]);
    return year >= 1900 && month >= 1 && month <= 12 ? (`${found[1]}-${String(month).padStart(2, '0')}` as MonthKey) : undefined;
  }
  const date = parseDate(text);
  return date ? monthKey(date) : undefined;
}

/** R-VAR-28: the share of a window elapsed at the end of a day, first and last days counted. */
export function timeShare(span: SpreadWindow, asOf: IsoDate): Frac {
  if (asOf >= span.end) return ONE;
  const elapsed = diffDays(span.start, asOf) + 1;
  const total = diffDays(span.start, span.end) + 1;
  if (elapsed <= 0 || total <= 0) return ZERO;
  return frac(elapsed, total) ?? ZERO;
}

/** What the earned value reads of a living work item. */
export interface ItemState {
  /** False for a cancelled item: it has no forecast (R-VAR-29 a). */
  counts: boolean;
  completed: boolean;
  /** Today's window [end - lead time; end]; null without an end date (R-VAR-27). */
  window: SpreadWindow | null;
  /** The window that ends on the day the item was completed; null when that day does not read. */
  completedWindow: SpreadWindow | null;
  mode: SpreadKind;
  /** A progress entered on the item (0 to 1), when the pack names a field for it: it replaces the estimate. */
  entered?: Frac | null;
}

/** R-VAR-29: the progress of an item at the end of the status month; null when it is unknown (no date). */
export function itemProgress(item: ItemState, asOf: IsoDate): Frac | null {
  if (!item.counts) return ZERO;
  if (item.entered) return item.entered;
  if (item.completed) {
    if (!item.completedWindow || item.completedWindow.end <= asOf) return ONE;
    return timeShare(item.completedWindow, asOf);
  }
  return item.window ? timeShare(item.window, asOf) : null;
}

export interface ProgressIndex {
  statusMonth: MonthKey;
  /** The month was chosen; false: it is the default. */
  chosen: boolean;
  /** The last day of the status month. */
  asOf: IsoDate;
  /** The living work items of the project, by id (R-VAR-30). */
  items: Map<string, { progress: Frac | null; window: SpreadWindow | null; mode: SpreadKind }>;
  /** R-VAR-37: the items whose progress is unknown. */
  unknownCount: number;
}

export function newProgressIndex(statusMonth: MonthKey, chosen: boolean): ProgressIndex {
  return { statusMonth, chosen, asOf: monthEnd(monthKeyStart(statusMonth)), items: new Map(), unknownCount: 0 };
}

/** R-VAR-29, R-VAR-33: an item enters the index with its progress and, when it counts, the window it has today. */
export function addItem(index: ProgressIndex, id: string, item: ItemState): void {
  const progress = itemProgress(item, index.asOf);
  if (progress === null) index.unknownCount += 1;
  index.items.set(id, { progress, window: item.counts ? item.window : null, mode: item.mode });
}

const firstOfMonth = (month: MonthKey): IsoDate => monthKeyStart(month);
const lastOfMonth = (month: MonthKey): IsoDate => monthEnd(monthKeyStart(month));
const whole = (first: MonthKey, last: MonthKey): SpreadWindow => ({ start: firstOfMonth(first), end: lastOfMonth(last) });

/**
 * R-VAR-33 (Start, End, Even): today's window moved by the months its
 * baseline moved; the baseline months whole when the result is inverted or
 * the item has no window today.
 */
export function movedWindow(baseFirst: MonthKey, baseLast: MonthKey, spreadFirst: MonthKey | null, spreadLast: MonthKey | null, today: SpreadWindow | null): SpreadWindow {
  if (today && spreadFirst && spreadLast) {
    const start = addMonths(today.start, monthsBetween(firstOfMonth(spreadFirst), firstOfMonth(baseFirst)));
    const end = addMonths(today.end, monthsBetween(firstOfMonth(spreadLast), firstOfMonth(baseLast)));
    if (end >= start) return { start, end };
  }
  return whole(baseFirst, baseLast);
}

/** R-VAR-33 (Manual): the baseline months whole; the exact days of today's window when it starts in the first AND ends in the last. */
export function manualWindow(baseFirst: MonthKey, baseLast: MonthKey, today: SpreadWindow | null): SpreadWindow {
  if (today && monthKey(today.start) === baseFirst && monthKey(today.end) === baseLast && today.end >= today.start) return { ...today };
  return whole(baseFirst, baseLast);
}

/** R-VAR-33: the planned window of an item whose baseline holds these months. */
export function plannedWindow(mode: SpreadKind, baseFirst: MonthKey, baseLast: MonthKey, today: SpreadWindow | null): SpreadWindow {
  if (mode === 'manual') return manualWindow(baseFirst, baseLast, today);
  let first = today ? monthKey(today.start) : null;
  let last = today ? monthKey(today.end) : null;
  if (mode === 'start') last = first;
  else if (mode === 'end') first = last;
  return movedWindow(baseFirst, baseLast, first, last, today);
}

export interface EarnedLevel {
  /** '' for the project. */
  key: string;
  bac: Cents;
  pv: Cents;
  ev: Cents;
  /** R-VAR-34: the actuals up to the status month, those without a month included. */
  ac: Cents;
  /** R-VAR-34: AC to date less the actuals of the items whose progress is unknown. */
  acCounted: Cents;
}

export interface EarnedValue {
  statusMonth: MonthKey;
  chosen: boolean;
  hasBaseline: boolean;
  levels: EarnedLevel[];
  unknownCount: number;
  /** The baseline and the actuals to date of the items whose progress is unknown. */
  unknownBac: Cents;
  unknownAc: Cents;
  /** The baseline tied to no item (earned as planned). */
  unlinkedBac: Cents;
  /** The baseline of items that have no month in their baseline (no planned window). */
  undatedBac: Cents;
}

interface Sums { bac: Cents; pv: Frac; ev: Frac; ac: Cents; acCounted: Cents }
const noSums = (): Sums => ({ bac: 0, pv: ZERO, ev: ZERO, ac: 0, acCounted: 0 });

/**
 * R-VAR-31, R-VAR-32, R-VAR-34: the measures by level: the project, then each
 * level value that carries an entry. PV and EV are added exactly and rounded
 * to the cent once per level.
 */
export function measures(entries: readonly VarEntry[], index: ProgressIndex, hasBaseline: boolean, dimension: string | undefined, values: readonly string[]): EarnedValue {
  const { statusMonth, asOf } = index;
  const sums = new Map<string, Sums>([['', noSums()]]);
  const levelKey = (entry: VarEntry): string => (dimension ? (entry.dims[dimension] ?? '').trim().toUpperCase() : '');
  const targets = (entry: VarEntry): Sums[] => {
    const key = levelKey(entry);
    if (key === '') return [sums.get('')!];
    let own = sums.get(key);
    if (!own) sums.set(key, (own = noSums()));
    return [sums.get('')!, own];
  };
  // R-VAR-33: the first and the last dated month of the baseline of each item.
  const spans = new Map<string, { first: MonthKey; last: MonthKey }>();
  for (const entry of entries) {
    if (entry.slot !== 'baseline' || !entry.month || !index.items.has(entry.item)) continue;
    const span = spans.get(entry.item);
    if (!span) spans.set(entry.item, { first: entry.month, last: entry.month });
    else { if (entry.month < span.first) span.first = entry.month; if (entry.month > span.last) span.last = entry.month; }
  }
  const shares = new Map<string, Frac | null>();
  const plannedShare = (item: string): Frac | null => {
    if (!shares.has(item)) {
      const span = spans.get(item);
      const state = index.items.get(item)!;
      shares.set(item, span ? timeShare(plannedWindow(state.mode, span.first, span.last, state.window), asOf) : null);
    }
    return shares.get(item) ?? null;
  };
  const result: EarnedValue = {
    statusMonth, chosen: index.chosen, hasBaseline, levels: [], unknownCount: index.unknownCount, unknownBac: 0, unknownAc: 0, unlinkedBac: 0, undatedBac: 0,
  };
  for (const entry of entries) {
    const into = targets(entry);
    const state = entry.item !== '' ? index.items.get(entry.item) : undefined;
    if (entry.slot === 'baseline') {
      for (const sum of into) sum.bac += entry.amount;
      if (!state) {
        // R-VAR-31, R-VAR-32: tied to no item: earned as planned, when its month is dated and not after the status month.
        result.unlinkedBac += entry.amount;
        if (entry.month && entry.month <= statusMonth) for (const sum of into) { sum.pv = addFrac(sum.pv, scale(entry.amount, ONE)); sum.ev = addFrac(sum.ev, scale(entry.amount, ONE)); }
      } else if (state.progress === null) result.unknownBac += entry.amount;
      else {
        const share = plannedShare(entry.item);
        if (share === null) result.undatedBac += entry.amount;
        else for (const sum of into) sum.pv = addFrac(sum.pv, scale(entry.amount, share));
        for (const sum of into) sum.ev = addFrac(sum.ev, scale(entry.amount, state.progress));
      }
    } else if (entry.slot === 'actual' && (!entry.month || entry.month <= statusMonth)) {
      for (const sum of into) sum.ac += entry.amount;
      if (state && state.progress === null) result.unknownAc += entry.amount;
      else for (const sum of into) sum.acCounted += entry.amount;
    }
  }
  const level = (key: string, sum: Sums): EarnedLevel => ({ key, bac: sum.bac, pv: roundFrac(sum.pv), ev: roundFrac(sum.ev), ac: sum.ac, acCounted: sum.acCounted });
  result.levels.push(level('', sums.get('')!));
  for (const value of values) {
    const sum = sums.get(value.trim().toUpperCase());
    if (sum) result.levels.push(level(value, sum));
  }
  return result;
}

/** R-VAR-35: CV = EV - AC counted; SV = EV - PV. */
export const costVariance = (level: EarnedLevel): Cents => level.ev - level.acCounted;
export const scheduleVariance = (level: EarnedLevel): Cents => level.ev - level.pv;
/** R-VAR-35: an index is EMPTY when its denominator is zero or negative. */
export const costIndex = (level: EarnedLevel): Frac | null => frac(level.ev, level.acCounted);
export const scheduleIndex = (level: EarnedLevel): Frac | null => frac(level.ev, level.pv);
export const toCompleteIndex = (level: EarnedLevel): Frac | null => frac(level.bac - level.ev, level.bac - level.acCounted);

/** R-VAR-35: CPI and SPI below 1, TCPI above 1 are unfavourable; an empty index is not. */
export function isUnfavourableIndex(value: Frac | null, toComplete: boolean): boolean {
  if (!value) return false;
  const side = compareFrac(value, ONE);
  return toComplete ? side > 0 : side < 0;
}
