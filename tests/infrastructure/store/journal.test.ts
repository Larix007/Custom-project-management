// The journal of the store (architecture § 8 bis A): gesture groups, journaled
// metadata, the cap with its checkpoint, and the history stored and read back.
import { describe, expect, it } from 'vitest';
import type { ChangeSet } from '../../../src/domain/model/records';
import { createStore } from '../../../src/infrastructure/store/store';
import { ENTITIES, harness } from '../../support/store';

const labels = (stack: { label: string }[]) => stack.map((g) => g.label);

describe('gesture groups: a use case of several transactions is one entry', () => {
  it('merges the transactions into one entry, announced once, undone and redone at once', () => {
    const h = harness();
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    const ids = h.store.group({ label: 'Import projects' }, () => {
      const p = h.project('P1');
      const t = h.task(p, 'T1');
      h.store.tx({ label: 'Rename' }, (w) => w.update('project', p, { name: 'Imported' }));
      return { p, t };
    });
    expect(labels(h.store.undoStack())).toEqual(['Import projects']);
    expect(h.store.undoStack()[0]).toMatchObject({ records: 2, by: 'alex' });
    // Each transaction is announced as it commits (the screens follow), then the entry itself.
    expect(seen.map((change) => change.kind)).toEqual(['tx', 'tx', 'tx', 'history']);
    expect(seen.slice(0, 3).every((change) => change.historyId === undefined)).toBe(true);
    expect(seen[3]).toMatchObject({ gesture: { label: 'Import projects' }, historyId: h.store.undoStack()[0]!.id });
    // First "before", last "after": the record created then renamed is one creation.
    const entry = h.store.exportHistory().undo[0]!;
    expect(entry.changes.map((change) => [change.entity, change.op, change.after?.name])).toEqual([['project', 'insert', 'Imported'], ['task', 'insert', 'T1']]);
    h.store.undo();
    expect(h.store.table('project').count({ includeDeleted: true })).toBe(0);
    expect(h.store.table('task').count({ includeDeleted: true })).toBe(0);
    h.store.redo();
    expect(h.store.table('project').get(ids.p)?.name).toBe('Imported');
    expect(h.store.table('task').get(ids.t)).toBeDefined();
  });

  it('closes when the promise of the use case settles', async () => {
    const h = harness();
    const done = h.store.group({ label: 'Slow import' }, async () => {
      h.project('P1');
      await Promise.resolve();
      h.project('P2');
      return 2;
    });
    // While the gesture runs nothing of it can be undone.
    expect(h.store.undoStack()).toEqual([]);
    expect(h.store.undo()).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    expect(await done).toBe(2);
    expect(labels(h.store.undoStack())).toEqual(['Slow import']);
    h.store.undo();
    expect(h.store.table('project').count({ includeDeleted: true })).toBe(0);
  });

  it('keeps as one entry what was committed before a failure', async () => {
    const h = harness();
    expect(() => h.store.group({ label: 'Half' }, () => {
      h.project('P1');
      throw new Error('boom');
    })).toThrow('boom');
    expect(labels(h.store.undoStack())).toEqual(['Half']);
    await expect(h.store.group({ label: 'Half async' }, async () => {
      h.project('P2');
      throw new Error('later');
    })).rejects.toThrow('later');
    expect(labels(h.store.undoStack())).toEqual(['Half', 'Half async']);
    // The store is not left grouping: the next gesture is its own entry.
    h.project('P3');
    expect(labels(h.store.undoStack())).toEqual(['Half', 'Half async', 'Add P3']);
  });

  it('joins a group opened inside another, and leaves no entry when nothing was written', () => {
    const h = harness();
    h.store.group({ label: 'Outer' }, () => {
      h.project('P1');
      h.store.group({ label: 'Inner' }, () => h.project('P2'));
      h.project('P3');
    });
    expect(labels(h.store.undoStack())).toEqual(['Outer']);
    expect(h.store.undoStack()[0]!.records).toBe(3);
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    h.store.group({ label: 'Nothing' }, () => undefined);
    h.store.group({ label: 'Net zero' }, () => {
      const id = h.store.tx({ label: 'Add' }, (w) => w.insert('taskType', { code: 'TMP' }).id);
      h.store.tx({ label: 'Remove' }, (w) => w.remove('taskType', id));
    });
    expect(labels(h.store.undoStack())).toEqual(['Outer']);
    expect(seen.filter((change) => change.kind === 'history')).toEqual([]);
  });

  it('refuses an undo asked while a gesture is still running', () => {
    const h = harness();
    h.project('P1');
    h.store.group({ label: 'Running' }, () => {
      expect(h.store.undo()).toMatchObject({ ok: false, removed: false, refusal: { code: 'GESTURE_OPEN' } });
    });
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
  });
});

describe('journaled metadata (the configuration of the workspace)', () => {
  it('is undone and redone with the gesture that wrote it, records included', () => {
    const h = harness();
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    const p = h.project('P1');
    h.store.tx({ label: 'Configure' }, (w) => {
      w.setMeta('overrides', { labels: { a: 'A' } });
      w.update('project', p, { status: 'CONFIGURED' });
    });
    expect(h.store.getMeta('overrides')).toEqual({ labels: { a: 'A' } });
    expect(seen[1]).toMatchObject({ kind: 'tx', meta: ['overrides'] });
    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Configure' } });
    expect(h.store.getMeta('overrides')).toBeUndefined();
    expect(h.store.table('project').get(p)?.status).toBe('ACTIVE');
    expect(seen[2]).toMatchObject({ kind: 'undo', meta: ['overrides'] });
    h.store.redo();
    expect(h.store.getMeta('overrides')).toEqual({ labels: { a: 'A' } });
    expect(h.store.table('project').get(p)?.status).toBe('CONFIGURED');
  });

  it('is rolled back with a transaction that fails, and journaled even when no record is written', () => {
    const h = harness();
    expect(() => h.store.tx({ label: 'Fails' }, (w) => {
      w.setMeta('overrides', { x: 1 });
      throw new Error('no');
    })).toThrow('no');
    expect(h.store.getMeta('overrides')).toBeUndefined();
    expect(h.store.undoStack()).toEqual([]);
    h.store.tx({ label: 'Only meta' }, (w) => w.setMeta('overrides', { x: 1 }));
    expect(h.store.undoStack()[0]).toMatchObject({ label: 'Only meta', records: 0 });
  });

  it('conflicts by key out of order, and is refused when the value changed underneath', () => {
    const h = harness();
    h.store.tx({ label: 'First' }, (w) => w.setMeta('overrides', { v: 1 }));
    h.project('P1');
    h.store.tx({ label: 'Second' }, (w) => w.setMeta('overrides', { v: 2 }));
    const first = h.store.undoStack()[0]!.id!;
    const blocked = h.store.undoOnly(first);
    expect(!blocked.ok && blocked.blockers?.map((g) => g.label)).toEqual(['Second']);
    // A value written outside the journal (technical metadata): the undo no longer applies.
    h.store.setMeta('overrides', { v: 3 });
    const result = h.store.undo();
    expect(result).toMatchObject({ ok: false, removed: true, refusal: { code: 'UNDO_REFUSED' } });
    expect(!result.ok && result.refusal.message).toContain('the configuration has changed since');
    expect(h.store.getMeta('overrides')).toEqual({ v: 3 });
  });
});

describe('the cap of the history and its checkpoint', () => {
  it('keeps everything by default', () => {
    const h = harness();
    for (let n = 0; n < 150; n++) h.project(`P${n}`);
    expect(h.store.undoStack()).toHaveLength(150);
    expect(h.store.exportHistory().checkpoint).toBeUndefined();
  });

  it('folds the oldest entries into a checkpoint when a cap is set, and says so', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Two tasks' }, (w) => {
      w.insert('task', { project: p, name: 'A' });
      w.insert('task', { project: p, name: 'B' });
    });
    h.project('P2');
    h.project('P3');
    const first = h.store.undoStack()[0]!.at;
    const second = h.store.undoStack()[1]!.at;
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    h.store.setUndoLimit(2);
    expect(labels(h.store.undoStack())).toEqual(['Add P2', 'Add P3']);
    expect(h.store.exportHistory().checkpoint).toEqual({ gestures: 2, records: 3, from: first, to: second });
    expect(seen.map((change) => change.kind)).toEqual(['history']);
    // A later gesture pushes one more out: the checkpoint grows, its start stays.
    h.project('P4');
    expect(labels(h.store.undoStack())).toEqual(['Add P3', 'Add P4']);
    expect(h.store.exportHistory().checkpoint).toMatchObject({ gestures: 3, records: 4, from: first });
    // What is in the checkpoint is no longer undone: the data stays.
    h.store.undo();
    h.store.undo();
    expect(h.store.undo()).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    expect(h.store.table('project').count()).toBe(2);
    expect(h.store.table('task').count()).toBe(2);
    // Lifting the cap keeps what is left; nothing comes back out of the checkpoint.
    seen.length = 0;
    h.store.setUndoLimit(Infinity);
    expect(seen).toEqual([]);
    expect(h.store.exportHistory().checkpoint).toMatchObject({ gestures: 3 });
  });

  it('keeps the history within its size in record changes: the oldest gestures are folded, the last ones are still undone', () => {
    const h = harness();
    const p = h.project('P1');
    for (const name of ['A', 'B', 'C', 'D']) h.task(p, name);
    expect(labels(h.store.undoStack())).toHaveLength(5);
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    // A size of 4 changes for 5 kept: folded down to 3 (four fifths of the size), announced once.
    h.store.setUndoLimit(Infinity, 4);
    expect(h.store.undoStack()).toHaveLength(3);
    expect(h.store.exportHistory().checkpoint).toMatchObject({ gestures: 2, records: 2 });
    expect(seen.map((change) => change.kind)).toEqual(['history']);
    // New gestures enter; the size is passed again at the fifth change.
    h.task(p, 'E');
    expect(h.store.undoStack()).toHaveLength(4);
    h.task(p, 'F');
    expect(h.store.undoStack()).toHaveLength(3);
    expect(h.store.exportHistory().checkpoint).toMatchObject({ gestures: 4, records: 4 });
    // Within the size every gesture is undone as before; what was folded stays in the data.
    expect(h.store.undo().ok && h.store.undo().ok && h.store.undo().ok).toBe(true);
    expect(h.store.undo()).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    expect(h.store.table('task').all().map((task) => task.name)).toEqual(['A', 'B', 'C']);
    // A gesture heavier than the whole size is kept alone: the gesture just made is always undone.
    h.store.tx({ label: 'Many' }, (w) => { for (let index = 0; index < 9; index++) w.insert('task', { project: p, name: `M${index}` }); });
    expect(labels(h.store.undoStack())).toEqual(['Many']);
    expect(h.store.undo().ok).toBe(true);
    // 0 lifts the size: nothing is folded any more.
    h.store.setUndoLimit(Infinity, 0);
    for (let index = 0; index < 12; index++) h.task(p, `N${index}`);
    expect(h.store.undoStack()).toHaveLength(12);
  });

  it('counts the merged edits of an entry as the gestures they were', () => {
    const h = harness({ coalesceMs: 60000 });
    const p = h.project('P1');
    for (const name of ['A', 'B', 'C']) h.store.tx({ label: 'Name' }, (w) => w.update('project', p, { name }));
    h.project('P2');
    h.store.setUndoLimit(1);
    expect(h.store.exportHistory().checkpoint).toMatchObject({ gestures: 4, records: 2 });
  });
});

describe('the history stored with the workspace', () => {
  function reopened(h: ReturnType<typeof harness>, options: { undoLimit?: number } = {}) {
    let tick = 0;
    const store = createStore({
      entities: ENTITIES, user: () => 'sam', undoLimit: options.undoLimit,
      clock: () => new Date(Date.UTC(2026, 5, 1, 8, 0, tick++)).toISOString().replace(/\.\d+Z$/, 'Z'),
    });
    // What the storage holds is JSON: the history goes through it as the snapshot does.
    const snapshot = JSON.parse(JSON.stringify({ tables: h.store.exportTables(), meta: h.store.metaEntries(), history: h.store.exportHistory() }));
    store.load(snapshot.tables, snapshot.meta);
    store.loadHistory(snapshot.history);
    return store;
  }

  it('comes back after a reload: undo, redo, out of order, with who and when', () => {
    const h = harness();
    const p = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', p, { name: 'Renamed' }));
    h.store.tx({ label: 'Budget' }, (w) => w.update('project', p, { budget: 500 }));
    h.store.tx({ label: 'Configure' }, (w) => w.setMeta('overrides', { v: 1 }));
    const q = h.project('P2');
    h.store.undo();
    const store = reopened(h);
    expect(store.undoStack().map((g) => [g.label, g.by])).toEqual([['Add P1', 'alex'], ['Rename', 'alex'], ['Budget', 'alex'], ['Configure', 'alex']]);
    expect(store.undoStack()[0]!.at).toBe(h.store.undoStack()[0]!.at);
    expect(labels(store.redoStack())).toEqual(['Add P2']);
    expect(store.redo()).toMatchObject({ ok: true });
    expect(store.table('project').get(q)).toMatchObject({ code: 'P2', updatedBy: 'sam' });
    expect(store.undoOnly(store.undoStack()[1]!.id!)).toMatchObject({ ok: true });
    expect(store.table('project').get(p)).toMatchObject({ name: 'Project P1', budget: 500 });
    expect(store.undoOnly(store.undoStack().find((g) => g.label === 'Configure')!.id!)).toMatchObject({ ok: true });
    expect(store.getMeta('overrides')).toBeUndefined();
  });

  it('keeps the checkpoint, and applies the cap of the store that reads it', () => {
    const h = harness({ undoLimit: 3 });
    for (let n = 1; n <= 5; n++) h.project(`P${n}`);
    const store = reopened(h);
    expect(labels(store.undoStack())).toEqual(['Add P3', 'Add P4', 'Add P5']);
    expect(store.exportHistory().checkpoint).toMatchObject({ gestures: 2, records: 2 });
    const smaller = reopened(h, { undoLimit: 1 });
    expect(labels(smaller.undoStack())).toEqual(['Add P5']);
    expect(smaller.exportHistory().checkpoint).toMatchObject({ gestures: 4, records: 4 });
  });

  it('leaves out what cannot be read, never guessing', () => {
    const h = harness();
    h.project('P1');
    const history = h.store.exportHistory();
    h.store.loadHistory({
      undo: [...history.undo, null, { gesture: {}, changes: [] }, { gesture: { label: 'Bad' }, changes: [{ id: 3 }] }] as never,
      redo: 'nothing' as never, checkpoint: { gestures: 'many' } as never,
    });
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
    expect(h.store.redoStack()).toEqual([]);
    expect(h.store.exportHistory().checkpoint).toBeUndefined();
    h.store.loadHistory(undefined);
    expect(h.store.exportHistory()).toEqual({ undo: [], redo: [] });
  });
});
