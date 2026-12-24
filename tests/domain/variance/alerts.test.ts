// The monthly alerts: oracles ported from tests/Tst_VarianceAlert.bas
// (amounts there are in units: x100 here). Inventory: R-VAR-38..41, R-VAR-45.
import { describe, expect, it } from 'vitest';
import type { MonthKey } from '../../../src/domain/util/dates';
import { alertLimits, flaggedCount, isEligible, isFlagged, legendRule, limitOf, monthRows, typedLimit, undatedTotals, type MonthRecord } from '../../../src/domain/variance/alerts';

const c = (units: number): number => Math.round(units * 100);
const flagged = (forecast: number, actual: number, amount: number, percent: number | string): boolean => isFlagged(c(forecast), c(actual), alertLimits(c(amount), percent));

describe('a month is flagged (TestAmountOnly, TestPercentOnly, TestBoth, TestOff, TestForecastZero, TestNegative, TestCents)', () => {
  it('R-VAR-40 the amount alone: strictly over, whichever way the gap goes', () => {
    expect(flagged(100000, 69999, 30000, 0)).toBe(true);
    expect(flagged(100000, 70000, 30000, 0)).toBe(false);
    expect(flagged(100000, 99000, 30000, 0)).toBe(false);
    expect(flagged(10000, 50000, 30000, 0)).toBe(true);
  });

  it('R-VAR-40 the percentage alone: strictly over, with decimals', () => {
    expect(flagged(1000, 889, 0, 10)).toBe(true);
    expect(flagged(1000, 900, 0, 10)).toBe(false);
    expect(flagged(1000000, 950000, 0, 10)).toBe(false);
    expect(flagged(1000, 1126, 0, '12.5')).toBe(true);
    expect(flagged(1000, 1125, 0, '12.5')).toBe(false);
  });

  it('R-VAR-40 both: one of the two is enough', () => {
    expect(flagged(1000000, 960000, 30000, 10)).toBe(true);
    expect(flagged(1000, 800, 30000, 10)).toBe(true);
    expect(flagged(1000000, 980000, 30000, 10)).toBe(false);
  });

  it('R-VAR-40 both off: never flagged', () => {
    expect(flagged(1000000, 0, 0, 0)).toBe(false);
    expect(flagged(0, 1000000, 0, 0)).toBe(false);
  });

  it('R-VAR-40 a forecast of 0 is judged on the amount alone', () => {
    expect(flagged(0, 500, 0, 10)).toBe(false);
    expect(flagged(0, 30000.01, 30000, 10)).toBe(true);
    expect(flagged(0, 0, 30000, 10)).toBe(false);
  });

  it('R-VAR-40 a negative forecast: the percentage of its absolute value; a negative actual (a credit)', () => {
    expect(flagged(-1000, -1200, 0, 10)).toBe(true);
    expect(flagged(5000, -26000, 30000, 0)).toBe(true);
    expect(flagged(-1000, -1050, 0, 10)).toBe(false);
  });

  it('R-VAR-40 amounts are whole cents: 100,000.00 - 70,000.00 is not over 30,000; 0.30 is not over 0.30; exactly 10% is not over', () => {
    expect(flagged(100000.004, 70000.001, 30000, 0)).toBe(false);
    expect(flagged(100000.01, 70000, 30000, 0)).toBe(true);
    expect(isFlagged(10 + 20, 0, alertLimits(30, 0))).toBe(false);
    expect(flagged(1000, 900, 0, 10)).toBe(false);
  });
});

describe('the months of the monthly section (TestEligible, TestMonthRows)', () => {
  const now: MonthKey = '2026-12';

  it('R-VAR-39 judged: a past month, or the current month with an actual; never a later month nor what is not dated', () => {
    expect(isEligible('2026-10', now, false)).toBe(true);
    expect(isEligible('2026-12', now, false)).toBe(false);
    expect(isEligible('2026-12', now, true)).toBe(true);
    expect(isEligible('2027-01', now, true)).toBe(false);
    expect(isEligible(null, now, true)).toBe(false);
  });

  it('R-VAR-38, R-VAR-39 one row per dated month, the oldest first; Nov: forecast 120,000, actual 80,000, gap 40,000, flagged', () => {
    const rec = (slot: MonthRecord['slot'], month: MonthKey | null, amount: number): MonthRecord => ({ slot, month, amount: c(amount) });
    const records = [
      rec('forecast', '2026-11', 120000), rec('actual', '2026-11', 50000), rec('actual', '2026-11', 30000), rec('baseline', '2026-09', 1000),
      rec('forecast', '2027-02', 900000), rec('forecast', '2026-12', 100000), rec('forecast', null, 7777),
    ];
    const rows = monthRows(records, now, alertLimits(c(30000), 10));
    expect(rows.map((row) => row.month)).toEqual(['2026-09', '2026-11', '2026-12', '2027-02']);
    expect(rows[1]).toMatchObject({ forecast: 12000000, actual: 8000000, gap: 4000000, eligible: true, flagged: true });
    expect(rows[0]).toMatchObject({ baseline: 100000, flagged: false });
    expect(rows[2]).toMatchObject({ eligible: false, flagged: false });
    expect(rows[3]!.flagged).toBe(false);
    expect(flaggedCount(rows)).toBe(1);
    expect(monthRows([], now, alertLimits(100, 1))).toEqual([]);
    expect(undatedTotals(records)).toEqual({ baseline: 0, forecast: 777700, actual: 0 });
    expect(undatedTotals(records.filter((record) => record.month))).toBeNull();
  });
});

describe('the thresholds (TestLimits, TestTexts)', () => {
  it('R-VAR-41 as stored: never written reads as the default, empty or 0 as off, an unreadable or negative value as the default', () => {
    expect(limitOf(undefined, 30000)).toBe(30000);
    expect(limitOf(30000, 30000)).toBe(30000);
    expect(limitOf(null, 30000)).toBe(0);
    expect(limitOf('  ', 30000)).toBe(0);
    expect(limitOf(0, 30000)).toBe(0);
    expect(limitOf('50000', 30000)).toBe(50000);
    expect(limitOf(12.5, 10)).toBe(12.5);
    expect(limitOf('ten', 10)).toBe(10);
    expect(limitOf(-5, 10)).toBe(10);
    expect(limitOf({}, 10)).toBe(10);
  });

  it('R-VAR-41 as typed: empty is off; spaces between thousands; a negative number, a text and "30,000" are refused', () => {
    expect(typedLimit('')).toBe(0);
    expect(typedLimit('25 000')).toBe(25000);
    expect(typedLimit('7.5')).toBe(7.5);
    expect(typedLimit('-1')).toBeUndefined();
    expect(typedLimit('abc')).toBeUndefined();
    expect(typedLimit('30,000')).toBeUndefined();
  });

  it('R-VAR-45 the legend names the thresholds that are on', () => {
    expect(legendRule(alertLimits(0, 0))).toBe('off');
    expect(legendRule(alertLimits(3000000, 10))).toBe('both');
    expect(legendRule(alertLimits(0, 10))).toBe('percent');
    expect(legendRule(alertLimits(3000000, 0))).toBe('amount');
  });
});
