import { describe, expect, it } from 'vitest';
import {
  countsByStatus, deadlineField, lateItems, myItems, ownerField, recentGestures, statusField, upcomingDeadlines, workEntities,
} from '../../../src/domain/personal/widget-data';
import { CUSTOM_FIELD_KINDS, fieldUsage } from '../../../src/domain/config/usage';
import { FIELD_KINDS } from '../../../src/domain/model/schema';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { open } from '../../support/config';

async function fixture() {
  const { ws } = await open(GENERIC_PACK, new MemoryAdapter());
  const ids = ws.store.tx({ label: 'Seed' }, (w) => {
    const alex = w.insert('person', { name: 'Alex' });
    const sam = w.insert('person', { name: 'Sam' });
    const atlas = w.insert('project', { name: 'Atlas', code: 'ATLAS', end: '2026-12-31' });
    const borea = w.insert('project', { name: 'Borea', code: 'BOREA' });
    const task = (title: string, project: string, extra: Record<string, unknown>) => w.insert('workItem', { title, project, ...extra }).id;
    task('Late one', atlas.id, { due: '2026-11-01', assignee: alex.id, status: 'IN_PROGRESS' });
    task('Due soon', atlas.id, { due: '2026-11-12', assignee: sam.id });
    task('Due later', atlas.id, { due: '2026-12-20', assignee: alex.id });
    task('Done late', atlas.id, { due: '2026-10-01', assignee: alex.id, status: 'DONE' });
    task('Other project', borea.id, { due: '2026-11-11', assignee: alex.id });
    task('No date', atlas.id, { assignee: alex.id });
    return { atlas: atlas.id, borea: borea.id };
  });
  return { ws, ...ids, entities: ws.config.pack().entities };
}

describe('data of the delivered widgets, on any pack', () => {
  it('finds the status, the deadline and the person in charge from the definitions, never from a name of entity', async () => {
    const { ws, entities } = await fixture();
    const task = entities.find((def) => def.key === 'workItem')!;
    // Adapted with the documents lot: the generic pack delivers the documents of a project, a work entity like the others.
    // Adapted with the versions of the plan: the generic pack keeps them in a work entity of its own.
    expect(workEntities(entities).map((def) => def.key)).toEqual(['project', 'phase', 'workItem', 'gate', 'gateCriterion', 'gateApprover', 'budgetVersion', 'budgetEntry', 'document']);
    expect(statusField(task, ws.lists)?.key).toBe('status');
    expect(deadlineField(task)?.key).toBe('due');
    expect(deadlineField(entities.find((def) => def.key === 'project')!)?.key).toBe('end');
    expect(ownerField(task, entities)?.key).toBe('assignee');
    // A pack may name them itself.
    expect(deadlineField({ ...task, options: { deadlineField: 'start' } })?.key).toBe('start');
    expect(deadlineField({ ...task, fields: task.fields.filter((f) => f.kind !== 'date') })).toBeUndefined();
  });

  it('counts the records of an entity by status, in the order of the list', async () => {
    const { ws, entities, atlas } = await fixture();
    const task = entities.find((def) => def.key === 'workItem')!;
    const all = countsByStatus(ws.store, task, ws.lists)!;
    expect(all.total).toBe(6);
    expect(all.counts.map((c) => [c.value, c.count, c.closed])).toEqual([['TODO', 4, false], ['IN_PROGRESS', 1, false], ['DONE', 1, true]]);
    expect(all.counts[0]).toMatchObject({ label: 'À faire', color: '#636A76' });
    expect(countsByStatus(ws.store, task, ws.lists, { projectEntity: 'project', projectId: atlas })!.total).toBe(5);
    expect(countsByStatus(ws.store, entities.find((def) => def.key === 'person')!, ws.lists)).toBeNull();
  });

  it('lists what is due soon and what is late, open items only, the nearest first', async () => {
    const { ws, entities, atlas } = await fixture();
    const today = '2026-11-10' as const;
    const upcoming = upcomingDeadlines(ws.store, entities, ws.lists, { today });
    expect(upcoming.map((item) => [item.title, item.days])).toEqual([['Other project', 1], ['Due soon', 2]]);
    expect(upcomingDeadlines(ws.store, entities, ws.lists, { today, days: 60 }).map((item) => item.title))
      .toEqual(['Other project', 'Due soon', 'Due later', 'Atlas']);
    const late = lateItems(ws.store, entities, ws.lists, { today });
    expect(late.map((item) => [item.title, item.days, item.status?.label])).toEqual([['Late one', -9, 'En cours']]);
    expect(upcomingDeadlines(ws.store, entities, ws.lists, { today }, { projectEntity: 'project', projectId: atlas }).map((item) => item.title)).toEqual(['Due soon']);
    expect(upcomingDeadlines(ws.store, entities, ws.lists, { today, days: 60, limit: 1 })).toHaveLength(1);
  });

  it('leaves out what was deleted', async () => {
    const { ws, entities } = await fixture();
    const late = ws.store.table('workItem').all().find((rec) => rec.title === 'Late one')!;
    ws.store.softDelete('workItem', [late.id], { label: 'Delete' });
    expect(lateItems(ws.store, entities, ws.lists, { today: '2026-11-10' })).toEqual([]);
  });

  it('lists what is in the charge of the user: the person who bears his name', async () => {
    const { ws, entities, borea } = await fixture();
    const mine = myItems(ws.store, entities, ws.lists, ' alex ', { today: '2026-11-10' });
    expect(mine.map((item) => item.title)).toEqual(['Late one', 'Other project', 'Due later', 'No date']);
    expect(mine[0]).toMatchObject({ entity: 'workItem', entityLabel: 'Tâche', days: -9 });
    expect(myItems(ws.store, entities, ws.lists, 'alex', {}, { projectEntity: 'project', projectId: borea }).map((item) => item.title)).toEqual(['Other project']);
    expect(myItems(ws.store, entities, ws.lists, 'Nobody')).toEqual([]);
    expect(myItems(ws.store, entities, ws.lists, '')).toEqual([]);
  });

  it('lists the last gestures of the users, the most recent first', async () => {
    const { ws } = await fixture();
    ws.store.tx({ label: 'Rename' }, (w) => w.update('project', ws.store.table('project').all()[0]!.id, { name: 'Atlas 2' }));
    const recent = recentGestures(ws.store.exportHistory(), 2);
    expect(recent.map((line) => line.label)).toEqual(['Rename', 'Seed']);
    expect(recent[0]).toMatchObject({ by: 'alex', records: 1 });
    expect(recentGestures({ undo: [] })).toEqual([]);
  });
});

describe('usage of a field, said before it is removed', () => {
  it('counts the living records that hold a value, the deleted ones apart', async () => {
    const { ws, atlas } = await fixture();
    expect(fieldUsage(ws.store, 'workItem', 'due')).toEqual({ records: 5, deleted: 0, total: 6 });
    expect(fieldUsage(ws.store, 'workItem', 'assignee')).toEqual({ records: 6, deleted: 0, total: 6 });
    // A field nobody filled in, and one that does not exist: nothing is touched.
    expect(fieldUsage(ws.store, 'workItem', 'nope')).toEqual({ records: 0, deleted: 0, total: 6 });
    // The tasks of a deleted project go to the bin with it: they keep their values, and are counted apart.
    const deleted = ws.store.softDelete('project', [atlas], { label: 'Delete' });
    expect(deleted.ok).toBe(true);
    expect(fieldUsage(ws.store, 'workItem', 'due')).toEqual({ records: 1, deleted: 4, total: 1 });
  });

  it('offers only kinds the engine knows for a field added by the workspace', () => {
    for (const kind of CUSTOM_FIELD_KINDS) expect(FIELD_KINDS).toContain(kind);
    expect(CUSTOM_FIELD_KINDS).not.toContain('json');
  });
});
