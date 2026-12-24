// The manual spread, ported from tests/Tst_ManualSpread.bas and Tst_ForecastEdit.bas (same oracles, to the cent).
import { describe, expect, it } from 'vitest';
import type { ManualLine } from '../../../src/domain/budget/forecast';
import { spreadAmounts, windowOf } from '../../../src/domain/budget/forecast';
import {
  convertedLines, entryMonths, evenLines, linesOfEntries, monthWrite, monthsProblem, newForecastCost, percentOf, percentText, percentTotal, prefillLines,
  saveRefusal, spreadTotals, typedEntry,
} from '../../../src/domain/budget/manual';
import type { MonthKey } from '../../../src/domain/util/dates';

const M = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;
const amount = (month: MonthKey, units: number): ManualLine => ({ month, value: Math.round(units * 100), percent: false });
const percent = (month: MonthKey, value: number | string): ManualLine => ({ month, value, percent: true });
const P = (text: string): bigint => percentOf(text)!;
const problem = (typed: unknown, isPercent: boolean): string => { const t = typedEntry(typed, isPercent); return !t.blank && 'refusal' in t ? t.refusal.message : ''; };

describe('a value typed in the spread tool (R-BUD-40, C-BUD-31, Tst_ManualSpread.TestEntries)', () => {
  it('R-BUD-40 blank, amounts to the cent, percentages to ten decimals, the refusals word for word', () => {
    expect(typedEntry('  ', false)).toEqual({ blank: true });
    expect(typedEntry('1 250.456', false)).toEqual({ blank: false, cents: 125046 });
    expect(problem('-300', false)).toBe('An amount cannot be negative.');
    expect(problem('-5', true)).toBe('A percentage cannot be negative.');
    expect(typedEntry('0', false)).toEqual({ blank: false, cents: 0 });
    expect(typedEntry('12.5 %', true)).toEqual({ blank: false, percent: P('12.5') });
    expect(problem('abc', false)).toBe('"abc" is not a number.');
    expect(problem('1,250', false)).toBe('"1,250" is ambiguous: type it without a thousands separator (1250 or 1.25).');
    expect(problem('100.5', true)).toBe('"100.5" is above 100 %: the months add up to 100 % at most.');
    expect(typedEntry('33.3333333333', true)).toEqual({ blank: false, percent: 333333333333n });
    const large = linesOfEntries([{ month: M(2027, 1), text: '999999999999999' }], false);
    expect(large.lines).toHaveLength(0);
    expect(large.refusal?.message).toBe('Jan 2027: "999999999999999" is too large: an amount stays below 1,000,000,000,000.');
    expect(linesOfEntries([{ month: M(2027, 1), text: '999999999999.99' }], false).lines).toHaveLength(1);
    const mixed = linesOfEntries([{ month: M(2027, 1), text: '100' }, { month: M(2027, 2), text: '' }, { month: M(2027, 3), text: 'x' }], false);
    expect(mixed.lines).toEqual([{ month: M(2027, 1), value: 10000, percent: false }]);
    expect(mixed.refusal?.message).toBe('Mar 2027: "x" is not a number.');
  });
});

describe('the totals and the save (R-BUD-41, R-BUD-42, TestSave, TestTotalAndUnallocated)', () => {
  it('R-BUD-42 percentages add up to 100 at most; amounts are never asked about', () => {
    expect(saveRefusal([percent(M(2027, 1), 60), percent(M(2027, 2), 40)], true)).toBeNull();
    expect(saveRefusal([percent(M(2027, 1), 33.334), percent(M(2027, 2), 66.67)], true)?.message)
      .toBe('In percentages, the months cannot add up to more than 100 % (they add up to 100.004 %).\n\nLower a month, or use Spread evenly.');
    expect(saveRefusal([percent(M(2027, 1), 33.33), percent(M(2027, 2), 66.66)], true)).toBeNull();
    expect(saveRefusal([], true)).toBeNull();
    expect(saveRefusal([amount(M(2027, 1), 60)], false)).toBeNull();
  });

  it('R-BUD-41 Total = the months + Unallocated, never negative: months beyond the Total raise it; a Total of 0 counts the months', () => {
    expect(spreadTotals([amount(M(2027, 1), 200), amount(M(2027, 2), 300)], 100000)).toMatchObject({ spread: 50000, unallocated: 50000, total: 100000, spreadPercent: P('50') });
    expect(spreadTotals([amount(M(2027, 1), 700), amount(M(2027, 2), 500)], 100000)).toMatchObject({ spread: 120000, unallocated: 0, total: 120000 });
    expect(spreadTotals([amount(M(2027, 1), 700)], 0)).toMatchObject({ spread: 70000, unallocated: 0, total: 70000 });
    expect(spreadTotals([percent(M(2027, 1), 60), percent(M(2027, 2), 30)], 100000)).toMatchObject({ spread: 90000, unallocated: 10000, spreadPercent: P('90'), unallocatedPercent: P('10') });
    expect(spreadTotals([], 100000)).toMatchObject({ spread: 0, unallocated: 100000 });
    expect(monthsProblem([amount(M(2027, 1), 700), amount(M(2027, 2), 500)], 100000, 'forecasted Cost', 'USD')?.message)
      .toBe('Forecasted Cost, 1,000.00 USD, is below the months of the manual spread, 1,200.00 USD.\n\nChange the months of the spread, or the cost.');
    expect(monthsProblem([amount(M(2027, 1), 700)], 100000, 'cost')).toBeNull();
    expect(monthsProblem([amount(M(2027, 1), 700)], 0, 'cost')).toBeNull();
    expect(percentText(P('33.3333333333'))).toBe('33.3333333333');
    expect(percentText(P('100'))).toBe('100.00');
  });

  it('R-BUD-41 the months shown: the window of the item, plus the months of the lines outside it, ascending, each once', () => {
    const span = { start: '2027-02-10', end: '2027-04-05' } as const;
    expect(entryMonths(span, [amount(M(2027, 6), 1), amount(M(2027, 1), 1), amount(M(2027, 3), 1)])).toEqual([M(2027, 1), M(2027, 2), M(2027, 3), M(2027, 4), M(2027, 6)]);
    expect(entryMonths(null, [])).toEqual([]);
  });
});

describe('the change of mode, Spread evenly, the prefill (R-BUD-42, TestConversion, TestEven, TestPrefill)', () => {
  it('R-BUD-42 amounts into percentages to ten decimals, and back unchanged', () => {
    const result = convertedLines([amount(M(2027, 1), 333.33), amount(M(2027, 2), 333.33), amount(M(2027, 3), 333.34)], true, 100000);
    expect(result).toHaveLength(3);
    expect(percentTotal(result)).toBe(P('100'));
    expect(result[0]!.value).toBe('33.333');
    const start = [amount(M(2027, 1), 123456.78), amount(M(2027, 2), 300000.01), amount(M(2027, 3), 250000.55)];
    expect(convertedLines(convertedLines(start, true, 100000000), false, 100000000)).toEqual(start);
  });

  it('R-BUD-42 the cents of the percentages go to their latest month, as the budget puts them', () => {
    const mixed = convertedLines([percent(M(2027, 3), 33.33), percent(M(2027, 1), 33.33), percent(M(2027, 2), 33.34), amount(M(2027, 4), 100)], false, 10001);
    expect(mixed.map((line) => line.value)).toEqual([3334, 3333, 3334, 10000]);
    const back = convertedLines([percent(M(2027, 1), 33.33), percent(M(2027, 2), 33.33), percent(M(2027, 3), 33.34)], false, 10001);
    expect(back[2]!.value).toBe(3335);
    expect(convertedLines([amount(M(2027, 1), 50)], true, 0)).toHaveLength(0);
    expect(convertedLines([percent(M(2027, 1), 50)], true, 0)).toHaveLength(1);
  });

  it('R-BUD-42 Spread evenly: equal parts, the remainder on the last month; sixty months count the same in both modes', () => {
    const three = [M(2027, 1), M(2027, 2), M(2027, 3)];
    expect(evenLines(three, false, 100000).map((line) => line.value)).toEqual([33333, 33333, 33334]);
    expect(percentTotal(evenLines(three, true, 0))).toBe(P('100'));
    expect(evenLines([], false, 100000)).toHaveLength(0);
    const sixty = Array.from({ length: 60 }, (_, i) => M(2027 + Math.floor(i / 12), 1 + (i % 12)));
    const inPercent = evenLines(sixty, true, 12345678);
    expect(saveRefusal(inPercent, true)).toBeNull();
    expect(percentTotal(inPercent)).toBe(P('100'));
    const counted = spreadAmounts({ target: 12345678, kind: 'manual', span: null, lines: inPercent }).months;
    expect([counted[0]!.amount, counted[58]!.amount, counted[59]!.amount]).toEqual([205761, 205761, 205779]);
    expect(evenLines(sixty, false, 12345678)[59]!.value).toBe(205779);
    expect(percentTotal(evenLines(sixty, true, 0))).toBe(P('100'));
  });

  it('R-BUD-42 coming to manual from another mode, the months start from what that mode spread, as amounts', () => {
    // Forecast 2027-03-15, lead time 45 days: 29 January to 15 March (V-265: 3/31, 1, 15/31).
    const span = windowOf('2027-03-15', 45)!;
    expect(prefillLines('even', 100000, span).map((line) => line.value)).toEqual([6122, 63265, 30613]);
    expect(prefillLines('end', 100000, span)).toEqual([{ month: M(2027, 3), value: 100000, percent: false }]);
    expect(prefillLines('start', 100000, span)).toEqual([{ month: M(2027, 1), value: 100000, percent: false }]);
    expect(prefillLines('even', 100000, null)).toEqual([]);
    expect(prefillLines('even', 0, span)).toEqual([]);
    expect(prefillLines('manual', 100000, span)).toEqual([]);
    expect(prefillLines('even', 120000, span)[0]!.value).toBe(7346);
  });
});

describe('a month of the computed scenario typed (R-BUD-44, Tst_ForecastEdit)', () => {
  it('R-BUD-44 the month typed replaces its line, the others are kept, two lines of a month added up', () => {
    const lines = [amount(M(2027, 1), 100), amount(M(2027, 1), 50), amount(M(2027, 2), 200)];
    expect(monthWrite(lines, M(2027, 2), '300')).toEqual({ lines: [amount(M(2027, 1), 150), amount(M(2027, 2), 300)] });
    expect(monthWrite(lines, M(2027, 2), '')).toEqual({ lines: [amount(M(2027, 1), 150)] });
    expect(monthWrite(lines, M(2027, 3), 0)).toEqual({ lines: [amount(M(2027, 1), 150), amount(M(2027, 2), 200), amount(M(2027, 3), 0)] });
    expect(monthWrite(lines, M(2027, 3), '-5')).toMatchObject({ refusal: { message: 'Mar 2027: An amount cannot be negative.' } });
    expect(monthWrite(lines, M(2027, 3), 2 / 3)).toEqual({ lines: [amount(M(2027, 1), 150), amount(M(2027, 2), 200), amount(M(2027, 3), 0.67)] });
  });

  it('R-BUD-44 the cost follows the months: what was not dated is kept (1,000 with 200 dated, 300 typed: 1,100)', () => {
    expect(newForecastCost(100000, [amount(M(2027, 1), 200)], [amount(M(2027, 1), 300)])).toBe(110000);
    expect(newForecastCost(100000, [amount(M(2027, 1), 200)], [])).toBe(80000);
    expect(newForecastCost(10000, [amount(M(2027, 1), 200)], [amount(M(2027, 1), 50)])).toBe(5000);
    expect(newForecastCost(null, [], [amount(M(2027, 1), 50)])).toBe(5000);
    expect(newForecastCost(-500, [], [amount(M(2027, 1), 50)])).toBe(5000);
  });
});
