import { describe, expect, it } from 'vitest';
import { harness } from '../../support/store';

// Table.find answers from an index; the order of its answer is part of its contract
// (src/domain/model/reading.ts): the order of the table, whatever was updated since.
describe('table.find: a stable order', () => {
  function seeded() {
    const h = harness();
    const project = h.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    const tasks = h.store.tx({ label: 'Add' }, (w) =>
      ['A', 'B', 'C', 'D'].map((name) => w.insert('task', { project: project.id, name })));
    return { h, project, tasks };
  }
  const names = (h: ReturnType<typeof harness>, project: string): string[] =>
    h.store.table('task').find('project', project).map((rec) => String(rec.name));

  it('returns the records in the order they entered the table, as all() does', () => {
    const { h, project } = seeded();
    expect(names(h, project.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(names(h, project.id)).toEqual(h.store.table('task').all().map((rec) => rec.name));
  });

  it('keeps that order when a record is updated, on the indexed field or on another', () => {
    const { h, project, tasks } = seeded();
    h.store.table('task').find('project', project.id); // the index exists before the writes
    h.store.tx({ label: 'Edit' }, (w) => w.update('task', tasks[1]!.id, { name: 'B2' }));
    h.store.tx({ label: 'Edit' }, (w) => w.update('task', tasks[0]!.id, { done: true }));
    expect(names(h, project.id)).toEqual(['A', 'B2', 'C', 'D']);
  });

  it('keeps that order after an undo and a redo, and after a record left the entry and came back', () => {
    const { h, project, tasks } = seeded();
    const other = h.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P2', name: 'Two' }));
    h.store.tx({ label: 'Move' }, (w) => w.update('task', tasks[0]!.id, { project: other.id }));
    expect(names(h, project.id)).toEqual(['B', 'C', 'D']);
    h.store.undo();
    expect(names(h, project.id)).toEqual(['A', 'B', 'C', 'D']);
    h.store.redo();
    h.store.tx({ label: 'Move back' }, (w) => w.update('task', tasks[0]!.id, { project: project.id }));
    expect(names(h, project.id)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('leaves a soft-deleted record at its place when it is asked for', () => {
    const { h, project, tasks } = seeded();
    h.store.softDelete('task', [tasks[2]!.id], { label: 'Delete' });
    expect(names(h, project.id)).toEqual(['A', 'B', 'D']);
    expect(h.store.table('task').find('project', project.id, { includeDeleted: true }).map((rec) => rec.name)).toEqual(['A', 'B', 'C', 'D']);
  });
});
