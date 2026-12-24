// What a work item costs the budget: oracles ported from tests/Tst_Forecast.bas
// (amounts to the cent). Inventory: R-BUD-27..37, R-DAT-58..64, R-DAT-67.
import { describe, expect, it } from 'vitest';
import {
  choiceToWrite, convertedAmounts, costGap, costToWrite, countedAmount, followsEstimate, hasBudgetAmount, holdsAmount, initialCost,
  isRefusedCost, itemAmounts, manualLineAmount, monthsTotal, readAmount, spreadAmounts, windowOf, type ManualLine, type SpreadResult,
} from '../../../src/domain/budget/forecast';
import { modeMonths, shares, weightedShares, type SpreadKind } from '../../../src/domain/budget/spread';
import { conversionFactor, parseRate } from '../../../src/domain/util/decimal';
import type { IsoDate, MonthKey } from '../../../src/domain/util/dates';

const D = (y: number, m: number, d = 1): IsoDate => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as IsoDate;
const K = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;
const line = (month: MonthKey, value: unknown, percent = false): ManualLine => ({ month, value, percent });
const cents = (result: SpreadResult): string => result.months.map((item) => item.amount).join('|');
const factor = (rate: string) => conversionFactor('AAA', parseRate(rate), 'BBB', parseRate('1'))!;
/** The window of whole months (the VBA tests that give month starts only). */
const months = (first: IsoDate, last: IsoDate) => ({ start: first, end: last });

describe('the amount retained (Tst_Forecast.TestRounding, TestRetainedAmount, TestInitialCost, TestFollowsEstimate, TestCostTexts)', () => {
  it('R-BUD-27, C-BUD-29 an amount reads to the cent, half away from zero, never a banker’s round', () => {
    expect(readAmount(2.345)).toBe(235);
    expect(readAmount(0.125)).toBe(13);
    expect(readAmount(1234.564951)).toBe(123456);
    expect(readAmount(-0.125)).toBe(-13);
    expect(readAmount(1.004)).toBe(100);
    expect(readAmount(1234.5678)).toBe(123457);
    expect(readAmount(1000.005)).toBe(100001);
    expect(readAmount('250')).toBe(25000);
    expect(readAmount('abc')).toBeNull();
    expect(readAmount('  ')).toBeNull();
    expect(readAmount(null)).toBeNull();
  });

  it('R-BUD-27, R-DAT-59 the cost alone is retained; a negative one counts 0; a negative typed is refused unless it is the stored one', () => {
    expect(countedAmount(50000)).toBe(50000);
    expect(countedAmount(0)).toBe(0);
    expect(countedAmount(null)).toBeNull();
    expect(countedAmount(-120000)).toBeNull();
    expect(isRefusedCost(-500, null)).toBe(true);
    expect(isRefusedCost(-500, -500)).toBe(false);
    expect(isRefusedCost(-500, -501)).toBe(true);
    expect(isRefusedCost(0, -500)).toBe(false);
  });

  it('R-BUD-27 the cost starts from the estimate and follows it until changed by hand', () => {
    expect(initialCost(readAmount(1000.005))).toBe(100001);
    expect(initialCost(readAmount(-50))).toBe(0);
    expect(initialCost(readAmount(-0.004))).toBe(0);
    expect(initialCost(null)).toBe(0);
    expect(costToWrite(null)).toBe(0);
    expect(costToWrite(1250)).toBe(1250);
    expect(holdsAmount(0)).toBe(false);
    expect(holdsAmount(readAmount(0.004))).toBe(false);
    expect(holdsAmount(null)).toBe(false);
    expect(holdsAmount(readAmount(0.005))).toBe(true);
    expect(holdsAmount(readAmount('-3'))).toBe(true);
    expect(followsEstimate(null, 100000)).toBe(true);
    expect(followsEstimate(100000, 100000)).toBe(true);
    expect(followsEstimate(100000, readAmount(1000.004))).toBe(true);
    expect(followsEstimate(120000, 100000)).toBe(false);
    expect(followsEstimate(100001, 100000)).toBe(false);
    expect(followsEstimate(0, null)).toBe(true);
    expect(followsEstimate(0, -50000)).toBe(true);
    expect(followsEstimate(500, null)).toBe(false);
    expect(followsEstimate(0, 100000)).toBe(false);
  });

  it('R-BUD-27 the gap to the estimate: the counted cost minus the estimate, none without an estimate', () => {
    expect(costGap(120000, 100000)).toBe(20000);
    expect(costGap(90000, readAmount(1000.004))).toBe(-10000);
    expect(costGap(null, 100000)).toBe(-100000);
    expect(costGap(-5000, 100000)).toBe(-100000);
    expect(costGap(0, -50000)).toBe(50000);
    expect(costGap(90000, null)).toBeNull();
  });

  it('R-BUD-29 a choice with a default is written only when it differs (TestChoiceToWrite)', () => {
    expect(choiceToWrite('', 'MANAGED', 'MANAGED')).toBeUndefined();
    expect(choiceToWrite(null, 'CAPITAL', 'MANAGED')).toBe('CAPITAL');
    expect(choiceToWrite('CAPITAL', 'MANAGED', 'MANAGED')).toBe('MANAGED');
    expect(choiceToWrite('TOOLING', 'TOOLING', 'OTHER')).toBeUndefined();
    expect(choiceToWrite('tooling', 'TOOLING', 'OTHER')).toBe('TOOLING');
    expect(choiceToWrite('TOOLING', '', 'OTHER')).toBeUndefined();
  });
});

describe('the window (Tst_Forecast.TestWindow)', () => {
  it('R-BUD-30, R-DAT-62 the window ends on the date and starts the lead time before', () => {
    expect(windowOf(D(2027, 3, 15), 45)).toEqual({ start: D(2027, 1, 29), end: D(2027, 3, 15) });
    expect(windowOf(D(2027, 3, 5), 10)!.start.slice(0, 7)).toBe('2027-02');
    expect(windowOf('2027-03-20', null)).toEqual({ start: D(2027, 3, 20), end: D(2027, 3, 20) });
    expect(windowOf(D(2027, 3, 20), 0)!.start).toBe(D(2027, 3, 20));
    expect(windowOf(null, 30)).toBeNull();
    expect(windowOf('not a date', 30)).toBeNull();
    expect(windowOf(D(2027, 3, 15), 50000)!.start).toBe('1900-01-01');
    expect(windowOf(D(2027, 3, 15), -4)!.start).toBe(D(2027, 3, 15));
  });
});

describe('START / END / EVEN (Tst_Forecast.TestDatedSpreads, TestSpreadWithoutTable, TestWeightedSpread)', () => {
  const whole = (target: number | null, kind: SpreadKind, first: IsoDate | null, last: IsoDate | null) =>
    spreadAmounts({ target, kind, span: first && last ? months(first, last) : null, weighted: false });

  it('R-BUD-31, R-BUD-33 even shares to the cent with the remainder on the last month; START and END one month', () => {
    let spread = whole(100000, 'even', D(2027, 1), D(2027, 3));
    expect(spread.months).toEqual([{ month: K(2027, 1), amount: 33333 }, { month: K(2027, 2), amount: 33333 }, { month: K(2027, 3), amount: 33334 }]);
    expect(spread.notDated).toBe(0);
    expect(whole(100000, 'even', D(2027, 1), D(2027, 2)).months).toHaveLength(2);
    spread = whole(100000, 'start', D(2027, 1), D(2027, 3));
    expect(spread.months).toEqual([{ month: K(2027, 1), amount: 100000 }]);
    spread = whole(100000, 'end', D(2027, 1), D(2027, 3));
    expect(spread.months).toEqual([{ month: K(2027, 3), amount: 100000 }]);
    expect(whole(readAmount(100.005), 'even', D(2027, 1), D(2027, 1)).months[0]!.amount).toBe(10001);
    spread = whole(100000, 'even', null, null);
    expect([spread.months.length, spread.notDated]).toEqual([0, 100000]);
    spread = whole(2, 'even', D(2027, 1), D(2027, 3));
    expect(spread.months).toEqual([{ month: K(2027, 3), amount: 2 }]);
    spread = whole(-90000, 'even', D(2027, 1), D(2027, 3));
    expect([spread.months.length, spread.notDated]).toEqual([0, 0]);
  });

  it('R-BUD-31 without a window nothing is dated: the target to the cent', () => {
    for (const kind of ['start', 'end', 'even'] as const) {
      const spread = whole(readAmount(123.455), kind, null, null);
      expect([spread.months.length, spread.notDated]).toEqual([0, 12346]);
    }
  });

  it('R-BUD-31..33 START / END / EVEN give the months the same shares give as manual lines, every target and window', () => {
    for (const kind of ['start', 'end', 'even'] as const) {
      for (const target of [0, 0.02, 1000, 333.335, -100.01, 123456.78]) {
        for (const last of [K(2027, 1), K(2027, 3), K(2028, 1)]) {
          const rounded = Math.max(0, readAmount(target)!);
          const keys = modeMonths(K(2027, 1), last, kind);
          const parts = shares(rounded, keys.length);
          const direct = whole(readAmount(target), kind, D(2027, 1), `${last}-01` as IsoDate);
          const viaLines = spreadAmounts({ target: readAmount(target), kind: 'manual', span: null, lines: keys.map((month, i) => line(month, parts[i])) });
          expect(direct.months).toEqual(viaLines.months);
          expect(direct.notDated).toBe(viaLines.notDated);
        }
      }
    }
  });

  it('R-BUD-32 (V-265) EVEN weighs the first and the last month by their days: 17/31, 1, 1, 8/30', () => {
    expect(weightedShares(100000, D(2027, 1, 15), D(2027, 4, 8)).join('|')).toBe('19480|35523|35523|9474');
    expect(weightedShares(10000, D(2027, 1, 15), D(2027, 4, 8)).join('|')).toBe('1948|3552|3552|948');
    expect(weightedShares(100000, D(2027, 1, 15), D(2027, 4, 8), false).join('|')).toBe('17591|36356|36356|9697');
    expect(weightedShares(10001, D(2027, 5, 10), D(2027, 5, 20)).join('|')).toBe('10001');
    expect(weightedShares(10001, D(2027, 5, 31), D(2027, 5, 31), false).join('|')).toBe('10001');
    expect(weightedShares(100000, D(2028, 2, 15), D(2028, 3, 31)).join('|')).toBe('34090|65910');
    expect(weightedShares(100000, D(2027, 2, 15), D(2027, 3, 31)).join('|')).toBe('33333|66667');
    expect(weightedShares(100000, D(2028, 1, 1), D(2028, 2, 29)).join('|')).toBe('50000|50000');
    expect(weightedShares(100000, D(2028, 1, 1), D(2028, 2, 28)).join('|')).toBe('50877|49123');
    expect(weightedShares(0, D(2027, 1, 15), D(2027, 4, 8)).join('|')).toBe('0|0|0|0');
    expect(weightedShares(100000, D(2027, 4, 8), D(2027, 1, 15))).toEqual([]);
  });
});

describe('MANUAL (Tst_Forecast.TestManualSpread)', () => {
  const manual = (target: number | null, lines: ManualLine[]) => spreadAmounts({ target, kind: 'manual', span: null, lines });

  it('R-BUD-35, R-DAT-63 lines of a month add up, a percentage is of the target, the gap is not dated', () => {
    const spread = manual(100000, [line(K(2027, 2), 30000), line(K(2027, 1), 25, true), line(K(2027, 2), 10, true)]);
    expect(spread.months).toEqual([{ month: K(2027, 1), amount: 25000 }, { month: K(2027, 2), amount: 40000 }]);
    expect(spread.notDated).toBe(35000);
  });

  it('R-BUD-35 (V-227) the months count as typed above, at and below the target; never a negative not dated', () => {
    const lines = [line(K(2028, 6), 120000)];
    expect([monthsTotal(manual(100000, lines).months), manual(100000, lines).notDated]).toEqual([120000, 0]);
    expect([monthsTotal(manual(120000, lines).months), manual(120000, lines).notDated]).toEqual([120000, 0]);
    expect([monthsTotal(manual(150000, lines).months), manual(150000, lines).notDated]).toEqual([120000, 30000]);
    expect([monthsTotal(manual(0, lines).months), manual(0, lines).notDated]).toEqual([120000, 0]);
  });

  it('R-BUD-35 (V-231) nothing negative: a negative target counts 0, a negative line counts 0', () => {
    expect(manual(-50000, []).notDated).toBe(0);
    let spread = manual(-100000, [line(K(2027, 1), 40000)]);
    expect([spread.notDated, monthsTotal(spread.months)]).toEqual([0, 40000]);
    spread = manual(100000, [line(K(2027, 1), -40000)]);
    expect([spread.months.length, spread.notDated]).toEqual([0, 100000]);
    spread = manual(0, [line(K(2027, 1), -30000)]);
    expect([spread.months.length, spread.notDated]).toEqual([0, 0]);
    spread = manual(100000, [line(K(2027, 1), 60, true), line(K(2027, 2), -20, true)]);
    expect([monthsTotal(spread.months), spread.notDated]).toEqual([60000, 40000]);
  });

  it('R-BUD-35 percentages: the gap not dated, never below 0, beyond 100 % the months as counted', () => {
    expect(manual(100000, [line(K(2027, 1), 60, true)]).notDated).toBe(40000);
    const spread = manual(100000, [line(K(2027, 1), 60, true), line(K(2027, 2), 60, true)]);
    expect([spread.notDated, monthsTotal(spread.months)]).toEqual([0, 120000]);
    const none = spreadAmounts({ target: 100000, kind: 'manual', span: months(D(2027, 1), D(2027, 3)), lines: [] });
    expect([none.months.length, none.notDated]).toEqual([0, 100000]);
    expect(manualLineAmount(line(K(2027, 5), 33.333, true), 10000)).toEqual({ month: K(2027, 5), amount: 3333 });
    expect(manualLineAmount({ month: null, value: 10, percent: false }, 10000)).toBeNull();
    expect(manualLineAmount(line(K(2027, 5), -1000), 10000)).toBeNull();
    expect(manualLineAmount(line(K(2027, 5), -10, true), 10000)).toBeNull();
  });

  it('R-BUD-35 the cents the percentages leave go back on the months that carry one, the latest first', () => {
    // 3 x 33.333 % of 100.00: 33.33 each, 99.999 % is 100.00 to the cent: one cent back on the last month.
    const spread = manual(10000, [line(K(2027, 1), 33.333, true), line(K(2027, 2), 33.333, true), line(K(2027, 3), 33.333, true)]);
    expect(cents(spread)).toBe('3333|3333|3334');
    expect(spread.notDated).toBe(0);
  });
});

describe('what an item costs (Tst_Forecast.TestActivityAmounts, TestBudgetAmount, TestInvariant)', () => {
  const item = (counts: boolean, cost: number | null, kind: SpreadKind, end: unknown, lead: number | null, lines?: ManualLine[]) =>
    itemAmounts({ counts, cost, kind, end, leadDays: lead, lines });

  it('R-BUD-28, R-BUD-32 (V-265) 2027-03-15 minus 45 days: weights 3/31, 1, 15/31', () => {
    const spread = item(true, 120000, 'even', D(2027, 3, 15), 45);
    expect(spread.target).toBe(120000);
    expect(cents(spread)).toBe('7346|75918|36736');
    expect(spread.notDated).toBe(0);
  });

  it('R-BUD-28, R-DAT-58 a cancelled or deleted item costs nothing; a completed one stays; no date: all not dated', () => {
    expect(item(false, 50000, 'even', D(2027, 3, 15), 45)).toEqual({ months: [], notDated: 0, target: 0 });
    expect(item(true, 0, 'even', D(2027, 3, 15), 45)).toEqual({ months: [], notDated: 0, target: 0 });
    let spread = item(true, 90000, 'start', null, 45);
    expect([spread.months.length, spread.notDated]).toEqual([0, 90000]);
    spread = item(true, 60000, 'end', D(2026, 9, 30), 60);
    expect(spread.months).toEqual([{ month: K(2026, 9), amount: 60000 }]);
    expect(item(true, null, 'even', D(2027, 3, 15), 45)).toEqual({ months: [], notDated: 0, target: 0 });
  });

  it('R-BUD-28 (V-227, V-231) MANUAL without a cost, or with a negative one: its amount lines count', () => {
    let spread = item(true, null, 'manual', D(2027, 3, 15), 45, [line(K(2027, 2), 30000)]);
    expect([monthsTotal(spread.months), spread.target, spread.notDated]).toEqual([30000, 0, 0]);
    spread = item(true, null, 'manual', D(2027, 3, 15), 45);
    expect([spread.months.length, spread.notDated]).toEqual([0, 0]);
    expect(item(true, -120000, 'even', D(2027, 3, 15), 45)).toEqual({ months: [], notDated: 0, target: 0 });
    expect(item(true, -120000, 'even', null, 45)).toEqual({ months: [], notDated: 0, target: 0 });
    spread = item(true, -50000, 'manual', D(2027, 3, 15), 45, [line(K(2027, 2), 30000)]);
    expect([spread.months.length, monthsTotal(spread.months), spread.target, spread.notDated]).toEqual([1, 30000, 0, 0]);
  });

  it('R-BUD-28 an item brings an amount exactly when its target is not 0, or it is spread by hand', () => {
    expect(hasBudgetAmount(true, 0)).toBe(false);
    expect(hasBudgetAmount(true, readAmount(0.004))).toBe(false);
    expect(hasBudgetAmount(true, readAmount(0.005))).toBe(true);
    expect(hasBudgetAmount(true, null)).toBe(false);
    expect(hasBudgetAmount(true, null, 'manual')).toBe(true);
    expect(hasBudgetAmount(false, 50000, 'manual')).toBe(false);
    expect(hasBudgetAmount(true, 0, 'even')).toBe(false);
    expect(hasBudgetAmount(true, -120000)).toBe(false);
    expect(hasBudgetAmount(true, -120000, 'manual')).toBe(true);
    for (const counts of [true, false]) {
      for (const cost of [null, 0, 0.004, -0.004, 0.005, -0.005, 1000000000, 1.5, 12.34, 250].map((v) => (v === null ? null : readAmount(v)))) {
        expect(hasBudgetAmount(counts, cost)).toBe(item(counts, cost, 'even', D(2027, 3, 15), null).target !== 0);
      }
    }
  });

  it('R-BUD-36 the months plus the not dated make the retained amount, none below 0, every mode', () => {
    const lines = [line(K(2027, 2), 33.3, true), line(K(2027, 4), 12000)];
    for (const kind of ['start', 'end', 'even', 'manual'] as const) {
      for (const target of [1000, 0.01, 99999.99, 1234.567, 0, -50]) {
        for (const dated of [false, true]) {
          const spread = spreadAmounts({ target: readAmount(target), kind, span: dated ? months(D(2027, 1), D(2027, 7)) : null, lines, weighted: false });
          expect(spread.notDated).toBeGreaterThanOrEqual(0);
          expect(spread.months.every((month) => month.amount >= 0)).toBe(true);
          if (kind === 'manual' && spread.notDated === 0) continue;
          expect(monthsTotal(spread.months) + spread.notDated).toBe(Math.max(0, readAmount(target)!));
        }
      }
    }
  });
});

describe('the conversion (Tst_Forecast.TestConversion)', () => {
  it('R-BUD-37, R-DAT-64 months converted to the cent, the rounding on the last month', () => {
    const spread = spreadAmounts({ target: 10000, kind: 'even', span: months(D(2027, 1), D(2027, 3)), weighted: false });
    const converted = convertedAmounts(spread, factor('1.1'));
    expect(converted.convertedTarget).toBe(11000);
    expect(cents(converted)).toBe('3666|3666|3668');
    expect(monthsTotal(converted.months) + converted.notDated).toBe(11000);
    expect(converted.months[2]!.month).toBe(K(2027, 3));
  });

  it('R-BUD-37 a not dated part is converted on its own; no month: everything not dated; factor 1 unchanged', () => {
    let converted = convertedAmounts({ months: [{ month: K(2027, 1), amount: 3333 }], notDated: 6667, target: 10000 }, factor('0.7'));
    expect([converted.convertedTarget, converted.notDated, converted.months[0]!.amount]).toEqual([7000, 4667, 2333]);
    converted = convertedAmounts({ months: [], notDated: 10000, target: 10000 }, factor('1.2345'));
    expect([converted.months.length, converted.notDated]).toEqual([0, 12345]);
    const spread = itemAmounts({ counts: true, cost: 100000, kind: 'end', end: D(2027, 5, 20), leadDays: 30 });
    converted = convertedAmounts(spread, factor('1'));
    expect([converted.months[0]!.amount, converted.notDated]).toEqual([100000, 0]);
  });

  it('R-BUD-37 (V-227) a manual spread beyond its target: the months make the total converted, not the target', () => {
    const spread: SpreadResult = {
      months: [{ month: K(2029, 10), amount: 130000 }, { month: K(2029, 11), amount: 110767 }, { month: K(2030, 1), amount: 110767 }], notDated: 0, target: 332300,
    };
    expect(monthsTotal(convertedAmounts(spread, factor('1')).months)).toBe(351534);
    const converted = convertedAmounts(spread, factor('1.1'));
    expect([monthsTotal(converted.months), converted.notDated, converted.convertedTarget]).toEqual([386687, 0, 365530]);
  });
});
