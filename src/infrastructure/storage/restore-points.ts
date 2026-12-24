// Where the restore points are kept (architecture § 8 bis A): whole
// workspaces set aside before a file replaces the workspace or another one is
// started. IndexedDB when the browser lets the page store, memory otherwise.
import type { RestorePoint, RestorePointStorage } from '../../application/ports/storage';
import type { Snapshot } from '../../domain/model/records';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const newestFirst = (a: RestorePoint, b: RestorePoint): number => (a.takenOn < b.takenOn ? 1 : a.takenOn > b.takenOn ? -1 : 0);

/** Restore points that live as long as the page (tests, a device without storage). */
export class MemoryRestorePoints implements RestorePointStorage {
  private readonly kept = new Map<string, { point: RestorePoint; snapshot: Snapshot }>();

  async list(): Promise<RestorePoint[]> {
    return Array.from(this.kept.values(), (entry) => ({ ...entry.point })).sort(newestFirst);
  }

  async save(point: RestorePoint, snapshot: Snapshot): Promise<void> {
    this.kept.set(point.id, { point: { ...point }, snapshot: clone(snapshot) });
  }

  async load(id: string): Promise<Snapshot | null> {
    const entry = this.kept.get(id);
    return entry ? clone(entry.snapshot) : null;
  }

  async remove(id: string): Promise<void> {
    this.kept.delete(id);
  }
}

const POINTS = 'points';
const SNAPSHOTS = 'snapshots';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted.'));
  });
}

/** The restore points in a database of their own: the list is read without loading the workspaces. */
export class IndexedDbRestorePoints implements RestorePointStorage {
  private database: Promise<IDBDatabase> | null = null;

  constructor(private readonly factory: IDBFactory, private readonly databaseName = 'jalons-restore-points') {}

  private open(): Promise<IDBDatabase> {
    if (!this.database) {
      const req = this.factory.open(this.databaseName, 1);
      req.onupgradeneeded = () => {
        for (const name of [POINTS, SNAPSHOTS]) {
          if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name);
        }
      };
      this.database = request(req);
      this.database.catch(() => {
        this.database = null;
      });
    }
    return this.database;
  }

  async list(): Promise<RestorePoint[]> {
    const db = await this.open();
    const points = await request<RestorePoint[]>(db.transaction(POINTS, 'readonly').objectStore(POINTS).getAll());
    return points.sort(newestFirst);
  }

  async save(point: RestorePoint, snapshot: Snapshot): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([POINTS, SNAPSHOTS], 'readwrite');
    const done = finished(tx);
    tx.objectStore(POINTS).put(point, point.id);
    tx.objectStore(SNAPSHOTS).put(snapshot, point.id);
    await done;
  }

  async load(id: string): Promise<Snapshot | null> {
    const db = await this.open();
    const found = await request<unknown>(db.transaction(SNAPSHOTS, 'readonly').objectStore(SNAPSHOTS).get(id));
    return (found as Snapshot | undefined) ?? null;
  }

  async remove(id: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([POINTS, SNAPSHOTS], 'readwrite');
    const done = finished(tx);
    tx.objectStore(POINTS).delete(id);
    tx.objectStore(SNAPSHOTS).delete(id);
    await done;
  }
}

/**
 * The restore points of a browser: IndexedDB, and memory from the first time
 * the browser refuses to store (private window, storage disabled).
 */
export function localRestorePoints(options: { factory?: IDBFactory } = {}): RestorePointStorage {
  const memory = new MemoryRestorePoints();
  let durable: RestorePointStorage | null | undefined;
  const target = (): RestorePointStorage => {
    if (durable === undefined) {
      const factory = options.factory ?? (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      durable = factory ? new IndexedDbRestorePoints(factory) : null;
    }
    return durable ?? memory;
  };
  const attempt = async <T>(run: (storage: RestorePointStorage) => Promise<T>): Promise<T> => {
    const storage = target();
    if (storage === memory) return run(memory);
    try {
      return await run(storage);
    } catch {
      durable = null;
      return run(memory);
    }
  };
  return {
    list: () => attempt((storage) => storage.list()),
    save: (point, snapshot) => attempt((storage) => storage.save(point, snapshot)),
    load: (id) => attempt((storage) => storage.load(id)),
    remove: (id) => attempt((storage) => storage.remove(id)),
  };
}
