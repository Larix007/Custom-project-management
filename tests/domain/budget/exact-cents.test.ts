// The cents a rounding leaves: oracles ported from tests/Tst_ExactCents.bas
// (V-231), with the same grids. The rule itself, then where it applies — the
// percentages of a manual spread, the change of mode of the spread tool, the
// conversion into the currency of the project: no part below 0, the total
// exact to the cent, and the figures of the rule before V-231 whenever that
// rule gave no negative. Inventory: R-BUD-33..37, R-BUD-42, R-DAT-59, R-DAT-64.
import { describe, expect, it } from 'vitest';
import {
  convertedAmounts, countedAmount, hasBudgetAmount, isRefusedCost, itemAmounts, monthsTotal, readAmount, retainedAmount, spreadAmounts,
  type ManualLine, type MonthAmount, type SpreadResult,
} from '../../../src/domain/budget/forecast';
import { convertedLines, hasNegativeLine, spreadTotals, typedEntry } from '../../../src/domain/budget/manual';
import { balancedParts, type SpreadKind } from '../../../src/domain/budget/spread';
import { convertCents, type Factor } from '../../../src/domain/util/decimal';
import { monthEnd, type IsoDate, type MonthKey } from '../../../src/domain/util/dates';
import { percentOfCents, type Cents } from '../../../src/domain/util/money';

const K = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;
const first = (month: MonthKey): IsoDate => `${month}-01` as IsoDate;
const amount = (month: MonthKey, cents: Cents): ManualLine => ({ month, value: cents, percent: false });
const percent = (month: MonthKey, value: number | string): ManualLine => ({ month, value, percent: true });
const F = (num: number, den: number): Factor => ({ num: BigInt(num), den: BigInt(den) });
const noneNegative = (months: readonly MonthAmount[]): boolean => months.every((month) => month.amount >= 0);
/** The window of whole months (the VBA tests give month starts: every month weighs 1). */
const whole = (target: Cents, kind: SpreadKind, from: MonthKey, to: MonthKey): SpreadResult =>
  spreadAmounts({ target, kind, span: { start: first(from), end: monthEnd(first(to)) } });

/** The conversion as it was before V-231 (Tst_ExactCents.OldConverted): the whole gap on the last month, whatever its sign. */
function oldConverted(spread: SpreadResult, factor: Factor): { months: MonthAmount[]; notDated: Cents } {
  const total = convertCents(monthsTotal(spread.months) + spread.notDated, factor);
  let notDated = convertCents(spread.notDated, factor);
  const months = spread.months.map((item) => ({ month: item.month, amount: convertCents(item.amount, factor) }));
  const given = notDated + monthsTotal(months);
  if (months.length === 0) notDated += total - given;
  else months[months.length - 1]!.amount += total - given;
  return { months, notDated };
}

/** The months of percentage lines as counted before V-231 (Tst_ExactCents.OldPercents): the whole gap on the latest month, a month at 0 left out. */
function oldPercents(lines: readonly ManualLine[], target: Cents, sum: string): MonthAmount[] {
  const parts = lines.map((line) => percentOfCents(target, Number(line.value)));
  const given = parts.reduce((a, b) => a + b, 0);
  parts[parts.length - 1]! += percentOfCents(target, Number(sum)) - given;
  return lines.map((line, i) => ({ month: line.month!, amount: parts[i]! })).filter((item) => item.amount !== 0);
}

describe('BalancedParts, the one rule of every rounding left on a month (Tst_ExactCents.TestRule)', () => {
  it('R-BUD-34 a positive gap goes on the last part; a negative one is taken from the last part down to 0, then the one before', () => {
    expect(balancedParts([1000, 2000, 3000], 6000)).toEqual([1000, 2000, 3000]);
    expect(balancedParts([1000, 2000, 3000], 6100)).toEqual([1000, 2000, 3100]);
    expect(balancedParts([1000, 2000, 3000], 5900)).toEqual([1000, 2000, 2900]);
    expect(balancedParts([1, 1, 1], 1)).toEqual([1, 0, 0]);
    expect(balancedParts([5, 0, 1], 3)).toEqual([3, 0, 0]);
    expect(balancedParts([1, 1, 1], 0)).toEqual([0, 0, 0]);
    expect(balancedParts([1], 2)).toEqual([2]);
    // Exact to ten decimals (percentages, as whole 10^-10): the month before gives the 10^-10.
    expect(balancedParts([333333333333, 333333333333, 333333333334], 1000000000000)[2]).toBe(333333333334);
    expect(balancedParts([333333333334, 333333333334, 0], 666666666667)).toEqual([333333333334, 333333333333, 0]);
  });
});

describe('the cases that gave a month below 0 before V-231 (Tst_ExactCents.TestInventory)', () => {
  it('R-BUD-35 B3: 1,000.00 at 0.0005 % / 0.0005 % / 0.0004 %: January 0.01, not dated 999.99, never -0.01 in March', () => {
    const spread = spreadAmounts({ target: 100000, kind: 'manual', span: null, lines: [percent(K(2027, 1), 0.0005), percent(K(2027, 2), 0.0005), percent(K(2027, 3), 0.0004)] });
    expect(spread.months).toEqual([{ month: K(2027, 1), amount: 1 }]);
    expect(spread.notDated).toBe(99999);
  });

  it('R-BUD-42 B4: 1.00 at 0.5 % / 0.5 % / 0.4 % into amounts: 0.01, 0, 0 — no line of -0.01', () => {
    const lines = convertedLines([percent(K(2027, 1), 0.5), percent(K(2027, 2), 0.5), percent(K(2027, 3), 0.4)], false, 100);
    expect(lines.map((line) => line.value)).toEqual([1, 0, 0]);
  });

  it('R-BUD-37 B5: ten months of 0.01 at a factor 0.5 make 0.05: the first five keep their cent, the last five give theirs', () => {
    const months = Array.from({ length: 10 }, (_, i) => ({ month: K(2027, i + 1), amount: 1 }));
    const converted = convertedAmounts({ months, notDated: 0, target: 10 }, F(1, 2));
    expect(monthsTotal(converted.months)).toBe(5);
    expect(converted.notDated).toBe(0);
    expect(converted.months.map((item) => item.amount)).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
  });

  it('R-BUD-37 B5: five months of 100.01 and one of 0.01 at a factor 1.5 make 750.09: the last month 0, the one before gives the cent left', () => {
    const months = [...Array.from({ length: 5 }, (_, i) => ({ month: K(2027, i + 1), amount: 10001 })), { month: K(2027, 6), amount: 1 }];
    const converted = convertedAmounts({ months, notDated: 0, target: 50006 }, F(3, 2));
    expect(monthsTotal(converted.months)).toBe(75009);
    expect(converted.months.map((item) => item.amount)).toEqual([15002, 15002, 15002, 15002, 15001, 0]);
  });

  it('R-BUD-33, R-BUD-37 Even: 0.13 over thirteen months at a factor 0.5 makes 0.07, no month below 0', () => {
    const spread = whole(13, 'even', K(2027, 1), K(2028, 1));
    const converted = convertedAmounts(spread, F(1, 2));
    expect(monthsTotal(converted.months) + converted.notDated).toBe(7);
    expect(noneNegative(converted.months)).toBe(true);
  });
});

describe('a total too small for its parts (Tst_ExactCents.TestTinyTotals)', () => {
  const thirds = [percent(K(2027, 1), 33.33), percent(K(2027, 2), 33.33), percent(K(2027, 3), 33.34)];

  it('R-BUD-33, R-BUD-35 0.01 over three months, Even or by percentages: exact, none below 0', () => {
    const even = whole(1, 'even', K(2027, 1), K(2027, 3));
    expect([monthsTotal(even.months), noneNegative(even.months)]).toEqual([1, true]);
    const manual = spreadAmounts({ target: 1, kind: 'manual', span: null, lines: thirds });
    expect(monthsTotal(manual.months) + manual.notDated).toBe(1);
    expect(noneNegative(manual.months) && manual.notDated >= 0).toBe(true);
  });

  it('R-BUD-42 0.01 into amounts: exact, none below 0', () => {
    const values = convertedLines(thirds, false, 1).map((line) => line.value as number);
    expect(values.every((value) => value >= 0)).toBe(true);
    expect(values.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

describe('every dated mode, target, window and factor (Tst_ExactCents.TestConversionGrid)', () => {
  it('R-BUD-37, R-DAT-64 the months converted make the total converted exactly, none below 0; the figures of before V-231 when none was negative', () => {
    const targets = [100000, 33333, 2, 13, 12345678, 9999999, 1];
    const lasts = [K(2027, 1), K(2027, 3), K(2028, 1), K(2031, 12)];
    const factors = [F(1, 1), F(11, 10), F(7, 10), F(3, 2), F(1, 2), F(12345, 10000), F(1, 10000)];
    let cases = 0;
    let comparable = 0;
    for (const kind of ['start', 'end', 'even'] as const) {
      for (const target of targets) {
        for (const last of lasts) {
          for (const factor of factors) {
            const spread = whole(target, kind, K(2027, 1), last);
            const converted = convertedAmounts(spread, factor);
            cases += 1;
            expect(noneNegative(converted.months) && converted.notDated >= 0).toBe(true);
            expect(monthsTotal(converted.months) + converted.notDated).toBe(converted.convertedTarget);
            expect(monthsTotal(spread.months) + spread.notDated).toBe(target);
            const before = oldConverted(spread, factor);
            if (noneNegative(before.months) && before.notDated >= 0) {
              comparable += 1;
              expect(converted.months).toEqual(before.months);
              expect(converted.notDated).toBe(before.notDated);
            }
          }
        }
      }
    }
    expect(cases).toBe(3 * 7 * 4 * 7);
    // The grid holds cases that were negative before.
    expect(comparable).toBeLessThan(cases);
  });
});

describe('percentages of a manual spread over a grid of targets (Tst_ExactCents.TestPercentGrid)', () => {
  it('R-BUD-35, R-BUD-42 exact to the cent, none below 0, the months of before V-231 when none was negative; the window into amounts agrees', () => {
    const sets: [number[], string][] = [
      [[33.33, 33.33, 33.34], '100'], [[25, 25, 25, 25], '100'], [[12.5, 37.5], '50'], [[0.0005, 0.0005, 0.0004], '0.0014'], [[0.5, 0.5, 0.4], '1.4'],
      [[60, 30], '90'], [[33.3333333333, 33.3333333333, 33.3333333334], '100'],
      [[9.09, 9.09, 9.09, 9.09, 9.09, 9.09, 9.09, 9.09, 9.09, 9.09, 9.1], '100'], [[0.005, 0.005, 0.005, 0.005, 0], '0.02'],
    ];
    const targets = [100000, 10001, 100, 1, 12345678, 332300, 3];
    let cases = 0;
    let comparable = 0;
    for (const [values, sum] of sets) {
      const lines = values.map((value, i) => percent(K(2027, 1 + i), value));
      for (const target of targets) {
        const spread = spreadAmounts({ target, kind: 'manual', span: null, lines });
        cases += 1;
        expect(noneNegative(spread.months) && spread.notDated >= 0).toBe(true);
        expect(monthsTotal(spread.months)).toBe(percentOfCents(target, Number(sum)));
        expect(monthsTotal(spread.months) + spread.notDated).toBe(target);
        const before = oldPercents(lines, target, sum);
        if (noneNegative(before)) {
          comparable += 1;
          expect(spread.months).toEqual(before);
        }
        const window = convertedLines(lines, false, target).map((line) => line.value as number);
        expect(window.every((value) => value >= 0)).toBe(true);
        expect(window.reduce((a, b) => a + b, 0)).toBe(monthsTotal(spread.months));
      }
    }
    expect(cases).toBe(63);
    expect(comparable).toBeLessThan(cases);
  });
});

describe('what is refused at the entry, and what a negative value counts (Tst_ExactCents.TestNegativeEntries, TestStoredNegative)', () => {
  it('R-BUD-27, R-DAT-59 a negative cost is not counted, the stored value is still read; 0 is counted, a blank is none', () => {
    expect([countedAmount(-120000), retainedAmount(-120000)]).toEqual([null, -120000]);
    expect(countedAmount(0)).toBe(0);
    expect(countedAmount(null)).toBeNull();
  });

  it('R-BUD-40 the spread tool refuses a negative value before any rounding (-0.004), amounts and percentages alike, and nothing else', () => {
    for (const typed of ['-0.004', '-0.005', '-1', '-1200', '0', '0.004', '12.5']) {
      const negative = typed.startsWith('-');
      for (const asPercent of [false, true]) {
        const entry = typedEntry(typed, asPercent);
        expect(!entry.blank && 'refusal' in entry).toBe(negative);
      }
    }
    expect(hasNegativeLine([amount(K(2027, 1), -1)])).toBe(true);
  });

  it('R-DAT-59 a negative cost already stored does not block a save that keeps it, to the cent; any other negative is refused', () => {
    expect(isRefusedCost(readAmount('-500.00'), readAmount(-500))).toBe(false);
    expect(isRefusedCost(readAmount('-500.00'), readAmount(-500.004))).toBe(false);
    expect(isRefusedCost(readAmount('-500.00'), readAmount('-500'))).toBe(false);
    expect(isRefusedCost(readAmount('-500.01'), readAmount(-500))).toBe(true);
    expect(isRefusedCost(readAmount('-500'), readAmount(500))).toBe(true);
    expect(isRefusedCost(readAmount('-500'), null)).toBe(true);
    expect(isRefusedCost(readAmount('-500'), undefined)).toBe(true);
    expect(isRefusedCost(readAmount('300'), readAmount(-500))).toBe(false);
    expect(isRefusedCost(readAmount('0'), null)).toBe(false);
    expect(isRefusedCost(null, null)).toBe(false);
  });
});

describe('a negative retained amount counts exactly as a cost of 0 (Tst_ExactCents.TestNegativeAsZero)', () => {
  it('R-BUD-27, R-BUD-35, R-BUD-41 every mode, with or without lines; the spread tool says the figure of the budget', () => {
    const lineSets: ManualLine[][] = [
      [],
      [amount(K(2027, 1), 30000), amount(K(2027, 2), 40000)],
      [percent(K(2027, 1), 40), percent(K(2027, 2), 60)],
      [amount(K(2027, 1), 30000), amount(K(2027, 2), -10000)],
    ];
    const item = (cost: Cents, kind: SpreadKind, lines: ManualLine[]) => itemAmounts({ counts: true, cost, kind, end: '2027-03-15', leadDays: 45, lines });
    for (const kind of ['start', 'end', 'even', 'manual'] as const) {
      for (const negative of [-120000, -1]) {
        for (const lines of lineSets) {
          const zero = item(0, kind, lines);
          const below = item(negative, kind, lines);
          expect(below).toEqual(zero);
          expect(hasBudgetAmount(true, negative, kind)).toBe(hasBudgetAmount(true, 0, kind));
          if (kind === 'manual' && lines.length > 0) {
            const totals = spreadTotals(lines, 0);
            expect(totals.spread).toBe(monthsTotal(below.months));
            expect(totals.unallocated).toBe(below.notDated);
            expect(totals.total).toBe(totals.spread);
          }
        }
      }
    }
    const months = item(-120000, 'manual', lineSets[1]!);
    expect([monthsTotal(months.months), months.notDated]).toEqual([70000, 0]);
  });
});
