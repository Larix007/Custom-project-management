// Saves the workspace after each transaction, debounced (architecture § 6).
import type { ChangeSet } from '../../domain/model/records';
import type { Clock } from '../ports/system';
import type { StorageAdapter } from '../ports/storage';
import type { Store } from '../ports/store';
import { buildSnapshot } from './snapshot';

export type SaveState = 'saved' | 'pending' | 'saving' | 'error';

export interface PersistOptions {
  /** Delay after the last change before the save (250 ms by default). */
  debounceMs?: number;
  clock: Clock;
  /** Called at each change of state ("Saved", "Saving…" in the top bar). */
  onState?: (state: SaveState, error?: unknown) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface Persistence {
  state(): SaveState;
  /** Saves now what is pending and waits for the write. */
  flush(): Promise<void>;
  /** Stops saving; pending changes are saved first. */
  stop(): Promise<void>;
}

/** Subscribes to the store and saves a snapshot through the adapter after each change. */
export function attachPersistence(store: Store, adapter: StorageAdapter, options: PersistOptions): Persistence {
  const debounceMs = options.debounceMs ?? 250;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let state: SaveState = 'saved';
  let timer: unknown = null;
  let pending: ChangeSet | null = null;
  let writing: Promise<void> = Promise.resolve();

  const setState = (next: SaveState, error?: unknown): void => {
    state = next;
    options.onState?.(next, error);
  };

  const write = (): Promise<void> => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    const change = pending;
    if (!change) return writing;
    pending = null;
    // Writes are chained: a save never overtakes the one before.
    writing = writing.then(async () => {
      setState('saving');
      try {
        await adapter.save(buildSnapshot(store, options.clock), change);
        setState(pending ? 'pending' : 'saved');
      } catch (error) {
        // Nothing is lost: what was not written waits for the next save or flush.
        pending ??= change;
        setState('error', error);
      }
    });
    return writing;
  };

  const unsubscribe = store.subscribe((change) => {
    // Loading a workspace or rebinding its schema is not a change to save.
    if (change.kind === 'load' || change.kind === 'schema') return;
    // Everything since the last save goes to the adapter in one change set.
    pending = pending
      ? {
          ...change,
          changes: [...pending.changes, ...change.changes],
          entities: Array.from(new Set([...pending.entities, ...change.entities])),
          meta: Array.from(new Set([...(pending.meta ?? []), ...(change.meta ?? [])])),
        }
      : change;
    if (state !== 'saving') setState('pending');
    if (timer !== null) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      void write();
    }, debounceMs);
  });

  return {
    state: () => state,
    flush: () => write(),
    async stop() {
      unsubscribe();
      await write();
    },
  };
}
