// The closed months of the actuals, from what is typed to what is asked:
// oracles ported from tests/Tst_ActualCorrection.bas (TestNeedsReason,
// TestAmountChange, TestPrompt) and tests/Tst_BudgetCell.bas
// (TestAmountToStore), value for value. Jalons stores cents: an amount typed
// is brought to the cent (half away from zero) BEFORE it is compared, which is
// what V-337 made the Tracker do. Inventory: R-BUD-09, R-BUD-21, R-BUD-25.
import { describe, expect, it } from 'vitest';
import { typedAmount } from '../../../src/application/budget/entries';
import { amountText, isAmountChange, needsReason, type TypedAmount } from '../../../src/domain/budget/actuals';
import type { MonthKey } from '../../../src/domain/util/dates';

const M = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;
/** What a cell or a form gives, read as the write reads it. */
const read = (typed: unknown): TypedAmount => {
  const { amount, refusal } = typedAmount(typed);
  expect(refusal).toBeUndefined();
  return amount;
};
const EMPTY = '';

describe('a reason is due in a closed month (Tst_ActualCorrection.TestNeedsReason)', () => {
  const today = M(2026, 12);
  const due = (oneMonth: boolean, month: MonthKey, stored: unknown, typed: unknown, setting: unknown = null): boolean =>
    needsReason(oneMonth, month, read(stored), read(typed), { stored: setting, current: today });

  it('R-BUD-25 a closed month asks when its amount changes, is deleted or is new; never for the same amount or a blank on a blank', () => {
    expect(due(true, M(2026, 10), 100, 120)).toBe(true); // a closed month, another amount
    expect(due(true, M(2026, 10), 100, EMPTY)).toBe(true); // the amount deleted
    expect(due(true, M(2026, 9), EMPTY, 50)).toBe(true); // a new amount
    expect(due(true, M(2026, 10), 100, 100)).toBe(false); // the same amount
    expect(due(true, M(2026, 10), EMPTY, EMPTY)).toBe(false); // a blank on a blank
  });

  it('R-BUD-21, R-BUD-25 an open month, the current one and a month to come ask nothing; the scenarios typed over several months are not concerned', () => {
    expect(due(true, M(2026, 11), 100, 120)).toBe(false); // an open month
    expect(due(true, M(2026, 12), 100, EMPTY)).toBe(false); // the current month
    expect(due(true, M(2027, 1), 100, EMPTY)).toBe(false); // a month to come: refused before
    expect(due(false, M(2026, 10), 100, 120)).toBe(false); // FORECAST, BASELINE
  });

  it('R-BUD-21, R-BUD-25 the setting in force closes further: November asks, December still does not', () => {
    expect(due(true, M(2026, 11), 100, 120, '2026-11-01')).toBe(true);
    expect(due(true, M(2026, 12), 100, 120, '2026-11-01')).toBe(false);
  });
});

describe('what counts as a change of amount (Tst_ActualCorrection.TestAmountChange, Tst_BudgetCell.TestAmountToStore)', () => {
  const changes = (stored: unknown, typed: unknown): boolean => isAmountChange(read(stored), read(typed));

  it('R-BUD-25 the same number, a text that reads as it, the same amount once to the cent: no change; a cent is one', () => {
    expect(changes(90, 90)).toBe(false);
    expect(changes(90, '90')).toBe(false);
    expect(changes(90, 90.004)).toBe(false); // V-337
    expect(changes(90, 90.01)).toBe(true);
  });

  it('R-BUD-09, R-BUD-25 a blank and 0 differ, both ways; two blanks do not', () => {
    expect(changes(EMPTY, 0)).toBe(true);
    expect(changes(0, EMPTY)).toBe(true);
    expect(changes(EMPTY, '  ')).toBe(false);
  });

  it('R-BUD-09 a text that does not read is refused before any comparison (the Tracker counts it as a change, then refuses it)', () => {
    expect(typedAmount('abc').refusal?.code).toBe('BUD_AMOUNT_NOT_NUMERIC');
  });

  it('R-BUD-09 (V-337, AmountToStore) the amount stored is the amount typed to the cent, half away from zero', () => {
    expect(read(333.3333)).toBe(33333); // a new amount, to the cent
    expect(read(0.125)).toBe(13); // half a cent goes up
    expect(read(-0.125)).toBe(-13); // away from zero
    expect(read(90.004)).toBe(9000); // 90.004 typed over 90 stores 90
    expect(read(333.336)).toBe(33334); // typed again: to the cent
    expect(read(100.005)).toBe(10001);
    expect(read(-100.005)).toBe(-10001);
    expect(read(10.004)).toBe(1000);
    expect(read('1000.555')).toBe(100056);
    expect(read(0.1 + 0.2)).toBe(30); // what the form shows of a number (15 digits), not its binary tail
    expect(read(1.005)).toBe(101); // 1.005 is 1.00499999999999989 in binary: read on 15 digits it is 1.005
    expect(read(0)).toBe(0);
    expect(read(EMPTY)).toBeNull();
  });
});

describe('the words of the amounts (Tst_ActualCorrection.TestPrompt)', () => {
  it('R-BUD-25 an amount reads with its thousands and two decimals; no amount reads "(none)"', () => {
    expect(amountText(10000)).toBe('100.00');
    expect(amountText(123456789)).toBe('1,234,567.89');
    expect(amountText(null)).toBe('(none)');
    expect(amountText(undefined)).toBe('(none)');
    expect(amountText(-5050)).toBe('-50.50');
  });
});
