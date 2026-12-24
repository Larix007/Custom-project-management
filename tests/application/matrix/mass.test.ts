// Mass Update on the Tracker fixture (R-SMX-68..75): selection, fields, checks, plan and writes in one gesture.
import { describe, expect, it } from 'vitest';
import { applyMass, checkMassField, massFields, massSelection, planMass } from '../../../src/application/matrix/mass';
import type { MassEntry } from '../../../src/domain/matrix/mass';
import { matrixFixture } from './support';

describe('Mass Update (Tracker pack)', () => {
  it('R-SMX-70, C-SMX-67 the fields offered by family', async () => {
    const fx = await matrixFixture();
    const model = fx.model('line');
    expect(massFields(model, 'line').map((field) => field.code)).toEqual(['T.STAT', 'SUBST', 'T.PRIO', 'T.PC', 'T.MAME', 'T.PCE', 'T.STOPE', 'T.COVEND', 'T.COM']);
    expect(massFields(model, 'item').map((field) => field.code).join('|')).toBe('A.STAT|A.FCST|A.LEAD|A.COM');
    expect(massFields(model, 'subItem').map((field) => field.code).join('|')).toBe('K.STAT|K.FCST|K.COM');
  });

  it('R-SMX-71 the checks of a ticked value: status, date, lead time, comment to append', async () => {
    const fx = await matrixFixture();
    const model = fx.model('line');
    const [stat, fcst, lead, com] = massFields(model, 'item') as [never, never, never, never];
    expect(checkMassField(model, 'item', stat, 'completed', false)).toEqual({ ok: true, value: 'COMPLETED' });
    expect(checkMassField(model, 'item', stat, '', false)).toMatchObject({ ok: false, refusal: { code: 'MX_MASS_STATUS_EMPTY' } });
    expect(checkMassField(model, 'item', stat, 'DONE-ISH', false)).toMatchObject({ ok: false, refusal: { code: 'MX_MASS_STATUS_UNKNOWN' } });
    expect(checkMassField(model, 'item', fcst, '15-12-2026', false)).toEqual({ ok: true, value: '2026-12-15' });
    expect(checkMassField(model, 'item', fcst, '', false)).toEqual({ ok: true, value: null });
    expect(checkMassField(model, 'item', fcst, 'soon', false)).toMatchObject({ ok: false, refusal: { code: 'MX_MASS_DATE' } });
    expect(checkMassField(model, 'item', lead, '-1', false)).toMatchObject({ ok: false, refusal: { code: 'MX_LEAD_INVALID' } });
    expect(checkMassField(model, 'item', lead, '30', false)).toEqual({ ok: true, value: 30 });
    expect(checkMassField(model, 'item', com, ' ', true)).toMatchObject({ ok: false, refusal: { code: 'MX_MASS_APPEND_EMPTY' } });
    expect(checkMassField(model, 'item', com, '', false)).toEqual({ ok: true, value: null });
    // A field of a line is read by the shared rule of its entity: a closed list takes the spelling of the list.
    const subst = massFields(model, 'line').find((field) => field.code === 'SUBST')!;
    expect(checkMassField(model, 'line', subst, 'no such type', false).ok).toBe(false);
  });

  it('F-SMX-29, R-SMX-68, R-SMX-69, R-SMX-73..75 items: existing ones updated, missing ones created when asked; closings counted; one gesture', async () => {
    const fx = await matrixFixture();
    const [a] = fx.model('line').allTypes.map((type) => type.typeId) as [string];
    const made = fx.activity({ transition: fx.x1.id, type: a, comments: 'Old note' });
    fx.ws.store.tx({ label: 't' }, (w) => void w.insert('task', { activity: made.id, title: 'Send drawing', status: 'OPEN' }));
    const model = fx.model('line');
    const selection = massSelection(model, [{ rowId: fx.x1.id, kind: 'item', typeId: a }, { rowId: fx.x2.id, kind: 'item', typeId: a }]);
    expect(selection).toMatchObject({ ok: true, family: 'item', empty: 1 });
    if (!selection.ok) return;
    const fields = massFields(model, 'item');
    const entries: MassEntry[] = [
      { field: fields[0]!, value: 'COMPLETED', append: false }, { field: fields[1]!, value: '2027-02-01', append: false }, { field: fields[3]!, value: 'Checked', append: true },
    ];
    const only = planMass(model, selection, entries, false);
    expect(only.plan.counts).toMatchObject({ records: 1, skipped: 1, created: 0, closed: 1, subItemsClosed: 1, writes: 3 });
    const draft = planMass(model, selection, entries, true);
    expect(draft.plan.counts).toMatchObject({ records: 2, created: 1, closed: 2 });
    expect(applyMass(model, draft, { label: 'Mass Update' })).toMatchObject({ ok: true, value: { records: 2, created: 1 } });
    expect(fx.get('activity', made.id)).toMatchObject({ status: 'COMPLETED', forecastedCompletionDate: '2027-02-01', comments: 'Checked\n2027-01-15\n__________\nOld note' });
    expect(fx.ws.store.table('task').all()[0]!.status).toBe('COMPLETED');
    const created = fx.model('line').item(fx.x2.id, a)!;
    expect(created).toMatchObject({ status: 'COMPLETED', forecastedCompletionDate: '2027-02-01', comments: 'Checked\n2027-01-15' });
    // Everything is one history entry.
    fx.ws.store.undo();
    expect(fx.model('line').item(fx.x2.id, a)).toBeUndefined();
    expect(fx.get('activity', made.id)).toMatchObject({ comments: 'Old note' });
    // Nothing to change when the values are already held.
    const again = planMass(fx.model('line'), selection, [{ field: fields[3]!, value: 'Old note', append: false }], false);
    expect(again.plan.steps).toHaveLength(0);
  });

  it('R-SMX-69, R-SMX-73 lines: fixed cells or whole rows designate the PN Levels; refused on the sheet of the projects', async () => {
    const fx = await matrixFixture();
    const model = fx.model('line');
    const selection = massSelection(model, [{ rowId: fx.x1.id, kind: 'fixed' }, { rowId: fx.x2.id, kind: 'row' }, { rowId: fx.x1.id, kind: 'fixed' }]);
    expect(selection.ok && selection.records).toHaveLength(2);
    if (!selection.ok) return;
    const fields = massFields(model, 'line');
    const prio = fields.find((field) => field.code === 'T.PRIO')!;
    const status = fields.find((field) => field.code === 'T.STAT')!;
    const draft = planMass(model, selection, [{ field: status, value: 'BLOCKED', append: false }, { field: prio, value: 'High', append: false }], false);
    expect(draft.plan.counts).toMatchObject({ records: 2, writes: 4 });
    expect(applyMass(model, draft, { label: 'Mass Update' }).ok).toBe(true);
    expect(fx.get('transition', fx.x2.id)).toMatchObject({ status: 'BLOCKED', priority: 'High' });
    expect(massSelection(fx.model('project'), [{ rowId: fx.project.id, kind: 'fixed' }])).toMatchObject({ ok: false, code: 'ROOT_ROWS' });
    expect(massSelection(model, [{ rowId: fx.x1.id, kind: 'fixed' }, { rowId: fx.x1.id, kind: 'item', typeId: 'X' }])).toMatchObject({ ok: false, code: 'MIXED' });
  });

  it('R-SMX-50, R-SMX-74 sub-items: a cancellation written by Mass Update stamps the completion date left empty (Smx_MassUpdate through Smx_Write.TaskEntry)', async () => {
    const fx = await matrixFixture();
    const [a] = fx.model('line').allTypes.map((type) => type.typeId) as [string];
    const made = fx.activity({ transition: fx.x1.id, type: a });
    const task = fx.ws.store.tx({ label: 't' }, (w) => w.insert('task', { activity: made.id, title: 'Send drawing', status: 'OPEN' }).id);
    const model = fx.model('line', { subItems: true });
    const selection = massSelection(model, [{ rowId: fx.x1.id, kind: 'subItem', typeId: a, title: 'Send drawing' }]);
    if (!selection.ok) throw new Error('selection refused');
    const draft = planMass(model, selection, [{ field: massFields(model, 'subItem')[0]!, value: 'CANCELLED', append: false }], false);
    expect(draft.plan.counts).toMatchObject({ closed: 1, reopened: 0 });
    expect(applyMass(model, draft, { label: 'Mass Update' }).ok).toBe(true);
    expect(fx.get('task', task)).toMatchObject({ status: 'CANCELLED', completedOn: '2027-01-15' });
  });

  it('R-SMX-74 sub-items: a date reopens a closed sub-item and its closed item', async () => {
    const fx = await matrixFixture();
    const [a] = fx.model('line').allTypes.map((type) => type.typeId) as [string];
    const made = fx.activity({ transition: fx.x1.id, type: a });
    const task = fx.ws.store.tx({ label: 't' }, (w) => w.insert('task', { activity: made.id, title: 'Send drawing', status: 'OPEN' }).id);
    fx.ws.store.tx({ label: 'close' }, (w) => void w.update('activity', made.id, { status: 'COMPLETED' }));
    expect(fx.get('task', task).status).toBe('COMPLETED');
    const model = fx.model('line', { subItems: true });
    const selection = massSelection(model, [{ rowId: fx.x1.id, kind: 'subItem', typeId: a, title: 'Send drawing' }, { rowId: fx.x2.id, kind: 'subItem', typeId: a, title: 'Send drawing' }]);
    expect(selection).toMatchObject({ ok: true, family: 'subItem', empty: 1 });
    if (!selection.ok) return;
    const date = massFields(model, 'subItem')[1]!;
    const draft = planMass(model, selection, [{ field: date, value: '2027-02-10', append: false }], false);
    expect(draft.plan.counts).toMatchObject({ reopened: 1, parentsReopened: 1 });
    expect(applyMass(model, draft, { label: 'Mass Update' }).ok).toBe(true);
    expect(fx.get('task', task)).toMatchObject({ status: 'IN PROGRESS', forecastDate: '2027-02-10' });
    expect(fx.get('activity', made.id).status).toBe('IN PROGRESS');
  });
});
