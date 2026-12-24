import { describe, expect, it } from 'vitest';
import { childPreset, containerField, descendantIds, readField, refOptions, refTitle } from '../../../src/domain/records';
import { createRecord, deleteRecords, updateRecords } from '../../../src/application/records/actions';
import { fieldOf, fixture } from '../../support/records';

function seeded() {
  const env = fixture();
  const { store } = env;
  const add = (entity: string, values: Record<string, unknown>): string => {
    const created = createRecord(store, entity, values);
    if (!created.ok) throw new Error(created.refusal.message);
    return created.value.id;
  };
  const ann = add('person', { name: 'Ann', sort: 20 });
  const bob = add('person', { name: 'Bob', sort: 10 });
  const zed = add('person', { name: 'Zed', active: false });
  const p1 = add('project', { code: 'P1', name: 'Alpha' });
  const p2 = add('project', { code: 'P2', name: 'Beta' });
  const a = add('task', { project: p1, name: 'A' });
  const a1 = add('task', { project: p1, name: 'A1', parent: a });
  const a11 = add('task', { project: p1, name: 'A11', parent: a1 });
  const b = add('task', { project: p1, name: 'B' });
  const other = add('task', { project: p2, name: 'Other' });
  return { ...env, ann, bob, zed, p1, p2, a, a1, a11, b, other };
}

describe('reference options', () => {
  it('offers the living, active records in the order of their list, answering to their id and key', () => {
    const env = seeded();
    const options = refOptions(env.store, fieldOf('task', 'assignee'));
    expect(options.map((option) => option.label)).toEqual(['Bob', 'Ann']);
    const projects = refOptions(env.store, fieldOf('task', 'project'));
    expect(projects[0]).toEqual({ id: env.p1, label: 'Alpha', keys: [env.p1, 'P1'] });
    deleteRecords(env.store, 'project', [env.p2]);
    expect(refOptions(env.store, fieldOf('task', 'project')).map((option) => option.label)).toEqual(['Alpha']);
  });

  it('keeps to the container of the record: a task is given a parent of its own project', () => {
    const env = seeded();
    const field = fieldOf('task', 'parent');
    expect(containerField(env.store.entityDef('task')!, 'project')).toBe('project');
    expect(containerField(env.store.entityDef('person')!, 'project')).toBeUndefined();
    const inP1 = refOptions(env.store, field, { containerEntity: 'project', containerId: env.p1 });
    expect(inP1.map((option) => option.label)).toEqual(['A', 'A1', 'A11', 'B']);
    expect(refOptions(env.store, field, { containerEntity: 'project', containerId: env.p2 }).map((option) => option.label)).toEqual(['Other']);
    // People belong to no project: the scope does not narrow them.
    expect(refOptions(env.store, fieldOf('task', 'assignee'), { containerEntity: 'project', containerId: env.p2 })).toHaveLength(2);
  });

  it('never offers a record as its own parent, nor one of its descendants', () => {
    const env = seeded();
    expect(Array.from(descendantIds(env.store, env.store.entityDef('task')!, env.a)).sort()).toEqual([env.a1, env.a11].sort());
    const options = refOptions(env.store, fieldOf('task', 'parent'), {
      containerEntity: 'project', containerId: env.p1, self: { entity: 'task', id: env.a },
    });
    expect(options.map((option) => option.label)).toEqual(['B']);
  });

  it('names a record that is inactive or deleted, and falls back on the id', () => {
    const env = seeded();
    expect(refTitle(env.store, 'person', env.zed)).toBe('Zed');
    deleteRecords(env.store, 'task', [env.b]);
    expect(refTitle(env.store, 'task', env.b)).toBe('B');
    expect(refTitle(env.store, 'task', 'nope')).toBe('nope');
  });
});

describe('cells written from a grid', () => {
  it('reads one entry with the checks of the form, ignoring the other fields', () => {
    const env = seeded();
    const def = env.store.entityDef('project')!;
    const before = env.store.table('project').get(env.p1)!;
    expect(readField(def, 'budget', '1 200,50', { before })).toEqual({ ok: true, value: 120050 });
    expect(readField(def, 'name', '  ', { before })).toMatchObject({ ok: false, problem: { code: 'REQUIRED' } });
    expect(readField(def, 'start', 'soon', { before })).toMatchObject({ ok: false, problem: { code: 'ENTRY_DATE' } });
    expect(readField(def, 'progress', '150', { before })).toMatchObject({ ok: false, problem: { code: 'INVALID_VALUE' } });
    expect(readField(def, 'status', 'LEGACY', { before, lists: env.lists })).toMatchObject({ ok: false, problem: { code: 'NOT_OFFERED' } });
    // A record whose name is missing can still have another cell written.
    expect(readField(def, 'budget', '10', { before: { ...before, name: null } })).toEqual({ ok: true, value: 1000 });
  });

  it('writes several records in one gesture, undone in one step, all or nothing', () => {
    const env = seeded();
    const done = updateRecords(env.store, 'task', [
      { id: env.a, patch: { name: 'A*' } }, { id: env.b, patch: { name: 'B*' } }, { id: env.a, patch: { sort: 5 } },
    ]);
    expect(done).toEqual({ ok: true, value: 2 });
    expect(env.store.table('task').get(env.a)).toMatchObject({ name: 'A*', sort: 5 });
    env.store.undo();
    expect(env.store.table('task').get(env.a)!.name).toBe('A');
    expect(env.store.table('task').get(env.b)!.name).toBe('B');
    const refused = updateRecords(env.store, 'task', [{ id: env.a, patch: { name: 'kept?' } }, { id: env.b, patch: { name: null } }]);
    expect(refused.ok).toBe(false);
    expect(env.store.table('task').get(env.a)!.name).toBe('A');
  });
});

describe('a record created under another one', () => {
  it('receives the link to it and the container they share', () => {
    const env = seeded();
    const task = env.store.entityDef('task')!;
    const parent = env.store.table('task').get(env.a)!;
    // A sub-task belongs to the project of its task: the form does not ask for it again.
    expect(childPreset(task, 'parent', task, parent)).toEqual({ parent: env.a, project: parent.project });
    // A task created under a project only receives the project.
    const project = env.store.entityDef('project')!;
    expect(childPreset(task, 'project', project, env.store.table('project').get(env.p1)!)).toEqual({ project: env.p1 });
  });
});
