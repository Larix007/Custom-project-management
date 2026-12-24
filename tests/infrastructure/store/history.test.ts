// The history engine (architecture § 8 bis A): undo out of order with its
// conflicts, "revert to this point", the entries of the application, rapid
// edits merged into one entry, gesture groups, journaled metadata, the cap
// with its checkpoint, and the history stored and read back.
import { describe, expect, it } from 'vitest';
import type { ChangeSet } from '../../../src/domain/model/records';
import { harness } from '../../support/store';

const labels = (stack: { label: string }[]) => stack.map((g) => g.label);
const idOf = (stack: { label: string; id?: string }[], label: string): string => stack.find((g) => g.label === label)!.id!;

describe('undo of one gesture out of order', () => {
  it('undoes an older gesture alone when the later ones wrote other fields or other records', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', p, { name: 'Renamed' }));
    h.store.tx({ label: 'Budget' }, (w) => w.update('project', p, { budget: 500 }));
    const other = h.project('P2');
    const result = h.store.undoOnly(idOf(h.store.undoStack(), 'Rename'));
    expect(result).toMatchObject({ ok: true, gesture: { label: 'Rename' } });
    expect(result.ok && result.gestures?.map((g) => g.label)).toEqual(['Rename']);
    // The name is back, what was written since is kept.
    expect(h.store.table('project').get(p)).toMatchObject({ name: 'Project P1', budget: 500 });
    expect(h.store.table('project').get(other)).toBeDefined();
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Budget', 'Add P2']);
    expect(labels(h.store.redoStack())).toEqual(['Rename']);
    // And it is redone alone the same way.
    expect(h.store.redoOnly(idOf(h.store.redoStack(), 'Rename'))).toMatchObject({ ok: true });
    expect(h.store.table('project').get(p)).toMatchObject({ name: 'Renamed', budget: 500 });
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Budget', 'Add P2', 'Rename']);
  });

  it('refuses when a later gesture wrote the same field, names it, and changes nothing', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Rename once' }, (w) => w.update('project', p, { name: 'One' }));
    h.store.tx({ label: 'Budget' }, (w) => w.update('project', p, { budget: 500 }));
    h.store.tx({ label: 'Rename twice' }, (w) => w.update('project', p, { name: 'Two' }));
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    const result = h.store.undoOnly(idOf(h.store.undoStack(), 'Rename once'));
    expect(result).toMatchObject({ ok: false, removed: false, gesture: { label: 'Rename once' }, refusal: { code: 'UNDO_BLOCKED' } });
    expect(!result.ok && result.blockers?.map((g) => g.label)).toEqual(['Rename twice']);
    expect(!result.ok && result.refusal.message).toBe('Rename once cannot be undone alone: 1 other change(s) wrote the same data (Rename twice). Nothing was changed.');
    expect(h.store.table('project').get(p)).toMatchObject({ name: 'Two', budget: 500 });
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Rename once', 'Budget', 'Rename twice']);
    expect(seen).toEqual([]);
  });

  it('undoes the blocking gestures with it when asked to (cascade), in one step', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Rename once' }, (w) => w.update('project', p, { name: 'One' }));
    h.store.tx({ label: 'Budget' }, (w) => w.update('project', p, { budget: 500 }));
    h.store.tx({ label: 'Rename twice' }, (w) => w.update('project', p, { name: 'Two' }));
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    const result = h.store.undoOnly(idOf(h.store.undoStack(), 'Rename once'), { cascade: true });
    expect(result.ok && result.gestures?.map((g) => g.label)).toEqual(['Rename twice', 'Rename once']);
    expect(h.store.table('project').get(p)).toMatchObject({ name: 'Project P1', budget: 500 });
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Budget']);
    // The next to redo is the oldest undone: redo replays them in the order they were made.
    expect(labels(h.store.redoStack())).toEqual(['Rename twice', 'Rename once']);
    expect(seen.map((change) => change.kind)).toEqual(['undo']);
  });

  it('follows the chain: a gesture blocked by one that is itself blocked takes both', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'A' }, (w) => w.update('project', p, { name: 'A' }));
    h.store.tx({ label: 'B' }, (w) => w.update('project', p, { name: 'B', budget: 1 }));
    h.store.tx({ label: 'C' }, (w) => w.update('project', p, { budget: 2 }));
    const result = h.store.undoOnly(idOf(h.store.undoStack(), 'A'));
    expect(!result.ok && result.blockers?.map((g) => g.label)).toEqual(['B', 'C']);
  });

  it('treats a creation, a removal, a deletion and a restoration as the whole record', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', p, { name: 'Renamed' }));
    // The creation cannot go while a later gesture wrote the record.
    expect(h.store.undoOnly(idOf(h.store.undoStack(), 'Add P1'))).toMatchObject({ ok: false, refusal: { code: 'UNDO_BLOCKED' } });
    h.store.softDelete('project', [p], { label: 'Delete P1' });
    // Nor an edit while the record was deleted since.
    const blocked = h.store.undoOnly(idOf(h.store.undoStack(), 'Rename'));
    expect(!blocked.ok && blocked.blockers?.map((g) => g.label)).toEqual(['Delete P1']);
    // The deletion itself, the last gesture on the record, is undone alone.
    h.project('P2');
    expect(h.store.undoOnly(idOf(h.store.undoStack(), 'Delete P1'))).toMatchObject({ ok: true });
    expect(h.store.isHidden('project', p)).toBe(false);
  });

  it('keeps a created record that a later gesture links to', () => {
    const h = harness();
    const p = h.project('P1');
    const t = h.task(p, 'T1');
    const result = h.store.undoOnly(idOf(h.store.undoStack(), 'Add P1'));
    expect(!result.ok && result.blockers?.map((g) => g.label)).toEqual(['Add T1']);
    expect(h.store.undoOnly(idOf(h.store.undoStack(), 'Add P1'), { cascade: true })).toMatchObject({ ok: true });
    expect(h.store.table('task').get(t)).toBeUndefined();
    expect(h.store.table('project').get(p)).toBeUndefined();
    // Redo of the task alone needs its project back: the dependency holds in the other direction too.
    const redo = h.store.redoOnly(idOf(h.store.redoStack(), 'Add T1'));
    expect(redo).toMatchObject({ ok: false, refusal: { code: 'REDO_BLOCKED' } });
    expect(!redo.ok && redo.blockers?.map((g) => g.label)).toEqual(['Add P1']);
    expect(h.store.redoOnly(idOf(h.store.redoStack(), 'Add T1'), { cascade: true })).toMatchObject({ ok: true });
    expect(h.store.table('task').get(t)).toMatchObject({ project: p });
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Add T1']);
  });

  it('still refuses, and keeps the entry, when the data changed underneath without a journaled gesture', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', p, { name: 'Renamed' }));
    h.project('P2');
    h.store.tx({ label: 'External', undoable: false }, (w) => w.update('project', p, { name: 'Elsewhere' }));
    const result = h.store.undoOnly(idOf(h.store.undoStack(), 'Rename'));
    expect(result).toMatchObject({ ok: false, removed: false, refusal: { code: 'UNDO_KEPT' } });
    expect(!result.ok && result.refusal.message).toBe('Undo Rename refused: the Name of this project has changed since.\n\nNothing was changed.');
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Rename', 'Add P2']);
    expect(h.store.table('project').get(p)?.name).toBe('Elsewhere');
  });

  it('answers that the entry is gone for an unknown id, and refuses in read-only mode', () => {
    const h = harness();
    h.project('P1');
    expect(h.store.undoOnly('nope')).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    expect(h.store.redoOnly('nope')).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    h.store.setReadOnly('archive');
    expect(h.store.undoOnly(idOf(h.store.undoStack(), 'Add P1'))).toMatchObject({ ok: false, removed: false, refusal: { code: 'READ_ONLY' } });
    expect(h.store.undoStack()).toHaveLength(1);
  });
});

describe('revert to a point of the history', () => {
  it('undoes everything down to the gesture, itself included or kept', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'One' }, (w) => w.update('project', p, { name: 'One' }));
    h.store.tx({ label: 'Two' }, (w) => w.update('project', p, { name: 'Two' }));
    h.store.tx({ label: 'Three' }, (w) => w.update('project', p, { name: 'Three' }));
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    // "Come back to this point": the gesture stays, what came after goes.
    const kept = h.store.undoTo(idOf(h.store.undoStack(), 'One'), { inclusive: false });
    expect(kept.ok && kept.gestures?.map((g) => g.label)).toEqual(['Three', 'Two']);
    expect(h.store.table('project').get(p)?.name).toBe('One');
    // "Undo up to here": the gesture goes too.
    const gone = h.store.undoTo(idOf(h.store.undoStack(), 'Add P1'));
    expect(gone.ok && gone.gestures?.map((g) => g.label)).toEqual(['One', 'Add P1']);
    expect(h.store.table('project').count({ includeDeleted: true })).toBe(0);
    expect(labels(h.store.redoStack())).toEqual(['Three', 'Two', 'One', 'Add P1']);
    expect(seen.map((change) => change.kind)).toEqual(['undo', 'undo']);
    // Redo brings everything back in the order it was made.
    while (h.store.redoStack().length > 0) expect(h.store.redo().ok).toBe(true);
    expect(h.store.table('project').get(p)?.name).toBe('Three');
  });

  it('has nothing to do on the last gesture when it is kept', () => {
    const h = harness();
    h.project('P1');
    const result = h.store.undoTo(idOf(h.store.undoStack(), 'Add P1'), { inclusive: false });
    expect(result).toMatchObject({ ok: true, gestures: [] });
    expect(h.store.undoStack()).toHaveLength(1);
  });
});

describe('entries of the application (seeding, pack updates)', () => {
  it('lists them, and Ctrl+Z steps over them to the last gesture of the user', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Delivered data', system: true }, (w) => w.insert('taskType', { code: 'DEV' }));
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Delivered data']);
    expect(h.store.undoStack()[1]).toMatchObject({ system: true });
    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Add P1' } });
    expect(h.store.table('project').get(p)).toBeUndefined();
    expect(h.store.table('taskType').count()).toBe(1);
    // Only the application's entries are left: Ctrl+Z has nothing to undo, the panel still can.
    expect(h.store.undo()).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    expect(h.store.undoOnly(idOf(h.store.undoStack(), 'Delivered data'))).toMatchObject({ ok: true });
    expect(h.store.table('taskType').count()).toBe(0);
  });

  it('says what blocks when the application wrote the same data after the gesture', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Pack update 1', system: true }, (w) => w.update('project', p, { status: 'MIGRATED' }));
    const result = h.store.undo();
    expect(result).toMatchObject({ ok: false, removed: false, refusal: { code: 'UNDO_BLOCKED' } });
    expect(!result.ok && result.blockers?.map((g) => g.label)).toEqual(['Pack update 1']);
    expect(h.store.undoStack()).toHaveLength(2);
  });
});

describe('rapid edits of the same cell', () => {
  const rename = (h: ReturnType<typeof harness>, id: string, name: string, extra: Record<string, unknown> = {}) =>
    h.store.tx({ label: `Name ${name}` }, (w) => w.update('project', id, { name, ...extra }));

  it('become one entry within the window, undone and redone at once', () => {
    // The clock of the harness gives one second per reading: a transaction reads it once.
    const h = harness({ coalesceMs: 5000 });
    const p = h.project('P1');
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    rename(h, p, 'A');
    rename(h, p, 'AB');
    rename(h, p, 'ABC');
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Name ABC']);
    expect(h.store.undoStack()[1]).toMatchObject({ merged: 3, records: 1 });
    // The entry keeps its id through the merges: the "Undo" of the first toast still finds it.
    expect(new Set(seen.map((change) => change.historyId)).size).toBe(1);
    expect(seen[0]!.historyId).toBe(h.store.undoStack()[1]!.id);
    h.store.undo();
    expect(h.store.table('project').get(p)?.name).toBe('Project P1');
    h.store.redo();
    expect(h.store.table('project').get(p)?.name).toBe('ABC');
  });

  it('stay apart beyond the window, for another field, another record, another user or a gesture that asks so', () => {
    const h = harness({ coalesceMs: 1500 });
    const p = h.project('P1');
    const q = h.project('P2');
    rename(h, p, 'A');
    rename(h, p, 'B');
    expect(labels(h.store.undoStack()).slice(2)).toEqual(['Name B']);
    h.store.tx({ label: 'Budget' }, (w) => w.update('project', p, { budget: 5 }));
    rename(h, q, 'Q');
    rename(h, p, 'C', { budget: 6 });
    h.setUser('sam');
    rename(h, p, 'D', { budget: 7 });
    h.store.tx({ label: 'Apart', coalesce: false }, (w) => w.update('project', p, { name: 'E', budget: 8 }));
    expect(labels(h.store.undoStack()).slice(2)).toEqual(['Name B', 'Budget', 'Name Q', 'Name C', 'Name D', 'Apart']);
    // Beyond the window: the clock is read twice by this transaction-free pause.
    h.store.setCoalesceWindow(500);
    h.store.tx({ label: 'Late' }, (w) => w.update('project', p, { name: 'F', budget: 9 }));
    expect(labels(h.store.undoStack()).slice(-2)).toEqual(['Apart', 'Late']);
  });

  it('never merges across a write made in between, nor creations, deletions and multi-record gestures', () => {
    const h = harness({ coalesceMs: 60000 });
    const p = h.project('P1');
    rename(h, p, 'A');
    h.store.tx({ label: 'External', undoable: false }, (w) => w.update('project', p, { name: 'Elsewhere' }));
    rename(h, p, 'B');
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Name A', 'Name B']);
    const q = h.project('P2');
    h.store.tx({ label: 'Both' }, (w) => {
      w.update('project', p, { name: 'X' });
      w.update('project', q, { name: 'X2' });
    });
    h.store.tx({ label: 'Both again' }, (w) => {
      w.update('project', p, { name: 'Y' });
      w.update('project', q, { name: 'Y2' });
    });
    expect(labels(h.store.undoStack()).slice(-2)).toEqual(['Both', 'Both again']);
  });

  it('is off unless a window is set', () => {
    const h = harness();
    const p = h.project('P1');
    rename(h, p, 'A');
    rename(h, p, 'B');
    expect(h.store.undoStack()).toHaveLength(3);
  });
});
