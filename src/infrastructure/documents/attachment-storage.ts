// Where the content of the attached files is kept on the device: a database
// of the browser of its own (the workspace itself stays small and is saved as
// before), or the memory when the browser offers none.
import type { AttachmentStorage, StoredFile, StoredFileInfo } from '../../application/ports/attachments';

const STORE = 'files';

interface Row extends StoredFile {
  key: string;
  size: number;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('The storage of the files refused the request.'));
  });
}

/** The files in a database of the browser (the content beside its description, read only when asked). */
export function indexedDbAttachments(name = 'jalons-files', factory: IDBFactory | undefined = globalThis.indexedDB): AttachmentStorage {
  if (!factory) return { ...memoryAttachments(), available: false };
  let opened: Promise<IDBDatabase> | null = null;
  const database = (): Promise<IDBDatabase> => {
    opened ??= new Promise((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'key' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('The storage of the files cannot be opened.'));
    });
    return opened;
  };
  const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => (await database()).transaction(STORE, mode).objectStore(STORE);
  return {
    available: true,
    async list(): Promise<StoredFileInfo[]> {
      const rows = await request((await store('readonly')).getAll() as IDBRequest<Row[]>);
      return rows.map((row) => ({ key: row.key, path: row.path, size: row.size, storedOn: row.storedOn }));
    },
    async get(key: string): Promise<StoredFile | null> {
      const row = await request((await store('readonly')).get(key) as IDBRequest<Row | undefined>);
      return row ? { path: row.path, name: row.name, type: row.type, storedOn: row.storedOn, bytes: new Uint8Array(row.bytes) } : null;
    },
    async put(key: string, file: StoredFile): Promise<void> {
      await request((await store('readwrite')).put({ ...file, key, size: file.bytes.length } satisfies Row));
    },
    async remove(key: string): Promise<void> {
      await request((await store('readwrite')).delete(key));
    },
  };
}

/** The files in memory: the tests, and a browser without lasting storage (the session at most). */
export function memoryAttachments(): AttachmentStorage {
  const rows = new Map<string, StoredFile>();
  return {
    available: true,
    list: () => Promise.resolve([...rows].map(([key, file]) => ({ key, path: file.path, size: file.bytes.length, storedOn: file.storedOn }))),
    get: (key) => Promise.resolve(rows.get(key) ?? null),
    put: (key, file) => { rows.set(key, { ...file, bytes: new Uint8Array(file.bytes) }); return Promise.resolve(); },
    remove: (key) => { rows.delete(key); return Promise.resolve(); },
  };
}
