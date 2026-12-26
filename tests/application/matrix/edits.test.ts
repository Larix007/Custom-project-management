// What is typed in a matrix, routed to the owning record (R-SMX-41..56), the Delete key (R-SMX-63..67) and the
// catalogue gestures; on the Tracker fixture. Each gesture is one history entry.
import { describe, expect, it } from 'vitest';
import { setStageColor, setFamilyColor, setSheetDefaults, setTypeStage } from '../../../src/application/matrix/catalogue';
import { applyMatrixClear, planMatrixClear } from '../../../src/application/matrix/clear';
import { applyEntries } from '../../../src/application/matrix/edits';
import { knownTypeColumns } from '../../../src/application/matrix/model';
import { PLAIN_WORDS } from '../../../src/domain/matrix/options';
import { labels } from '../../../src/packs/tracker/labels';
import { matrixFixture, type MatrixFixture } from './support';

const item = (rowId: string, typeId: string) => ({ kind: 'item' as const, rowId, typeId });
const fixed = (rowId: string, code: string) => ({ kind: 'fixed' as const, rowId, code });
const activities = (fx: MatrixFixture) => fx.ws.store.table('activity').all().filter((rec) => !fx.ws.store.isHidden('activity', rec.id));

describe('matrix entries (Tracker pack)', () => {
  it('F-SMX-20, R-SMX-43, R-SMX-44 a date or a status creates the missing item; a status wins over a date; anything else is refused', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string];
    const report = fx.type('line', 'dates', [
      { target: item(fx.x1.id, a), value: '2027-03-01' }, { target: item(fx.x1.id, b), value: 'completed' },
      { target: item(fx.x1.id, c), value: 'soon' }, { target: item(fx.x2.id, a), value: '' }, { target: item(fx.x2.id, b), value: '01-04-2027' },
    ]);
    expect(report).toMatchObject({ written: 4, created: 3 });
    expect(report.refusals.map((refused) => refused.refusal.code)).toEqual(['MX_NO_ITEM_YET']);
    const model = fx.model('line');
    expect(model.cell(fx.x1.id, a).item).toMatchObject({ forecastedCompletionDate: '2027-03-01', project: fx.project.id, transition: fx.x1.id });
    expect(model.cell(fx.x1.id, b).item).toMatchObject({ status: 'COMPLETED' });
    expect(model.cell(fx.x2.id, b).item).toMatchObject({ forecastedCompletionDate: '2027-04-01' });
    expect(activities(fx)).toHaveLength(3);
    // One gesture, one history entry.
    fx.ws.store.undo();
    expect(activities(fx)).toHaveLength(0);
  });

  it('R-SMX-44 on an existing item: empty clears the date, a date reopens a closed item, an invalid entry is refused', async () => {
    const fx = await matrixFixture();
    const [a] = fx.model('line').allTypes.map((type) => type.typeId) as [string];
    const made = fx.activity({ transition: fx.x1.id, type: a, status: 'COMPLETED', forecastedCompletionDate: '2027-01-10' });
    expect(fx.type('line', 'dates', [{ target: item(fx.x1.id, a), value: 'xx' }]).refusals[0]!.refusal.code).toBe('MX_ENTRY_INVALID');
    fx.type('line', 'dates', [{ target: item(fx.x1.id, a), value: '2027-02-20' }]);
    expect(fx.get('activity', made.id)).toMatchObject({ status: 'IN PROGRESS', forecastedCompletionDate: '2027-02-20' });
    fx.type('line', 'dates', [{ target: item(fx.x1.id, a), value: '' }]);
    expect(fx.get('activity', made.id).forecastedCompletionDate ?? null).toBeNull();
  });

  it('R-SMX-42 an edit left as it was changes nothing and enters no history; the default lead time typed again leaves the item on its default', async () => {
    const fx = await matrixFixture();
    const a = fx.model('line').allTypes[0]!.typeId;
    fx.ws.store.tx({ label: 'default' }, (w) => w.update('activityType', a, { defaultLeadTime: 12 }));
    const made = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-10', comments: 'Call' });
    fx.ws.store.tx({ label: 'follow the type' }, (w) => w.update('activity', made.id, { leadTime: null }));
    const [before, entries] = [fx.get('activity', made.id), fx.ws.store.exportHistory().undo.length];
    fx.type('line', 'deadline', [{ target: item(fx.x1.id, a), value: '2027-03-10' }]);
    fx.type('line', 'comments', [{ target: item(fx.x1.id, a), value: 'Call' }]);
    fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: '12' }]);
    expect(fx.get('activity', made.id)).toEqual(before);
    expect(fx.get('activity', made.id).leadTime ?? null).toBeNull();
    expect(fx.ws.store.exportHistory().undo).toHaveLength(entries);
  });

  it('R-SMX-45 next deadline: the entry changes the date of the sub-item the cell showed; a status goes to the item', async () => {
    const fx = await matrixFixture();
    const [a] = fx.model('line').allTypes.map((type) => type.typeId) as [string];
    const made = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-01' });
    const task = fx.ws.store.tx({ label: 't' }, (w) => w.insert('task', { activity: made.id, title: 'Send drawing', status: 'OPEN', forecastDate: '2027-02-01' }).id);
    const model = fx.model('line', { mode: 'deadline' });
    expect(model.cell(fx.x1.id, a)).toMatchObject({ shown: { value: '2027-02-01' }, owner: { id: task } });
    fx.type('line', 'deadline', [{ target: item(fx.x1.id, a), value: '2027-02-10' }]);
    expect(fx.get('task', task).forecastDate).toBe('2027-02-10');
    expect(fx.get('activity', made.id).forecastedCompletionDate).toBe('2027-03-01');
    fx.type('line', 'deadline', [{ target: item(fx.x1.id, a), value: 'BLOCKED' }]);
    expect(fx.get('activity', made.id).status).toBe('BLOCKED');
  });

  it('F-SMX-21, F-SMX-22, F-SMX-23, R-SMX-46, R-SMX-47, R-SMX-48 comments, lead time and amount never create an item; each has its rule', async () => {
    const fx = await matrixFixture();
    const [a, b] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string];
    const made = fx.activity({ transition: fx.x1.id, type: a });
    expect(fx.type('line', 'comments', [{ target: item(fx.x1.id, b), value: 'hello' }]).refusals[0]!.refusal.code).toBe('MX_NO_ITEM_FOR');
    fx.type('line', 'comments', [{ target: item(fx.x1.id, a), value: 'Call the supplier' }]);
    expect(fx.get('activity', made.id).comments).toBe('Call the supplier');
    fx.type('line', 'comments', [{ target: item(fx.x1.id, a), value: '(no comment)' }]);
    expect(fx.get('activity', made.id).comments ?? null).toBeNull();
    expect(fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: '1.5' }]).refusals[0]!.refusal.code).toBe('MX_LEAD_INVALID');
    expect(fx.type('line', 'lead', [{ target: item(fx.x1.id, b), value: '10' }]).refusals[0]!.refusal.code).toBe('MX_NO_ITEM_FOR');
    fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: '45' }]);
    expect(fx.get('activity', made.id).leadTime).toBe(45);
    fx.type('line', 'lead', [{ target: item(fx.x1.id, a), value: '' }]);
    expect(fx.get('activity', made.id).leadTime ?? null).toBeNull();
    // R-SMX-48: all or nothing; apart from the fixed columns; the total is never typed.
    const mixed = fx.type('line', 'cost', [{ target: item(fx.x1.id, a), value: '100' }, { target: fixed(fx.x1.id, 'T.NNPO'), value: 'N-1' }]);
    expect(mixed.written).toBe(0);
    expect(mixed.refusals.map((refused) => refused.refusal.code)).toEqual(['MX_AMOUNT_APART', 'MX_AMOUNT_APART']);
    const half = fx.type('line', 'cost', [{ target: item(fx.x1.id, a), value: '1250.50' }, { target: item(fx.x1.id, b), value: '10' }]);
    expect(half).toMatchObject({ written: 0 });
    // Nothing of the gesture was written: the cost is still the 0 the activity was created with (R-SCH-87, Sch_Activities.AddRowWith).
    expect(fx.get('activity', made.id).forecastedTotalCost).toBe(0);
    expect(fx.type('line', 'cost', [{ target: item(fx.x1.id, a), value: '2027-03-01' }]).refusals[0]!.refusal.code).toBe('MX_AMOUNT_DATE');
    expect(fx.type('line', 'cost', [{ target: item(fx.x1.id, a), value: '-5' }]).refusals[0]!.refusal.code).toBe('MX_AMOUNT_INVALID');
    expect(fx.type('line', 'cost', [{ target: { kind: 'total', rowId: fx.x1.id }, value: '5' }]).refusals[0]!.refusal.code).toBe('MX_TOTAL');
    expect(fx.type('line', 'cost', [{ target: item(fx.x1.id, a), value: '1250.50' }]).written).toBe(1);
    expect(fx.model('line', { mode: 'cost' }).total(fx.x1.id)).toBe(fx.get('activity', made.id).forecastedTotalCost);
  });

  it('F-SMX-25, R-SMX-50 sub-item cells: created under their item by a date or a status; refused without item; a date reopens the closed item', async () => {
    const fx = await matrixFixture();
    const [a, b] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string];
    const made = fx.activity({ transition: fx.x1.id, type: a, status: 'COMPLETED' });
    const sub = (typeId: string, title: string) => ({ kind: 'sub' as const, rowId: fx.x1.id, typeId, title });
    expect(fx.type('line', 'dates', [{ target: sub(b, 'Check'), value: '2027-02-01' }]).refusals[0]!.refusal.code).toBe('MX_SUB_NO_ITEM');
    expect(fx.type('line', 'lead', [{ target: sub(a, 'Check'), value: '3' }]).refusals[0]!.refusal.code).toBe('MX_SUB_NO_LEAD');
    expect(fx.type('line', 'cost', [{ target: sub(a, 'Check'), value: '3' }]).refusals[0]!.refusal.code).toBe('MX_SUB_NO_AMOUNT');
    expect(fx.type('line', 'dates', [{ target: sub(a, 'Check'), value: '2027-02-01' }])).toMatchObject({ written: 1, created: 1 });
    const model = fx.model('line', { subItems: true });
    expect(model.types.find((type) => type.typeId === a)!.subTitles).toEqual(['Check']);
    // R-SMX-11: a title of the task template of the type has a column only once a task of the sheet carries it, as that task spells it.
    fx.ws.store.tx({ label: 'template' }, (w) => { w.update('activityType', a, { taskTemplate: 'Never used|CHECK' }); w.update('activityType', b, { taskTemplate: 'Sign' }); });
    expect(fx.model('line', { subItems: true }).allTypes.filter((type) => type.typeId === a || type.typeId === b).map((type) => type.subTitles)).toEqual([['Check'], []]);
    expect(knownTypeColumns(model.ctx).find((type) => type.typeId === a)!.subTitles).toEqual(['Never used', 'Check']);
    expect(model.subCell(fx.x1.id, a, 'check').sub).toMatchObject({ title: 'Check', status: 'OPEN', forecastDate: '2027-02-01' });
    expect(fx.get('activity', made.id).status).toBe('IN PROGRESS');
    fx.type('line', 'dates', [{ target: sub(a, 'Check'), value: 'Completed' }]);
    expect(model.ctx.services.store.table('task').all()[0]).toMatchObject({ status: 'COMPLETED', completedOn: '2027-01-15' });
  });

  it('R-SMX-50 a cancellation typed in a sub-item cell stamps the completion date left empty, never over a date (Smx_Write.TaskEntry: any closing status)', async () => {
    const fx = await matrixFixture();
    const [a] = fx.model('line').allTypes.map((type) => type.typeId) as [string];
    const made = fx.activity({ transition: fx.x1.id, type: a });
    const [first, second] = fx.ws.store.tx({ label: 't' }, (w) => [
      w.insert('task', { activity: made.id, title: 'Check', status: 'OPEN' }).id,
      w.insert('task', { activity: made.id, title: 'Send', status: 'OPEN', completedOn: '2026-12-01' }).id,
    ]) as [string, string];
    const sub = (title: string) => ({ kind: 'sub' as const, rowId: fx.x1.id, typeId: a, title });
    expect(fx.type('line', 'dates', [{ target: sub('Check'), value: 'cancelled' }, { target: sub('Send'), value: 'Cancelled' }]).refusals).toEqual([]);
    expect(fx.get('task', first)).toMatchObject({ status: 'CANCELLED', completedOn: '2027-01-15' });
    expect(fx.get('task', second)).toMatchObject({ status: 'CANCELLED', completedOn: '2026-12-01' });
    // A status that does not close writes no date.
    fx.type('line', 'dates', [{ target: sub('Check'), value: 'On hold' }]);
    expect(fx.get('task', first).completedOn).toBe('2027-01-15');
  });

  it('F-SMX-26, R-SMX-51, R-SMX-54, R-SMX-55, R-SMX-56 fixed columns: written on the owning record; read-only and computed refused; suppliers picked by number or name', async () => {
    const fx = await matrixFixture();
    const store = fx.ws.store;
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'T.NNPO'), value: 'N-77' }, { target: fixed(fx.x1.id, 'PDESC'), value: 'Bracket, left' }]).written).toBe(2);
    expect(fx.get('transition', fx.x1.id).nnpoNumber).toBe('N-77');
    expect(store.table('part').get(String(fx.x1.part))!.description).toBe('Bracket, left');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'PN'), value: 'P-9' }]).refusals[0]!.refusal).toMatchObject({ code: 'MX_READ_ONLY_COLUMN', params: { variant: 'project' } });
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'STEP'), value: 'x' }]).refusals[0]!.refusal).toMatchObject({ code: 'MX_READ_ONLY_COLUMN', params: { variant: 'computed' } });
    // R-SMX-56: the project shown on two rows keeps its name when the gesture gives it two.
    const conflict = fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'PNAME'), value: 'One' }, { target: fixed(fx.x2.id, 'PNAME'), value: 'Two' }]);
    expect(conflict.refusals.map((refused) => refused.refusal.code)).toEqual(['MX_CONFLICT', 'MX_CONFLICT']);
    expect(fx.get('project', fx.project.id).name).toBe('Alpha');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'PNAME'), value: 'Same' }, { target: fixed(fx.x2.id, 'PNAME'), value: 'Same' }]).written).toBe(2);
    expect(fx.get('project', fx.project.id).name).toBe('Same');
    // R-SMX-55: the comments of a supplier the line does not have yet.
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASCOM'), value: 'late' }]).refusals[0]!.refusal.code).toBe('MX_NO_ROLE_RECORD');
    // R-SMX-54: a number or a name picks the supplier of the role; a name never renames; homonyms are refused.
    const ids = store.tx({ label: 'suppliers' }, (w) => [w.insert('supplier', { number: '100200', name: 'Acme' }).id, w.insert('supplier', { number: '100300', name: 'Twin' }).id, w.insert('supplier', { number: '100400', name: 'twin' }).id]);
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNO'), value: '999' }]).refusals[0]!.refusal.code).toBe('MX_PICK_UNKNOWN');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNAME'), value: 'TWIN' }]).refusals[0]!.refusal.code).toBe('MX_PICK_AMBIGUOUS');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNAME'), value: 'acme' }]).written).toBe(1);
    const line = store.table('sourcing').all()[0]!;
    expect(line).toMatchObject({ transition: fx.x1.id, role: 'CURRENT', supplier: ids[0] });
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNO'), value: '100300' }]).written).toBe(1);
    expect(store.table('sourcing').get(line.id)!.supplier).toBe(ids[1]);
    expect(store.table('supplier').get(ids[0]!)!.name).toBe('Acme');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNO'), value: '' }]).refusals[0]!.refusal.code).toBe('MX_ROLE_NOT_EMPTIED');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASCOM'), value: 'late' }]).written).toBe(1);
    expect(store.table('supplier').get(ids[1]!)!.comments).toBe('late');
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'AUSM'), value: 'VSM' }]).written).toBe(1);
    expect(store.table('sourcing').get(line.id)!.materialSupplyMode).toBe('VSM');
    // R-SMX-51: a sourcing column on the sheet of the projects belongs to the lines.
    const project = fx.context('project');
    expect(project.options.columns.find((column) => column.code === 'AUSM')!.role).toBeDefined();
    expect(fx.type('project', 'dates', [{ target: fixed(fx.project.id, 'AUSM'), value: 'VSM' }]).refusals[0]!.refusal.code).toBe('MX_NOT_ON_THIS_SHEET');
  });

  it('F-SMX-28, R-SMX-63..67 Delete: a date is cleared, a field of the mode emptied, a state removes its record; a pasted blank keeps a closed one', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string];
    const dated = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-01', comments: 'note' });
    const done = fx.activity({ transition: fx.x1.id, type: b, status: 'COMPLETED' });
    const missing = fx.activity({ transition: fx.x1.id, type: c });
    const targets = [item(fx.x1.id, a), item(fx.x1.id, b), item(fx.x1.id, c), item(fx.x2.id, a)];
    const model = fx.model('line');
    // R-SMX-64: a blank pasted over "Completed" changes nothing.
    expect(planMatrixClear(model, [item(fx.x1.id, b)], false).plan.items).toHaveLength(0);
    const clear = planMatrixClear(model, targets);
    expect(clear.plan.items.map((rec) => rec.id).sort()).toEqual([done.id, missing.id].sort());
    expect(clear.plan.cleared).toEqual([{ entity: 'activity', id: dated.id, field: 'forecastedCompletionDate' }]);
    expect(clear.plan.question).toContain('2 ');
    const outcome = applyMatrixClear(model, clear, { label: 'Delete' }, PLAIN_WORDS);
    expect(outcome).toMatchObject({ deleted: 2, cleared: 1 });
    expect(activities(fx).map((rec) => rec.id)).toEqual([dated.id]);
    fx.ws.store.undo();
    expect(activities(fx)).toHaveLength(3);
    // In a mode that shows a field, Delete empties the field and keeps the item.
    const comments = fx.model('line', { mode: 'comments' });
    const text = planMatrixClear(comments, [item(fx.x1.id, a), item(fx.x1.id, b)]);
    expect(text.plan.items).toHaveLength(0);
    expect(text.plan.cleared).toEqual([{ entity: 'activity', id: dated.id, field: 'comments' }]);
    // A fixed cell is emptied by the rule of its column.
    fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'T.NNPO'), value: 'N-1' }]);
    const fixedClear = planMatrixClear(fx.model('line'), [fixed(fx.x1.id, 'T.NNPO'), fixed(fx.x1.id, 'PN')]);
    const report = applyMatrixClear(fx.model('line'), fixedClear, { label: 'Delete' }, PLAIN_WORDS);
    expect(report.cleared).toBe(1);
    expect(report.refusals.map((refused) => refused.refusal.code)).toEqual(['MX_READ_ONLY_COLUMN']);
    expect(fx.get('transition', fx.x1.id).nnpoNumber ?? null).toBeNull();
  });

  it('F-SMX-27, R-SMX-41 a pasted block is one gesture: the cells that pass are written, a refused one says why, undo takes it all back', async () => {
    const fx = await matrixFixture();
    const [nre, dvp] = [fx.typeId('NRE'), fx.typeId('DVP Approval')];
    const before = activities(fx).length;
    const report = fx.type('line', 'dates', [
      { target: item(fx.x1.id, nre), value: '2027-04-01' }, { target: item(fx.x1.id, dvp), value: '2027-04-20' },
      { target: item(fx.x2.id, nre), value: 'not a date' }, { target: item(fx.x2.id, dvp), value: '2027-05-21' },
    ]);
    expect(report).toMatchObject({ written: 3, created: 3 });
    expect(report.refusals.map((refused) => refused.refusal.code)).toEqual(['MX_NO_ITEM_YET']);
    expect(activities(fx)).toHaveLength(before + 3);
    fx.ws.store.undo();
    expect(activities(fx)).toHaveLength(before);
  });

  it('R-SMX-57 project start after project end: the two dates typed in one gesture are both refused, the record keeps its dates', async () => {
    const fx = await matrixFixture();
    const ctx = fx.context('project');
    const options = { mode: 'dates', words: PLAIN_WORDS, gesture: { label: 'dates' } };
    const cell = (code: string, value: string) => ({ target: { kind: 'fixed' as const, rowId: fx.project.id, code }, value });
    expect(applyEntries(ctx, [cell('P.START', '2027-01-10'), cell('P.END', '2027-06-30')], options)).toMatchObject({ written: 2, refusals: [] });
    const report = applyEntries(ctx, [cell('P.START', '2027-09-01'), cell('P.END', '2027-08-01'), cell('PNAME', 'Alpha 2')], options);
    expect(report.written).toBe(1);
    expect(report.refusals.map((refused) => [refused.target.kind === 'fixed' ? refused.target.code : '', refused.refusal.code])).toEqual([['P.START', 'MX_DATE_ORDER'], ['P.END', 'MX_DATE_ORDER']]);
    expect(report.refusals[0]!.refusal.params).toMatchObject({ record: 'P-100', start: '2027-09-01', end: '2027-08-01' });
    expect(fx.get('project', fx.project.id)).toMatchObject({ startDate: '2027-01-10', endDate: '2027-06-30', name: 'Alpha 2' });
    // One date alone against the date the record holds.
    expect(applyEntries(ctx, [cell('P.END', '2026-12-31')], options).refusals[0]!.refusal.code).toBe('MX_DATE_ORDER');
    expect(labels['refusal.MX_DATE_ORDER']).toBe('Project {record}: Project Start Date ({start}) cannot be after Project End Date ({end}). Nothing was changed.');
  });

  it('F-SMX-35, F-SMX-36, R-SMX-37, C-SMX-28 the colour of a stage, the stage of a type, the colour of a family and the default columns are changed in the app', async () => {
    const fx = await matrixFixture();
    const ctx = fx.context('line');
    const first = fx.model('line').allTypes[0]!;
    expect(setStageColor(ctx, first.stage!.id, 'red', { label: 'colour' })).toMatchObject({ ok: false, refusal: { code: 'MX_COLOR' } });
    expect(setStageColor(ctx, first.stage!.id, '#aa00ff', { label: 'colour' }).ok).toBe(true);
    expect(fx.model('line').stages.find((stage) => stage.id === first.stage!.id)!.color!.toUpperCase()).toBe('#AA00FF');
    const other = fx.model('line').stages.find((stage) => stage.id !== first.stage!.id)!;
    expect(setTypeStage(ctx, first.typeId, other.id, { label: 'stage' }).ok).toBe(true);
    expect(fx.model('line').allTypes.find((type) => type.typeId === first.typeId)!.stage!.id).toBe(other.id);
    expect(setTypeStage(ctx, first.typeId, 'S99', { label: 'stage' })).toMatchObject({ ok: false });
    expect(setFamilyColor(ctx, 'PART', '#112233', { label: 'family' }).ok).toBe(true);
    expect(fx.context('line').options.families.find((family) => family.key === 'PART')!.color).toBe('#112233');
    expect(setSheetDefaults(fx.context('line'), ['PN', 'PART', 'T.STAT'], { label: 'defaults' }).ok).toBe(true);
    expect(fx.model('line').fixed.map((column) => column.code)).toEqual(['PN', 'PART', 'T.STAT']);
    fx.ws.store.undo();
    expect(fx.model('line').fixed.map((column) => column.code)).toHaveLength(8);
  });
});
