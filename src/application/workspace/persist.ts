// Saves the workspace after each transaction, debounced (architecture § 6).
// A save the storage refuses (a full disk, a server that does not answer) is
// tried again by itself, later and later, until it passes: nothing is lost in
// between, and the reason is given to whoever shows the state (§ 10.4).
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
  /** Called at each change of state ("Saved", "Saving…" in the top bar); the error is what the adapter threw. */
  onState?: (state: SaveState, error?: unknown) => void;
  /** Delay before a failed save is tried again (5 s by default); it doubles at each failure in a row, up to `retryMaxMs` (1 min). 0 = never by itself. */
  retryMs?: number;
  retryMaxMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface Persistence {
  state(): SaveState;
  /** What the last failed save threw, while the state is `error`. */
  error(): unknown;
  /** Saves now what is pending and waits for the write. */
  flush(): Promise<void>;
  /** Stops saving; pending changes are saved first. */
  stop(): Promise<void>;
}

/** Subscribes to the store and saves a snapshot through the adapter after each change. */
export function attachPersistence(store: Store, adapter: StorageAdapter, options: PersistOptions): Persistence {
  const debounceMs = options.debounceMs ?? 250;
  const retryMs = options.retryMs ?? DEFAULT_RETRY_MS;
  const retryMaxMs = options.retryMaxMs ?? DEFAULT_RETRY_MAX_MS;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let state: SaveState = 'saved';
  let timer: unknown = null;
  let pending: ChangeSet | null = null;
  let writing: Promise<void> = Promise.resolve();
  let failures = 0;
  let lastError: unknown;
  let stopped = false;

  const setState = (next: SaveState, error?: unknown): void => {
    state = next;
    lastError = next === 'error' ? error : undefined;
    options.onState?.(next, error);
  };
  const later = (ms: number): void => {
    timer = setTimer(() => {
      timer = null;
      void write();
    }, ms);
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
        failures = 0;
        setState(pending ? 'pending' : 'saved');
      } catch (error) {
        // Nothing is lost: what was not written waits for the next save or flush, with what was done since.
        pending = pending ? merged(change, pending) : change;
        failures += 1;
        setState('error', error);
        // Tried again by itself: a storage that comes back receives the work without another gesture.
        if (retryMs > 0 && timer === null && !stopped) later(Math.min(retryMs * 2 ** (failures - 1), retryMaxMs));
      }
    });
    return writing;
  };

  const unsubscribe = store.subscribe((change) => {
    // Loading a workspace or rebinding its schema is not a change to save.
    if (change.kind === 'load' || change.kind === 'schema') return;
    // Everything since the last save goes to the adapter in one change set.
    pending = pending ? merged(pending, change) : change;
    // A failed save stays said until one passes: the state does not hide it behind "unsaved changes".
    if (state !== 'saving' && state !== 'error') setState('pending');
    if (timer !== null) clearTimer(timer);
    later(debounceMs);
  });

  return {
    state: () => state,
    error: () => lastError,
    flush: () => write(),
    async stop() {
      stopped = true;
      unsubscribe();
      await write();
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}

const DEFAULT_RETRY_MS = 5000;
const DEFAULT_RETRY_MAX_MS = 60000;

/** Two change sets in the order they happened, as one: everything since the last save goes to the adapter at once. */
function merged(first: ChangeSet, then: ChangeSet): ChangeSet {
  return {
    ...then,
    changes: [...first.changes, ...then.changes],
    entities: Array.from(new Set([...first.entities, ...then.entities])),
    meta: Array.from(new Set([...(first.meta ?? []), ...(then.meta ?? [])])),
  };
}
