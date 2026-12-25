// The work rules as the store applies them to every write, with the Tracker pack and with the generic pack.
// Inventory: F-DAT-20 (start derived at each save), C-SCH-02, C-SCH-03, C-SCH-05 (statuses by semantic roles, closing ones, default of the type).
import { describe, expect, it } from 'vitest';
import { RefusalError } from '../../../src/domain/model/records';
import { genericFixture, trackerFixture } from './support';

const refusal = (fn: () => unknown): { code: string; message: string; params?: Record<string, unknown> } => {
  try { fn(); } catch (error) { if (error instanceof RefusalError) return error.refusal; throw error; }
  throw new Error('No refusal.');
};

describe('work items in the store: creation (R-SCH-86, R-SCH-87, R-SCH-103)', () => {
  it('R-SCH-86 refuses a type of another level, an unknown line, a second item of the type on the line', async () => {
    const f = await trackerFixture();
    const part = f.partTypes[0]!;
    const step = f.projectTypes[0]!;
    expect(refusal(() => f.activity({ type: step.id, transition: f.x1.id }))).toMatchObject({ code: 'WORK_TYPE_LEVEL', params: { variant: 'PROJECT' } });
    expect(refusal(() => f.activity({ type: part.id }))).toMatchObject({ code: 'WORK_TYPE_LEVEL', params: { variant: 'TRANSITION' } });
    expect(refusal(() => f.activity({ type: 'NOPE', transition: f.x1.id })).code).toMatch(/WORK_TYPE_UNKNOWN|REF/);
    expect(refusal(() => f.activity({ transition: f.x1.id })).code).toMatch(/WORK_TYPE_REQUIRED|REQUIRED/);
    const first = f.activity({ type: part.id, transition: f.x1.id });
    expect(refusal(() => f.activity({ type: part.id, transition: f.x1.id }))).toMatchObject({ code: 'WORK_ITEM_EXISTS' });
    // The same type on another line is another item.
    expect(f.activity({ type: part.id, transition: f.x2.id }).id).not.toBe(first.id);
    // C-SCH-29: a deleted item keeps the place: it is restored, never recreated.
    f.ws.store.softDelete('activity', [first.id], { label: 'Delete Activity' });
    expect(refusal(() => f.activity({ type: part.id, transition: f.x1.id }))).toMatchObject({ code: 'WORK_ITEM_DELETED_TWIN' });
  });

  it('R-SCH-86 refuses an inactive type and a line of another project', async () => {
    const f = await trackerFixture();
    const part = f.partTypes[0]!;
    f.ws.store.tx({ label: 'Deactivate' }, (w) => w.update('activityType', part.id, { isActive: false }));
    expect(refusal(() => f.activity({ type: part.id, transition: f.x1.id }))).toMatchObject({ code: 'WORK_TYPE_INACTIVE' });
    const other = f.ws.store.tx({ label: 'p' }, (w) => w.insert('project', { number: 'P-200', name: 'Beta' }).id);
    expect(refusal(() => f.activity({ type: f.partTypes[1]!.id, project: other, transition: f.x1.id }))).toMatchObject({ code: 'WORK_LINE_DETACHED' });
  });

  it('R-SCH-87 starts an item with the default status of its type, else the default of the list; R-SCH-103 seeds its checklist', async () => {
    const f = await trackerFixture();
    const [a, b] = f.partTypes;
    f.ws.store.tx({ label: 'Type' }, (w) => {
      w.update('activityType', a!.id, { defaultStatus: 'IN PROGRESS', taskTemplate: ' Draft | Review |draft||Send ', defaultLeadTime: 10 });
    });
    const first = f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-11' });
    expect(first.status).toBe('IN PROGRESS');
    expect(f.activity({ type: b!.id, transition: f.x1.id }).status).toBe('OPEN');
    const tasks = f.ws.store.table('task').find('activity', first.id);
    expect(tasks.map((task) => task.title)).toEqual(['Draft', 'Review', 'Send']);
    expect(tasks.every((task) => task.status === 'OPEN')).toBe(true);
    // R-SCH-87 (Sch_Activities.AddRowWith): the Default Lead Time of the type is COPIED; a later change of the default leaves the activity where it is.
    expect(first.leadTime).toBe(10);
    expect(first.startDate).toBe('2027-03-01');
    f.ws.store.tx({ label: 'Type' }, (w) => w.update('activityType', a!.id, { defaultLeadTime: 4 }));
    expect(f.get('activity', first.id)).toMatchObject({ leadTime: 10, startDate: '2027-03-01' });
    // R-SCH-24, R-DAT-86, F-DAT-20: a lead time emptied follows the type, live.
    f.ws.store.tx({ label: 'Lead' }, (w) => w.update('activity', first.id, { leadTime: null }));
    expect(f.get('activity', first.id).startDate).toBe('2027-03-07');
    f.ws.store.tx({ label: 'Type' }, (w) => w.update('activityType', a!.id, { defaultLeadTime: 6 }));
    expect(f.get('activity', first.id).startDate).toBe('2027-03-05');
    // One gesture, one history entry: undoing the creation removes the item and its checklist.
    const created = f.activity({ type: a!.id, transition: f.x2.id });
    expect(f.ws.store.table('task').find('activity', created.id)).toHaveLength(3);
    f.ws.store.undo();
    expect(f.ws.store.table('activity').get(created.id)).toBeUndefined();
    expect(f.ws.store.table('task').find('activity', created.id)).toHaveLength(0);
  });
});

describe('work items in the store: status workflow (R-SCH-81, R-SCH-88, R-SCH-89, R-SCH-90, R-SCH-102)', () => {
  it('R-SCH-88 a closing status stamps Completed On once, keeps the start, and R-SCH-102 closes the open tasks like it', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'Type' }, (w) => w.update('activityType', type.id, { taskTemplate: 'One|Two|Three' }));
    const item = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-02-10', leadTime: 9 });
    const tasks = f.ws.store.table('task').find('activity', item.id);
    f.ws.store.tx({ label: 'Task' }, (w) => w.update('task', tasks[0]!.id, { status: 'CANCELLED' }));
    expect(f.get('task', tasks[0]!.id).completedOn ?? null).toBeNull();
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('activity', item.id, { status: 'complete' }));
    const closed = f.get('activity', item.id);
    // R-SCH-81: historical spellings are read and rewritten.
    expect(closed).toMatchObject({ status: 'COMPLETED', completedOn: '2027-01-15', startDate: '2027-02-01' });
    expect(f.ws.store.table('task').find('activity', item.id).map((task) => [task.status, task.completedOn ?? null])).toEqual([
      ['CANCELLED', null], ['COMPLETED', '2027-01-15'], ['COMPLETED', '2027-01-15'],
    ]);
    // Never over a date; an open status erases nothing.
    f.setToday('2027-01-20');
    f.ws.store.tx({ label: 'Reopen' }, (w) => w.update('activity', item.id, { status: 'OPEN' }));
    f.ws.store.tx({ label: 'Close', coalesce: false }, (w) => w.update('activity', item.id, { status: 'COMPLETED' }));
    expect(f.get('activity', item.id).completedOn).toBe('2027-01-15');
    // No rule reopens the tasks with the activity.
    expect(f.ws.store.table('task').find('activity', item.id).every((task) => task.status !== 'OPEN')).toBe(true);
    // The whole closing is one gesture.
    f.ws.store.undo();
    expect(f.get('activity', item.id).status).toBe('OPEN');
  });

  it('R-SCH-89 only a cancelled item keeps a justification, signed and dated when it changes', async () => {
    const f = await trackerFixture();
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id });
    f.ws.store.tx({ label: 'Cancel' }, (w) => w.update('activity', item.id, { status: 'CANCELLED', cancellationJustification: '  Not needed  ' }));
    expect(f.get('activity', item.id)).toMatchObject({ cancellationJustification: 'Not needed', cancelledBy: 'Ana', cancelledOn: '2027-01-15', completedOn: '2027-01-15' });
    f.setToday('2027-01-18');
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('activity', item.id, { comments: 'x' }));
    expect(f.get('activity', item.id).cancelledOn).toBe('2027-01-15');
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('activity', item.id, { cancellationJustification: 'Replaced' }));
    expect(f.get('activity', item.id)).toMatchObject({ cancellationJustification: 'Replaced', cancelledOn: '2027-01-18' });
    f.ws.store.tx({ label: 'Reopen' }, (w) => w.update('activity', item.id, { status: 'BLOCKED' }));
    const open = f.get('activity', item.id);
    expect([open.cancellationJustification ?? null, open.cancelledBy ?? null, open.cancelledOn ?? null]).toEqual([null, null, null]);
    // A justification on an item that is not cancelled is not kept.
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('activity', item.id, { cancellationJustification: 'No' }));
    expect(f.get('activity', item.id).cancellationJustification ?? null).toBeNull();
  });

  it('R-SCH-90 an end date written on a closed item reopens it (C-SCH-04) and keeps its completion date', async () => {
    const f = await trackerFixture();
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, status: 'CANCELLED', cancellationJustification: 'Why' });
    expect(item.completedOn).toBe('2027-01-15');
    f.ws.store.tx({ label: 'Select Date' }, (w) => w.update('activity', item.id, { forecastedCompletionDate: '2027-04-01' }));
    const reopened = f.get('activity', item.id);
    expect(reopened).toMatchObject({ status: 'IN PROGRESS', completedOn: '2027-01-15', forecastedCompletionDate: '2027-04-01' });
    expect(reopened.cancellationJustification ?? null).toBeNull();
    // A form that states the status keeps it.
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('activity', item.id, { status: 'COMPLETED' }));
    f.ws.store.tx({ label: 'Edit Activity', command: 'work.form' }, (w) => w.update('activity', item.id, { forecastedCompletionDate: '2027-05-01' }));
    expect(f.get('activity', item.id).status).toBe('COMPLETED');
  });

  it('R-SCH-101 a task needs a title unique on its activity; only COMPLETED stamps its date', async () => {
    const f = await trackerFixture();
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id });
    const add = (values: Record<string, unknown>) => f.ws.store.tx({ label: 'Add Task' }, (w) => w.insert('task', { activity: item.id, ...values }).id);
    const first = add({ title: 'Call supplier' });
    expect(f.get('task', first).status).toBe('OPEN');
    expect(refusal(() => add({ title: '  call SUPPLIER ' }))).toMatchObject({ code: 'WORK_TITLE_TAKEN' });
    expect(refusal(() => add({ title: '   ' })).code).toMatch(/WORK_TITLE_REQUIRED|REQUIRED/);
    f.ws.store.tx({ label: 'Edit Task' }, (w) => w.update('task', first, { status: 'COMPLETED' }));
    expect(f.get('task', first).completedOn).toBe('2027-01-15');
    // R-SCH-105: a deleted task does not hold its title.
    f.ws.store.softDelete('task', [first], { label: 'Delete Task' });
    expect(f.get('task', add({ title: 'Call supplier' })).title).toBe('Call supplier');
  });
});

describe('work items in the store: the generic pack, recursive sub-tasks', () => {
  it('nests tasks without limit, refuses a loop, and rolls statuses up and down by the options of the pack', async () => {
    const f = await genericFixture();
    const add = (values: Record<string, unknown>) => f.ws.store.tx({ label: 'Ajout' }, (w) => w.insert('workItem', { project: f.project.id, ...values }).id);
    const top = add({ title: 'Lot 1' });
    const child = add({ title: 'Étude', parent: top });
    const leaf = add({ title: 'Plan', parent: child });
    const other = add({ title: 'Devis', parent: child });
    expect(f.ws.store.table('workItem').get(leaf)!.status).toBe('TODO');
    expect(refusal(() => f.ws.store.tx({ label: 'Move' }, (w) => w.update('workItem', top, { parent: leaf })))).toMatchObject({ code: 'WORK_PARENT_LOOP' });
    // Closing a parent closes everything under it.
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('workItem', child, { status: 'DONE' }));
    expect([leaf, other].map((id) => f.ws.store.table('workItem').get(id)!.status)).toEqual(['DONE', 'DONE']);
    // The last open sub-task done closes its parent.
    expect(f.ws.store.table('workItem').get(top)!.status).toBe('DONE');
    // A sub-task reopened reopens its parents.
    f.ws.store.tx({ label: 'Reopen' }, (w) => w.update('workItem', leaf, { status: 'IN_PROGRESS' }));
    expect([child, top].map((id) => f.ws.store.table('workItem').get(id)!.status)).toEqual(['TODO', 'TODO']);
  });
});
