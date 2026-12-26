// The rules of an entry in the cells of the Schedule, checked against the Tracker (Smx_Edit, Smx_LeadTime,
// Smx_CostView, Smx_MassUpdate, Sch_Activities.ApplyForecastDate): the Start Date kept by a typed end, the
// default lead time typed again, the order of the checks, Delete in the Forecasted Cost view, Mass Update.
import { describe, expect, it } from 'vitest';
import { applyMatrixClear, planMatrixClear } from '../../../src/application/matrix/clear';
import { applyMass, checkMassField, massFields, massSelection, planMass } from '../../../src/application/matrix/mass';
import { refusalText } from '../../../src/application/i18n/i18n';
import type { MassEntry } from '../../../src/domain/matrix/mass';
import { PLAIN_WORDS } from '../../../src/domain/matrix/options';
import type { Rec } from '../../../src/domain/model/records';
import { matrixFixture, type MatrixFixture } from './support';

const item = (rowId: string, typeId: string) => ({ kind: 'item' as const, rowId, typeId });
const types = (fx: MatrixFixture): [string, string, string] => fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string];
const dates = (rec: Rec) => ({ end: rec.forecastedCompletionDate ?? null, lead: rec.leadTime ?? null, start: rec.startDate ?? null, status: rec.status });

/** Mass Update of the items of the cells given, with the values ticked by field code. */
function mass(fx: MatrixFixture, cells: { rowId: string; typeId: string }[], values: Record<string, unknown>, create = false) {
  const model = fx.model('line');
  const selection = massSelection(model, cells.map((cell) => ({ ...cell, kind: 'item' as const })));
  if (!selection.ok) throw new Error('selection refused');
  const entries: MassEntry[] = massFields(model, 'item').filter((field) => field.code in values).map((field) => ({ field, value: values[field.code], append: false }));
  const draft = planMass(model, selection, entries, create);
  return { draft, done: applyMass(model, draft, { label: 'Mass Update' }) };
}

describe('a typed end keeps the Start Date shown (Tst_StartDate.TestKeepStart)', () => {
  it('R-SCH-26, R-SMX-44, F-SMX-20 a date typed in the grid: the Lead Time becomes end - start; a closed activity keeps its lead time and reopens', async () => {
    const fx = await matrixFixture();
    const [a, b] = types(fx);
    const open = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-10', leadTime: 9 });
    expect(dates(open)).toMatchObject({ lead: 9, start: '2027-03-01' });
    expect(fx.type('line', 'dates', [{ target: item(fx.x1.id, a), value: '2027-03-20' }])).toMatchObject({ written: 1, refusals: [] });
    expect(dates(fx.get('activity', open.id))).toEqual({ end: '2027-03-20', lead: 19, start: '2027-03-01', status: 'OPEN' });
    // An end before the start shown: the lead time stops at 0 (Dom_StartDate.LeadKeepingStart).
    fx.type('line', 'dates', [{ target: item(fx.x1.id, a), value: '2027-02-20' }]);
    expect(dates(fx.get('activity', open.id))).toMatchObject({ end: '2027-02-20', lead: 0, start: '2027-02-20' });
    // R-SCH-29, R-SCH-90: a date on a closed activity reopens it; its lead time stays, and the stored Start Date is the derived one at once.
    const closed = fx.activity({ transition: fx.x1.id, type: b, status: 'COMPLETED', forecastedCompletionDate: '2027-03-10', leadTime: 9, startDate: '2027-03-01' });
    expect(dates(closed)).toMatchObject({ status: 'COMPLETED', start: '2027-03-01' });
    fx.type('line', 'dates', [{ target: item(fx.x1.id, b), value: '2027-03-25' }]);
    expect(dates(fx.get('activity', closed.id))).toEqual({ end: '2027-03-25', lead: 9, start: '2027-03-16', status: 'IN PROGRESS' });
    // One history entry per gesture: the date and its lead time are undone together.
    fx.ws.store.undo();
    expect(dates(fx.get('activity', closed.id))).toMatchObject({ end: '2027-03-10', status: 'COMPLETED', start: '2027-03-01' });
  });

  it('R-SCH-26, R-SMX-75 Mass Update: a date alone keeps the start; with a Lead Time chosen the lead time is the one chosen; with a closing status the start is kept too', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = types(fx);
    const one = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-10', leadTime: 9 });
    const two = fx.activity({ transition: fx.x1.id, type: b, forecastedCompletionDate: '2027-03-10', leadTime: 9 });
    const three = fx.activity({ transition: fx.x1.id, type: c, forecastedCompletionDate: '2027-03-10', leadTime: 9 });
    expect(mass(fx, [{ rowId: fx.x1.id, typeId: a }], { 'A.FCST': '2027-03-20' }).done.ok).toBe(true);
    expect(dates(fx.get('activity', one.id))).toMatchObject({ end: '2027-03-20', lead: 19, start: '2027-03-01' });
    expect(mass(fx, [{ rowId: fx.x1.id, typeId: b }], { 'A.FCST': '2027-03-20', 'A.LEAD': 5 }).done.ok).toBe(true);
    expect(dates(fx.get('activity', two.id))).toMatchObject({ end: '2027-03-20', lead: 5, start: '2027-03-15' });
    // A date and CANCELLED on an open activity: 1 March -> 1 May = 61 days, the closing freezes that start.
    expect(mass(fx, [{ rowId: fx.x1.id, typeId: c }], { 'A.STAT': 'CANCELLED', 'A.FCST': '2027-05-01' }).done.ok).toBe(true);
    expect(dates(fx.get('activity', three.id))).toEqual({ end: '2027-05-01', lead: 61, start: '2027-03-01', status: 'CANCELLED' });
  });
});

describe('Mass Update (Smx_MassUpdate.WriteActivity, Smx_MassPlan)', () => {
  it('R-SMX-73, R-SMX-74, R-SMX-75 a closing status already held with a new date: the date is written alone, nothing reopens, the justification stays (Tst_Mass.TestClosingHeldWithDate)', async () => {
    const fx = await matrixFixture();
    const [a] = types(fx);
    const made = fx.activity({ transition: fx.x1.id, type: a, status: 'CANCELLED', cancellationJustification: 'no need', forecastedCompletionDate: '2027-02-01' });
    expect(made).toMatchObject({ cancelledBy: 'Ana', cancelledOn: '2027-01-15', completedOn: '2027-01-15' });
    const { draft, done } = mass(fx, [{ rowId: fx.x1.id, typeId: a }], { 'A.STAT': 'CANCELLED', 'A.FCST': '2027-05-01' });
    expect(draft.plan.counts).toMatchObject({ records: 1, writes: 2, closed: 0, reopened: 0, unchanged: 0 });
    expect(done.ok).toBe(true);
    expect(fx.get('activity', made.id)).toMatchObject({
      status: 'CANCELLED', forecastedCompletionDate: '2027-05-01', cancellationJustification: 'no need', cancelledBy: 'Ana', cancelledOn: '2027-01-15', completedOn: '2027-01-15',
    });
    // Without a status ticked, the date reopens the activity (Sch_Activities.ApplyForecastDate).
    expect(mass(fx, [{ rowId: fx.x1.id, typeId: a }], { 'A.FCST': '2027-06-01' }).draft.plan.counts.reopened).toBe(1);
    expect(fx.get('activity', made.id)).toMatchObject({ status: 'IN PROGRESS', forecastedCompletionDate: '2027-06-01' });
    expect(fx.get('activity', made.id).cancellationJustification ?? null).toBeNull();
  });

  it('R-SMX-71 the marker of an empty comment typed as a value is no comment; appended, a text is kept as typed (Tst_Mass: CheckField "A.COM")', async () => {
    const fx = await matrixFixture();
    const [a] = types(fx);
    const made = fx.activity({ transition: fx.x1.id, type: a, comments: 'Old note' });
    const model = fx.model('line');
    const com = massFields(model, 'item').find((field) => field.code === 'A.COM')!;
    expect(checkMassField(model, 'item', com, '(no comment)', false)).toEqual({ ok: true, value: null });
    expect(checkMassField(model, 'item', com, ' (No Comment) ', false, { noText: '(no comment)' })).toEqual({ ok: true, value: null });
    expect(checkMassField(model, 'item', com, '(no comment)', true)).toEqual({ ok: true, value: '(no comment)' });
    expect(mass(fx, [{ rowId: fx.x1.id, typeId: a }], { 'A.COM': checkMassField(model, 'item', com, '(no comment)', false).ok ? null : 'x' }).done.ok).toBe(true);
    expect(fx.get('activity', made.id).comments ?? null).toBeNull();
    expect(fx.model('line', { mode: 'comments' }).cell(fx.x1.id, a).shown).toMatchObject({ value: '(no comment)', state: 'noText' });
  });
});

describe('the Lead Time view (Smx_LeadTime.ApplyActivityEntry)', () => {
  it('R-SMX-47, F-SMX-22 the default of the type typed again writes nothing: the activity keeps following its type', async () => {
    const fx = await matrixFixture();
    const [a, b] = types(fx);
    fx.ws.store.tx({ label: 'Type' }, (w) => w.update('activityType', a, { defaultLeadTime: 20 }));
    const made = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-21' });
    // R-SCH-87 copied the default at the creation: emptied, the lead time follows the type.
    fx.ws.store.tx({ label: 'Lead' }, (w) => w.update('activity', made.id, { leadTime: null }));
    const before = fx.ws.store.exportHistory().undo.length;
    expect(fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: '20' }])).toMatchObject({ refusals: [] });
    expect(fx.get('activity', made.id).leadTime ?? null).toBeNull();
    expect(fx.ws.store.exportHistory().undo.length).toBe(before);
    expect(fx.model('line', { mode: 'lead' }).cell(fx.x1.id, a).shown).toMatchObject({ value: 20, state: 'default' });
    fx.ws.store.tx({ label: 'Type' }, (w) => w.update('activityType', a, { defaultLeadTime: 3 }));
    expect(fx.get('activity', made.id).startDate).toBe('2027-03-18');
    // Another number is the activity's own lead time.
    fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: '7' }]);
    expect(fx.get('activity', made.id).leadTime).toBe(7);
    // R-SMX-47: a cell without activity is told so before the entry is judged; a blank there is nothing.
    expect(fx.type('line', 'lead', [{ target: item(fx.x1.id, b), value: 'abc' }]).refusals[0]!.refusal.code).toBe('MX_NO_ITEM_FOR');
    expect(fx.type('line', 'lead', [{ target: item(fx.x1.id, b), value: '' }]).refusals).toEqual([]);
    expect(fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: 'abc' }]).refusals[0]!.refusal.code).toBe('MX_LEAD_INVALID');
  });
});

describe('the Forecasted Cost view (Smx_CostView.CheckCell, TakesGesture)', () => {
  it('R-SMX-48, R-SMX-49 the order of the checks: no activity, then the locked state, then the number', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = types(fx);
    fx.activity({ transition: fx.x1.id, type: a, status: 'COMPLETED', forecastedTotalCost: 50000 });
    fx.activity({ transition: fx.x1.id, type: b, forecastedTotalCost: 1000 });
    const code = (typeId: string, value: string): string | undefined => fx.type('line', 'cost', [{ target: item(fx.x1.id, typeId), value }]).refusals[0]?.refusal.code;
    expect(code(c, 'abc')).toBe('MX_NO_ITEM_FOR');
    expect(code(c, '')).toBeUndefined();
    expect(code(a, 'abc')).toBe('MX_AMOUNT_CLOSED');
    expect(code(a, '12')).toBe('MX_AMOUNT_CLOSED');
    expect(code(b, 'abc')).toBe('MX_AMOUNT_INVALID');
    expect(code(b, '-5')).toBe('MX_AMOUNT_INVALID');
    expect(code(b, '2027-03-01')).toBe('MX_AMOUNT_DATE');
    // Smx_CostView.CheckCell: 10% is not an amount, and the sentence says what to type.
    const percent = fx.type('line', 'cost', [{ target: item(fx.x1.id, b), value: '10%' }]).refusals[0]!.refusal;
    expect(refusalText(fx.ws.i18n, percent)).toBe('A percentage is not an amount: type the Forecasted Cost itself. Nothing was changed.');
    // A cell typed as it was shown changes nothing, locked or not (Dom_CostView.SameShown).
    expect(code(a, '500')).toBeUndefined();
    expect(fx.get('activity', fx.model('line').item(fx.x1.id, a)!.id).forecastedTotalCost).toBe(50000);
  });

  it('R-SMX-48, R-SMX-49 Delete is an entry of the amount: a closed activity is refused and nothing is written; alone, an open one goes to 0', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = types(fx);
    const closed = fx.activity({ transition: fx.x1.id, type: a, status: 'COMPLETED', forecastedTotalCost: 50000 });
    const open = fx.activity({ transition: fx.x1.id, type: b, forecastedTotalCost: 1000 });
    const model = fx.model('line', { mode: 'cost' });
    const both = planMatrixClear(model, [item(fx.x1.id, a), item(fx.x1.id, b), item(fx.x1.id, c)]);
    expect(both.plan.question).toBe('');
    expect(both.plan.cleared).toEqual([]);
    const refused = applyMatrixClear(model, both, { label: 'Delete' }, PLAIN_WORDS);
    // All or nothing: the closed cell refuses the gesture.
    expect(refused).toMatchObject({ deleted: 0, cleared: 0 });
    expect(refused.refusals.map((entry) => entry.refusal.code)).toEqual(['MX_AMOUNT_CLOSED']);
    expect(fx.get('activity', closed.id).forecastedTotalCost).toBe(50000);
    expect(fx.get('activity', open.id).forecastedTotalCost).toBe(1000);
    const alone = applyMatrixClear(fx.model('line', { mode: 'cost' }), planMatrixClear(fx.model('line', { mode: 'cost' }), [item(fx.x1.id, b)]), { label: 'Delete' }, PLAIN_WORDS);
    expect(alone).toMatchObject({ cleared: 1, refusals: [] });
    expect(fx.get('activity', open.id).forecastedTotalCost).toBe(0);
  });
});

describe('the Next Deadline view (Smx_Edit.ApplyTaskDeadline)', () => {
  it('R-SMX-45 an unreadable entry on a cell showing the deadline of a task says so; on the date of the activity itself, the entry of an activity', async () => {
    const fx = await matrixFixture();
    const [a, b] = types(fx);
    const made = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-01' });
    fx.ws.store.tx({ label: 't' }, (w) => void w.insert('task', { activity: made.id, title: 'Send drawing', status: 'OPEN', forecastDate: '2027-02-01' }));
    fx.activity({ transition: fx.x1.id, type: b, forecastedCompletionDate: '2027-03-01' });
    const tried = fx.type('line', 'deadline', [{ target: item(fx.x1.id, a), value: 'soon' }, { target: item(fx.x1.id, b), value: 'soon' }]);
    expect(tried.refusals.map((entry) => entry.refusal.code)).toEqual(['MX_SUB_DEADLINE_INVALID', 'MX_ENTRY_INVALID']);
  });
});
