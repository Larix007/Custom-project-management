// What an undo or a redo leaves behind it: a version that only goes up, and
// screens told that the history moved.
import { describe, expect, it } from 'vitest';
import { harness } from '../../support/store';

describe('undo and redo: versions and notice — R-APP-20..27', () => {
  it('never takes the version of a record down: a creation undone then redone, a removal redone then undone — § 8 bis A', () => {
    const h = harness();
    const id = h.store.tx({ label: 'Add type' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    const version = () => h.store.version('taskType', id);
    h.store.tx({ label: 'Rename' }, (w) => w.update('taskType', id, { code: 'BUILD' }));
    h.store.undo();
    expect(version()).toBe(3);
    h.store.undo();
    expect(h.store.table('taskType').get(id)).toBeUndefined();
    h.store.redo();
    expect(version()).toBe(4);
    h.store.redo();
    expect(version()).toBe(5);
    h.store.tx({ label: 'Remove' }, (w) => w.remove('taskType', id));
    h.store.undo();
    expect(version()).toBe(6);
    h.store.redo();
    h.store.undo();
    expect(version()).toBe(7);
  });

  it('tells the screens each time the history moves, a step that writes nothing or that is refused included — R-APP-22', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.group({ label: 'There and back' }, () => {
      h.store.tx({ label: 'There' }, (w) => w.update('project', id, { name: 'Other' }));
      h.store.tx({ label: 'Back' }, (w) => w.update('project', id, { name: 'Project P1' }));
    });
    let told = 0;
    h.store.subscribe(() => { told += 1; });
    const before = h.store.undoStack().length;
    h.store.undo();
    expect(h.store.undoStack().length).toBe(before - 1);
    expect(told).toBe(1);
  });
});
