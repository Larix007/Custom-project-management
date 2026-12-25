import { describe, expect, it } from 'vitest';
import { harness } from '../../support/store';

// A record physically removed that an undo (or a rollback) puts back comes back IN ITS PLACE:
// what reads "the first line of..." in the order of the table reads the same before and after
// (R-SCH-118, R-SCH-114: the first CURRENT sourcing line of a PN Level).
describe('the order of a table across a removal and its undo', () => {
  function seeded() {
    const h = harness();
    const project = h.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    const tasks = h.store.tx({ label: 'Add' }, (w) => ['A', 'B', 'C', 'D'].map((name) => w.insert('task', { project: project.id, name })));
    return { h, project, tasks };
  }
  const all = (h: ReturnType<typeof harness>): string[] => h.store.table('task').all().map((rec) => String(rec.name));
  const found = (h: ReturnType<typeof harness>, project: string): string[] => h.store.table('task').find('project', project).map((rec) => String(rec.name));

  it('undoing a removal puts the record back where it was, in all() and in find(); redo removes it again', () => {
    const { h, project, tasks } = seeded();
    h.store.tx({ label: 'Remove' }, (w) => { w.remove('task', tasks[0]!.id, { purge: true }); w.remove('task', tasks[2]!.id, { purge: true }); });
    expect(all(h)).toEqual(['B', 'D']);
    h.store.undo();
    expect(all(h)).toEqual(['A', 'B', 'C', 'D']);
    expect(found(h, project.id)).toEqual(['A', 'B', 'C', 'D']);
    h.store.redo();
    expect(all(h)).toEqual(['B', 'D']);
    h.store.undo();
    expect(found(h, project.id)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('a transaction rolled back leaves the order as it was', () => {
    const { h, tasks } = seeded();
    const failed = h.store.tryTx({ label: 'Remove' }, (w) => {
      w.remove('task', tasks[1]!.id, { purge: true });
      w.insert('task', { name: '' });
    });
    expect(failed.ok).toBe(false);
    expect(all(h)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('undoing a creation then redoing it gives the record its place back; a record created anew enters at the end', () => {
    const { h, project, tasks } = seeded();
    h.store.undo();
    expect(all(h)).toEqual([]);
    h.store.redo();
    expect(all(h)).toEqual(['A', 'B', 'C', 'D']);
    // A new record that reuses the id of a removed one is a creation: it takes no old place.
    h.store.tx({ label: 'Remove' }, (w) => w.remove('task', tasks[0]!.id, { purge: true }));
    h.store.tx({ label: 'Add' }, (w) => w.insert('task', { id: tasks[0]!.id, project: project.id, name: 'A again' }));
    expect(all(h)).toEqual(['B', 'C', 'D', 'A again']);
  });
});
