import { describe, expect, it } from 'vitest';
import { titleOf } from '../../../src/domain/data/softdelete';
import { harness, type Harness } from '../../support/store';

/** A project with three tasks, one of them carrying two notes. */
function seeded(h: Harness) {
  const project = h.project('P1');
  const a = h.task(project, 'A');
  const b = h.task(project, 'B');
  const c = h.task(project, 'C');
  const notes = h.store.tx({ label: 'notes' }, (w) => [
    w.insert('note', { task: a, text: 'one' }).id, w.insert('note', { task: a, text: 'two' }).id,
  ]);
  return { project, a, b, c, notes };
}

describe('soft deletion in cascade — R-DAT-35..37', () => {
  it('marks the record and its living descendants under one batch', () => {
    const h = harness();
    const s = seeded(h);
    h.setUser('sam');
    const report = h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    expect(report).toMatchObject({ ok: true, marked: 4, counts: { project: 1, task: 3 } });
    expect(report.batchId).toBeTruthy();
    for (const [entity, id] of [['project', s.project], ['task', s.a], ['task', s.b], ['task', s.c]] as const) {
      const rec = h.store.table(entity).get(id)!;
      expect(rec._deletedBatch).toBe(report.batchId);
      expect(rec._deletedBy).toBe('sam');
      expect(rec._deletedOn).toBe(h.now());
      expect(rec._v).toBe(2);
    }
  });

  it('hides deleted records from every read unless asked for', () => {
    const h = harness();
    const s = seeded(h);
    h.store.softDelete('task', [s.b], { label: 'Delete Task' });
    const tasks = h.store.table('task');
    expect(tasks.all().map((t) => t.name)).toEqual(['A', 'C']);
    expect(tasks.count()).toBe(2);
    expect(tasks.count({ includeDeleted: true })).toBe(3);
    expect(tasks.where((t) => t.project === s.project).length).toBe(2);
    expect(tasks.where(() => true, { includeDeleted: true }).length).toBe(3);
    expect(tasks.find('project', s.project).length).toBe(2);
    expect(tasks.find('project', s.project, { includeDeleted: true }).length).toBe(3);
    expect(tasks.byKey({ project: s.project, name: 'b' })).toBeUndefined();
    expect(tasks.byKey({ project: s.project, name: 'b' }, { includeDeleted: true })?.id).toBe(s.b);
    expect(tasks.get(s.b)?.name).toBe('B'); // by id, a deleted record is still read
  });

  it('hides the dependent rows that carry no mark of their own', () => {
    const h = harness();
    const s = seeded(h);
    expect(h.store.isHidden('note', s.notes[0]!)).toBe(false);
    h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    expect(h.store.isHidden('project', s.project)).toBe(true);
    expect(h.store.isHidden('task', s.a)).toBe(true);
    expect(h.store.isHidden('note', s.notes[0]!)).toBe(true);
    expect(h.store.table('note').get(s.notes[0]!)?._deletedOn).toBeUndefined();
    expect(h.store.isHidden('note', 'nope')).toBe(false);
  });

  it('leaves the mark of what was already deleted', () => {
    const h = harness();
    const s = seeded(h);
    const first = h.store.softDelete('task', [s.b], { label: 'Delete Task' });
    const second = h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    expect(second.marked).toBe(3);
    expect(h.store.table('task').get(s.b)?._deletedBatch).toBe(first.batchId);
    expect(h.store.table('task').get(s.a)?._deletedBatch).toBe(second.batchId);
    // Deleting again marks nothing.
    expect(h.store.softDelete('project', [s.project], { label: 'Again' })).toMatchObject({ ok: true, marked: 0, counts: {} });
    expect(h.store.softDelete('project', ['nope'], { label: 'Ghost' }).marked).toBe(0);
  });

  it('deletes several records in one gesture, one batch', () => {
    const h = harness();
    const s = seeded(h);
    const report = h.store.softDelete('task', [s.a, s.c], { label: 'Delete Tasks' });
    expect(report.marked).toBe(2);
    expect(h.store.table('task').get(s.a)?._deletedBatch).toBe(h.store.table('task').get(s.c)?._deletedBatch);
  });

  it('refuses for a table that is not deleted this way, and lets a rule refuse', () => {
    const h = harness();
    const s = seeded(h);
    const type = h.store.tx({ label: 't' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    expect(h.store.softDelete('taskType', [type], { label: 'x' })).toMatchObject({
      ok: false, marked: 0, refusal: { code: 'NOT_SOFT_DELETABLE', message: 'A task type cannot be deleted this way.' },
    });
    h.store.addRule({
      name: 'locked', entity: 'project',
      onSoftDelete: (ctx) => (ctx.rec.status === 'LOCKED' ? { code: 'LOCKED', message: 'A locked project is not deleted.' } : undefined),
    });
    h.store.tx({ label: 'lock' }, (w) => w.update('project', s.project, { status: 'LOCKED' }));
    expect(h.store.softDelete('project', [s.project], { label: 'x' }).refusal?.code).toBe('LOCKED');
    expect(h.store.table('task').count()).toBe(3);
  });

  it('counts what a deletion would mark and hide, before it is confirmed', () => {
    const h = harness();
    const s = seeded(h);
    expect(h.store.deleteImpact('project', [s.project])).toEqual({
      counts: { project: 1, task: 3 }, hidden: { note: 2 }, total: 4,
    });
    expect(h.store.deleteImpact('task', [s.a, s.b])).toEqual({ counts: { task: 2 }, hidden: { note: 2 }, total: 2 });
    h.store.softDelete('task', [s.a], { label: 'Delete Task' });
    expect(h.store.deleteImpact('project', [s.project])).toEqual({ counts: { project: 1, task: 2 }, hidden: {}, total: 3 });
    expect(h.store.deleteImpact('task', [s.a])).toEqual({ counts: {}, hidden: {}, total: 0 });
    expect(h.store.table('task').count()).toBe(2); // nothing was written
  });

  it('does not cascade along a link that says so', () => {
    const h = harness();
    h.store.tx({ label: 't' }, (w) => {
      w.insert('template', { name: 'Std' });
      w.insert('gate', { template: 'TPL-01', name: 'G1' });
    });
    expect(h.store.deleteImpact('gate', ['TPL-01-01']).total).toBe(1);
    expect(h.store.isHidden('gate', 'TPL-01-01')).toBe(false);
  });
});

describe('restoration — R-DAT-39..41, R-APP-53..56', () => {
  it('offers the deleted records whose parents are alive, the most recent first', () => {
    const h = harness();
    const s = seeded(h);
    const other = h.project('P2');
    const first = h.store.softDelete('task', [s.b], { label: 'Delete Task' });
    const second = h.store.softDelete('project', [other], { label: 'Delete Project' });
    expect(h.store.restoreCandidates().map((c) => [c.entity, c.id, c.batchId])).toEqual([
      ['project', other, second.batchId], ['task', s.b, first.batchId],
    ]);
    // Deleted with its parent: the tasks come back with the project, they are not offered alone.
    h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    const candidates = h.store.restoreCandidates();
    expect(candidates.map((c) => c.id)).toEqual([s.project, other]);
    expect(candidates[0]).toMatchObject({ deletedBy: 'alex', deletedOn: h.now() });
    expect(candidates[0]!.rec.code).toBe('P1');
  });

  it('brings back a batch: the record and what was deleted WITH it, not what was deleted before', () => {
    const h = harness();
    const s = seeded(h);
    h.store.softDelete('task', [s.b], { label: 'Delete Task' });
    const report = h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    const restored = h.store.restore(report.batchId);
    expect(restored).toEqual({ ok: true, restored: 3, counts: { project: 1, task: 2 } });
    const project = h.store.table('project').get(s.project)!;
    expect(project._deletedOn).toBeUndefined();
    expect(project._deletedBatch).toBeUndefined();
    expect(project._deletedBy).toBeUndefined();
    expect(project._v).toBe(3);
    expect(h.store.table('task').all().map((t) => t.name)).toEqual(['A', 'C']);
    expect(h.store.table('task').get(s.b)?._deletedOn).toBeDefined();
    expect(h.store.isHidden('note', s.notes[0]!)).toBe(false);
    // The earlier deletion is now offered on its own.
    expect(h.store.restoreCandidates().map((c) => c.id)).toEqual([s.b]);
    expect(h.store.restore({ entity: 'task', id: s.b })).toMatchObject({ ok: true, restored: 1 });
    expect(h.store.table('task').count()).toBe(3);
  });

  it('is a gesture like any other: it can be undone and redone', () => {
    const h = harness();
    const s = seeded(h);
    const report = h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    h.store.restore(report.batchId);
    expect(h.store.undoStack().slice(-2).map((g) => [g.label, g.records])).toEqual([
      ['Delete Project', 4], ['Restore Deleted', 4],
    ]);
    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Restore Deleted' } });
    expect(h.store.table('task').count()).toBe(0);
    expect(h.store.table('task').get(s.a)?._deletedBatch).toBe(report.batchId);
    expect(h.store.redo().ok).toBe(true);
    expect(h.store.table('task').count()).toBe(3);
  });

  it('refuses what is not deleted (any more) or does not exist', () => {
    const h = harness();
    const s = seeded(h);
    expect(h.store.restore({ entity: 'task', id: s.a })).toMatchObject({
      ok: false, restored: 0, refusal: { code: 'NOT_DELETED', message: 'This element is not deleted any more: the list was out of date.' },
    });
    expect(h.store.restore({ entity: 'task', id: 'ghost' }).refusal).toMatchObject({
      code: 'NOT_FOUND', message: 'This element no longer exists.',
    });
    expect(h.store.restore('no-such-batch').refusal?.code).toBe('NOT_DELETED');
  });

  it('refuses a record whose parent is deleted: the parent first', () => {
    const h = harness();
    const s = seeded(h);
    h.store.softDelete('task', [s.b], { label: 'Delete Task' });
    h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    const result = h.store.restore({ entity: 'task', id: s.b });
    expect(result.refusal).toMatchObject({
      code: 'PARENT_DELETED', message: 'Its project Project P1 is deleted: restore the project first.',
    });
    expect(h.store.table('task').get(s.b)?._deletedOn).toBeDefined();
  });

  it('refuses a record whose parent no longer exists', () => {
    const h = harness();
    const s = seeded(h);
    h.store.softDelete('task', [s.b], { label: 'Delete Task' });
    const tables = h.store.exportTables();
    h.store.load({ ...tables, project: [] });
    expect(h.store.restore({ entity: 'task', id: s.b }).refusal).toMatchObject({
      code: 'PARENT_MISSING', message: 'The project of this task no longer exists.',
    });
    expect(h.store.restoreCandidates()).toEqual([]);
  });

  it('refuses when a living record holds its place, whatever comes back with it', () => {
    const entities = harness().store.schema().map((def) =>
      def.key === 'task' ? { ...def, uniques: [{ fields: ['project', 'name'], scope: 'live' as const, deletedTwin: 'allow' as const }] } : def);
    const h = harness({ entities });
    const s = seeded(h);
    const report = h.store.softDelete('task', [s.b, s.c], { label: 'Delete Tasks' });
    const twin = h.task(s.project, 'c');
    const result = h.store.restore(report.batchId);
    expect(result.refusal).toMatchObject({
      code: 'LIVE_TWIN',
      message: 'The task C cannot come back: a living task already holds its place. Delete that one first, or keep it.',
      params: { twin },
    });
    // Nothing was restored: the batch is all or nothing.
    expect(h.store.table('task').get(s.b)?._deletedOn).toBeDefined();
    h.store.softDelete('task', [twin], { label: 'Delete twin' });
    expect(h.store.restore(report.batchId)).toMatchObject({ ok: true, restored: 2 });
  });

  it('refuses a project whose code was taken again while it was deleted', () => {
    const entities = harness().store.schema().map((def) =>
      def.key === 'project' ? { ...def, businessKey: undefined, uniques: [{ name: 'code', fields: ['code'], scope: 'live' as const, deletedTwin: 'allow' as const }] } : def);
    const h = harness({ entities });
    const id = h.project('P1');
    const report = h.store.softDelete('project', [id], { label: 'Delete Project' });
    h.project('p1');
    expect(h.store.restore(report.batchId).refusal).toMatchObject({ code: 'LIVE_TWIN', params: { rule: 'code' } });
  });

  it('lets a rule of the domain refuse, seeing everything that comes back', () => {
    const h = harness();
    const s = seeded(h);
    let seen = 0;
    h.store.addRule({
      name: 'no-c', entity: 'task',
      onRestore(ctx) {
        seen = ctx.restoring.get('task')?.length ?? 0;
        return ctx.rec.name === 'C' ? { code: 'FROZEN', message: 'Task C stays deleted.' } : undefined;
      },
    });
    const report = h.store.softDelete('project', [s.project], { label: 'Delete Project' });
    expect(h.store.restore(report.batchId).refusal?.code).toBe('FROZEN');
    expect(seen).toBe(3);
    expect(h.store.table('project').count()).toBe(0);
  });

  it('restores nothing in read-only mode', () => {
    const h = harness();
    const s = seeded(h);
    const report = h.store.softDelete('task', [s.a], { label: 'Delete Task' });
    h.store.setReadOnly('opened from an archive');
    expect(h.store.restore(report.batchId).refusal).toMatchObject({
      code: 'READ_ONLY', message: 'This workspace is open read-only: nothing can be restored. opened from an archive',
    });
  });

  it('restores even when the schema has become stricter since the deletion', () => {
    const h = harness();
    const s = seeded(h);
    const report = h.store.softDelete('task', [s.a], { label: 'Delete Task' });
    h.store.setSchema(h.store.schema().map((def) => def.key !== 'task' ? def : {
      ...def, fields: def.fields.map((f) => (f.key === 'due' ? { ...f, required: true } : f)),
    }));
    expect(h.store.restore(report.batchId).ok).toBe(true);
  });

  it('names a record by its title, its key or its id', () => {
    const h = harness();
    const s = seeded(h);
    const info = (key: string) => {
      const def = h.store.entityDef(key)!;
      return { def } as Parameters<typeof titleOf>[0];
    };
    expect(titleOf(info('project'), h.store.table('project').get(s.project)!)).toBe('Project P1');
    expect(titleOf(info('note'), h.store.table('note').get(s.notes[0]!)!)).toBe(s.notes[0]);
  });
});
