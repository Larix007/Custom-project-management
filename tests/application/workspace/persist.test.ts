import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../../src/domain/model/records';
import type { StorageAdapter } from '../../../src/application/ports/storage';
import { attachPersistence, type SaveState } from '../../../src/application/workspace/persist';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { harness } from '../../support/store';

const clock = () => '2026-11-07T10:00:00Z';

describe('persistence after each transaction', () => {
  /** A timer driven by the test. */
  function manualTimer() {
    let next = 0;
    const pending = new Map<number, () => void>();
    return {
      set: (fn: () => void) => {
        pending.set(++next, fn);
        return next;
      },
      clear: (handle: unknown) => {
        pending.delete(handle as number);
      },
      count: () => pending.size,
      fire: () => {
        const fns = Array.from(pending.values());
        pending.clear();
        for (const fn of fns) fn();
      },
    };
  }

  it('debounces: several gestures in a row give one save', async () => {
    const h = harness();
    const adapter = new MemoryAdapter();
    const timer = manualTimer();
    const states: SaveState[] = [];
    const persistence = attachPersistence(h.store, adapter, {
      clock, setTimer: timer.set, clearTimer: timer.clear, onState: (state) => states.push(state),
    });
    expect(persistence.state()).toBe('saved');
    const project = h.project('P1');
    h.task(project, 'A');
    h.task(project, 'B');
    expect(persistence.state()).toBe('pending');
    expect(timer.count()).toBe(1);
    expect(adapter.saves).toBe(0);
    timer.fire();
    await persistence.flush();
    expect(adapter.saves).toBe(1);
    expect(persistence.state()).toBe('saved');
    expect(states).toEqual(['pending', 'pending', 'pending', 'saving', 'saved']);
    const saved = await adapter.load();
    expect(saved!.tables.task).toHaveLength(2);
    // The adapter receives everything that changed since the last save.
    expect(adapter.lastChange!.changes).toHaveLength(3);
    expect(adapter.lastChange!.entities.sort()).toEqual(['project', 'task']);
    await persistence.stop();
  });

  it('saves undo, deletion, restoration and metadata too, but not a load nor a refused gesture', async () => {
    const h = harness();
    const adapter = new MemoryAdapter();
    const timer = manualTimer();
    const persistence = attachPersistence(h.store, adapter, { clock, setTimer: timer.set, clearTimer: timer.clear });
    const saveCount = async () => {
      await persistence.flush();
      return adapter.saves;
    };
    const id = h.project('P1');
    expect(await saveCount()).toBe(1);
    h.store.undo();
    expect(await saveCount()).toBe(2);
    h.store.redo();
    const report = h.store.softDelete('project', [id], { label: 'Delete' });
    expect(await saveCount()).toBe(3);
    h.store.restore(report.batchId);
    expect(await saveCount()).toBe(4);
    h.store.setMeta('k', 1);
    expect(await saveCount()).toBe(5);
    expect((await adapter.load())!.meta.k).toBe(1);
    h.store.tryTx({ label: 'refused' }, (w) => w.insert('project', { code: 'P1', name: 'twin' }));
    h.store.load(h.store.exportTables(), h.store.metaEntries());
    h.store.setSchema(h.store.schema());
    expect(await saveCount()).toBe(5);
    expect(timer.count()).toBe(0);
  });

  it('flushes what is pending when it stops, and saves nothing afterwards', async () => {
    const h = harness();
    const adapter = new MemoryAdapter();
    const timer = manualTimer();
    const persistence = attachPersistence(h.store, adapter, { clock, setTimer: timer.set, clearTimer: timer.clear });
    h.project('P1');
    await persistence.stop();
    expect(adapter.saves).toBe(1);
    expect(timer.count()).toBe(0);
    h.project('P2');
    await persistence.flush();
    expect(adapter.saves).toBe(1);
  });

  it('reports a failed save, loses nothing and saves again later', async () => {
    const h = harness();
    let fail = true;
    const saved: Snapshot[] = [];
    const adapter: StorageAdapter = {
      load: async () => null,
      save: async (snapshot) => {
        if (fail) throw new Error('disk full');
        saved.push(snapshot);
      },
      clear: async () => undefined,
    };
    const timer = manualTimer();
    const errors: unknown[] = [];
    const persistence = attachPersistence(h.store, adapter, {
      clock, setTimer: timer.set, clearTimer: timer.clear, onState: (state, error) => state === 'error' && errors.push(error),
    });
    h.project('P1');
    await persistence.flush();
    expect(persistence.state()).toBe('error');
    expect((errors[0] as Error).message).toBe('disk full');
    fail = false;
    await persistence.flush();
    expect(persistence.state()).toBe('saved');
    expect(saved).toHaveLength(1);
    expect(saved[0]!.tables.project).toHaveLength(1);
  });

  it('a failed save is tried again by itself, later and later, and the next one carries what was done meanwhile (architecture § 10.4)', async () => {
    const h = harness();
    let fail = true;
    const calls: { tasks: number; changes: number }[] = [];
    const adapter: StorageAdapter = {
      load: async () => null,
      save: async (snapshot, changes) => {
        calls.push({ tasks: (snapshot.tables.task ?? []).length, changes: changes.changes.length });
        if (fail) throw new Error('remote: 503');
      },
      clear: async () => undefined,
    };
    const delays: number[] = [];
    const timer = manualTimer();
    const states: SaveState[] = [];
    const persistence = attachPersistence(h.store, adapter, {
      clock, retryMs: 1000, retryMaxMs: 3000, clearTimer: timer.clear,
      setTimer: (fn, ms) => { delays.push(ms); return timer.set(fn); },
      onState: (state) => states.push(state),
    });
    const project = h.project('P1');
    await persistence.flush();
    expect(persistence.state()).toBe('error');
    expect((persistence.error() as Error).message).toBe('remote: 503');
    // A retry waits: 1 s, then 2 s, then 3 s at most.
    expect(timer.count()).toBe(1);
    timer.fire();
    await persistence.flush();
    timer.fire();
    await persistence.flush();
    timer.fire();
    await persistence.flush();
    expect(delays.filter((ms) => ms >= 1000)).toEqual([1000, 2000, 3000, 3000]);
    // A gesture made while the storage is away does not hide the failure, and is not saved apart.
    h.task(project, 'Task B');
    expect(persistence.state()).toBe('error');
    fail = false;
    timer.fire();
    await persistence.flush();
    expect(persistence.state()).toBe('saved');
    expect(persistence.error()).toBeUndefined();
    expect(calls.at(-1)).toEqual({ tasks: 1, changes: 2 });
    expect(timer.count()).toBe(0);
    expect(states.at(-1)).toBe('saved');
    await persistence.stop();
  });

  it('uses the real timer when none is injected', async () => {
    const h = harness();
    const adapter = new MemoryAdapter();
    const persistence = attachPersistence(h.store, adapter, { clock, debounceMs: 5 });
    h.project('P1');
    expect(adapter.saves).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(adapter.saves).toBe(1);
    await persistence.stop();
  });
});
