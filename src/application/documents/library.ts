// The library of the files of a workspace, as the screens read it: what the
// device keeps is listed once, then followed in memory, so that the state of
// a link is known without waiting (R-IMP-62). A file is never deleted here:
// only a replacement by a file of the same name overwrites one (R-IMP-63).
import { storageKey } from '../../domain/documents/paths';
import { ok, refused, type Result } from '../../domain/model/records';
import type { AttachmentStorage, StoredFile, StoredFileInfo } from '../ports/attachments';

export type LibraryState = 'loading' | 'ready' | 'unavailable' | 'failed';

export interface Library {
  state(): LibraryState;
  /** Resolves once the list of the device is read. */
  ready(): Promise<LibraryState>;
  has(path: string): boolean;
  info(path: string): StoredFileInfo | undefined;
  list(): StoredFileInfo[];
  get(path: string): Promise<StoredFile | null>;
  put(file: StoredFile): Promise<Result<void>>;
  subscribe(listener: () => void): () => void;
}

const libraries = new WeakMap<AttachmentStorage, Library>();

/** One library per storage: every screen of the application reads the same. */
export function libraryOf(storage: AttachmentStorage): Library {
  let library = libraries.get(storage);
  if (!library) {
    library = createLibrary(storage);
    libraries.set(storage, library);
  }
  return library;
}

function createLibrary(storage: AttachmentStorage): Library {
  const known = new Map<string, StoredFileInfo>();
  const listeners = new Set<() => void>();
  let state: LibraryState = storage.available ? 'loading' : 'unavailable';
  const announce = (): void => { for (const listener of [...listeners]) listener(); };
  const loaded: Promise<LibraryState> = !storage.available ? Promise.resolve(state) : storage.list().then(
    (files) => {
      for (const file of files) known.set(file.key, file);
      state = 'ready';
      announce();
      return state;
    },
    () => {
      state = 'failed';
      announce();
      return state;
    },
  );
  return {
    state: () => state,
    ready: () => loaded,
    has: (path) => known.has(storageKey(path)),
    info: (path) => known.get(storageKey(path)),
    list: () => Array.from(known.values()),
    async get(path) {
      await loaded;
      if (state !== 'ready') return null;
      try {
        return await storage.get(storageKey(path));
      } catch {
        return null;
      }
    },
    async put(file) {
      await loaded;
      if (state === 'unavailable') return refused({ code: 'DOC_NO_STORAGE', message: 'This device keeps no file.' });
      const key = storageKey(file.path);
      try {
        await storage.put(key, file);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return refused({ code: 'DOC_STORAGE_FAILED', message: `The library refused the file: ${reason}`, params: { reason } });
      }
      known.set(key, { key, path: file.path, size: file.bytes.length, storedOn: file.storedOn });
      state = 'ready';
      announce();
      return ok(undefined);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
