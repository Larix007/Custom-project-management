// The calendar of the months of the actuals: oracles ported from tests/Tst_BudgetPeriod.bas
// and Tst_BudgetActual.bas. Inventory: R-BUD-19, R-BUD-21..25.
import { describe, expect, it } from 'vitest';
import { columnRefusal, formPeriodRefusal, futureRefusal, isAmountChange, needsReason, oneMonthRefusal, pasteRefusal, type FormWrite } from '../../../src/domain/budget/actuals';
import { closedMonths, closedThrough, floorMonth, monthLabel, monthState, monthToClose, monthToOffer, monthToReopen, storedMonth } from '../../../src/domain/budget/periods';
import type { IsoDate, MonthKey } from '../../../src/domain/util/dates';

const M = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;
const day = (y: number, m: number, d: number): IsoDate => `${M(y, m)}-${String(d).padStart(2, '0')}` as IsoDate;
const today = M(2026, 12);
const period = (stored: unknown = null, current: MonthKey = today) => ({ stored, current });

describe('the state of a month (Tst_BudgetPeriod)', () => {
  it('R-BUD-21 the setting reads as a month: a month key, an ISO date, any day of the month', () => {
    expect(storedMonth('2026-11-01')).toBe(M(2026, 11));
    expect(storedMonth('2026-10')).toBe(M(2026, 10));
    expect(storedMonth('2026-09-30')).toBe(M(2026, 9));
    expect(storedMonth(null)).toBeNull();
    expect(storedMonth('')).toBeNull();
    expect(storedMonth('Oct')).toBeNull();
    expect(floorMonth(today)).toBe(M(2026, 10));
    expect(monthLabel(M(2026, 10))).toBe('Oct 2026');
  });

  it('R-BUD-21 without a setting two months are open: the current one and the one before', () => {
    expect(closedThrough(null, today)).toBe(M(2026, 10));
    expect(monthState(M(2026, 12), null, today)).toBe('open');
    expect(monthState(M(2026, 11), null, today)).toBe('open');
    expect(monthState(M(2026, 10), null, today)).toBe('closed');
    expect(monthState(M(2025, 3), null, today)).toBe('closed');
    expect(monthState(M(2027, 1), null, today)).toBe('future');
    expect(closedThrough('garbage', today)).toBe(closedThrough(null, today));
  });

  it('R-BUD-21 a setting closes further, never after the previous month, never before the floor', () => {
    expect(closedThrough(M(2026, 11), today)).toBe(M(2026, 11));
    expect(monthState(M(2026, 11), M(2026, 11), today)).toBe('closed');
    expect(monthState(M(2026, 12), M(2026, 11), today)).toBe('open');
    expect(closedThrough(M(2027, 2), today)).toBe(M(2026, 11));
    expect(monthState(M(2026, 12), M(2026, 12), today)).toBe('open');
    expect(monthState(M(2026, 12), M(2027, 2), today)).toBe('open');
    expect(monthState(M(2026, 11), M(2027, 2), today)).toBe('closed');
    expect(monthState(M(2027, 1), M(2027, 2), today)).toBe('future');
    expect(closedThrough(M(2026, 8), today)).toBe(M(2026, 10));
    expect(monthState(M(2026, 9), M(2026, 8), today)).toBe('closed');
    expect(monthState(M(2026, 11), M(2026, 8), today)).toBe('open');
    expect(floorMonth(M(2027, 1))).toBe(M(2026, 11));
    expect(monthState(M(2026, 12), null, M(2027, 1))).toBe('open');
    expect(monthState(M(2026, 11), null, M(2027, 1))).toBe('closed');
    expect(floorMonth(M(2027, 2))).toBe(M(2026, 12));
    expect(monthState(M(2027, 1), M(2026, 12), M(2027, 2))).toBe('open');
  });

  it('R-BUD-22 a month to come takes no new amount of the one-month scenario; a deletion is allowed', () => {
    expect(futureRefusal('ACTUAL', true, M(2026, 12), false, period())).toBeNull();
    expect(futureRefusal('ACTUAL', true, M(2026, 11), false, period())).toBeNull();
    expect(futureRefusal('FORECAST', false, M(2027, 6), false, period())).toBeNull();
    const refusal = futureRefusal('ACTUAL', true, M(2027, 1), false, period())!;
    expect(refusal.code).toBe('BUD_FUTURE_MONTH');
    expect(refusal.message).toContain('Jan 2027 has not started: an ACTUAL amount is entered in the current month (Dec 2026)');
    expect(futureRefusal('ACTUAL', true, M(2027, 1), true, period())).toBeNull();
    expect(futureRefusal('ACTUAL', true, M(2026, 10), false, period())).toBeNull();
    expect(futureRefusal('ACTUAL', true, M(2026, 11), false, period(M(2026, 11)))).toBeNull();
  });

  it('R-BUD-23 Close Month closes the oldest open month once it has ended; Reopen Month the last closed, never behind the floor', () => {
    expect(monthToClose(null, today).month).toBe(M(2026, 11));
    expect(monthToClose(M(2026, 11), today)).toEqual({ month: null, oldestOpen: M(2026, 12) });
    expect(monthToReopen(M(2026, 11), today).month).toBe(M(2026, 11));
    expect(monthState(M(2026, 11), M(2026, 10), today)).toBe('open');
    expect(monthToReopen(M(2026, 10), today).month).toBeNull();
    expect(monthToReopen(null, today).month).toBeNull();
    expect(monthToReopen(M(2026, 8), today).month).toBeNull();
    expect(monthToClose(M(2026, 8), today).month).toBe(M(2026, 11));
    expect(monthToClose(null, M(2027, 1)).month).toBe(M(2026, 12));
    expect(monthToClose(M(2027, 2), today).month).toBeNull();
    expect(monthToReopen(M(2027, 2), today).month).toBe(M(2026, 11));
  });

  it('R-BUD-24 from the 20th the previous month still open is offered for closing', () => {
    expect(monthToOffer(null, day(2026, 12, 19))).toBeNull();
    expect(monthToOffer(null, day(2026, 12, 20))).toBe(M(2026, 11));
    expect(monthToOffer(M(2026, 8), day(2026, 12, 31))).toBe(M(2026, 11));
    expect(monthToOffer(M(2026, 11), day(2026, 12, 20))).toBeNull();
    expect(monthToOffer(M(2027, 3), day(2026, 12, 20))).toBeNull();
    expect(monthToOffer(null, day(2027, 1, 25))).toBe(M(2026, 12));
  });

  it('R-BUD-20 the closed months a gesture touches, oldest first, each once', () => {
    expect(closedMonths([M(2026, 11), M(2026, 12)], null, today)).toEqual([]);
    expect(closedMonths([M(2026, 12), M(2027, 3)], null, today)).toEqual([]);
    expect(closedMonths([M(2026, 12), M(2026, 9), M(2026, 10), M(2026, 9)], null, today)).toEqual([M(2026, 9), M(2026, 10)]);
  });
});

describe('a write of the form against the periods (Tst_BudgetPeriod.TestForm, Tst_BudgetActual)', () => {
  const write = (over: Partial<FormWrite>): FormWrite => ({ scenario: 'ACTUAL', oneMonth: true, month: M(2026, 10), amount: 9000, key: 'A', ...over });
  const old = { key: 'A', month: M(2026, 10), amount: 9000 };

  it('R-BUD-24 an entry that keeps its line, month and amount is never refused; in a closed month it keeps its line', () => {
    expect(formPeriodRefusal(write({ old }), period())).toBeNull();
    expect(formPeriodRefusal(write({ old, amount: 9500 }), period())).toBeNull();
    expect(formPeriodRefusal(write({}), period())).toBeNull();
    expect(formPeriodRefusal(write({ old, key: 'B' }), period())?.code).toBe('BUD_CLOSED_KEEPS_LINE');
    expect(formPeriodRefusal(write({ old: { ...old, month: M(2026, 11) }, month: M(2026, 11), key: 'B' }), period())).toBeNull();
    expect(formPeriodRefusal(write({ month: M(2027, 2), amount: 1000 }), period())?.code).toBe('BUD_FUTURE_MONTH');
    expect(formPeriodRefusal(write({ old: { key: 'A', month: M(2027, 2), amount: 33333 }, month: M(2027, 2), amount: 33333 }), period())).toBeNull();
    expect(formPeriodRefusal(write({ month: M(2026, 12), amount: 1000 }), period())).toBeNull();
  });

  it('R-BUD-19 one month at a time: no yearly allocation, no spread, no change of month, no column of several months, no paste over months', () => {
    expect(oneMonthRefusal(write({ yearly: true }))?.code).toBe('BUD_ONE_MONTH_YEARLY');
    expect(oneMonthRefusal(write({ spreads: true }))?.code).toBe('BUD_ONE_MONTH_SPREAD');
    expect(oneMonthRefusal(write({ old, month: M(2026, 11) }))?.code).toBe('BUD_KEEPS_MONTH');
    expect(oneMonthRefusal(write({ old }))).toBeNull();
    expect(oneMonthRefusal(write({ oneMonth: false, yearly: true, spreads: true }))).toBeNull();
    expect(columnRefusal('ACTUAL', true, false)?.code).toBe('BUD_ONE_MONTH_COLUMN');
    expect(columnRefusal('ACTUAL', true, true)).toBeNull();
    expect(columnRefusal('BASELINE', false, false)).toBeNull();
    expect(pasteRefusal('ACTUAL', 2)?.code).toBe('BUD_ONE_MONTH_PASTE');
    expect(pasteRefusal('ACTUAL', 1)).toBeNull();
  });

  it('R-BUD-25 a reason is due when an amount of a closed month really changes (to the cent)', () => {
    expect(isAmountChange(null, null)).toBe(false);
    expect(isAmountChange(null, 0)).toBe(true);
    expect(isAmountChange(9000, null)).toBe(true);
    expect(isAmountChange(9000, 9000)).toBe(false);
    expect(isAmountChange(9000, 9001)).toBe(true);
    expect(needsReason(true, M(2026, 10), 9000, 9500, period())).toBe(true);
    expect(needsReason(true, M(2026, 10), 9000, 9000, period())).toBe(false);
    expect(needsReason(true, M(2026, 11), 9000, 9500, period())).toBe(false);
    expect(needsReason(false, M(2026, 10), 9000, 9500, period())).toBe(false);
    expect(needsReason(true, M(2026, 10), null, 0, period())).toBe(true);
  });
});
