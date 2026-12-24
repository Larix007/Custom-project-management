import { describe, expect, it } from 'vitest';
import { RefusalError, type ChangeSet } from '../../../src/domain/model/records';
import { isUuid } from '../../../src/domain/util/ids';
import { createStore } from '../../../src/infrastructure/store/store';
import { ENTITIES, harness, refusalOf } from '../../support/store';

describe('writes', () => {
  it('creates a record with an id, version 1, defaults and audit stamps', () => {
    const h = harness();
    const rec = h.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    expect(rec.id).toBe('00000000-0000-4000-8000-000000000002'); // the first id went to the gesture
    expect(rec._v).toBe(1);
    expect(rec.status).toBe('ACTIVE');
    expect(rec.createdBy).toBe('alex');
    expect(rec.updatedBy).toBe('alex');
    expect(rec.createdOn).toBe('2026-01-01T12:00:00Z');
    expect(rec.updatedOn).toBe(rec.createdOn);
    expect(h.store.table('project').get(rec.id)).toEqual(rec);
  });

  it('generates real UUIDs by default', () => {
    const store = createStore({ entities: ENTITIES });
    const rec = store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    expect(isUuid(rec.id)).toBe(true);
    expect(rec.createdOn).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  });

  it('keeps a given id and ignores the other system fields of the values', () => {
    const h = harness();
    const rec = h.store.tx({ label: 'Add' }, (w) =>
      w.insert('project', { id: 'p-1', code: 'P1', name: 'One', _v: 99, createdBy: 'mallory', _deletedOn: 'x' }));
    expect(rec.id).toBe('p-1');
    expect(rec._v).toBe(1);
    expect(rec.createdBy).toBe('alex');
    expect(rec._deletedOn).toBeUndefined();
    expect(refusalOf(h.store, (w) => w.insert('project', { id: 'p-1', code: 'P2', name: 'Two' })).code).toBe('DUPLICATE_ID');
  });

  it('updates fields, the version and the stamps; creation stamps stay', () => {
    const h = harness();
    const id = h.project('P1');
    const created = h.store.table('project').get(id)!;
    h.setUser('sam');
    const updated = h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed', _v: 50, id: 'zz' }));
    expect(updated.name).toBe('Renamed');
    expect(updated.id).toBe(id);
    expect(updated._v).toBe(2);
    expect(updated.updatedBy).toBe('sam');
    expect(updated.updatedOn).toBe(h.now());
    expect(updated.createdBy).toBe('alex');
    expect(updated.createdOn).toBe(created.createdOn);
    expect(h.store.version('project', id)).toBe(2);
    expect(h.store.version('project', 'nope')).toBe(0);
  });

  it('counts one version per transaction, however many writes', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Edit' }, (w) => {
      w.update('project', id, { name: 'A' });
      w.update('project', id, { name: 'B' });
      w.update('project', id, { status: 'DONE' });
    });
    expect(h.store.table('project').get(id)).toMatchObject({ name: 'B', status: 'DONE', _v: 2 });
  });

  it('writes nothing when nothing changes', () => {
    const h = harness();
    const id = h.project('P1', { budget: null });
    const before = h.store.table('project').get(id)!;
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    h.store.tx({ label: 'Same' }, (w) => w.update('project', id, { name: 'Project P1', budget: undefined, start: '' }));
    // Written, then written back: not a change either.
    h.store.tx({ label: 'Back' }, (w) => {
      w.update('project', id, { name: 'Other' });
      w.update('project', id, { name: 'Project P1' });
    });
    expect(h.store.table('project').get(id)).toBe(before);
    expect(seen).toEqual([]);
    expect(h.store.undoStack().map((g) => g.label)).toEqual(['Add P1']);
  });

  it('stores immutable records', () => {
    const h = harness();
    const id = h.project('P1');
    const rec = h.store.table('project').get(id)!;
    expect(Object.isFrozen(rec)).toBe(true);
    expect(() => {
      (rec as Record<string, unknown>).name = 'hacked';
    }).toThrow(TypeError);
  });

  it('lets a transaction read its own writes', () => {
    const h = harness();
    h.store.tx({ label: 'Add' }, (w) => {
      const project = w.insert('project', { code: 'P1', name: 'One' });
      expect(w.table('project').byKey({ code: 'p1' })?.id).toBe(project.id);
      const task = w.insert('task', { project: project.id, name: 'T' });
      expect(w.table('task').find('project', project.id).map((t) => t.id)).toEqual([task.id]);
      expect(w.gesture.label).toBe('Add');
      expect(typeof w.gesture.id).toBe('string');
    });
    expect(h.store.table('task').count()).toBe(1);
  });

  it('refuses to change a record that is missing, stale or deleted', () => {
    const h = harness();
    const id = h.project('P1');
    expect(refusalOf(h.store, (w) => w.update('project', 'nope', { name: 'x' }))).toMatchObject({
      code: 'NOT_FOUND', message: 'This project no longer exists.',
    });
    expect(refusalOf(h.store, (w) => w.update('project', id, { name: 'x' }, { expectedVersion: 7 }))).toMatchObject({
      code: 'STALE', message: 'This project was changed since it was read: nothing was saved.',
    });
    h.store.tx({ label: 'ok' }, (w) => w.update('project', id, { name: 'x' }, { expectedVersion: 1 }));
    h.store.softDelete('project', [id], { label: 'Delete' });
    expect(refusalOf(h.store, (w) => w.update('project', id, { name: 'y' })).code).toBe('DELETED');
  });

  it('throws on an unknown entity: a programming error, not a refusal', () => {
    const h = harness();
    expect(() => h.store.tx({ label: 'x' }, (w) => w.insert('nope', {}))).toThrow("Unknown entity 'nope'.");
    expect(() => h.store.table('nope')).toThrow("Unknown entity 'nope'.");
    expect(h.store.entityDef('nope')).toBeUndefined();
    expect(h.store.entityDef('project')?.label).toBe('Project');
  });
});

describe('atomicity', () => {
  it('rolls everything back when the transaction throws', () => {
    const h = harness();
    const keep = h.project('KEEP');
    const typeId = h.store.tx({ label: 'type' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    const snapshot = JSON.stringify(h.store.exportTables());
    expect(() => h.store.tx({ label: 'Boom' }, (w) => {
      const created = w.insert('project', { code: 'NEW', name: 'New' });
      w.insert('task', { project: created.id, name: 'T' });
      w.update('project', keep, { name: 'Changed' });
      w.remove('taskType', typeId);
      throw new Error('boom');
    })).toThrow('boom');
    expect(JSON.stringify(h.store.exportTables())).toBe(snapshot);
    // The indexes went back too.
    expect(h.store.table('project').byKey({ code: 'NEW' })).toBeUndefined();
    expect(h.store.table('project').byKey({ code: 'KEEP' })?.name).toBe('Project KEEP');
    expect(h.store.table('taskType').byKey({ code: 'dev' })?.id).toBe(typeId);
    expect(h.store.undoStack()).toHaveLength(2);
    // The store works again after a failure.
    expect(h.project('AFTER')).toBeTruthy();
  });

  it('rolls back on a refusal raised at commit, and tells nobody', () => {
    const h = harness();
    h.project('P1');
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    const refusal = refusalOf(h.store, (w) => {
      w.insert('project', { code: 'P2', name: 'Two' });
      w.insert('project', { code: 'p 1', name: 'Twin' });
    });
    expect(refusal.code).toBe('DUPLICATE');
    expect(h.store.table('project').count()).toBe(1);
    expect(seen).toEqual([]);
  });

  it('returns a refusal as a value with tryTx and throws it with tx', () => {
    const h = harness();
    const result = h.store.tryTx({ label: 'x' }, (w) => w.refuse('NOPE', 'Not this way.', { field: 'name' }));
    expect(result).toEqual({ ok: false, refusal: { code: 'NOPE', message: 'Not this way.', field: 'name' } });
    expect(() => h.store.tx({ label: 'x' }, (w) => w.refuse('NOPE', 'Not this way.'))).toThrow(RefusalError);
    expect(h.store.tryTx({ label: 'x' }, () => 42)).toEqual({ ok: true, value: 42 });
    expect(() => h.store.tryTx({ label: 'x' }, () => {
      throw new TypeError('bug');
    })).toThrow(TypeError);
  });

  it('joins a transaction opened inside another: one gesture, one undo entry', () => {
    const h = harness();
    h.store.tx({ label: 'Outer' }, (w) => {
      const project = w.insert('project', { code: 'P1', name: 'One' });
      h.store.tx({ label: 'Inner' }, (inner) => inner.insert('task', { project: project.id, name: 'T' }));
    });
    expect(h.store.undoStack().map((g) => g.label)).toEqual(['Outer']);
    h.store.undo();
    expect(h.store.table('project').count()).toBe(0);
    expect(h.store.table('task').count()).toBe(0);
  });

  it('rolls the inner writes back with the outer transaction', () => {
    const h = harness();
    expect(() => h.store.tx({ label: 'Outer' }, () => {
      h.store.tx({ label: 'Inner' }, (inner) => inner.insert('project', { code: 'P1', name: 'One' }));
      throw new Error('late');
    })).toThrow('late');
    expect(h.store.table('project').count()).toBe(0);
  });

  it('checks constraints at commit: two records may swap their keys in one gesture', () => {
    const h = harness();
    const a = h.project('A');
    const b = h.project('B');
    h.store.tx({ label: 'Swap' }, (w) => {
      w.update('project', a, { code: 'B' });
      w.update('project', b, { code: 'A' });
    });
    expect(h.store.table('project').byKey({ code: 'A' })?.id).toBe(b);
    expect(h.store.table('project').byKey({ code: 'B' })?.id).toBe(a);
  });
});

describe('subscriptions', () => {
  it('sends one change set per committed gesture', () => {
    const h = harness();
    const seen: ChangeSet[] = [];
    const stop = h.store.subscribe((change) => seen.push(change));
    const id = h.project('P1');
    h.task(id, 'T');
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatchObject({ kind: 'tx', entities: ['project'], gesture: { label: 'Add P1' } });
    expect(seen[0]!.changes).toHaveLength(1);
    expect(seen[0]!.changes[0]).toMatchObject({ entity: 'project', id, op: 'insert' });
    expect(seen[0]!.changes[0]!.before).toBeUndefined();
    expect(seen[0]!.changes[0]!.after?.code).toBe('P1');
    h.store.tx({ label: 'Edit' }, (w) => w.update('project', id, { name: 'N' }));
    expect(seen[2]!.changes[0]).toMatchObject({ op: 'update', before: { name: 'Project P1' }, after: { name: 'N' } });
    stop();
    h.project('P2');
    expect(seen).toHaveLength(3);
  });

  it('names the kind of each change', () => {
    const h = harness();
    const kinds: string[] = [];
    h.store.subscribe((change) => kinds.push(change.kind));
    const id = h.project('P1');
    h.store.undo();
    h.store.redo();
    const report = h.store.softDelete('project', [id], { label: 'Delete' });
    h.store.restore(report.batchId);
    h.store.setMeta('k', 1);
    h.store.setSchema(ENTITIES);
    h.store.load({}, {});
    expect(kinds).toEqual(['tx', 'undo', 'redo', 'delete', 'restore', 'meta', 'schema', 'load']);
  });

  it('notifies every listener even when one fails, then reports the failure', () => {
    const h = harness();
    let second = 0;
    h.store.subscribe(() => {
      throw new Error('listener bug');
    });
    h.store.subscribe(() => {
      second += 1;
    });
    expect(() => h.project('P1')).toThrow('listener bug');
    expect(second).toBe(1);
    expect(h.store.table('project').count()).toBe(1); // the gesture is committed
  });
});

describe('read-only mode', () => {
  it('refuses every write with the reason, and reads on', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.setReadOnly('another session holds the write lock');
    expect(h.store.readOnly()).toEqual({ on: true, reason: 'another session holds the write lock' });
    const refusal = refusalOf(h.store, (w) => w.update('project', id, { name: 'x' }));
    expect(refusal).toMatchObject({ code: 'READ_ONLY', message: 'Read-only: another session holds the write lock' });
    expect(() => h.store.setMeta('k', 1)).toThrow(RefusalError);
    expect(h.store.softDelete('project', [id], { label: 'Delete' })).toMatchObject({ ok: false, marked: 0 });
    expect(h.store.table('project').get(id)?.name).toBe('Project P1');
    h.store.setReadOnly(null);
    expect(h.store.readOnly()).toEqual({ on: false });
    h.store.tx({ label: 'Edit' }, (w) => w.update('project', id, { name: 'x' }));
    expect(h.store.table('project').get(id)?.name).toBe('x');
  });
});

describe('rules and derived fields', () => {
  it('recomputes a derived field at each write', () => {
    const h = harness();
    h.store.registerDerivation('projectLabel', (rec) => `${String(rec.code)} - ${String(rec.name)}`);
    const id = h.project('P1');
    expect(h.store.table('project').get(id)?.label).toBe('P1 - Project P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'New', label: 'forced' }));
    expect(h.store.table('project').get(id)?.label).toBe('P1 - New');
  });

  it('lets a rule complete the record or refuse it', () => {
    const h = harness();
    const stop = h.store.addRule({
      name: 'upper', entity: 'project',
      onWrite(ctx) {
        ctx.set('code', String(ctx.after.code).toUpperCase());
        if (ctx.after.name === 'forbidden') return { code: 'FORBIDDEN', message: 'This name is not allowed.' };
        if (ctx.before && ctx.before.status === 'LOCKED') return { code: 'LOCKED', message: 'A locked project does not change.' };
        return undefined;
      },
    });
    const id = h.project('p1');
    expect(h.store.table('project').get(id)?.code).toBe('P1');
    expect(refusalOf(h.store, (w) => w.insert('project', { code: 'p2', name: 'forbidden' })).code).toBe('FORBIDDEN');
    h.store.tx({ label: 'Lock' }, (w) => w.update('project', id, { status: 'LOCKED' }));
    expect(refusalOf(h.store, (w) => w.update('project', id, { name: 'x' })).code).toBe('LOCKED');
    // Rules of another entity do not run.
    h.store.tx({ label: 'type' }, (w) => w.insert('taskType', { code: 'dev' }));
    expect(h.store.table('taskType').all()[0]?.code).toBe('dev');
    stop();
    h.store.tx({ label: 'Free' }, (w) => w.update('project', id, { name: 'x' }));
    expect(h.store.table('project').get(id)?.name).toBe('x');
  });

  it('never lets a rule write a field of the store', () => {
    const h = harness();
    h.store.addRule({ name: 'bad', onWrite: (ctx) => ctx.set('_v', 9) });
    expect(() => h.project('P1')).toThrow("The field '_v' belongs to the store.");
    expect(h.store.table('project').count()).toBe(0);
  });
});

describe('metadata and whole content', () => {
  it('keeps workspace metadata outside undo', () => {
    const h = harness();
    h.store.setMeta('counter', 3);
    expect(h.store.getMeta('counter')).toBe(3);
    expect(h.store.metaEntries()).toEqual({ counter: 3 });
    h.store.setMeta('counter', undefined);
    expect(h.store.getMeta('counter')).toBeUndefined();
    expect(h.store.undoStack()).toEqual([]);
  });

  it('exports every table and loads it back, deleted records and unknown tables included', () => {
    const h = harness();
    const id = h.project('P1');
    h.task(id, 'T');
    h.store.softDelete('project', [id], { label: 'Delete' });
    const tables = h.store.exportTables();
    const other = harness();
    other.project('OLD');
    other.store.load({ ...tables, legacy: [{ id: 'x', _v: 1, value: 1 }] }, { a: 1 });
    expect(other.store.table('project').count()).toBe(0);
    expect(other.store.table('project').count({ includeDeleted: true })).toBe(1);
    expect(other.store.table('task').get(tables.task![0]!.id)?._deletedBatch).toBeTruthy();
    expect(other.store.getMeta('a')).toBe(1);
    expect(other.store.undoStack()).toEqual([]);
    expect(other.store.exportTables().legacy).toEqual([{ id: 'x', _v: 1, value: 1 }]);
    expect(() => other.store.table('legacy')).toThrow();
  });
});
