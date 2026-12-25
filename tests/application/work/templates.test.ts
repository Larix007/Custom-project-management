// Applying a Phase Template through the store of a Tracker workspace (R-SCH-63..73, R-SCH-132..135).
import { beforeEach, describe, expect, it } from 'vitest';
import { RefusalError, type Rec } from '../../../src/domain/model/records';
import { applyTemplate } from '../../../src/application/work/templates';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
let template: Rec;
const tx = <T>(run: (w: Parameters<Parameters<TrackerFixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);
const refusal = (run: () => unknown): { code: string; message: string } => {
  try { run(); } catch (error) { if (error instanceof RefusalError) return error.refusal; throw error; }
  throw new Error('expected a refusal');
};
const activities = (): Rec[] => f.ws.store.table('activity').all();
const tasksOf = (activity: Rec): string[] => f.ws.store.table('task').find('activity', activity.id).map((task) => String(task.title));

beforeEach(async () => {
  f = await trackerFixture();
  const [a, b, c] = f.partTypes;
  tx((w) => {
    for (const type of [...f.projectTypes, ...f.partTypes]) w.update('activityType', type.id, { predecessors: [], taskTemplate: null, defaultLeadTime: 10 });
    w.update('activityType', a!.id, { taskTemplate: 'Type task' });
    w.update('transition', f.x1.id, { substantiationType: 'CR' });
  });
  template = tx((w) => {
    const made = w.insert('phaseTemplate', { name: 'Launch' });
    w.insert('phaseTemplateItem', { template: made.id, type: f.projectTypes[0]!.id, taskTitles: 'Kick|Plan', sortOrder: 1 });
    w.insert('phaseTemplateItem', { template: made.id, type: a!.id, sortOrder: 2 });
    w.insert('phaseTemplateItem', { template: made.id, type: b!.id, taskTitles: 'Order', leadTime: 25, predecessors: [a!.id], sortOrder: 3 });
    w.insert('phaseTemplateItem', { template: made.id, type: c!.id, substantiationTypes: ['CR'], sortOrder: 4 });
    w.update('project', f.project.id, { phaseTemplate: made.id });
    return made;
  });
});

describe('applying a template (F-SCH-38, R-SCH-70, R-SCH-132, R-SCH-133)', () => {
  it('R-SCH-132, R-SCH-133 creates what is missing on the project and on each open line, with the checklist, lead time and own predecessors of the elements', () => {
    const [a, b, c] = f.partTypes;
    const result = applyTemplate(f.services, { projectId: f.project.id });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The project step, A and B on both PN Levels, C on the CR one only.
    expect(result.value.created).toBe(6);
    expect(result.value.subItems).toBe(4);
    const kickoff = activities().find((rec) => rec.type === f.projectTypes[0]!.id && !rec.transition)!;
    expect(tasksOf(kickoff)).toEqual(['Kick', 'Plan']);
    const onX1 = activities().filter((rec) => rec.transition === f.x1.id);
    expect(onX1.map((rec) => rec.type).sort()).toEqual([a!.id, b!.id, c!.id].sort());
    expect(activities().filter((rec) => rec.transition === f.x2.id).map((rec) => rec.type).sort()).toEqual([a!.id, b!.id].sort());
    const second = onX1.find((rec) => rec.type === b!.id)!;
    expect([second.leadTime, second.predecessors, tasksOf(second)]).toEqual([25, [a!.id], ['Order']]);
    // R-SCH-133: the checklist of the element in place of that of the type, even when it is empty.
    expect(tasksOf(onX1.find((rec) => rec.type === a!.id)!)).toEqual([]);
    expect(result.value.notes.some((note) => note.includes('P-100 / 0332417131') && note.includes('wait for one'))).toBe(true);
    // R-SCH-70: applying again creates nothing and touches nothing.
    const again = applyTemplate(f.services, { projectId: f.project.id });
    expect(again.ok && again.value.created).toBe(0);
    // One gesture: one undo removes everything the application created.
    f.ws.store.undo();
    expect(activities()).toHaveLength(0);
    expect(f.ws.store.table('task').all()).toHaveLength(0);
  });

  it('R-SCH-134 own predecessors that would close a loop are refused: the item is created with those of its type', () => {
    const [a, b] = f.partTypes;
    tx((w) => w.update('activityType', a!.id, { predecessors: [b!.id] }));
    const result = applyTemplate(f.services, { projectId: f.project.id });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const second = activities().find((rec) => rec.transition === f.x1.id && rec.type === b!.id)!;
    expect(second.predecessors ?? []).toEqual([]);
    expect(result.value.notes.some((note) => note.includes('created with the predecessors of its type') && note.includes('loop'))).toBe(true);
  });

  it('R-SCH-112, R-SCH-135 a new line of a project that follows a template receives its items in the same commit', () => {
    const part = tx((w) => w.insert('part', { number: '0332417139', description: 'Cover' }));
    const level = tx((w) => w.insert('transition', { project: f.project.id, part: part.id, substantiationType: 'CR' }));
    const mine = activities().filter((rec) => rec.transition === level.id);
    expect(mine).toHaveLength(3);
    expect(activities().some((rec) => !rec.transition)).toBe(false);
    f.ws.store.undo();
    expect(f.ws.store.table('transition').get(level.id)).toBeUndefined();
    expect(activities()).toHaveLength(0);
    // A line created closed receives nothing.
    const closed = tx((w) => w.insert('transition', { project: f.project.id, part: part.id, status: 'CANCELLED' }));
    expect(activities().filter((rec) => rec.transition === closed.id)).toHaveLength(0);
  });
});

describe('rules of the templates (R-SCH-64..68)', () => {
  it('R-SCH-64 a template has a unique name and is not deleted while a project follows it', () => {
    expect(refusal(() => tx((w) => w.insert('phaseTemplate', { name: ' launch ' }))).code).toBe('WORK_TEMPLATE_NAME_TAKEN');
    expect(refusal(() => tx((w) => w.remove('phaseTemplate', template.id))).code).toBe('WORK_TEMPLATE_FOLLOWED');
  });

  it('R-SCH-65, R-SCH-66, R-SCH-67 an element comes once per overlapping values and keeps only what differs from its type', () => {
    const [a, b] = f.partTypes;
    expect(refusal(() => tx((w) => w.insert('phaseTemplateItem', { template: template.id, type: a!.id, substantiationTypes: ['CR'] }))).code).toBe('WORK_TEMPLATE_TYPE_TWICE');
    expect(refusal(() => tx((w) => w.insert('phaseTemplateItem', { template: template.id, type: f.projectTypes[1]!.id, substantiationTypes: ['CR'] }))).code).toBe('WORK_TEMPLATE_SUBSET_ROOT');
    const other = tx((w) => w.insert('phaseTemplate', { name: 'Other' }));
    const item = tx((w) => w.insert('phaseTemplateItem', { template: other.id, type: b!.id, leadTime: 10, predecessors: [] }));
    expect(f.get('phaseTemplateItem', item.id).leadTime ?? null).toBeNull();
    expect(refusal(() => tx((w) => w.update('phaseTemplateItem', item.id, { predecessors: [b!.id] }))).code).toBe('WORK_PREDECESSOR_SELF');
  });
});
