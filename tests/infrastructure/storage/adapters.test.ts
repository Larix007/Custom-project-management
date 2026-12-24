import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { ChangeSet, Snapshot } from '../../../src/domain/model/records';
import { buildSnapshot } from '../../../src/application/workspace/snapshot';
import { FileAdapter, IndexedDbAdapter, MemoryAdapter, type TextFile } from '../../../src/infrastructure/storage/adapters';
import { parseSnapshot } from '../../../src/infrastructure/storage/snapshot-codec';
import { harness } from '../../support/store';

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

  it('forgets everything when it is cleared, and can be saved again', async () => {
    const adapter = new MemoryAdapter(sample());
    await adapter.clear();
    expect(await adapter.load()).toBeNull();
    await adapter.clear();
    const snapshot = sample('P2');
    await adapter.save(snapshot, change);
    expect(await adapter.load()).toEqual(snapshot);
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
    await second.clear();
    expect(await second.load()).toBeNull();
    expect(await second.list()).toEqual([]);
    await second.close();
  });

  it('clears its own workspace only, and an empty one without complaint', async () => {
    const factory = new IDBFactory();
    const mine = new IndexedDbAdapter({ workspaceId: 'mine', factory });
    const other = new IndexedDbAdapter({ workspaceId: 'other', factory });
    await mine.clear();
    await mine.save(sample('P1'));
    const kept = sample('P2');
    await other.save(kept);
    await mine.clear();
    expect(await mine.load()).toBeNull();
    expect(await other.load()).toEqual(kept);
    expect(await other.list()).toEqual(['other']);
    await mine.close();
    await other.close();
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

  it('empties the file when it is cleared: no workspace is read from it afterwards', async () => {
    const file = memoryFile();
    const adapter = new FileAdapter(file);
    await adapter.save(sample());
    await adapter.clear();
    expect(file.text).toBe('');
    expect(await adapter.load()).toBeNull();
  });

  it('treats an empty file as no workspace and refuses a foreign one', async () => {
    expect(await new FileAdapter(memoryFile('  ')).load()).toBeNull();
    await expect(new FileAdapter(memoryFile('{"format":"other"}')).load()).rejects.toThrow('This file is not a Jalons workspace.');
  });
});
