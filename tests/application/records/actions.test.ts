import { describe, expect, it } from 'vitest';
import { counterText, depthOf, editTargetProblem, filterByText, listPolicy, massReportText, nextSortValue, orderBySort, restoreChoices, restoredWith, selfParentField, sortFieldOf, treeRows, uniqueLabel, usageCounts } from '../../../src/domain/records';
import { createRecord, deleteRecords, moveRecord, restoreDeleted, setRecordsActive, updateRecord } from '../../../src/application/records/actions';
import type { Rec } from '../../../src/domain/model/records';
import { ENTITIES, fixture } from '../../support/records';

const def = (key: string) => ENTITIES.find((entity) => entity.key === key)!;

function withPeople() {
  const fx = fixture();
  const ids: string[] = [];
  for (const [name, sort] of [['Ada', 10], ['Bob', 20], ['Cy', 30]] as const) {
    const created = createRecord(fx.store, 'person', { name, sort });
    if (!created.ok) throw new Error(created.refusal.message);
    ids.push(created.value.id);
  }
  const names = () => orderBySort(fx.store.table('person').all(), 'sort').map((rec) => rec.name);
  return { ...fx, ids, names };
}

describe('list policy by removal policy (R-CFG-22)', () => {
  it('offers Delete for soft and hard entities, Activate/Deactivate where an active field exists, Move where an order exists', () => {
    expect(listPolicy(def('project'))).toEqual({ canDelete: true, restorable: true, canActivate: false, canMove: false });
    expect(listPolicy(def('person'))).toEqual({ canDelete: false, restorable: false, canActivate: true, canMove: true });
    expect(listPolicy(def('link'))).toEqual({ canDelete: true, restorable: false, canActivate: false, canMove: false });
    expect(sortFieldOf(def('task'))?.key).toBe('sort');
    expect(selfParentField(def('task'))).toBe('parent');
    expect(selfParentField(def('project'))).toBeUndefined();
  });

  it('Edit takes exactly one row', () => {
    expect(editTargetProblem(def('project'), ['a'])).toBeNull();
    expect(editTargetProblem(def('project'), [])?.message).toBe('Select exactly one project.');
    expect(editTargetProblem(def('project'), ['a', 'b'])?.code).toBe('SELECT_ONE');
  });
});

describe('create and update', () => {
  it('creates a record with its defaults in one gesture that can be undone', () => {
    const { store } = fixture();
    const created = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    expect(created.ok && created.value.status).toBe('OPEN');
    expect(store.undoStack().map((g) => g.label)).toEqual(['New Project']);
    store.undo();
    expect(store.table('project').count()).toBe(0);
  });

  it('returns the refusal of the store as a value, nothing written', () => {
    const { store } = fixture();
    createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    const twin = createRecord(store, 'project', { code: 'p 1', name: 'Other' });
    expect(twin.ok ? '' : twin.refusal.code).toBe('DUPLICATE');
    expect(store.table('project').count()).toBe(1);
  });

  it('refuses an update of a record changed since it was read', () => {
    const { store } = fixture();
    const created = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    if (!created.ok) throw new Error('setup');
    updateRecord(store, 'project', created.value.id, { name: 'Beta' });
    const stale = updateRecord(store, 'project', created.value.id, { name: 'Gamma' }, { expectedVersion: created.value._v });
    expect(stale.ok ? '' : stale.refusal.code).toBe('STALE');
    expect(store.table('project').get(created.value.id)!.name).toBe('Beta');
  });
});

describe('delete (R-CFG-22)', () => {
  it('a list that only deactivates refuses to delete', () => {
    const { store, ids } = withPeople();
    const result = deleteRecords(store, 'person', [ids[0]!]);
    expect(result.ok ? '' : result.refusal.message).toBe('This list does not delete: deactivate the item instead.');
  });

  it('marks a soft-deleted selection under one batch, children included, in one gesture', () => {
    const { store } = fixture();
    const a = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    const b = createRecord(store, 'project', { code: 'P2', name: 'Beta' });
    if (!a.ok || !b.ok) throw new Error('setup');
    createRecord(store, 'task', { project: a.value.id, name: 'T1' });
    const before = store.undoStack().length;
    const result = deleteRecords(store, 'project', [a.value.id, b.value.id]);
    expect(result.ok && result.value).toMatchObject({ done: 2, total: 2, failures: [] });
    expect(store.undoStack().length).toBe(before + 1);
    expect(store.table('project').count()).toBe(0);
    expect(store.table('task').count()).toBe(0);
    const batches = new Set(store.table('project').all({ includeDeleted: true }).map((rec) => rec._deletedBatch));
    expect(batches.size).toBe(1);
    store.undo();
    expect(store.table('task').count()).toBe(1);
  });

  it('erases the records of a hard-deleted entity', () => {
    const { store } = fixture();
    const link = createRecord(store, 'link', { url: 'https://example.test' });
    if (!link.ok) throw new Error('setup');
    const result = deleteRecords(store, 'link', [link.value.id]);
    expect(result.ok && result.value.done).toBe(1);
    expect(store.table('link').count({ includeDeleted: true })).toBe(0);
  });

  it('writes what can be written and names what was refused', () => {
    const { store } = fixture();
    const a = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    const b = createRecord(store, 'project', { code: 'P2', name: 'Beta' });
    if (!a.ok || !b.ok) throw new Error('setup');
    store.addRule({
      name: 'keep-beta', entity: 'project',
      onSoftDelete: (ctx) => (ctx.rec.code === 'P2'
        ? { code: 'KEEP', message: 'Beta is kept.', entity: 'project', id: ctx.rec.id } : undefined),
    });
    const result = deleteRecords(store, 'project', [a.value.id, b.value.id]);
    if (!result.ok) throw new Error('refused');
    expect(result.value.done).toBe(1);
    expect(result.value.failures.map((f) => f.label)).toEqual(['Beta']);
    expect(massReportText(result.value, 'deleted')).toBe('1 deleted; failures:\n- Beta: Beta is kept.');
    expect(store.table('project').all().map((rec) => rec.name)).toEqual(['Beta']);
  });

  it('asks for a selection', () => {
    const { store } = fixture();
    const result = deleteRecords(store, 'project', []);
    expect(result.ok ? '' : result.refusal.message).toBe('Select at least one project.');
  });
});

describe('activate and deactivate (R-CFG-22)', () => {
  it('applies to the whole selection in one gesture and counts what really changed', () => {
    const { store, ids } = withPeople();
    const before = store.undoStack().length;
    const off = setRecordsActive(store, 'person', ids, false);
    expect(off.ok && off.value.done).toBe(3);
    expect(store.undoStack().length).toBe(before + 1);
    const again = setRecordsActive(store, 'person', [ids[0]!], false);
    expect(again.ok && again.value.done).toBe(0);
    expect(store.undoStack().length).toBe(before + 1);
    const on = setRecordsActive(store, 'person', [ids[1]!], true);
    expect(on.ok && on.value.done).toBe(1);
    expect(store.table('person').all().map((rec) => rec.active)).toEqual([false, true, false]);
  });

  it('refuses for an entity without an active state', () => {
    const { store } = fixture();
    expect(setRecordsActive(store, 'project', ['x'], false).ok).toBe(false);
  });

  it('reports a partial change with the rows left as they were', () => {
    expect(massReportText({
      done: 2, total: 3, failures: [{ id: 'c', label: 'Cy', refusal: { code: 'X', message: 'Still used.' } }],
    }, 'changed')).toBe('2 of 3 selected row(s) changed. Not changed:\n- Cy: Still used.');
    expect(massReportText({ done: 3, total: 3, failures: [] }, 'changed')).toBe('');
  });
});

describe('manual order (R-CFG-21)', () => {
  it('exchanges the order with the neighbour', () => {
    const { store, ids, names } = withPeople();
    const all = () => store.table('person').all();
    expect(moveRecord(store, 'person', ids[2]!, -1, all()).ok).toBe(true);
    expect(names()).toEqual(['Ada', 'Cy', 'Bob']);
    expect(moveRecord(store, 'person', ids[0]!, 1, all()).ok).toBe(true);
    expect(names()).toEqual(['Cy', 'Ada', 'Bob']);
    expect(store.undoStack().at(-1)!.label).toBe('Move Down');
  });

  it('refuses at the top and at the bottom, naming the record', () => {
    const { store, ids } = withPeople();
    const top = moveRecord(store, 'person', ids[0]!, -1, store.table('person').all());
    expect(top.ok ? '' : top.refusal.message).toBe("'Ada' is already at the top of the list.");
    const bottom = moveRecord(store, 'person', ids[2]!, 1, store.table('person').all());
    expect(bottom.ok ? '' : bottom.refusal.message).toBe("'Cy' is already at the bottom of the list.");
  });

  it('renumbers 10, 20, 30 first when an order is empty or shared', () => {
    const { store } = fixture();
    const made = [['Ada', 5], ['Bob', 5], ['Cy', null]].map(([name, sort]) => {
      const created = createRecord(store, 'person', { name, sort });
      if (!created.ok) throw new Error('setup');
      return created.value.id;
    });
    expect(moveRecord(store, 'person', made[2]!, -1, store.table('person').all()).ok).toBe(true);
    const rows = orderBySort(store.table('person').all(), 'sort').map((rec) => [rec.name, rec.sort]);
    expect(rows).toEqual([['Ada', 10], ['Cy', 20], ['Bob', 30]]);
  });

  it('says so for a list without an order', () => {
    const { store } = fixture();
    const result = moveRecord(store, 'project', 'x', 1, []);
    expect(result.ok ? '' : result.refusal.message).toBe('This list keeps its own order.');
  });

  it('orders stably with the empty orders last, and gives the next order', () => {
    const recs = [{ id: 'a', _v: 1, sort: 20 }, { id: 'b', _v: 1 }, { id: 'c', _v: 1, sort: 10 }, { id: 'd', _v: 1, sort: 20 }] as Rec[];
    expect(orderBySort(recs, 'sort').map((rec) => rec.id)).toEqual(['c', 'a', 'd', 'b']);
    expect(nextSortValue(recs, 'sort')).toBe(30);
    expect(nextSortValue([], 'sort')).toBe(10);
    expect(nextSortValue([{ id: 'a', _v: 1, sort: 15 }], 'sort')).toBe(20);
  });
});

describe('what a list shows (F-CFG-01)', () => {
  it('filters on every word, case and accents aside', () => {
    const rows = [{ t: ['Étude de marché', 'P1'] }, { t: ['Etude technique', 'P2'] }, { t: ['Livraison', 'P1'] }];
    expect(filterByText(rows, 'etude p1', (row) => row.t)).toEqual([rows[0]]);
    expect(filterByText(rows, '  ', (row) => row.t)).toHaveLength(3);
  });

  it('counts "N item(s)" or "N / M item(s)"', () => {
    expect(counterText(12, 12)).toBe('12 item(s)');
    expect(counterText(5, 12)).toBe('5 / 12 item(s)');
  });

  it('lists recursive records parents first, each followed by its descendants', () => {
    const recs = [
      { id: 'a', _v: 1 }, { id: 'a1', _v: 1, parent: 'a' }, { id: 'b', _v: 1 }, { id: 'a1x', _v: 1, parent: 'a1' },
      { id: 'a2', _v: 1, parent: 'a' }, { id: 'orphan', _v: 1, parent: 'gone' },
    ] as Rec[];
    expect(treeRows(recs, 'parent').map((row) => `${'.'.repeat(row.depth)}${row.rec.id}`))
      .toEqual(['a', '.a1', '..a1x', '.a2', 'b', 'orphan']);
    expect(treeRows(recs, 'parent')[0]!.hasChildren).toBe(true);
    expect(treeRows(recs, undefined).every((row) => row.depth === 0)).toBe(true);
  });

  it('survives a loop of parents', () => {
    const recs = [{ id: 'a', _v: 1, parent: 'b' }, { id: 'b', _v: 1, parent: 'a' }] as Rec[];
    expect(treeRows(recs, 'parent').map((row) => row.rec.id).sort()).toEqual(['a', 'b']);
  });

  it('computes the depth of a sub-task and the Used count of a referenced record', () => {
    const { store, ids } = withPeople();
    const project = createRecord(store, 'project', { code: 'P1', name: 'Alpha', owner: ids[0] });
    if (!project.ok) throw new Error('setup');
    const t1 = createRecord(store, 'task', { project: project.value.id, name: 'T1', assignee: ids[0] });
    if (!t1.ok) throw new Error('setup');
    const t2 = createRecord(store, 'task', { project: project.value.id, name: 'T2', parent: t1.value.id, assignee: ids[1] });
    if (!t2.ok) throw new Error('setup');
    expect(depthOf(store, def('task'), t2.value.id)).toBe(1);
    expect(depthOf(store, def('task'), t1.value.id)).toBe(0);
    const used = usageCounts(store, store.schema(), 'person');
    expect([used.get(ids[0]!), used.get(ids[1]!), used.get(ids[2]!)]).toEqual([2, 1, undefined]);
    // Deleted records no longer count (R-CFG-22: living records only).
    deleteRecords(store, 'task', [t1.value.id]);
    expect(usageCounts(store, store.schema(), 'person').get(ids[1]!)).toBeUndefined();
  });
});

describe('Restore Deleted labels (R-APP-53, Tst_Deleted)', () => {
  it('labels the candidates with what, when and by whom, and tells twins apart', () => {
    const { store } = fixture();
    const a = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    if (!a.ok) throw new Error('setup');
    deleteRecords(store, 'project', [a.value.id]);
    const b = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    // The number of a deleted project stays taken (R-DAT-38).
    expect(b.ok).toBe(false);
    const t = createRecord(store, 'link', { url: 'x' });
    expect(t.ok).toBe(true);
    const choices = restoreChoices(store.restoreCandidates(), (entity) => store.entityDef(entity));
    expect(choices.map((choice) => choice.label)).toEqual(['Project Alpha (deleted 2026-11-23 by J. Smith)']);
    const twice = restoreChoices([...store.restoreCandidates(), ...store.restoreCandidates()], (entity) => store.entityDef(entity));
    // Tst_Deleted: the first label stays as it is, the next ones are numbered, case aside.
    expect(twice.map((choice) => choice.label)).toEqual([
      'Project Alpha (deleted 2026-11-23 by J. Smith)', 'Project Alpha (deleted 2026-11-23 by J. Smith) #2',
    ]);
    const taken = new Set<string>();
    expect(uniqueLabel("Task 'A'", taken)).toBe("Task 'A'");
    expect(uniqueLabel("task 'a'", taken)).toBe("task 'a' #2");
    expect(uniqueLabel("Task 'A'", taken)).toBe("Task 'A' #3");
    expect(restoredWith(3)).toBe(2);
    expect(restoredWith(0)).toBe(0);
  });

  it('restores a deleted record and its children as one gesture of the history, named by the screen, undone and redone', () => {
    // Given a project deleted with its task
    const { store } = fixture();
    const project = createRecord(store, 'project', { code: 'P1', name: 'Alpha' });
    if (!project.ok) throw new Error('setup');
    createRecord(store, 'task', { project: project.value.id, name: 'T1' });
    deleteRecords(store, 'project', [project.value.id]);
    const before = store.undoStack().length;
    // When it is restored
    const report = restoreDeleted(store, { entity: 'project', id: project.value.id }, { label: 'Restauration : Projet' });
    // Then both are back, under ONE entry that carries the name given
    expect(report).toMatchObject({ ok: true, restored: 2 });
    expect(store.table('task').count()).toBe(1);
    expect(store.undoStack().length).toBe(before + 1);
    expect(store.undoStack().at(-1)?.label).toBe('Restauration : Projet');
    expect(store.undo().ok).toBe(true);
    expect(store.table('project').count()).toBe(0);
    expect(store.table('task').count()).toBe(0);
    expect(store.redo().ok).toBe(true);
    expect(store.table('task').count()).toBe(1);
    // A record that is not deleted is refused, and nothing enters the history
    const again = restoreDeleted(store, { entity: 'project', id: project.value.id });
    expect(again.ok).toBe(false);
    expect(store.undoStack().length).toBe(before + 1);
  });
});
