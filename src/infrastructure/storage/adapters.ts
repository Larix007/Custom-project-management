// Storage adapters (architecture § 5.2, § 6): memory for tests, IndexedDB for
// the local application, a file for export and import. An HTTP adapter will
// implement the same interface.
import type { ChangeSet, Snapshot } from '../../domain/model/records';
import type { StorageAdapter } from '../../application/ports/storage';
import { parseSnapshot, serializeSnapshot } from './snapshot-codec';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Keeps the snapshot in memory (tests, and the fallback when no storage is available). */
export class MemoryAdapter implements StorageAdapter {
  private snapshot: Snapshot | null;
  /** Number of saves made, and the last change set saved. */
  saves = 0;
  lastChange: ChangeSet | null = null;

  constructor(initial: Snapshot | null = null) {
    this.snapshot = initial ? clone(initial) : null;
  }

  async load(): Promise<Snapshot | null> {
    return this.snapshot ? clone(this.snapshot) : null;
  }

  async save(snapshot: Snapshot, changes: ChangeSet): Promise<void> {
    this.snapshot = clone(snapshot);
    this.lastChange = changes;
    this.saves += 1;
  }

  async clear(): Promise<void> {
    this.snapshot = null;
  }
}

export interface IndexedDbOptions {
  /** Key of the workspace: one snapshot per workspace. */
  workspaceId: string;
  /** The IndexedDB factory; `globalThis.indexedDB` by default (injected in tests). */
  factory?: IDBFactory;
  databaseName?: string;
}

const STORE_NAME = 'workspaces';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });
}

/** One snapshot per workspace in the browser's IndexedDB. */
export class IndexedDbAdapter implements StorageAdapter {
  private readonly workspaceId: string;
  private readonly factory: IDBFactory | undefined;
  private readonly databaseName: string;
  private database: Promise<IDBDatabase> | null = null;

  constructor(options: IndexedDbOptions) {
    this.workspaceId = options.workspaceId;
    this.factory = options.factory ?? (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    this.databaseName = options.databaseName ?? 'jalons';
  }

  private open(): Promise<IDBDatabase> {
    if (!this.factory) return Promise.reject(new Error('IndexedDB is not available here.'));
    if (!this.database) {
      const req = this.factory.open(this.databaseName, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME);
      };
      this.database = request(req);
      this.database.catch(() => {
        this.database = null;
      });
    }
    return this.database;
  }

  async load(): Promise<Snapshot | null> {
    const db = await this.open();
    const found = await request<unknown>(db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(this.workspaceId));
    return (found as Snapshot | undefined) ?? null;
  }

  async save(snapshot: Snapshot): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted.'));
    });
    tx.objectStore(STORE_NAME).put(snapshot, this.workspaceId);
    await done;
  }

  /** Keys of the workspaces stored in this database. */
  async list(): Promise<string[]> {
    const db = await this.open();
    const keys = await request(db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAllKeys());
    return keys.map((key) => String(key));
  }

  /** Removes the snapshot of this workspace; the others of the database are kept. */
  async clear(): Promise<void> {
    const db = await this.open();
    await request(db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(this.workspaceId));
  }

  async close(): Promise<void> {
    if (!this.database) return;
    (await this.database).close();
    this.database = null;
  }
}

/** What a file adapter needs: the UI wires it to the File System Access API or to a download. */
export interface TextFile {
  /** The text of the file, null when it does not exist yet. */
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

/** A ".jalons.json" file as a storage (export, import, File System Access when available). */
export class FileAdapter implements StorageAdapter {
  constructor(private readonly file: TextFile) {}

  async load(): Promise<Snapshot | null> {
    const text = await this.file.read();
    if (text === null || text.trim().length === 0) return null;
    const parsed = parseSnapshot(text);
    if (!parsed.ok) throw new Error(parsed.refusal.message);
    return parsed.value;
  }

  async save(snapshot: Snapshot): Promise<void> {
    await this.file.write(serializeSnapshot(snapshot));
  }

  /** An empty file holds no workspace. */
  async clear(): Promise<void> {
    await this.file.write('');
  }
}
