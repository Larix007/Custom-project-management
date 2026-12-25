// The rules of the activity form of the Tracker that hold wherever an
// activity is written (inventory 04, Sch_ActivityForm / Sch_ActivityBudget):
// the checks of the Forecasted Cost and of the currency (R-SCH-94), what a
// save writes (R-SCH-95), the follow-up date that moves nothing (R-SCH-96)
// and asks its questions from the form too (R-PLN-74), the gap to the
// estimate that follows the cost as typed (R-SCH-99).
import { describe, expect, it } from 'vitest';
import { formFollowUpWarnings } from '../../src/application/agenda/form-follow-up';
import { liveItemBudget } from '../../src/application/budget/item-form';
import { saveSpread } from '../../src/application/budget/spread-tool';
import { refusalText } from '../../src/application/i18n/i18n';
import { isRefusedCost } from '../../src/domain/budget/forecast';
import type { Writer } from '../../src/application/ports/store';
import { budgetFixture, M, type BudgetFixture } from '../application/budget/support';

function said(f: BudgetFixture, fn: (w: Writer) => unknown): string {
  const result = f.ws.store.tryTx({ label: 'try' }, fn);
  return result.ok ? '' : refusalText(f.ws.i18n, result.refusal);
}

const type = (f: BudgetFixture, index = 0): string => f.partTypes[index]!.id;

describe('the Forecasted Cost and the currency of an activity (R-SCH-94)', () => {
  it('R-SCH-94 never negative, but a negative amount already stored is left as it is (Dom_Forecast.IsRefusedOverride)', async () => {
    const f = await budgetFixture();
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedTotalCost: 100000 });
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: -100 }))).toBe('Forecasted Cost cannot be negative.');
    expect(said(f, (w) => w.insert('activity', { project: f.project.id, transition: f.x2.id, type: type(f), forecastedTotalCost: -1 }))).toBe('Forecasted Cost cannot be negative.');
    // A negative amount only the data can hold is the amount already saved: left as it is, counted 0 by the budget.
    expect(isRefusedCost(-5000, -5000)).toBe(false);
    expect(isRefusedCost(-6000, -5000)).toBe(true);
    expect(isRefusedCost(-5000, null)).toBe(true);
    expect(isRefusedCost(0, null)).toBe(false);
  });

  it('R-SCH-94 in MANUAL spread the months never go beyond the cost typed: both amounts said, in the currency (Tst_ManualSpread, V-227, V-234)', async () => {
    const f = await budgetFixture();
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedTotalCost: 332300, forecastedCompletionDate: '2030-01-15', leadTime: 120 });
    // The case of the requester: 1300 + 1107.67 + 1107.67 against 3323.00 - the spread tool raises the cost to the months.
    const entries = [{ month: M(2029, 10), text: '1300' }, { month: M(2029, 11), text: '1107.67' }, { month: M(2030, 1), text: '1107.67' }];
    expect(saveSpread(f.services, a.id, { entries, percent: false }, 'Spread')).toEqual({ ok: true, cost: 351534, lines: 3 });
    // ... and the form, a cost cell or a paste never bring it back below them.
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: 332300 })))
      .toBe('The Forecasted Cost, 3,323.00 USD, is below the months of the manual spread, 3,515.34 USD.\n\nChange the months in Spread..., or the Forecasted Cost.');
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: 351534, comments: 'equal: kept' }))).toBe('');
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: 400000 }))).toBe('');
    // A cost of 0 or empty takes any months (the budget then counts the months themselves).
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: 0 }))).toBe('');
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: null }))).toBe('');
    // A field that is neither the cost nor the spread is saved whatever the months hold.
    f.ws.store.tx({ label: 'archive', asStored: true, system: true }, (w) => w.update('activity', a.id, { forecastedTotalCost: 100000 }));
    expect(said(f, (w) => w.update('activity', a.id, { comments: 'Called the supplier' }))).toBe('');
    // Out of the manual spread the months no longer count: any cost is taken; coming back to MANUAL below them is refused.
    expect(said(f, (w) => w.update('activity', a.id, { spreadMode: 'EQUAL', forecastedTotalCost: 50000 }))).toBe('');
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', a.id, { spreadMode: 'EQUAL', forecastedTotalCost: 50000 }));
    expect(said(f, (w) => w.update('activity', a.id, { spreadMode: 'MANUAL' }))).toContain('The Forecasted Cost, 500.00 USD, is below the months of the manual spread, 3,515.34 USD.');
  });

  it('R-SCH-94 percentages are shares of the cost: 40 % is kept; 120 %, which only the data can hold, is refused with what to change', async () => {
    const f = await budgetFixture();
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedTotalCost: 100000, spreadMode: 'MANUAL', forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    f.ws.store.tx({ label: 'data', asStored: true, system: true }, (w) => { w.insert('activitySpread', { activity: a.id, project: f.project.id, periodMonth: M(2027, 1), percent: 40 }); });
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: 1000 }))).toBe('');
    f.ws.store.tx({ label: 'data', asStored: true, system: true }, (w) => {
      w.update('activitySpread', w.table('activitySpread').find('activity', a.id)[0]!.id, { percent: 70 });
      w.insert('activitySpread', { activity: a.id, project: f.project.id, periodMonth: M(2027, 2), percent: 50 });
    });
    expect(said(f, (w) => w.update('activity', a.id, { forecastedTotalCost: 90000 })))
      .toBe('The Forecasted Cost, 900.00 USD, is below the months of the manual spread, 1,080.00 USD.\n\nChange the months in Spread... (percentages: 100 % at most).');
  });

  it('R-SCH-94 the currency is one of the list; the one already stored is never asked again', async () => {
    const f = await budgetFixture();
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedTotalCost: 100000 });
    const codes = f.ws.store.table('currency').all().map((rec) => rec.id).join(', ');
    expect(codes).not.toBe('');
    expect(said(f, (w) => w.update('activity', a.id, { currency: 'XXX' }))).toBe(`Currency: choose one of the list (${codes}).`);
    expect(said(f, (w) => w.insert('activity', { project: f.project.id, transition: f.x2.id, type: type(f), currency: 'ZZZ' }))).toBe(`Currency: choose one of the list (${codes}).`);
    const known = f.ws.store.table('currency').all()[0]!.id;
    expect(said(f, (w) => w.update('activity', a.id, { currency: known, comments: 'kept' }))).toBe('');
  });
});

describe('the follow-up date of an activity (R-SCH-95, R-SCH-96, R-PLN-74)', () => {
  it('R-SCH-96 Next follow-up moves no date and nothing erases it: not a change of date, the completion nor the cancellation', async () => {
    const f = await budgetFixture('2027-01-15');
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedCompletionDate: '2027-03-15', leadTime: 30 });
    const b = f.activity({ transition: f.x1.id, type: type(f, 1), forecastedCompletionDate: '2027-04-20', leadTime: 10 });
    const dates = (id: string): unknown[] => ['startDate', 'forecastedCompletionDate', 'leadTime', 'completedOn'].map((key) => f.get('activity', id)[key] ?? null);
    const before = [dates(a.id), dates(b.id)];
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', a.id, { postponedUntil: '2027-06-01' }));
    expect([dates(a.id), dates(b.id)]).toEqual(before);
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', a.id, { forecastedCompletionDate: '2027-03-20' }));
    expect(f.get('activity', a.id).postponedUntil).toBe('2027-06-01');
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', a.id, { status: 'COMPLETED' }));
    expect(f.get('activity', a.id)).toMatchObject({ postponedUntil: '2027-06-01', completedOn: '2027-01-15' });
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', b.id, { postponedUntil: '2027-02-01' }));
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', b.id, { status: 'CANCELLED', cancellationJustification: 'Dropped' }));
    expect(f.get('activity', b.id).postponedUntil).toBe('2027-02-01');
    // R-SCH-95: cleared, the follow-up is empty again - no postponement.
    f.ws.store.tx({ label: 'Edit Activity' }, (w) => w.update('activity', b.id, { postponedUntil: null }));
    expect(f.get('activity', b.id).postponedUntil ?? null).toBeNull();
  });

  it('R-PLN-74, R-SCH-94 the form asks what the agenda asks: a date already past, a date after the Forecasted Completion Date; a date left as it was or cleared asks nothing', async () => {
    const f = await budgetFixture('2027-01-15');
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedCompletionDate: '2027-03-15', leadTime: 30, postponedUntil: '2027-02-01' });
    const ask = (draft: Record<string, unknown>, record = a): string[] => formFollowUpWarnings(f.ws, 'activity', { record, draft }).map((warning) => `${warning.kind} ${warning.date}`);
    expect(ask({ postponedUntil: '2027-02-01', forecastedCompletionDate: '2027-03-15' })).toEqual([]);
    expect(ask({ postponedUntil: '', forecastedCompletionDate: '2027-03-15' })).toEqual([]);
    expect(ask({ postponedUntil: '2027-02-10', forecastedCompletionDate: '2027-03-15' })).toEqual([]);
    expect(ask({ postponedUntil: '2027-01-10', forecastedCompletionDate: '2027-03-15' })).toEqual(['past 2027-01-10']);
    expect(ask({ postponedUntil: '2027-04-01', forecastedCompletionDate: '2027-03-15' })).toEqual(['late 2027-03-15']);
    // The end as typed in the form counts, not the one stored.
    expect(ask({ postponedUntil: '2027-04-01', forecastedCompletionDate: '2027-05-15' })).toEqual([]);
    // A task has the same field and the same questions.
    const task = f.ws.store.tx({ label: 'New Task' }, (w) => w.insert('task', { activity: a.id, title: 'Call', forecastDate: '2027-02-15' }));
    expect(formFollowUpWarnings(f.ws, 'task', { record: task, draft: { postponedUntil: '2027-03-01', forecastDate: '2027-02-15' } }).map((warning) => warning.kind)).toEqual(['late']);
  });
});

describe('the Budget lines of the activity form (R-SCH-99)', () => {
  it('R-SCH-99 the gap to the estimate follows the cost as it is typed, in the currency picked; "--" without an estimate or when the cost is no number', async () => {
    const f = await budgetFixture();
    const a = f.activity({ transition: f.x1.id, type: type(f), forecastedTotalCost: 100000 });
    f.ws.store.tx({ label: 'Import ECE', system: true }, (w) => w.update('activity', a.id, { estimatedCost: 80000 }));
    const record = f.get('activity', a.id);
    const gap = (draft: Record<string, unknown>): string => liveItemBudget(f.services, { record, draft })!.gap;
    expect(gap({ forecastedTotalCost: '1000' })).toBe('+200.00 USD');
    expect(gap({ forecastedTotalCost: '650.50' })).toBe('-149.50 USD');
    expect(gap({ forecastedTotalCost: '800' })).toBe('0.00 USD');
    // Dom_Forecast.CostGap: a cost left empty counts 0; without an estimate there is no gap.
    expect(gap({ forecastedTotalCost: '' })).toBe('-800.00 USD');
    expect(liveItemBudget(f.services, { record: f.activity({ transition: f.x2.id, type: type(f) }), draft: { forecastedTotalCost: '100' } })!.gap).toBe('--');
    expect(gap({ forecastedTotalCost: 'abc' })).toBe('--');
    expect(gap({ forecastedTotalCost: '-5' })).toBe('negative, counted 0');
  });
});
