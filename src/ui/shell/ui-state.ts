// What the interface remembers besides the data: where the user is, what is
// open, what is selected. A small observable: components subscribe to it.
import type { SaveState } from '../../application/workspace/persist';
import type { Route } from './routing';
import { HOME } from './routing';

/** The record drawer: an existing record, or a new one with what the context gives it. */
export type DrawerState =
  | { mode: 'record'; entity: string; id: string; siblings?: readonly string[] }
  | { mode: 'create'; entity: string; preset: Record<string, unknown>; hidden?: readonly string[] };

export interface UiSnapshot {
  route: Route;
  drawer: DrawerState | null;
  palette: boolean;
  /** The history panel is open. */
  history: boolean;
  /** The "All commands" panel (the command surface of the pack) is open. */
  menu?: boolean;
  saveState: SaveState;
  /** Why the last save failed, while `saveState` is `error` (in the words of the storage). */
  saveProblem?: string;
  /** The records selected in the list shown: what commands act upon. */
  selection: { entity: string; ids: string[] } | null;
  /** The record of the row under the cursor when it is not itself the selection (a line of a schedule): the commands get it as `args.line`. */
  line?: { entity: string; id: string } | null;
  theme: 'light' | 'dark';
}

export interface UiState {
  get(): UiSnapshot;
  set(patch: Partial<UiSnapshot>): void;
  subscribe(listener: () => void): () => void;
}

export function createUiState(initial: Partial<UiSnapshot> = {}): UiState {
  let state: UiSnapshot = { route: HOME, drawer: null, palette: false, history: false, saveState: 'saved', selection: null, theme: 'light', ...initial };
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      const keys = Object.keys(patch) as (keyof UiSnapshot)[];
      if (keys.every((key) => state[key] === patch[key])) return;
      state = { ...state, ...patch };
      for (const listener of Array.from(listeners)) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
