// The data rules of the Tracker around the budget, read on a Tracker workspace
// (inventory 02, sections H to K): currencies, the copy of the forecast, the
// manual spread, the adjustments read with the budget, the journal of the
// corrections that follows its line, the versions of the budget baseline.
// Oracles: Tst_Currency.bas, Tst_ForecastCopy.bas, Tst_ManualSpread.bas,
// Tst_BudgetAdjust.bas, Tst_GroupAdjust.bas, Tst_ActualCorrection.bas.
import { beforeEach, describe, expect, it } from 'vitest';
import { saveSubtotal, type SubtotalCell } from '../../../src/application/budget-adjust/group';
import { adjustmentList, offTargetNoticeOf } from '../../../src/application/budget-adjust/overview';
import { saveTotal } from '../../../src/application/budget-adjust/total';
import { isAdjustmentRec } from '../../../src/application/budget/adjustments';
import { corrections } from '../../../src/application/budget/corrections';
import { addCurrency, currencyRows, setDefaultCurrency, setRate } from '../../../src/application/budget/currencies';
import { saveEntry } from '../../../src/application/budget/entries';
import { materializeForecast } from '../../../src/application/budget/export';
import { projectForecast } from '../../../src/application/budget/forecast';
import { closeMonth } from '../../../src/application/budget/periods';
import { saveSpread, spreadOf } from '../../../src/application/budget/spread-tool';
import { applyRevision, startRevision, updateDraft } from '../../../src/application/budget-versions/revisions';
import type { AdjNode } from '../../../src/domain/budget-adjust/group';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture('2026-11-10'); });
const nov = M(2026, 11);
const dec = M(2026, 12);
const type = (n: number): string => f.partTypes[n]!.id;
const months = (): [string | null, number][] => projectForecast(f.services, f.project.id)!.entries.map((entry) => [entry.month, entry.amount]);
const adjustments = (): Rec[] => f.entries().filter((rec) => rec.sourceType === 'ADJUSTMENT');
const history = (): number => f.ws.store.undoStack().length;
const node = (role: AdjNode['role'], line: string, kind = '', category = '', nature: AdjNode['nature'] = 'actual'): AdjNode => ({ nature, role, line, type: kind, category });
const cell = (at: AdjNode, month: typeof nov, typed: unknown): SubtotalCell => ({ project: f.project.id, node: at, path: 'row', month, filter: 'ALL', typed });

describe('currencies and rates (inventory 02 H)', () => {
  it('F-DAT-13, C-DAT-77, C-DAT-79 the list of the currencies, a rate towards the default one, Set as Default rounded to ten decimals, "(no rate)"', () => {
    expect(currencyRows(f.ctx()).map((row) => [row.code, row.rate])).toEqual([['USD', '1 (default)'], ['CAD', '(no rate)']]);
    expect(addCurrency(f.services, 'EUR', '1.08').ok).toBe(true);
    expect(setRate(f.services, 'CAD', '0.74').ok).toBe(true);
    // An amount of an activity in another currency is converted to the currency of the project, to the cent.
    f.activity({ transition: f.x1.id, type: type(0), currency: 'CAD', forecastedTotalCost: 10000, forecastedCompletionDate: '2026-12-20', leadTime: 0 });
    expect(months()).toEqual([[dec, 7400]]);
    // A currency without a rate: its activities are left out and named, never counted at 1.
    addCurrency(f.services, 'GBP', '');
    const b = f.activity({ transition: f.x2.id, type: type(0), currency: 'GBP', forecastedTotalCost: 5000, forecastedCompletionDate: '2026-12-20', leadTime: 0 });
    const forecast = projectForecast(f.services, f.project.id)!;
    expect(forecast.entries.map((entry) => entry.amount)).toEqual([7400]);
    expect(forecast.noRate.map((left) => [left.item, left.codes])).toEqual([[b.id, ['GBP']]]);
    // Set as Default: 1 / 0.74 = 1.351351351351..., kept on ten decimals.
    expect(setDefaultCurrency(f.services, 'CAD').ok).toBe(true);
    expect(f.get('currency', 'USD').rate).toBe('1.3513513514');
    expect(f.get('currency', 'EUR').rate).toBe('1.4594594595');
    expect(f.get('currency', 'GBP').rate ?? '').toBe('');
    expect(f.ws.settings.get('Tracker_DefaultCurrency')).toBe('CAD');
  });
});

describe('the forecast, its copy and the manual spread (inventory 02 I)', () => {
  it('F-DAT-15 the stored copy of the forecast: the DERIVED FORECAST rows become exactly the computed forecast; baseline, actual and adjustments are never touched', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    saveEntry(f.services, f.step(dec, 10), { label: 'Budget Entry' });
    saveTotal(f.services, { project: f.project.id, month: M(2027, 1), filter: 'ALL', typed: '700' }, { type: 'MANAGED', reason: 'Quote' });
    const typedBefore = f.entries().filter((rec) => rec.sourceType !== 'DERIVED').map((rec) => [rec.id, rec.amount, rec.updatedOn]);
    expect(materializeForecast(f.services, 'Copy')).toMatchObject({ added: 3, removed: 0 });
    const derived = (): [unknown, unknown, unknown, unknown][] => f.entries().filter((rec) => rec.sourceType === 'DERIVED').map((rec) => [rec.entryType, rec.periodMonth ?? null, rec.amount, rec.activity]);
    expect(derived()).toEqual([['FORECAST', M(2027, 1), 6122, a.id], ['FORECAST', M(2027, 2), 63265, a.id], ['FORECAST', M(2027, 3), 30613, a.id]]);
    // The activity deleted: its rows leave the copy; the typed rows are as they were.
    f.ws.store.softDelete('activity', [a.id], { label: 'Delete Activity' });
    expect(materializeForecast(f.services, 'Copy')).toMatchObject({ added: 0, removed: 3 });
    expect(derived()).toEqual([]);
    expect(f.entries().filter((rec) => rec.sourceType !== 'DERIVED').map((rec) => [rec.id, rec.amount, rec.updatedOn])).toEqual(typedBefore);
  });

  it('F-DAT-16 the manual spread: one line per month, an amount OR a percentage, read back by the forecast; saving is one gesture that can be undone', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    const before = history();
    expect(saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '60 %' }, { month: M(2027, 2), text: '30' }], percent: true, total: '1000' }, 'Spread')).toEqual({ ok: true, cost: 100000, lines: 2 });
    expect(history()).toBe(before + 1);
    const lines = f.ws.store.table('activitySpread').find('activity', a.id);
    expect(lines.map((line) => [line.periodMonth, line.percent ?? null, line.amount ?? null])).toEqual([[M(2027, 1), 60, null], [M(2027, 2), 30, null]]);
    expect(months()).toEqual([[M(2027, 1), 60000], [M(2027, 2), 30000], [null, 10000]]);
    f.ws.store.undo();
    expect(f.ws.store.table('activitySpread').find('activity', a.id)).toEqual([]);
    expect(f.get('activity', a.id).spreadMode ?? '').toBe('');
  });

  it('R-DAT-69 a manual spread to review: percentages above 100 or a negative line, which only a direct write can produce; a negative line counts 0', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, spreadMode: 'MANUAL', forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    // The application refuses them at the entry...
    const refused = f.ws.store.tryTx({ label: 'x' }, (w) => { w.insert('activitySpread', { activity: a.id, project: f.project.id, periodMonth: M(2027, 1), amount: -100 }); });
    expect(refused.ok).toBe(false);
    const over = saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '60' }, { month: M(2027, 2), text: '50' }], percent: true }, 'Spread');
    expect(over.ok ? '' : over.refusal.message).toContain('the months cannot add up to more than 100 % (they add up to 110.00 %)');
    // ... but data written outside the application (a file opened, an archive) are read and flagged, never trusted.
    const outside = (lines: Record<string, unknown>[]): void => {
      const tables = f.ws.store.exportTables();
      tables['activitySpread'] = lines.map((line, index) => ({ id: `00000000-0000-4000-8000-00000000000${index}`, activity: a.id, project: f.project.id, ...line })) as unknown as Rec[];
      f.ws.store.load(tables, f.ws.store.metaEntries());
    };
    outside([{ periodMonth: M(2027, 1), percent: 80 }, { periodMonth: M(2027, 2), percent: 50 }]);
    expect(spreadOf(f.ctx(), a.id)).toMatchObject({ kind: 'manual', percent: true });
    expect(projectForecast(f.services, f.project.id)!.review).toEqual([a.id]);
    // Exactly 100 % is not beyond.
    outside([{ periodMonth: M(2027, 1), percent: 50 }, { periodMonth: M(2027, 2), percent: 50 }]);
    expect(projectForecast(f.services, f.project.id)!.review).toEqual([]);
    // A negative line counts 0: the months add up what the other lines give.
    outside([{ periodMonth: M(2027, 1), amount: -5000 }, { periodMonth: M(2027, 2), amount: 20000 }]);
    expect(projectForecast(f.services, f.project.id)!.review).toEqual([a.id]);
    expect(months()).toEqual([[M(2027, 2), 20000], [null, 80000]]);
    // A deleted activity is not looked at.
    f.ws.store.softDelete('activity', [a.id], { label: 'Delete Activity' });
    expect(projectForecast(f.services, f.project.id)!.review).toEqual([]);
  });
});

describe('the adjustments read with the budget (inventory 02 J)', () => {
  it('F-DAT-17, R-DAT-68 an adjustment of the FORECAST total: one row ADJUSTMENT holding the difference, read with the forecast, tied to no activity; off target it is named', () => {
    f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    expect(saveTotal(f.services, { project: f.project.id, month: dec, filter: 'ALL', typed: '200' }, { type: 'MANAGED', reason: 'Quote received' })).toEqual({ kind: 'done', changed: true });
    expect(adjustments().map((rec) => [rec.entryType, rec.budgetType, rec.expenseCategory, rec.periodMonth, rec.amount, rec.targetAmount, rec.sourceReference, rec.comments, rec.updatedBy, rec.activity ?? '', rec.transition ?? '']))
      .toEqual([['FORECAST', 'MANAGED', 'ADJUSTMENT', dec, 5000, 20000, 'ALL', 'Quote received', 'Ana', '', '']]);
    expect(adjustmentList(f.services, f.project.id)).toHaveLength(1);
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('');
    // The forecast moves under it: the sum no longer gives the total typed.
    f.activity({ transition: f.x2.id, type: type(0), forecastedTotalCost: 1000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    expect(offTargetNoticeOf(f.services, f.project.id)).toContain('ADJUSTMENT OFF TARGET:');
    // None for a deleted project.
    f.ws.store.softDelete('project', [f.project.id], { label: 'Delete Project' });
    expect(adjustmentList(f.services, f.project.id)).toEqual([]);
  });

  it('R-DAT-79 what tells an adjustment: its source; of the forecast total by its scope ALL/MANAGED/CAPITAL, of a subtotal by its line or category, of the project total by TOTAL', () => {
    expect(saveEntry(f.services, f.step(nov, '85', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }), { label: 'Entry' }).kind).toBe('written');
    // A subtotal of the ACTUAL typed on a PN Level: 100 over lines of 85 writes +15 on its Adjustment line.
    expect(saveSubtotal(f.services, cell(node('rollup', f.x1.id), nov, '100'), { reason: 'Invoice to come' }).kind).toBe('done');
    // The total of the ACTUAL of the project typed: recorded on no PN Level, UNKNOWN, scope TOTAL.
    expect(saveSubtotal(f.services, cell(node('total', ''), nov, '150'), { reason: 'Accrual' }).kind).toBe('done');
    const rows = adjustments().map((rec) => [rec.entryType, rec.budgetType, rec.expenseCategory, rec.sourceReference, rec.transition ?? '', rec.amount, rec.targetAmount]);
    expect(rows).toEqual([
      ['ACTUAL', 'MANAGED', 'ADJUSTMENT', 'GROUP', f.x1.id, 1500, 10000],
      ['ACTUAL', 'UNKNOWN', 'ADJUSTMENT', 'TOTAL', '', 5000, 15000],
    ]);
    for (const rec of adjustments()) expect(isAdjustmentRec(f.ctx(), rec)).toBe(true);
    for (const rec of f.entries().filter((entry) => entry.sourceType !== 'ADJUSTMENT')) expect(isAdjustmentRec(f.ctx(), rec)).toBe(false);
    // The source is read case aside (Tst_BudgetAdjust.TestWhatIsAnAdjustment).
    expect(isAdjustmentRec(f.ctx(), { ...adjustments()[0]!, sourceType: 'adjustment' })).toBe(true);
  });

  it('R-DAT-80, R-DAT-81 at most one adjustment per key: typed again it changes in place; a reason is required; none is read for a deleted PN Level, yet it still holds its key', () => {
    saveEntry(f.services, f.step(nov, '85', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }), { label: 'Entry' });
    const typed = (amount: string, reason: string) => saveSubtotal(f.services, cell(node('rollup', f.x1.id), nov, amount), { reason });
    expect(typed('100', ' ')).toMatchObject({ kind: 'refused', message: 'Give the reason of the adjustment.' });
    expect(typed('100', 'Invoice to come').kind).toBe('done');
    expect(typed('120', 'Second invoice').kind).toBe('done');
    expect(adjustments().map((rec) => [rec.amount, rec.targetAmount, rec.comments])).toEqual([[3500, 12000, 'Second invoice']]);
    // The PN Level deleted: its adjustment is neither shown nor counted...
    f.ws.store.softDelete('transition', [f.x1.id], { label: 'Delete PN Level' });
    expect(adjustmentList(f.services, f.project.id)).toEqual([]);
    // ... but the row stays in the data, and comes back with the PN Level.
    expect(adjustments()).toHaveLength(1);
    f.ws.store.undo();
    expect(adjustmentList(f.services, f.project.id)).toHaveLength(1);
  });
});

describe('the journal of the corrections follows its line (inventory 02 K)', () => {
  it('F-DAT-18, R-DAT-83 a type renamed, a part renumbered: the key of the journal follows in the same gesture; no amount, reason, author or date changes', () => {
    const a = f.activity({ transition: f.x1.id, type: type(0) });
    const dims = { type: 'MANAGED', category: 'TOOLING', line: '', item: a.id };
    const onLine = { type: 'MANAGED', category: 'QUALITY', line: f.x1.id, item: '' };
    f.setToday('2026-12-10');
    saveEntry(f.services, f.step(M(2026, 10), '90', dims), { label: 'Entry' });
    saveEntry(f.services, f.step(M(2026, 10), '40', onLine), { label: 'Entry' });
    expect(saveEntry(f.services, f.step(M(2026, 10), '95', dims), { label: 'Entry' }, { reason: 'late invoice' }).kind).toBe('written');
    expect(saveEntry(f.services, f.step(M(2026, 10), '45', onLine), { label: 'Entry' }, { reason: 'credit note' }).kind).toBe('written');
    const typeName = String(f.partTypes[0]!.name);
    const journal = (): Rec[] => f.ws.store.table('actualCorrection').all();
    const keys = (): unknown[][] => journal().map((rec) => [rec.activityKey ?? '', rec.transitionKey ?? '']);
    const facts = (): unknown[][] => journal().map((rec) => [rec.id, rec.oldAmount, rec.newAmount, rec.reason, rec.correctedBy, rec.correctedOn, rec.gestureId, rec.periodMonth]);
    const before = facts();
    expect(keys()).toEqual([[`P-100 / 0332417130 - ${typeName}`, ''], ['', 'P-100 / 0332417130']]);
    const cellOf = (probe: Record<string, string>) => corrections(f.ctx(), f.project.id, { entry: { scenario: 'ACTUAL', dims: probe }, month: M(2026, 10) });
    expect([cellOf(dims).length, cellOf(onLine).length]).toEqual([1, 1]);

    // Ref_Catalog renames the type: the key of the budget line changes, the journal follows.
    const count = history();
    f.ws.store.tx({ label: 'Rename type' }, (w) => { w.update('activityType', type(0), { name: 'Renamed Type' }); });
    expect(history()).toBe(count + 1);
    expect(keys()).toEqual([['P-100 / 0332417130 - Renamed Type', ''], ['', 'P-100 / 0332417130']]);
    expect(facts()).toEqual(before);
    expect([cellOf(dims).length, cellOf(onLine).length]).toEqual([1, 1]);

    // A part number given back its leading zero moves the Transition Key and the Activity Key.
    f.ws.store.tx({ label: 'Renumber part' }, (w) => { w.update('part', String(f.x1.part), { number: '00332417130' }); });
    expect(keys()).toEqual([['P-100 / 00332417130 - Renamed Type', ''], ['', 'P-100 / 00332417130']]);
    expect(facts()).toEqual(before);
    expect([cellOf(dims).length, cellOf(onLine).length]).toEqual([1, 1]);

    // Undone with its gesture.
    f.ws.store.undo();
    f.ws.store.undo();
    expect(keys()).toEqual([[`P-100 / 0332417130 - ${typeName}`, ''], ['', 'P-100 / 0332417130']]);
  });

  it('R-DAT-83 the keys of another project and of the lines that did not move are left alone', () => {
    const other = f.ws.store.tx({ label: 'p2' }, (w) => {
      const project = w.insert('project', { number: 'P-200', name: 'Beta' }).id;
      const transition = w.insert('transition', { project, part: f.x2.part }).id;
      return { project, transition };
    });
    const a = f.activity({ transition: f.x1.id, type: type(0) });
    const b = f.ws.store.tx({ label: 'b' }, (w) => w.insert('activity', { project: other.project, transition: other.transition, type: type(1) }).id);
    f.setToday('2026-12-10');
    saveEntry(f.services, f.step(M(2026, 10), '10', { type: 'MANAGED', category: 'TOOLING', item: a.id }), { label: 'Entry' });
    saveEntry(f.services, f.step(M(2026, 10), '11', { type: 'MANAGED', category: 'TOOLING', item: a.id }), { label: 'Entry' }, { reason: 'one' });
    saveEntry(f.services, { ...f.step(M(2026, 10), '20', { type: 'MANAGED', category: 'TOOLING', item: b }), project: other.project }, { label: 'Entry' });
    saveEntry(f.services, { ...f.step(M(2026, 10), '21', { type: 'MANAGED', category: 'TOOLING', item: b }), project: other.project }, { label: 'Entry' }, { reason: 'two' });
    const keys = (): unknown[] => f.ws.store.table('actualCorrection').all().map((rec) => rec.activityKey);
    const untouched = keys()[1];
    f.ws.store.tx({ label: 'Rename type' }, (w) => { w.update('activityType', type(0), { name: 'Renamed Type' }); });
    expect(keys()).toEqual(['P-100 / 0332417130 - Renamed Type', untouched]);
  });
});

describe('the versions of the budget baseline (inventory 02 L)', () => {
  it('R-DAT-96 DRAFT (at most one), CURRENT (exactly one once applied), SUPERSEDED; applied on and approved by but for a draft; only the draft is rewritten', () => {
    f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    const versions = (): [unknown, unknown, unknown, unknown][] => f.ws.store.table('baselineVersion').all().map((rec) => [rec.version, rec.status, rec.approvedBy ?? '', rec.appliedOn ? 'applied' : '']);
    const lines = (version: number): [unknown, unknown, unknown][] => {
      const id = f.ws.store.table('baselineVersion').all().find((rec) => rec.version === version)!.id;
      return f.entries().filter((rec) => rec.entryType === 'BASELINE' && rec.baselineVersion === id).map((rec) => [rec.periodMonth ?? null, rec.amount, rec.sourceType]);
    };
    expect(startRevision(f.services, f.project.id, 'forecast').ok).toBe(true);
    expect(versions()).toEqual([[1, 'DRAFT', '', '']]);
    // A second draft is refused: at most one per project.
    expect(startRevision(f.services, f.project.id, 'forecast').ok).toBe(false);
    expect(lines(1)).toEqual([[dec, 15000, 'DERIVED']]);
    // No approver: refused; the version stays a draft.
    expect(applyRevision(f.services, f.project.id, { approvedBy: ' ' })).toEqual({ ok: false, message: 'State who approves this revision.' });
    expect(applyRevision(f.services, f.project.id, { approvedBy: 'Lee' }).ok).toBe(true);
    expect(versions()).toEqual([[1, 'CURRENT', 'Lee', 'applied']]);
    // The forecast moves: the version in force never changes; the next draft takes it.
    f.activity({ transition: f.x2.id, type: type(0), forecastedTotalCost: 1000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    expect(startRevision(f.services, f.project.id, 'forecast').ok).toBe(true);
    expect(updateDraft(f.services, f.project.id).ok).toBe(true);
    expect(lines(1)).toEqual([[dec, 15000, 'DERIVED']]);
    expect(lines(2).map((line) => line[1])).toEqual([15000, 1000]);
    expect(applyRevision(f.services, f.project.id, { approvedBy: 'Lee' }).ok).toBe(true);
    expect(versions()).toEqual([[1, 'SUPERSEDED', 'Lee', 'applied'], [2, 'CURRENT', 'Lee', 'applied']]);
    expect(f.ws.store.table('baselineVersion').all().filter((rec) => rec.status === 'CURRENT')).toHaveLength(1);
    // A row of a version in force is not rewritten by hand either.
    const row = f.entries().find((rec) => rec.entryType === 'BASELINE')!;
    expect(f.ws.store.tryTx({ label: 'x' }, (w) => { w.update('budgetEntry', row.id, { amount: 1 }); }).ok).toBe(false);
  });
});
