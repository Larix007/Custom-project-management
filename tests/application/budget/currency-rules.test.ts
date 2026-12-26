// The rules of the currencies one by one, through the use cases, with the cases of tests/Tst_Currency.bas
// (Dom_Currency.RateProblem, RateText, CurrencyToWrite; Dat_Currencies.DefaultCode, Codes).
import { beforeEach, describe, expect, it } from 'vitest';
import type { BudgetContext } from '../../../src/application/budget/context';
import { addCurrency, chooseDisplayCurrency, currencyRows, displayCurrency, offeredCurrencies, setDefaultCurrency, setRate } from '../../../src/application/budget/currencies';
import { defaultCurrency } from '../../../src/application/budget/forecast';
import { createRecord } from '../../../src/application/records/actions';
import { currencyToWrite, displayChoiceOf, rateText, typedRate, withDisplayChoice } from '../../../src/domain/budget/currency';
import { effective } from '../../../src/domain/data/effective';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture(); });
const message = (outcome: { ok: boolean; refusal?: { message: string } }): string => (outcome.ok ? '' : outcome.refusal!.message);

describe('the currencies, rule by rule (Tst_Currency)', () => {
  it('R-VAR-51 (Dat_Currencies.DefaultCode, Dom_Currency.DELIVERED_DEFAULT) the default currency is the setting Tracker_DefaultCurrency, USD when it is absent or blank; a new project counts in it', () => {
    expect(defaultCurrency(f.ctx())).toBe('USD');
    // Absent or blank: USD, the delivered default (the first code the pack protects).
    expect(defaultCurrency({ ...f.ctx(), settings: { get: <T,>(_key: string, fallback: T): T => fallback } as BudgetContext['settings'] })).toBe('USD');
    const before = createRecord(f.ws.store, 'project', { number: 'P-USD', name: 'Counts in USD' });
    if (!before.ok) throw new Error(before.refusal.message);
    expect(effective(f.ws.store, f.ws.settings, 'project', before.value, 'budgetCurrency')).toBe('USD');
    setRate(f.services, 'CAD', '0.8');
    expect(setDefaultCurrency(f.services, 'CAD').ok).toBe(true);
    expect(f.ws.settings.get('Tracker_DefaultCurrency', '')).toBe('CAD');
    expect(defaultCurrency(f.ctx())).toBe('CAD');
    // A project created now takes the default currency as its Budget Currency.
    const after = createRecord(f.ws.store, 'project', { number: 'P-CAD', name: 'Counts in CAD' });
    if (!after.ok) throw new Error(after.refusal.message);
    expect(effective(f.ws.store, f.ws.settings, 'project', f.ws.store.table('project').get(after.value.id)!, 'budgetCurrency')).toBe('CAD');
  });

  it('R-VAR-53 (Dom_Currency.RateProblem) a rate typed: blank is no rate, a number above zero is taken, anything else is refused with what was typed', () => {
    expect(typedRate('')).toEqual({ rate: null, refusal: null });
    expect(typedRate('1.35').refusal).toBeNull();
    expect(typedRate('1.35').rate).not.toBeNull();
    for (const typed of ['abc', '0', '-1']) {
      expect(message(setRate(f.services, 'CAD', typed))).toBe(`The rate must be a number above zero (1.35, 0.74...), or blank for no rate: '${typed}' is not one.`);
    }
    // A blank rate takes the rate away: the currency converts nothing any more.
    expect(setRate(f.services, 'CAD', '0.74').ok).toBe(true);
    expect(setRate(f.services, 'CAD', '').ok).toBe(true);
    expect(currencyRows(f.ctx()).find((row) => row.code === 'CAD')!.rate).toBe('(no rate)');
  });

  it('R-VAR-54 (Dom_Currency.RateText, Set_Currencies.ListRows) the list shows "1 (default)", "1 CAD = 0.74 USD" or "(no rate)", and which currency is the default', () => {
    expect(rateText('usd', 1, 'USD')).toBe('1 (default)');
    expect(rateText('CAD', 0.74, 'USD')).toBe('1 CAD = 0.74 USD');
    expect(rateText('CAD', null, 'USD')).toBe('(no rate)');
    addCurrency(f.services, 'EUR', '');
    setRate(f.services, 'CAD', '0.74');
    const rows = currencyRows(f.ctx());
    expect(rows.map((row) => [row.code, row.rate, row.isDefault])).toEqual([['USD', '1 (default)', true], ['CAD', '1 CAD = 0.74 USD', false], ['EUR', '(no rate)', false]]);
    // Updated On: the stamp of the last change of the row, as an ISO moment.
    expect(rows.find((row) => row.code === 'CAD')!.updatedOn).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  });

  it('R-VAR-58 (Dom_Currency.CurrencyToWrite) the currency a form writes on an activity: blank while it follows its project without an amount; written with an amount, another choice, or once it has its own', () => {
    // The five cases of Tst_Currency, in its order (stored, chosen, retained, has an amount).
    expect(currencyToWrite('', 'USD', 'USD', false)).toBeUndefined();
    expect(currencyToWrite('', 'USD', 'USD', true)).toBe('USD');
    expect(currencyToWrite('', 'cad', 'USD', false)).toBe('CAD');
    expect(currencyToWrite('CAD', 'USD', 'USD', false)).toBe('USD');
    expect(currencyToWrite('CAD', '', 'USD', false)).toBe('CAD');
  });

  it('R-VAR-60 (Dat_Currencies.Codes, IsKnown) the forms offer the currencies of the table in its order, without doubles, then the value a record already carries; an empty table offers USD and CAD', () => {
    addCurrency(f.services, 'EUR', '1.08');
    expect(offeredCurrencies(f.ctx())).toEqual(['USD', 'CAD', 'EUR']);
    // A value a record carries that the table no longer holds stays offered, at the end; one of the table is not doubled.
    expect(offeredCurrencies(f.ctx(), 'gbp')).toEqual(['USD', 'CAD', 'EUR', 'GBP']);
    expect(offeredCurrencies(f.ctx(), 'cad')).toEqual(['USD', 'CAD', 'EUR']);
    // The table absent or empty: the two delivered codes.
    const ctx = f.ctx();
    const emptied: BudgetContext = { ...ctx, reader: { ...ctx.reader, table: (entity: string) => (entity === 'currency' ? { ...ctx.reader.table(entity), all: () => [] } : ctx.reader.table(entity)) } as BudgetContext['reader'] };
    expect(offeredCurrencies(emptied)).toEqual(['USD', 'CAD']);
    expect(offeredCurrencies(emptied, 'eur')).toEqual(['USD', 'CAD', 'EUR']);
    // A value outside the list is refused in a closed column: a project cannot count in a currency the table does not hold.
    const refused = createRecord(f.ws.store, 'project', { number: 'P-X', name: 'Unknown currency', budgetCurrency: 'XXX' });
    expect(refused.ok).toBe(false);
  });
});

describe('the Budget shown in another currency (F-VAR-24)', () => {
  it('F-VAR-24 (Dom_Currency.DisplayChoiceOf, WithDisplayChoice: TestDisplayChoice) the choice is kept per project in one setting; a blank forgets it, the others stay', () => {
    let choices = withDisplayChoice('', 'P-100', 'cad');
    expect(choices).toBe('P-100=CAD');
    choices = withDisplayChoice(choices, 'P-200', 'EUR');
    expect([displayChoiceOf(choices, 'p-100'), displayChoiceOf(choices, 'P-200'), displayChoiceOf(choices, 'P-300')]).toEqual(['CAD', 'EUR', '']);
    choices = withDisplayChoice(choices, 'P-100', '');
    expect([displayChoiceOf(choices, 'P-100'), displayChoiceOf(choices, 'P-200')]).toEqual(['', 'EUR']);
  });

  it('F-VAR-24, R-VAR-59 a currency chosen in Budget Filters converts what is shown and makes the Budget read-only; one without a rate is refused and nothing changes; no amount stored is touched', () => {
    f.step(M(2026, 11), '120.50', { category: 'TOOLING' });
    const stored = f.entries().map((rec) => rec.amount);
    expect(displayCurrency(f.services, f.project.id)).toMatchObject({ project: 'USD', shown: 'USD', converted: false, readOnlyText: '' });
    // CAD has no rate yet: it cannot be chosen, in the words of the Tracker, and the Budget stays in USD.
    const refused = chooseDisplayCurrency(f.services, f.project.id, 'CAD');
    expect(message(refused)).toBe('CAD has no rate towards the default currency: nothing can be converted. Set its rate in Setup > Settings > Currencies... first.');
    expect(displayCurrency(f.services, f.project.id)!.converted).toBe(false);
    // With a rate: 1 CAD = 0.74 USD, so 1 USD = 1.3514 CAD, the factor of the banner.
    setRate(f.services, 'CAD', '0.74');
    expect(chooseDisplayCurrency(f.services, f.project.id, 'cad')).toEqual({ ok: true, text: 'CAD' });
    expect(f.ws.settings.get('Tracker_BudgetCurrency', '')).toBe('P-100=CAD');
    const shown = displayCurrency(f.services, f.project.id)!;
    expect(shown).toMatchObject({ project: 'USD', shown: 'CAD', converted: true, factorText: '1.3514' });
    expect(shown.readOnlyText).toBe('The Budget shows the amounts converted from USD to CAD: it is read-only. Choose USD as the Currency in Budget Filters... to enter amounts.');
    expect(f.entries().map((rec) => rec.amount)).toEqual(stored);
    // The choice is the one of this project and of this user: another project keeps its own currency.
    const other = createRecord(f.ws.store, 'project', { number: 'P-200', name: 'Beta' });
    if (!other.ok) throw new Error(other.refusal.message);
    expect(displayCurrency(f.services, other.value.id)).toMatchObject({ shown: 'USD', converted: false });
    // Choosing the currency of the project again forgets the choice: the Budget is typed again.
    expect(chooseDisplayCurrency(f.services, f.project.id, 'USD')).toEqual({ ok: true, text: 'USD' });
    expect(f.ws.settings.get('Tracker_BudgetCurrency', '')).toBe('');
    expect(displayCurrency(f.services, f.project.id)!.converted).toBe(false);
  });
});
