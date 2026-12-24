// Where the workspace of this device is kept: IndexedDB when the browser
// lets the page store, memory otherwise (the work then lives for the session).
import type { StorageGateway } from '../../application/ports/storage';
import { IndexedDbAdapter, MemoryAdapter } from './adapters';

export const WORKSPACE_ID = 'default';

function isStorageFailure(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name ?? '';
  return ['SecurityError', 'InvalidStateError', 'UnknownError', 'NotFoundError', 'QuotaExceededError'].includes(name)
    || /indexeddb/i.test(String((error as Error | null)?.message ?? ''));
}

export interface LocalStorageOptions {
  workspaceId?: string;
  /** The IndexedDB factory; `globalThis.indexedDB` by default, none when the device has none. */
  factory?: IDBFactory;
}

/** The storage gateway of a browser: one snapshot per workspace in IndexedDB. */
export function localWorkspaceStorage(options: LocalStorageOptions = {}): StorageGateway {
  const workspaceId = options.workspaceId ?? WORKSPACE_ID;
  return {
    async open() {
      const factory = options.factory ?? (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      if (factory !== undefined) {
        const adapter = new IndexedDbAdapter({ workspaceId, factory });
        try {
          // A first read tells whether the browser really lets this page store.
          return { storage: { adapter, durable: true }, stored: await adapter.load() };
        } catch (error) {
          if (!isStorageFailure(error)) throw error;
        }
      }
      return { storage: { adapter: new MemoryAdapter(), durable: false }, stored: null };
    },
  };
}
