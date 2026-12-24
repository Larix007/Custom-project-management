// The lists of the budget, the keys of a line, the journal of the
// corrections and the warnings that never block, on a Tracker workspace.
// Oracles: Tst_Budget.bas (TestSuggestCategory, TestKeys), Tst_ActualCorrection.bas, Tst_LevelConvert.bas (DeleteWarning).
import { beforeEach, describe, expect, it } from 'vitest';
import { corrections, correctionText, projectCorrectionText, projectJournal } from '../../../src/application/budget/corrections';
import { saveEntry } from '../../../src/application/budget/entries';
import { defaultCurrency, projectCurrency, projectForecast, retainedValue } from '../../../src/application/budget/forecast';
import { budgetGrid } from '../../../src/application/budget/grid';
import { entryOfRec, projectEntries } from '../../../src/application/budget/ledger';
import { itemDeletionWarning } from '../../../src/application/budget/order-report';
import { closeMonth } from '../../../src/application/budget/periods';
import { leavesScope } from '../../../src/domain/budget/actuals';
import { freshWarnings } from '../../../src/application/budget/warnings';
import { currencyToWrite } from '../../../src/domain/budget/currency';
import { businessKey, granularity, structureKey, suggestValue } from '../../../src/domain/budget/entries';
import { scenarioNature } from '../../../src/domain/budget/options';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture(); });
const type = (n: number): string => f.partTypes[n]!.id;

describe('the lists and the keys of the budget (R-BUD-01..05)', () => {
  it('R-BUD-01, R-BUD-02, R-BUD-03 the scenarios, the budget types and the categories are lists of the pack, read by their roles', () => {
    const { lists, options } = f.ctx();
    expect(['BASELINE', 'FORECAST', 'ACTUAL'].map((value) => scenarioNature(lists, options.scenarios, value))).toEqual(['snapshot', 'computed', 'actual']);
    expect(lists.withRole('BUDGET_TYPE', 'default').map((value) => value.value)).toEqual(['MANAGED']);
    expect(lists.withRole('BUDGET_TYPE', 'reserved').map((value) => value.value)).toEqual(['UNKNOWN']);
    expect(lists.withRole('EXPENSE_CATEGORY', 'default').map((value) => value.value)).toEqual(['OTHER']);
    expect(lists.withRole('EXPENSE_CATEGORY', 'reserved').map((value) => value.value)).toEqual(['ADJUSTMENT']);
    // A reserved value is never offered for a typed entry.
    expect(saveEntry(f.services, f.step(M(2026, 12), '10', { type: 'MANAGED', category: 'ADJUSTMENT' }), { label: 'Entry' }).kind).toBe('refused');
  });

  it('R-BUD-04, R-SCH-98, C-SCH-58 a category is suggested by the name of the type; an item without a choice follows its type, then the default (TestSuggestCategory)', () => {
    const categories = f.ctx().lists.values('EXPENSE_CATEGORY').map((value) => value.value);
    expect(suggestValue('Tooling design', categories)).toBe('TOOLING');
    expect(suggestValue('Raw Material Allocation', categories)).toBe('RAW_MATERIALS');
    expect(suggestValue('Travel expenses', categories)).toBe('TRAVEL_EXPENSES');
    expect(suggestValue('PPAP', categories)).toBe('');
    const item = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100 });
    const dimension = (key: string) => f.ctx().options.ledger.dimensions.find((candidate) => candidate.key === key)!;
    expect(retainedValue(f.ctx(), f.get('activity', item.id), dimension('type'))).toBe('MANAGED');
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', item.id, { expenseCategory: 'TOOLING', budgetType: 'CAPITAL' }); });
    expect(projectForecast(f.services, f.project.id)!.entries[0]!.dims).toMatchObject({ type: 'CAPITAL', category: 'TOOLING' });
  });

  it('R-BUD-05, R-BUD-14, R-DAT-95 the key of a line, of a row, and the level an entry sits at', () => {
    saveEntry(f.services, f.step(M(2026, 12), '10', { type: 'managed', category: 'Tooling', line: f.x1.id }), { label: 'Entry' });
    const [entry] = projectEntries(f.ctx(), f.project.id);
    expect(entry).toMatchObject({ scenario: 'ACTUAL', month: M(2026, 12), amount: 1000, dims: { type: 'MANAGED', category: 'TOOLING', line: f.x1.id, item: '' } });
    const { options } = f.ctx();
    expect(structureKey(options, entry!)).toBe(`ACTUAL|MANAGED|TOOLING|${f.x1.id.toUpperCase()}|`);
    expect(businessKey(options, entry!)).toBe(`${structureKey(options, entry!)}|2026-12|v`);
    expect(options.ledger.dimensions[granularity(options, entry!)]!.key).toBe('line');
    expect(entryOfRec(f.ctx(), f.entries()[0]!)).toMatchObject({ id: f.entries()[0]!.id, amount: 1000 });
  });
});

describe('the journal of the corrections and the warnings (R-BUD-26, R-SCH-62)', () => {
  it('R-BUD-26, R-DAT-82 the corrections of a line and month, and of a project, the most recent first, deleted lines included', () => {
    const dims = { type: 'MANAGED', category: 'TOOLING' };
    saveEntry(f.services, f.step(M(2026, 11), '90', dims), { label: 'Entry' });
    expect(closeMonth(f.services, 'Close Month').ok).toBe(true);
    f.setToday('2026-12-11');
    expect(saveEntry(f.services, f.step(M(2026, 11), '95', dims), { label: 'Entry' }, { reason: 'late invoice' }).kind).toBe('written');
    f.setToday('2026-12-12');
    expect(saveEntry(f.services, f.step(M(2026, 11), '', dims), { label: 'Entry' }, { reason: 'booked twice' }).kind).toBe('written');
    const all = corrections(f.ctx(), f.project.id);
    expect(all.map((line) => [line.old, line.next, line.reason, line.by])).toEqual([[9500, null, 'booked twice', 'Ana'], [9000, 9500, 'late invoice', 'Ana']]);
    expect(correctionText(all[1]!)).toBe('2026-12-11 10:00  Ana  90.00 -> 95.00  (late invoice)');
    expect(corrections(f.ctx(), f.project.id, { entry: { scenario: 'ACTUAL', dims: { ...dims, line: '', item: '' } }, month: M(2026, 11) })).toHaveLength(2);
    expect(corrections(f.ctx(), f.project.id, { entry: { scenario: 'ACTUAL', dims: { ...dims, line: '', item: '' } }, month: M(2026, 10) })).toEqual([]);
  });

  it('F-BUD-21 (Tst_ActualCorrection.TestProjectList) the journal of a project, read-only: its heading, every correction with its month and its line, the most recent first, a blank line between two; none recorded is said', () => {
    expect(projectJournal(f.services, f.ctx(), f.project.id)).toEqual({
      title: 'Corrections of the Actuals',
      text: 'Project P-100: 0 correction(s) of a closed month, every line (deleted ones too), the most recent first.\n\nNo correction of a closed month was recorded for this project.',
    });
    const dims = { type: 'MANAGED', category: 'TOOLING' };
    saveEntry(f.services, f.step(M(2026, 11), '90', dims), { label: 'Entry' });
    expect(closeMonth(f.services, 'Close Month').ok).toBe(true);
    f.setToday('2026-12-11');
    saveEntry(f.services, f.step(M(2026, 11), '1095.5', dims), { label: 'Entry' }, { reason: 'late invoice' });
    f.setToday('2026-12-12');
    saveEntry(f.services, f.step(M(2026, 11), '', dims), { label: 'Entry' }, { reason: 'booked twice' });
    const journal = projectJournal(f.services, f.ctx(), f.project.id);
    expect(journal.text.split('\n')).toEqual([
      'Project P-100: 2 correction(s) of a closed month, every line (deleted ones too), the most recent first.',
      '',
      '2026-12-12 10:00  Ana  Nov 2026  MANAGED | TOOLING',
      '    1,095.50 -> (none)  (booked twice)',
      '',
      '2026-12-11 10:00  Ana  Nov 2026  MANAGED | TOOLING',
      '    90.00 -> 1,095.50  (late invoice)',
    ]);
    expect(projectCorrectionText({ ...corrections(f.ctx(), f.project.id)[0]!, on: '' })).toMatch(/^\(no date\) {2}Ana {2}Nov 2026/);
  });

  it('R-SCH-62 deleting activities that hold a budget is warned about, never blocked; a warning is said once per key and session (DeleteWarning)', () => {
    const plain = f.activity({ transition: f.x1.id, type: type(0) });
    const costed = f.activity({ transition: f.x1.id, type: type(1), forecastedTotalCost: 100 });
    const cancelled = f.activity({ transition: f.x2.id, type: type(0), status: 'CANCELLED', cancellationJustification: 'dropped' });
    saveEntry(f.services, f.step(M(2026, 12), '10', { type: 'MANAGED', category: 'TOOLING', item: cancelled.id }), { label: 'Entry' });
    expect(itemDeletionWarning(f.services, [plain.id])).toBe('');
    expect(itemDeletionWarning(f.services, [costed.id])).toBe(
      'Deleting it also takes its budget out of the totals, actual and baseline included. To keep it, cancel the activity instead (Status = Cancelled): '
      + 'the actual and the baseline stay; the forecast no longer counts, its past months included.');
    expect(itemDeletionWarning(f.services, [plain.id, costed.id])).toContain('cancel them instead');
    expect(itemDeletionWarning(f.services, [cancelled.id])).toBe('Deleting it also takes its budget out of the totals, actual and baseline included.');
    expect(itemDeletionWarning(f.services, [plain.id, costed.id], true)).toBe(
      'Deleting them also takes their budget out of the totals, actual and baseline included. To keep it, choose Convert: the past stays on the old activities.');
    const warning = { key: `delete:${costed.id}`, code: 'BUD_DELETE', text: itemDeletionWarning(f.services, [costed.id]) };
    expect(freshWarnings(f.ws, [warning])).toHaveLength(1);
    expect(freshWarnings(f.ws, [warning])).toHaveLength(0);
  });
});

describe('the currency of the report (R-VAR-48, R-VAR-61)', () => {
  it('R-VAR-48, R-VAR-61, R-SCH-97 every amount of a project reads in its budget currency: the typed entries as typed, the forecast of an activity in another currency converted to the cent', () => {
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('currency', 'CAD', { rate: '0.74' }); });
    const item = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45, currency: 'CAD' });
    // R-SCH-97: an amount keeps the currency it was typed in.
    expect(f.get('activity', item.id).currency).toBe('CAD');
    // Tst_Currency (CurrencyToWrite): what a form writes.
    expect(currencyToWrite('', 'USD', 'USD', false)).toBeUndefined();
    expect(currencyToWrite('', 'USD', 'USD', true)).toBe('USD');
    expect(currencyToWrite('', 'cad', 'USD', false)).toBe('CAD');
    expect(currencyToWrite('CAD', 'USD', 'USD', false)).toBe('USD');
    expect(currencyToWrite('CAD', '', 'USD', false)).toBe('CAD');
    saveEntry(f.services, f.step(M(2026, 12), '50'), { label: 'Entry' });
    const grid = budgetGrid(f.services, { project: f.project.id, scenarios: ['FORECAST', 'ACTUAL'], from: M(2026, 12), to: M(2027, 12), total: true })!;
    expect(grid.currency).toBe('USD');
    // 1,000.00 CAD at 0.74: the months add up to 740.00 exactly, the cents of the rounding on the last month.
    expect(grid.rows.slice(0, 2).map((row) => row.amounts.total)).toEqual([74000, 5000]);
    expect(projectForecast(f.services, f.project.id)!.entries.map((entry) => entry.amount).reduce((a, b) => a + b, 0)).toBe(74000);
    // The currency of an item is written with its first amount, by the store, whatever the surface; without an amount it keeps following its project.
    const plain = f.activity({ transition: f.x2.id, type: type(0) });
    expect(f.get('activity', plain.id).currency ?? '').toBe('');
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('activity', plain.id, { forecastedTotalCost: 5000 }); });
    expect(f.get('activity', plain.id).currency).toBe('USD');
  });
});

describe('what the pack configures (C-BUD, C-VAR)', () => {
  it('C-BUD-14, C-BUD-15, C-BUD-16, C-BUD-17, C-BUD-18, C-BUD-19, C-BUD-38 the periods, the scenarios and the lists are options of the pack, edited in the application', () => {
    const { options, lists } = f.ctx();
    expect(options.periods).toEqual({ closedThroughSetting: 'Tracker_ActualsClosedThrough', openMonthsMax: 2, offerFromDay: 20 });
    expect(options.scenarios).toEqual({ list: 'ENTRY_TYPE', roles: { computed: 'forecast', actual: 'actual', snapshot: 'baseline' } });
    expect(lists.values('ENTRY_TYPE').map((value) => value.value)).toEqual(['BASELINE', 'FORECAST', 'ACTUAL']);
    expect(lists.values('BUDGET_TYPE').map((value) => value.value)).toEqual(['MANAGED', 'CAPITAL', 'UNKNOWN']);
    expect(lists.values('EXPENSE_CATEGORY')).toHaveLength(8);
    expect(['entered', 'derived', 'adjustment'].map((role) => lists.withRole('SOURCE_TYPE', role).map((value) => value.value))).toEqual([['MANUAL'], ['DERIVED'], ['ADJUSTMENT']]);
    // The setting is a setting of the workspace like any other: changed, it moves the closed months at once.
    f.ws.settings.set('Tracker_ActualsClosedThrough', '2026-10');
    expect(saveEntry(f.services, f.step(M(2026, 10), '10'), { label: 'Entry' })).toMatchObject({ kind: 'ask', question: 'reason' });
  });

  it('C-BUD-05, C-BUD-20, C-BUD-21, C-BUD-22, C-BUD-23, C-BUD-24, C-BUD-28, C-BUD-36, C-BUD-42, C-BUD-43, C-BUD-57 the forecast, the tree and the orders read their fields, roles and limits from the pack', () => {
    const { options, lists } = f.ctx();
    expect(options.forecast).toMatchObject({
      fields: { cost: 'forecastedTotalCost', estimate: 'estimatedCost', mode: 'spreadMode', currency: 'currency', dimensions: { type: 'budgetType', category: 'expenseCategory' } },
      modeList: 'SPREAD_MODE', modeRoles: { start: 'start', end: 'end', even: 'even', manual: 'manual' }, countsRemainingDays: true,
    });
    expect(lists.values('SPREAD_MODE').map((value) => [value.value, lists.label('SPREAD_MODE', value.value)])).toEqual([['START', 'Start'], ['END', 'End'], ['EQUAL', 'Even'], ['MANUAL', 'Manual']]);
    expect(lists.withRole('SPREAD_MODE', 'default').map((value) => value.value)).toEqual(['EQUAL']);
    expect(options.tree).toEqual({ levels: ['line', 'type', 'category', 'item'], maxColumns: 53, detailedMonths: 12, listOrder: ['type'], lastRole: 'reserved' });
    expect(lists.withRole('PO_STATUS', 'closed').map((value) => value.value)).toEqual(['CLOSED', 'CANCELLED']);
    const typeFields = f.ws.store.entityDef('activityType')!.fields.map((field) => field.key);
    expect(typeFields).toEqual(expect.arrayContaining(['defaultBudgetType', 'defaultExpenseCategory', 'defaultLeadTime']));
    // The labels of the rows and the headers of the columns are texts of the pack.
    expect(f.ws.i18n.t('budget.tree.none.line')).toBe('Project level');
    expect(f.ws.i18n.t('budget.tree.notBrokenDown.item')).toBe('Not broken down to activity');
    // The PN Levels come in the order of their table.
    f.activity({ transition: f.x2.id, type: type(0), forecastedTotalCost: 100 });
    f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100 });
    const grid = budgetGrid(f.services, { project: f.project.id, scenarios: ['FORECAST'], from: M(2026, 12), to: M(2027, 12), depth: 1 })!;
    expect(grid.rows.map((row) => row.label)).toEqual(['P/N 0332417130', 'P/N 0332417131']);
  });

  it('C-BUD-26, C-BUD-27, C-VAR-07, C-VAR-08, C-VAR-09, C-VAR-10, C-VAR-11, C-VAR-60 the currencies: their table, the default one, the one an empty value reads as, where their use is checked', () => {
    const { options } = f.ctx();
    expect(options.currencies).toMatchObject({
      entity: 'currency', fields: { rate: 'rate' }, defaultSetting: 'Tracker_DefaultCurrency', displaySetting: 'Tracker_BudgetCurrency', protectedCodes: ['USD'], projectField: 'budgetCurrency',
    });
    expect(options.currencies!.usedBy!.map((use) => use.entity)).toEqual(['project', 'activity', 'purchaseOrder', 'sourcing', 'quote']);
    expect(f.ws.store.table('currency').all().map((rec) => [rec.id, rec.rate ?? null])).toEqual([['USD', '1'], ['CAD', null]]);
    expect(defaultCurrency(f.ctx())).toBe('USD');
    expect(projectCurrency(f.ctx(), f.project.id)).toBe('USD');
  });
});

describe('an entry that leaves its scope (R-BUD-18, Dom_BudgetCell.LeaveQuestion)', () => {
  it('R-BUD-18 an entry moved off its activity or PN Level for a level above is asked about; one that keeps a scope is not', () => {
    const { options } = f.ctx();
    const on = (dims: Record<string, string>) => ({ dims: { type: 'MANAGED', category: '', line: '', item: '', ...dims } });
    expect(leavesScope(options, on({ item: 'a1', category: 'TOOLING' }), on({ category: 'TOOLING' }))).toEqual({ from: 'item', to: 'category' });
    expect(leavesScope(options, on({ line: 'x1' }), on({}))).toEqual({ from: 'line', to: 'type' });
    expect(leavesScope(options, on({ item: 'a1' }), on({ line: 'x1' }))).toBeNull();
    expect(leavesScope(options, on({ category: 'TOOLING' }), on({}))).toBeNull();
    const { t } = f.ws.i18n;
    expect(t('budget.leave.question', { scope: 'activity', label: '0332417130 - Tooling', level: t('budget.leave.level.category', { value: 'TOOLING' }) })).toBe(
      'This entry is on the activity "0332417130 - Tooling".\n\nSaving takes it off this activity: the entry will move to the category level (TOOLING).\n\nMove the entry?');
  });
});
