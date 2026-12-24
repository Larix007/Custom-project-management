// Earned value: oracles ported from tests/Tst_EarnedValue.bas, amounts to the
// cent. Inventory: R-VAR-26..37. The activity keys of the original (PROJECT|
// PART||TYPE) are ids here: an entry names its item, never a key.
import { describe, expect, it } from 'vitest';
import { windowOf } from '../../../src/domain/budget/forecast';
import type { SpreadKind } from '../../../src/domain/budget/spread';
import type { IsoDate, MonthKey } from '../../../src/domain/util/dates';
import {
  addItem, costIndex, costVariance, defaultStatusMonth, effectiveStatusMonth, isUnfavourableIndex, itemProgress, manualWindow, measures, movedWindow,
  newProgressIndex, plannedWindow, scheduleIndex, scheduleVariance, timeShare, toCompleteIndex, typedStatusMonth, type EarnedLevel, type ItemState, type ProgressIndex,
} from '../../../src/domain/variance/earned';
import type { Slot, VarEntry } from '../../../src/domain/variance/entries';
import { compareFrac, frac, fracNumber, ONE, ZERO, type Frac } from '../../../src/domain/variance/frac';

const D = (y: number, m: number, d = 1): IsoDate => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as IsoDate;
const K = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;
const same = (value: Frac | null, n: number, d: number): boolean => value !== null && compareFrac(value, frac(n, d)!) === 0;

type Status = 'open' | 'done' | 'cancelled';
/** An activity as the index reads it: its status, its forecast date, its lead time (else the one of its type), its Completed On. */
function state(status: Status, end: IsoDate | null, lead: number | null, typeLead: number | null = null, completedOn: IsoDate | null = null, mode: SpreadKind = 'even'): ItemState {
  const days = lead ?? typeLead;
  return {
    counts: status !== 'cancelled', completed: status === 'done', window: windowOf(end, days), completedWindow: windowOf(completedOn, days), mode,
  };
}

const entry = (slot: Slot, type: string, item: string, amount: number, month: MonthKey | null): VarEntry =>
  ({ slot, dims: { type, category: 'TOOLING' }, line: '', item, onItem: item !== '', month, amount: Math.round(amount * 100), order: '' });
const base = (type: string, item: string, amount: number, month: MonthKey | null): VarEntry => entry('baseline', type, item, amount, month);
const actual = (type: string, amount: number, month: MonthKey | null, item = ''): VarEntry => entry('actual', type, item, amount, month);

/**
 * The status month Nov 2026 (end: 2026-11-30), seven activities: a1 open,
 * window 2026-11-01 to 2026-12-30 (0.5); a2 completed on 2026-10-20 (1); a3
 * open, window from 2027-01-30 (0); a4 open without a forecast date (unknown);
 * a5 cancelled (0); a6 completed on 2026-12-10, lead 39 days (0.75); a7 in
 * progress, ends 2026-11-20, the lead of its type 10 (1).
 */
function indexFixture(): ProgressIndex {
  const index = newProgressIndex(K(2026, 11), true);
  addItem(index, 'a1', state('open', D(2026, 12, 30), 59));
  addItem(index, 'a2', state('done', D(2026, 10, 1), 10, null, D(2026, 10, 20)));
  addItem(index, 'a3', state('open', D(2027, 3, 1), 30));
  addItem(index, 'a4', state('open', null, 30));
  addItem(index, 'a5', state('cancelled', D(2026, 11, 30), 30));
  addItem(index, 'a6', state('done', D(2026, 9, 1), 39, null, D(2026, 12, 10)));
  addItem(index, 'a7', state('open', D(2026, 11, 20), null, 10));
  return index;
}

function entriesFixture(): VarEntry[] {
  return [
    base('MANAGED', 'a1', 1000, K(2026, 11)), base('MANAGED', 'a1', 1000, K(2026, 12)), base('MANAGED', 'a2', 500, K(2026, 10)),
    base('MANAGED', 'a3', 800, K(2027, 2)), base('MANAGED', 'a4', 300, K(2026, 11)), base('MANAGED', 'a5', 200, K(2026, 9)),
    base('CAPITAL', 'a6', 400, K(2026, 11)), base('CAPITAL', 'a6', 400, K(2026, 12)),
    base('MANAGED', 'a7', 100, null), // not dated
    base('MANAGED', '', 50, K(2026, 11)), // an adjustment
    base('MANAGED', '', 70, K(2026, 12)),
    actual('MANAGED', 600, K(2026, 10)), actual('MANAGED', 400, K(2026, 12)), // after the status month
    actual('MANAGED', 30, null), // month unreadable: counted
    actual('CAPITAL', 700, K(2026, 11)),
    entry('forecast', 'MANAGED', 'a1', 999, null),
  ];
}

const LEVELS = ['MANAGED', 'CAPITAL'];
const earnedOf = (entries: VarEntry[], index: ProgressIndex = indexFixture()) => measures(entries, index, true, 'type', LEVELS);

describe('the status month (Tst_EarnedValue.TestStatusMonth)', () => {
  it('R-VAR-26 the default is the last full month before today, over a year end too', () => {
    expect(defaultStatusMonth(D(2026, 12, 1))).toBe('2026-11');
    expect(defaultStatusMonth(D(2027, 1, 31))).toBe('2026-12');
    expect(effectiveStatusMonth(K(2026, 10), D(2026, 12, 1))).toBe('2026-10');
    expect(effectiveStatusMonth(null, D(2026, 12, 1))).toBe('2026-11');
  });

  it('R-VAR-26 a month is typed empty, as yyyy-mm, as yyyy/m or as any date; anything else is refused', () => {
    expect(typedStatusMonth('')).toBeNull();
    expect(typedStatusMonth(' 2026-11 ')).toBe('2026-11');
    expect(typedStatusMonth('2026/3')).toBe('2026-03');
    expect(typedStatusMonth('2026-11-15')).toBe('2026-11');
    expect(typedStatusMonth('soon')).toBeUndefined();
    expect(typedStatusMonth('2026-13')).toBeUndefined();
    expect(typedStatusMonth('1899-12')).toBeUndefined();
  });
});

describe('the window and the progress of an activity (TestWindowDays, TestTimeShare, TestProgress, TestProgressIndex)', () => {
  it('R-VAR-27 the window ends on the forecast date and starts its lead time before; none without a date', () => {
    expect(windowOf(D(2026, 12, 30), 59)).toEqual({ start: D(2026, 11, 1), end: D(2026, 12, 30) });
    expect(state('open', D(2026, 11, 20), null, 10).window).toEqual({ start: D(2026, 11, 10), end: D(2026, 11, 20) });
    expect(windowOf(D(2026, 11, 20), null)).toEqual({ start: D(2026, 11, 20), end: D(2026, 11, 20) });
    expect(windowOf(null, 30)).toBeNull();
  });

  it('R-VAR-28 the share of time elapsed counts the first and the last day', () => {
    const window = { start: D(2026, 11, 1), end: D(2026, 12, 30) };
    expect(same(timeShare(window, D(2026, 11, 30)), 1, 2)).toBe(true);
    expect(timeShare(window, D(2026, 10, 31))).toEqual(ZERO);
    expect(timeShare(window, D(2026, 12, 30))).toEqual(ONE);
    expect(timeShare(window, D(2027, 1, 31))).toEqual(ONE);
    const oneDay = { start: D(2026, 11, 5), end: D(2026, 11, 5) };
    expect(timeShare(oneDay, D(2026, 11, 5))).toEqual(ONE);
    expect(timeShare(oneDay, D(2026, 11, 4))).toEqual(ZERO);
  });

  it('R-VAR-29 progress: estimated from time, 1 when completed, 0 when cancelled, unknown without a date', () => {
    const asOf = D(2026, 11, 30);
    expect(same(itemProgress(state('open', D(2026, 12, 30), 59), asOf), 1, 2)).toBe(true);
    expect(itemProgress(state('open', D(2027, 3, 1), 30), asOf)).toEqual(ZERO);
    // Past its end: 1 whatever its status (open, blocked).
    expect(itemProgress(state('open', D(2026, 11, 2), 30), asOf)).toEqual(ONE);
    expect(itemProgress(state('open', null, 30), asOf)).toBeNull();
    expect(itemProgress(state('cancelled', D(2026, 10, 1), 30), asOf)).toEqual(ZERO);
    expect(itemProgress(state('cancelled', null, null), asOf)).toEqual(ZERO);
    // Completed on the last day: 1; completed without a date: 1.
    expect(itemProgress(state('done', D(2027, 5, 1), 30, null, D(2026, 11, 30)), asOf)).toEqual(ONE);
    expect(itemProgress(state('done', null, null), asOf)).toEqual(ONE);
    // Completed after: prorated up to its Completed On; started after: 0.
    expect(same(itemProgress(state('done', D(2026, 9, 1), 39, null, D(2026, 12, 10)), asOf), 3, 4)).toBe(true);
    expect(itemProgress(state('done', null, 5, null, D(2026, 12, 20)), asOf)).toEqual(ZERO);
  });

  it('R-VAR-29, R-VAR-30 the index keeps the progress of every activity and counts those without one', () => {
    const index = indexFixture();
    expect(index.statusMonth).toBe('2026-11');
    expect(index.asOf).toBe(D(2026, 11, 30));
    expect(index.unknownCount).toBe(1);
    expect(same(index.items.get('a1')!.progress, 1, 2)).toBe(true);
    expect(index.items.get('a4')!.progress).toBeNull();
    expect(same(index.items.get('a6')!.progress, 3, 4)).toBe(true);
    expect(index.items.get('a2')!.progress).toEqual(ONE);
    expect(index.items.has('gone')).toBe(false);
  });

  it('C-VAR-35 a progress entered on the item replaces the estimate (a pack option, off for the Tracker)', () => {
    const asOf = D(2026, 11, 30);
    expect(same(itemProgress({ ...state('open', D(2027, 3, 1), 30), entered: frac(40, 100) }, asOf), 2, 5)).toBe(true);
    expect(itemProgress({ ...state('cancelled', D(2027, 3, 1), 30), entered: frac(40, 100) }, asOf)).toEqual(ZERO);
    expect(same(itemProgress({ ...state('open', null, 30), entered: frac(1, 4) }, asOf), 1, 4)).toBe(true);
  });
});

describe('the planned window (TestPlannedWindow)', () => {
  it('R-VAR-33 months that never moved give the window of today, to the day', () => {
    expect(movedWindow(K(2026, 11), K(2027, 3), K(2026, 11), K(2027, 3), { start: D(2026, 11, 15), end: D(2027, 3, 14) })).toEqual({ start: D(2026, 11, 15), end: D(2027, 3, 14) });
  });

  it('R-VAR-33 a window moved since the baseline is moved back by as many months; a 31 falls on the last day of a shorter month', () => {
    expect(movedWindow(K(2026, 9), K(2027, 1), K(2026, 11), K(2027, 3), { start: D(2026, 11, 1), end: D(2027, 3, 31) })).toEqual({ start: D(2026, 9, 1), end: D(2027, 1, 31) });
    // Start mode: one month, the first; the end follows the same shift.
    expect(movedWindow(K(2026, 10), K(2026, 10), K(2026, 11), K(2026, 11), { start: D(2026, 11, 1), end: D(2027, 3, 31) })).toEqual({ start: D(2026, 10, 1), end: D(2027, 2, 28) });
  });

  it('R-VAR-33 without a window of today, or when the result is inverted: the baseline months, whole', () => {
    expect(movedWindow(K(2026, 9), K(2026, 10), null, null, null)).toEqual({ start: D(2026, 9, 1), end: D(2026, 10, 31) });
    expect(movedWindow(K(2026, 12), K(2026, 12), K(2026, 11), K(2026, 12), { start: D(2026, 11, 25), end: D(2026, 12, 5) })).toEqual({ start: D(2026, 12, 1), end: D(2026, 12, 31) });
  });

  it('R-VAR-33 by the spread mode: End reads the last month of today; Manual keeps the baseline months, the days of today only within them', () => {
    const today = { start: D(2026, 11, 1), end: D(2027, 3, 31) };
    expect(plannedWindow('end', K(2027, 3), K(2027, 3), today)).toEqual(today);
    expect(plannedWindow('manual', K(2026, 11), K(2027, 3), { start: D(2027, 1, 1), end: D(2027, 5, 31) })).toEqual({ start: D(2026, 11, 1), end: D(2027, 3, 31) });
    expect(manualWindow(K(2026, 11), K(2027, 3), { start: D(2026, 11, 15), end: D(2027, 3, 14) })).toEqual({ start: D(2026, 11, 15), end: D(2027, 3, 14) });
    // One side out: both months whole (the two conditions are required).
    expect(manualWindow(K(2026, 11), K(2027, 3), { start: D(2026, 11, 15), end: D(2027, 4, 14) })).toEqual({ start: D(2026, 11, 1), end: D(2027, 3, 31) });
  });

  it('R-VAR-33 the index keeps the window of today; none for a cancelled activity nor without a date', () => {
    const index = indexFixture();
    expect(index.items.get('a1')!.window).toEqual({ start: D(2026, 11, 1), end: D(2026, 12, 30) });
    expect(index.items.get('a7')!.window?.start).toBe(D(2026, 11, 10));
    expect(index.items.get('a5')!.window).toBeNull();
    expect(index.items.get('a4')!.window).toBeNull();
  });
});

/**
 * One activity x1 of 1,000 at the status month Nov 2026, in the spread mode
 * given, its baseline in the months given. Its window of today by default
 * Nov 1, 2026 to Mar 31, 2027 (151 days, lead time 150): EV = 1000 x 30/151.
 */
function oneActivity(months: MonthKey[], mode: SpreadKind, end: IsoDate = D(2027, 3, 31), lead = 150, forecastMonths: MonthKey[] = []): EarnedLevel {
  // The 1,000 in whole cents: the remainder on the first month (the original test shares a floating amount).
  const share = Math.floor(100000 / months.length);
  const entries = [...months.map((month, at) => base('MANAGED', 'x1', (share + (at === 0 ? 100000 - share * months.length : 0)) / 100, month)), ...forecastMonths.map((month) => entry('forecast', 'MANAGED', 'x1', 100, month))];
  const index = newProgressIndex(K(2026, 11), true);
  addItem(index, 'x1', state('open', end, lead, null, null, mode));
  return measures(entries, index, true, 'type', LEVELS).levels[0]!;
}

describe('the planned value (TestPlannedValue)', () => {
  const even = [K(2026, 11), K(2026, 12), K(2027, 1), K(2027, 2), K(2027, 3)];

  it('R-VAR-32, R-VAR-33 on time, PV = EV whatever the spread mode: SV 0, SPI 1', () => {
    const start = oneActivity([K(2026, 11)], 'start');
    expect(start.ev).toBe(19868);
    expect(start.pv).toBe(19868);
    expect(scheduleVariance(start)).toBe(0);
    expect(scheduleIndex(start)).toEqual(ONE);
    const end = oneActivity([K(2027, 3)], 'end');
    expect(end.pv).toBe(19868);
    expect(scheduleVariance(end)).toBe(0);
    // Even, on time; the forecast entries, in other months, change nothing.
    const spread = oneActivity(even, 'even', D(2027, 3, 31), 150, [K(2026, 12), K(2027, 4)]);
    expect(scheduleVariance(spread)).toBe(0);
    expect(scheduleIndex(spread)).toEqual(ONE);
  });

  it('R-VAR-33 a baseline of earlier months shows the delay: PV 1000 x 91/153 = 594.77, SV -396.09', () => {
    const moved = oneActivity([K(2026, 9), K(2026, 10), K(2026, 11), K(2026, 12), K(2027, 1)], 'even');
    expect(moved.pv).toBe(59477);
    expect(scheduleVariance(moved)).toBe(-39609);
    expect(isUnfavourableIndex(scheduleIndex(moved), false)).toBe(true);
    // Start moved one month later (baseline Oct): planned Oct 1 to Feb 28 (151 days), 61 elapsed.
    expect(oneActivity([K(2026, 10)], 'start').pv).toBe(40397);
  });

  it('R-VAR-33 Manual: the months typed are the plan; the dates count only within them', () => {
    expect(scheduleVariance(oneActivity(even, 'manual'))).toBe(0);
    // The date moved two months later, the months typed unchanged: planned Nov 1 to Mar 31, nothing earned.
    const late = oneActivity(even, 'manual', D(2027, 5, 31), 150, even);
    expect(late.ev).toBe(0);
    expect(late.pv).toBe(19868);
    expect(scheduleVariance(late)).toBe(-19868);
    // A month of spending moved, the dates kept: SV 0.
    expect(scheduleVariance(oneActivity(even, 'manual', D(2027, 3, 31), 150, [K(2026, 12), K(2027, 4)]))).toBe(0);
    // A window mid-month (Nov 15 to Mar 14, 120 days): its days are kept, 16 elapsed.
    const mid = oneActivity(even, 'manual', D(2027, 3, 14), 119);
    expect(mid.pv).toBe(13333);
    expect(scheduleVariance(mid)).toBe(0);
    // The limit: months typed inside the dates: nothing planned at Nov 30.
    const inside = oneActivity([K(2026, 12), K(2027, 1), K(2027, 2)], 'manual');
    expect(inside.pv).toBe(0);
    expect(scheduleVariance(inside)).toBe(19868);
  });
});

describe('the measures by level (TestMeasures, TestIndices, TestUnknownActuals)', () => {
  it('R-VAR-31, R-VAR-32, R-VAR-34 Project BAC 4820, PV 2450, EV 2250, AC to date 1330; MANAGED 4020 / 1750 / 1650 / 630; CAPITAL PV 700, EV 600, AC 700', () => {
    const earned = earnedOf(entriesFixture());
    expect(earned.chosen).toBe(true);
    expect(earned.levels.map((level) => level.key)).toEqual(['', 'MANAGED', 'CAPITAL']);
    expect(earned.unknownCount).toBe(1);
    expect(earned.unknownBac).toBe(30000);
    expect(earned.unlinkedBac).toBe(12000);
    expect(earned.undatedBac).toBe(10000);
    expect(earned.levels[0]).toEqual({ key: '', bac: 482000, pv: 245000, ev: 225000, ac: 133000, acCounted: 133000 });
    expect(earned.levels[1]).toMatchObject({ bac: 402000, pv: 175000, ev: 165000, ac: 63000 });
    expect(earned.levels[2]).toMatchObject({ bac: 80000, pv: 70000, ev: 60000, ac: 70000 });
    expect(earned.unknownAc).toBe(0);
  });

  it('R-VAR-31 a part that is not dated counts in the EV to the cent (66.66 x 0.5 = 33.33) and in no PV', () => {
    const earned = earnedOf([base('MANAGED', 'a1', 66.66, null)]);
    expect(earned.levels[0]!.ev).toBe(3333);
    expect(earned.levels[0]!.pv).toBe(0);
    // No actual, no PV: CPI and SPI are empty; TCPI reads with no AC.
    expect(costIndex(earned.levels[0]!)).toBeNull();
    expect(scheduleIndex(earned.levels[0]!)).toBeNull();
    expect(same(toCompleteIndex(earned.levels[0]!), 1, 2)).toBe(true);
  });

  it('R-VAR-31, R-VAR-32 with no activity recorded every baseline is earned as planned: PV = EV = the months up to the status month', () => {
    const earned = earnedOf(entriesFixture(), newProgressIndex(K(2026, 11), false));
    expect(earned.levels[0]!.pv).toBe(245000);
    expect(earned.levels[0]!.ev).toBe(245000);
    expect(earned.unlinkedBac).toBe(482000);
    expect(earned.unknownCount).toBe(0);
    expect(earned.chosen).toBe(false);
  });

  it('R-VAR-35 CV 920, SV -200, CPI 2250/1330, SPI 2250/2450, TCPI 2570/3490; CAPITAL: CV -100, CPI below 1, TCPI 2', () => {
    const earned = earnedOf(entriesFixture());
    const project = earned.levels[0]!;
    expect(costVariance(project)).toBe(92000);
    expect(scheduleVariance(project)).toBe(-20000);
    expect(same(costIndex(project), 2250, 1330)).toBe(true);
    expect(same(scheduleIndex(project), 2250, 2450)).toBe(true);
    expect(same(toCompleteIndex(project), 2570, 3490)).toBe(true);
    expect(fracNumber(costIndex(project)!)).toBeCloseTo(2250 / 1330, 12);
    const capital = earned.levels[2]!;
    expect(costVariance(capital)).toBe(-10000);
    expect(isUnfavourableIndex(costIndex(capital), false)).toBe(true);
    expect(same(toCompleteIndex(capital), 2, 1)).toBe(true);
    expect(isUnfavourableIndex(toCompleteIndex(capital), true)).toBe(true);
  });

  it('R-VAR-35 an index is empty when its denominator is zero or negative; 1 is neither below nor above 1', () => {
    expect(isUnfavourableIndex(ONE, false)).toBe(false);
    expect(isUnfavourableIndex(frac(9, 10), true)).toBe(false);
    expect(isUnfavourableIndex(null, false)).toBe(false);
    expect(frac(5, 0)).toBeNull();
    expect(frac(5, -2)).toBeNull();
    expect(same(frac(3, 2), 3, 2)).toBe(true);
  });

  it('R-VAR-34 the actuals of an activity without a date leave the AC counted as its baseline leaves the EV: CV 0, CPI 1, TCPI 1', () => {
    const earned = earnedOf([
      base('MANAGED', 'a2', 500, K(2026, 10)), base('MANAGED', 'a4', 300, K(2026, 11)),
      actual('MANAGED', 500, K(2026, 10), 'a2'), actual('MANAGED', 300, K(2026, 11), 'a4'), actual('MANAGED', 40, K(2026, 12), 'a4'),
    ]);
    const project = earned.levels[0]!;
    expect(project.ev).toBe(50000);
    expect(project.ac).toBe(80000);
    expect(project.acCounted).toBe(50000);
    expect(earned.unknownAc).toBe(30000);
    expect(costVariance(project)).toBe(0);
    expect(costIndex(project)).toEqual(ONE);
    expect(toCompleteIndex(project)).toEqual(ONE);
  });
});
