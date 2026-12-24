import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { ChangeSet, Snapshot } from '../../../src/core/model/records';
import type { StorageAdapter } from '../../../src/core/model/services';
import {
  attachPersistence, buildSnapshot, FileAdapter, IndexedDbAdapter, MemoryAdapter, parseSnapshot, type SaveState,
  type TextFile,
} from '../../../src/core/storage';
import { harness } from '../store/fixture';

const clock = () => '2026-11-07T10:00:00Z';
const change: ChangeSet = { kind: 'tx', gesture: { label: 'x' }, changes: [], entities: [] };

function sample(code = 'P1'): Snapshot {
  const h = harness();
  const project = h.project(code);
  h.task(project, 'A');
  return buildSnapshot(h.store, clock);
}

describe('MemoryAdapter', () => {
  it('starts empty, keeps what is saved and hands out copies', async () => {
    const adapter = new MemoryAdapter();
    expect(await adapter.load()).toBeNull();
    const snapshot = sample();
    await adapter.save(snapshot, change);
    expect(adapter.saves).toBe(1);
    expect(adapter.lastChange).toBe(change);
    const loaded = await adapter.load();
    expect(loaded).toEqual(snapshot);
    expect(loaded).not.toBe(snapshot);
    loaded!.tables.project![0]!.name = 'tampered';
    expect((await adapter.load())!.tables.project![0]!.name).toBe('Project P1');
    expect(await new MemoryAdapter(snapshot).load()).toEqual(snapshot);
  });
});

describe('IndexedDbAdapter', () => {
  it('stores one snapshot per workspace', async () => {
    const factory = new IDBFactory();
    const one = new IndexedDbAdapter({ workspaceId: 'one', factory });
    const two = new IndexedDbAdapter({ workspaceId: 'two', factory });
    expect(await one.load()).toBeNull();
    await one.save(sample('P1'));
    await two.save(sample('P2'));
    await one.save(sample('P3')); // replaces, never accumulates
    expect((await one.load())!.tables.project![0]!.code).toBe('P3');
    expect((await two.load())!.tables.project![0]!.code).toBe('P2');
    expect((await one.list()).sort()).toEqual(['one', 'two']);
    await one.close();
    await two.close();
  });

  it('finds the workspace again after the page is closed and reopened', async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbAdapter({ workspaceId: 'w', factory });
    const snapshot = sample();
    await first.save(snapshot);
    await first.close();
    const second = new IndexedDbAdapter({ workspaceId: 'w', factory });
    expect(await second.load()).toEqual(snapshot);
    await second.remove();
    expect(await second.load()).toBeNull();
    expect(await second.list()).toEqual([]);
    await second.close();
  });

  it('keeps databases apart by name', async () => {
    const factory = new IDBFactory();
    const a = new IndexedDbAdapter({ workspaceId: 'w', factory, databaseName: 'a' });
    const b = new IndexedDbAdapter({ workspaceId: 'w', factory, databaseName: 'b' });
    await a.save(sample());
    expect(await b.load()).toBeNull();
    await a.close();
    await b.close();
  });

  it('fails clearly where IndexedDB does not exist', async () => {
    const adapter = new IndexedDbAdapter({ workspaceId: 'w' }); // Node has no indexedDB
    await expect(adapter.load()).rejects.toThrow('IndexedDB is not available here.');
  });
});

describe('FileAdapter', () => {
  const memoryFile = (initial: string | null = null): TextFile & { text: string | null } => ({
    text: initial,
    async read() {
      return this.text;
    },
    async write(text: string) {
      this.text = text;
    },
  });

  it('writes a versioned .jalons.json text and reads it back', async () => {
    const file = memoryFile();
    const adapter = new FileAdapter(file);
    expect(await adapter.load()).toBeNull();
    const snapshot = sample();
    await adapter.save(snapshot);
    expect(JSON.parse(file.text!)).toMatchObject({ format: 'jalons', schemaVersion: 1 });
    expect(parseSnapshot(file.text!).ok).toBe(true);
    expect(await adapter.load()).toEqual(snapshot);
  });

  it('treats an empty file as no workspace and refuses a foreign one', async () => {
    expect(await new FileAdapter(memoryFile('  ')).load()).toBeNull();
    await expect(new FileAdapter(memoryFile('{"format":"other"}')).load()).rejects.toThrow('This file is not a Jalons workspace.');
  });
});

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
