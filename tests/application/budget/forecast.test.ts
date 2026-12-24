// The computed scenario, the spread tool, the write-back, the currencies and the periods on a Tracker workspace.
// Oracles: tests/Tst_Forecast.bas, Tst_ForecastEdit.bas, Tst_ForecastCopy.bas, Tst_Currency.bas, Tst_BudgetPeriod.bas.
import { beforeEach, describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { addCurrency, chooseDisplayCurrency, currencyRows, deleteCurrencies, displayCurrency, offeredCurrencies, setDefaultCurrency, setRate } from '../../../src/application/budget/currencies';
import { saveEntry } from '../../../src/application/budget/entries';
import { materializeForecast } from '../../../src/application/budget/export';
import { defaultCurrency, itemTotals, projectForecast } from '../../../src/application/budget/forecast';
import { budgetGrid, cellState } from '../../../src/application/budget/grid';
import { closeMonth, monthOffered, periodStatus, reopenMonth } from '../../../src/application/budget/periods';
import { cellAnswer, saveSpread, spreadOf, writeForecastMonths } from '../../../src/application/budget/spread-tool';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture(); });
const months = (): [string | null, number][] => projectForecast(f.services, f.project.id)!.entries.map((entry) => [entry.month, entry.amount]);
const type = (n: number): string => f.partTypes[n]!.id;

describe('the computed scenario (R-BUD-27..38, R-DAT-58..67)', () => {
  it('F-BUD-22, R-BUD-28, R-BUD-31, R-BUD-36 an item counts with a cost unless cancelled or deleted; without a date its cost is not dated', () => {
    const dated = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45, spreadMode: 'END' });
    const undated = f.activity({ transition: f.x1.id, type: type(1), forecastedTotalCost: 5000 });
    f.activity({ transition: f.x2.id, type: type(0), forecastedTotalCost: 7000, status: 'CANCELLED', cancellationJustification: 'dropped' });
    f.activity({ transition: f.x2.id, type: type(1) });
    expect(months()).toEqual([[M(2027, 3), 100000], [null, 5000]]);
    const forecast = projectForecast(f.services, f.project.id)!;
    expect(forecast.entries[0]!.dims).toMatchObject({ type: 'MANAGED', item: dated.id, line: '' });
    // R-DAT-70: the computation follows the data.
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', undated.id, { forecastedCompletionDate: '2027-05-10', leadTime: 0 }); });
    expect(months()).toEqual([[M(2027, 3), 100000], [M(2027, 5), 5000]]);
    f.ws.store.softDelete('activity', [dated.id], { label: 'Delete' });
    expect(months()).toEqual([[M(2027, 5), 5000]]);
  });

  it('R-BUD-32 the even mode weighs the first and the last month by their days (V-265: 61.22, 632.65, 306.13)', () => {
    f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    expect(months()).toEqual([[M(2027, 1), 6122], [M(2027, 2), 63265], [M(2027, 3), 30613]]);
  });

  it('R-BUD-27, R-DAT-59 a negative cost typed is refused; the cost follows the estimate until it is changed by hand', () => {
    const refused = f.ws.store.tryTx({ label: 'x' }, (w) => w.insert('activity', { project: f.project.id, transition: f.x1.id, type: type(0), forecastedTotalCost: -100 }));
    expect(refused.ok ? '' : refused.refusal.message).toBe('Forecasted Cost cannot be negative.');
    const a = f.activity({ transition: f.x1.id, type: type(0), estimatedCost: 40000 });
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(40000);
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', a.id, { estimatedCost: 50000 }); });
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(50000);
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', a.id, { forecastedTotalCost: 45000 }); });
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', a.id, { estimatedCost: 60000 }); });
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(45000);
  });

  it('R-BUD-37, R-BUD-38, R-DAT-55 an item in another currency is converted to the cent; without a rate it is left out and named', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45, currency: 'CAD' });
    expect(months()).toEqual([]);
    const none = projectForecast(f.services, f.project.id)!;
    expect(none.noRate.map((item) => item.codes)).toEqual([['CAD']]);
    expect(none.noRate[0]!.label).toContain('(CAD)');
    expect(refusalText(f.ws.i18n, itemTotals(f.ctx(), f.get('activity', a.id), f.project.id).problem!)).toBe('CAD has no rate towards the default currency: nothing can be converted. Set its rate in Setup > Settings > Currencies... first.');
    expect(setRate(f.services, 'CAD', '0.74').ok).toBe(true);
    // 61.22, 632.65, 306.13 CAD at 0.74: the months add up to 740.00 exactly.
    const converted = months();
    expect(converted.reduce((total, [, amount]) => total + amount, 0)).toBe(74000);
    expect(converted.map(([month]) => month)).toEqual([M(2027, 1), M(2027, 2), M(2027, 3)]);
    expect(itemTotals(f.ctx(), f.get('activity', a.id), f.project.id)).toMatchObject({ retained: 74000, spreadTotal: 74000, notDated: 0, currency: 'USD' });
  });
});

describe('the spread tool and the write-back (R-BUD-40..45, R-DAT-76..78)', () => {
  it('F-BUD-49, R-BUD-41, R-BUD-42 the tool opens on what the former mode spread; OK writes the lines, the manual mode and the Total in one gesture', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    const view = spreadOf(f.ctx(), a.id)!;
    expect(view).toMatchObject({ kind: 'even', percent: false, target: 100000, currency: 'USD' });
    expect(view.lines.map((line) => line.value)).toEqual([6122, 63265, 30613]);
    expect(view.months.map((month) => month.month)).toEqual([M(2027, 1), M(2027, 2), M(2027, 3)]);
    const before = f.ws.store.undoStack().length;
    const saved = saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '700' }, { month: M(2027, 2), text: '' }, { month: M(2027, 3), text: '500' }], percent: false }, 'Spread');
    expect(saved).toEqual({ ok: true, cost: 120000, lines: 2 });
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.get('activity', a.id)).toMatchObject({ spreadMode: 'MANUAL', forecastedTotalCost: 120000 });
    expect(months()).toEqual([[M(2027, 1), 70000], [M(2027, 3), 50000]]);
    const percents = saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '60 %' }, { month: M(2027, 2), text: '30' }], percent: true, total: '1000' }, 'Spread');
    expect(percents).toEqual({ ok: true, cost: 100000, lines: 2 });
    expect(months()).toEqual([[M(2027, 1), 60000], [M(2027, 2), 30000], [null, 10000]]);
    expect(spreadOf(f.ctx(), a.id)).toMatchObject({ kind: 'manual', percent: true });
    const over = saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '60' }, { month: M(2027, 2), text: '50' }], percent: true }, 'Spread');
    expect(over.ok ? '' : over.refusal.message).toContain('the months cannot add up to more than 100 % (they add up to 110.00 %)');
    const bad = saveSpread(f.services, a.id, { entries: [{ month: M(2027, 3), text: 'x' }], percent: false }, 'Spread');
    expect(bad.ok ? '' : bad.refusal.message).toBe('Mar 2027: "x" is not a number.');
  });

  it('R-BUD-43 typing a cell of the computed scenario: the answers in the order of the Tracker, word for word', () => {
    const auto = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    const manual = f.activity({ transition: f.x1.id, type: type(1), forecastedTotalCost: 100000, spreadMode: 'MANUAL' });
    const text = (cell: Parameters<typeof cellAnswer>[1]): string => { const answer = cellAnswer(f.services, cell); return answer.kind === 'write' ? 'write' : `${answer.kind}: ${answer.refusal.message}`; };
    expect(text({ items: [auto.id], rollup: true, column: 'month' })).toBe('list: This row adds up the forecast of the rows below it: the forecast of an activity is typed on its own line, one month at a time, or changed in its form.');
    expect(text({ items: [auto.id, manual.id], column: 'month' })).toBe('list: This line adds up 2 activities of the same type on the same PN Level: the forecast of each one is changed in its own form.');
    expect(text({ items: [], column: 'month' })).toBe('refuse: No activity of this line can be opened from the Budget (no Activity ID): open it from the Schedule.');
    expect(text({ items: [auto.id], column: 'month' })).toBe('item: This activity spreads its cost automatically (Even): its months follow its dates and its Forecasted Cost, they are not typed.\n\nTo type its months, choose Manual in its Spread Mode.');
    expect(text({ items: [manual.id], column: 'notDated' })).toBe('item: Not dated is what the months of the manual spread leave of the Forecasted Cost: it follows the months, it is not typed.');
    expect(text({ items: [manual.id], column: 'other' })).toContain('item: This column adds up several months: the forecast of an activity is typed one month at a time.');
    expect(text({ items: [manual.id], column: 'month' })).toBe('write');
    saveSpread(f.services, manual.id, { entries: [{ month: M(2027, 1), text: '50' }], percent: true }, 'Spread');
    expect(text({ items: [manual.id], column: 'month' })).toContain('item: This activity spreads its cost in percentages of its Forecasted Cost: the Budget takes amounts only.');
    const other = f.activity({ transition: f.x2.id, type: type(1), forecastedTotalCost: 100, spreadMode: 'MANUAL', currency: 'CAD' });
    expect(text({ items: [other.id], column: 'month' })).toBe('item: This activity is in CAD and the Budget shows its forecast converted to USD: its months are typed in CAD, in Spread... of the activity.');
  });

  it('R-BUD-44, R-BUD-45 a month typed edits the activity: its line replaced, its cost following (1,000 with 200 dated, 300 typed: 1,100), in one gesture', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, spreadMode: 'MANUAL' });
    saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '200' }], percent: false }, 'Spread');
    expect(months()).toEqual([[M(2027, 1), 20000], [null, 80000]]);
    const before = f.ws.store.undoStack().length;
    expect(writeForecastMonths(f.services, [{ item: a.id, month: M(2027, 1), amount: '300' }], 'Forecast').ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(110000);
    expect(months()).toEqual([[M(2027, 1), 30000], [null, 80000]]);
    // Several cells: all or nothing, the reason of the cell refused given.
    const auto = f.activity({ transition: f.x1.id, type: type(1), forecastedTotalCost: 100, forecastedCompletionDate: '2027-03-15' });
    const refused = writeForecastMonths(f.services, [{ item: a.id, month: M(2027, 2), amount: 50 }, { item: auto.id, month: M(2027, 2), amount: 50 }], 'Forecast');
    expect(refused.ok ? '' : refused.refusal.message).toContain('This activity spreads its cost automatically (Even)');
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(110000);
    expect(writeForecastMonths(f.services, [{ item: a.id, month: M(2027, 1), amount: '' }, { item: a.id, month: M(2027, 4), amount: 0 }], 'Forecast').ok).toBe(true);
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(80000);
    f.ws.store.undo();
    expect(f.get('activity', a.id).forecastedTotalCost).toBe(110000);
  });

  it('F-BUD-48, R-BUD-39, R-DAT-72..74 the materialised copy: one derived row per activity and month plus the not dated, updated in place, never read back', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    f.activity({ transition: f.x1.id, type: type(1), forecastedTotalCost: 5000 });
    saveEntry(f.services, f.step(M(2026, 12), 10), { label: 'Budget Entry' });
    expect(materializeForecast(f.services, 'Copy')).toEqual({ added: 4, updated: 0, removed: 0, unchanged: 0 });
    const derived = f.entries().filter((rec) => rec.sourceType === 'DERIVED');
    expect(derived.map((rec) => [rec.entryType, rec.periodMonth ?? null, rec.amount])).toEqual([['FORECAST', M(2027, 1), 6122], ['FORECAST', M(2027, 2), 63265], ['FORECAST', M(2027, 3), 30613], ['FORECAST', null, 5000]]);
    expect(materializeForecast(f.services, 'Copy')).toEqual({ added: 0, updated: 0, removed: 0, unchanged: 4 });
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', a.id, { spreadMode: 'END' }); });
    expect(materializeForecast(f.services, 'Copy')).toEqual({ added: 0, updated: 1, removed: 2, unchanged: 1 });
    expect(months()).toEqual([[M(2027, 3), 100000], [null, 5000]]);
    expect(f.entries().filter((rec) => rec.sourceType !== 'DERIVED')).toHaveLength(1);
  });
});

describe('the currencies (R-DAT-51..57, R-VAR-49..60)', () => {
  it('F-VAR-19, F-VAR-20, F-VAR-21, C-VAR-12, C-VAR-59, R-VAR-52..54, R-DAT-53 a code of three letters, a rate above zero, the list as the Tracker shows it', () => {
    expect(defaultCurrency(f.ctx())).toBe('USD');
    const message = (outcome: { ok: boolean; refusal?: { message: string } }): string => (outcome.ok ? '' : outcome.refusal!.message);
    expect(message(addCurrency(f.services, '', ''))).toBe('Type the code of the currency (three letters: EUR, GBP...).');
    expect(message(addCurrency(f.services, 'xx', ''))).toBe("A currency code has three letters (USD, CAD, EUR...): 'XX' is not one.");
    expect(message(addCurrency(f.services, 'U$D', ''))).toBe("A currency code has three letters A to Z: 'U$D' is not one.");
    expect(message(addCurrency(f.services, 'cad', ''))).toBe('CAD is already in the list.');
    expect(message(addCurrency(f.services, 'EUR', '-1'))).toBe("The rate must be a number above zero (1.35, 0.74...), or blank for no rate: '-1' is not one.");
    expect(addCurrency(f.services, ' eur ', '1.08')).toEqual({ ok: true, text: 'EUR added to the currencies.' });
    expect(setRate(f.services, 'CAD', '0.74')).toEqual({ ok: true, text: 'Rate saved: 1 CAD = 0.74 USD.' });
    expect(message(setRate(f.services, 'USD', '2'))).toBe('USD is the default currency: its rate is always 1. To change it, make another currency the default (Set as Default).');
    expect(currencyRows(f.ctx()).map((row) => [row.code, row.rate, row.isDefault])).toEqual([['USD', '1 (default)', true], ['CAD', '1 CAD = 0.74 USD', false], ['EUR', '1 EUR = 1.08 USD', false]]);
    expect(offeredCurrencies(f.ctx(), 'gbp')).toEqual(['USD', 'CAD', 'EUR', 'GBP']);
  });

  it('F-VAR-23, C-VAR-13, R-DAT-57, R-VAR-56 Set as Default rebases every rate in one gesture; a currency without a rate stays without', () => {
    addCurrency(f.services, 'EUR', '1.08');
    addCurrency(f.services, 'GBP', '');
    const none = setDefaultCurrency(f.services, 'CAD');
    expect(none.ok ? '' : none.refusal.message).toBe('CAD has no rate: give it one first (Edit...), so that the other rates can be recomputed against it.');
    setRate(f.services, 'CAD', '0.8');
    const before = f.ws.store.undoStack().length;
    expect(setDefaultCurrency(f.services, 'CAD')).toEqual({ ok: true, text: 'CAD is now the default currency; the rates were recomputed against it.' });
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(currencyRows(f.ctx()).map((row) => [row.code, row.rate])).toEqual([['USD', '1 USD = 1.25 CAD'], ['CAD', '1 (default)'], ['EUR', '1 EUR = 1.35 CAD'], ['GBP', '(no rate)']]);
    f.ws.store.undo();
    expect(defaultCurrency(f.ctx())).toBe('USD');
    expect(currencyRows(f.ctx())[1]).toMatchObject({ code: 'CAD', rate: '1 CAD = 0.8 USD' });
  });

  it('F-VAR-22, R-VAR-55 the default currency, the protected one and a currency in use are not deleted; the refusal lists every one', () => {
    addCurrency(f.services, 'EUR', '');
    addCurrency(f.services, 'GBP', '');
    f.activity({ transition: f.x1.id, type: type(0), currency: 'EUR', forecastedTotalCost: 100 });
    setRate(f.services, 'CAD', '0.8');
    setDefaultCurrency(f.services, 'CAD');
    const refused = deleteCurrencies(f.services, ['CAD', 'USD', 'EUR', 'GBP']);
    expect(refused.ok ? '' : refused.refusal.message).toBe('Nothing was deleted: a currency in use, or the default one, cannot be deleted.\n\n'
      + '- CAD is the default currency.\n- USD is the currency a blank value reads as.\n- EUR is used by 1 activity(ies).');
    expect(deleteCurrencies(f.services, ['GBP'])).toEqual({ ok: true, text: 'GBP deleted from the currencies.' });
    const direct = f.ws.store.tryTx({ label: 'x' }, (w) => { w.remove('currency', 'EUR'); });
    expect(direct.ok ? '' : direct.refusal.message).toBe('EUR is used by 1 activity(ies).');
  });

  it('R-SCH-14, R-SMX-58, R-DAT-56, R-VAR-62 the budget currency of a project is locked once it has entries; the computed forecast does not count', () => {
    f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100 });
    expect(f.ws.store.tryTx({ label: 'x' }, (w) => { w.update('project', f.project.id, { budgetCurrency: 'CAD' }); }).ok).toBe(true);
    f.ws.store.undo();
    saveEntry(f.services, f.step(M(2026, 12), 10), { label: 'Budget Entry' });
    const locked = f.ws.store.tryTx({ label: 'x' }, (w) => { w.update('project', f.project.id, { budgetCurrency: 'CAD' }); });
    expect(locked.ok ? '' : locked.refusal.message).toBe('Validation failed: the budget currency of project P-100 cannot change from USD to CAD: the project already has 1 budget entry in USD, and the tracker converts nothing.');
  });

  it('C-VAR-14, R-VAR-59 the budget shown in another currency is read-only; a currency without a rate cannot be chosen', () => {
    saveEntry(f.services, f.step(M(2026, 12), 100), { label: 'Budget Entry' });
    const refused = chooseDisplayCurrency(f.services, f.project.id, 'CAD');
    expect(refused.ok ? '' : refused.refusal.message).toContain('CAD has no rate towards the default currency');
    setRate(f.services, 'CAD', '0.8');
    expect(chooseDisplayCurrency(f.services, f.project.id, 'CAD').ok).toBe(true);
    expect(displayCurrency(f.services, f.project.id)).toMatchObject({ project: 'USD', shown: 'CAD', converted: true, factorText: '1.25', readOnlyText: 'The Budget shows the amounts converted from USD to CAD: it is read-only. Choose USD as the Currency in Budget Filters... to enter amounts.' });
    const grid = budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: M(2026, 11), to: M(2026, 12) })!;
    expect(grid.currency).toBe('CAD');
    expect(grid.rows.at(-1)!.amounts.total).toBe(12500);
    expect(cellState(f.services, grid, grid.rows.at(-1)!, grid.columns[1]!, f.project.id)).toBe('locked');
    chooseDisplayCurrency(f.services, f.project.id, 'USD');
    expect(displayCurrency(f.services, f.project.id)).toMatchObject({ shown: 'USD', converted: false });
  });

  it('R-VAR-59 (Dom_Currency.ConvertedEntries) each entry is converted on its own to the cent, half to even, THEN added up: the total is the sum of what the cells show', () => {
    // 1 USD = 0.5 CAD. 0.01 -> 0.005 -> 0.00; 0.03 -> 0.015 -> 0.02; 0.05 -> 0.025 -> 0.02; 2.25 -> 1.125 -> 1.12 (VBA Round: to the even cent).
    setRate(f.services, 'CAD', '2');
    const typed: [string, string][] = [['TOOLING', '0.01'], ['QUALITY', '0.03'], ['OTHER', '0.05'], ['ENGINEERING', '2.25']];
    for (const [category, amount] of typed) expect(saveEntry(f.services, f.step(M(2026, 12), amount, { type: 'MANAGED', category }), { label: 'Budget Entry' }).kind).toBe('written');
    expect(chooseDisplayCurrency(f.services, f.project.id, 'CAD').ok).toBe(true);
    expect(displayCurrency(f.services, f.project.id)).toMatchObject({ converted: true, factorText: '0.5' });
    const grid = budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: M(2026, 11), to: M(2026, 12), total: true })!;
    const leaves = grid.rows.filter((row) => row.role === 'direct');
    expect(leaves.map((row) => row.amounts.total).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 2, 2, 112]);
    // 2.34 converted as one amount would show 1.17: the total adds up the cells, 1.16.
    expect(grid.rows[0]).toMatchObject({ role: 'total' });
    expect(grid.rows[0]!.amounts.total).toBe(116);
    // The entries themselves are untouched: back in USD the total is 2.34.
    chooseDisplayCurrency(f.services, f.project.id, 'USD');
    expect(budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: M(2026, 11), to: M(2026, 12), total: true })!.rows[0]!.amounts.total).toBe(234);
  });
});

describe('the periods of the actuals (R-BUD-21..24)', () => {
  it('F-BUD-17, F-BUD-18, R-BUD-23 Close Month closes the oldest open month that has ended; Reopen Month the newest closed one, never beyond two open months', () => {
    expect(periodStatus(f.services)).toMatchObject({ current: M(2026, 12), closedThrough: M(2026, 10), toClose: M(2026, 11), toReopen: null, text: 'Actuals closed through: Oct 2026' });
    const none = reopenMonth(f.services);
    expect(none.ok ? '' : none.refusal.message).toBe('Nothing to reopen: two months at most are open, the current month and the one before (Nov 2026 and Dec 2026), and Oct 2026 stays closed.');
    expect(closeMonth(f.services)).toMatchObject({ ok: true, month: M(2026, 11), text: 'Actuals closed through Nov 2026 by Ana (Close Month).' });
    expect(periodStatus(f.services)!.stateOf(M(2026, 11))).toBe('closed');
    const again = closeMonth(f.services);
    expect(again.ok ? '' : again.refusal.message).toContain('Nothing to close: the oldest open month is Dec 2026');
    expect(saveEntry(f.services, f.step(M(2026, 11), 10), { label: 'Budget Entry' })).toMatchObject({ kind: 'ask', question: 'reason' });
    expect(reopenMonth(f.services)).toMatchObject({ ok: true, month: M(2026, 11), closedThrough: M(2026, 10) });
    expect(saveEntry(f.services, f.step(M(2026, 11), 10), { label: 'Budget Entry' }).kind).toBe('written');
    f.ws.store.undo();
    f.ws.store.undo();
    expect(periodStatus(f.services)!.closedThrough).toBe(M(2026, 11));
  });

  it('F-BUD-19, R-BUD-24 from the 20th the previous month still open is offered for closing, once per month and per session', () => {
    expect(monthOffered(f.services)).toBeNull();
    f.setToday('2026-12-20');
    expect(monthOffered(f.services)).toBe(M(2026, 11));
    expect(monthOffered(f.services)).toBeNull();
  });
});
