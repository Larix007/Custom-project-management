// What the help panel shows: closed, the contents, a topic, the answers to a
// search, or a topic being rewritten. A small observable kept per running
// application, as the other panels of the shell are.
import type { App } from '../../shell/app-model';

export interface HelpEditing {
  id: string;
  /** True for a topic the user is adding. */
  fresh: boolean;
  title: string;
  body: string;
}

export interface HelpPanelValue {
  open: boolean;
  /** The topic read; undefined shows the contents. */
  topic?: string;
  query: string;
  /** The topics read before this one, for "Back". */
  trail: string[];
  editing?: HelpEditing;
}

export interface HelpPanelState {
  get(): HelpPanelValue;
  set(patch: Partial<HelpPanelValue>): void;
  /** Opens the panel on a topic (the contents when none), remembering the one left. */
  show(topic?: string): void;
  close(): void;
  subscribe(listener: () => void): () => void;
}

const states = new WeakMap<App, HelpPanelState>();
const CLOSED: HelpPanelValue = { open: false, query: '', trail: [] };

export function helpPanelOf(app: App): HelpPanelState {
  const known = states.get(app);
  if (known) return known;
  let value: HelpPanelValue = CLOSED;
  const listeners = new Set<() => void>();
  const emit = (): void => {
    for (const listener of Array.from(listeners)) listener();
  };
  const state: HelpPanelState = {
    get: () => value,
    set(patch) {
      value = { ...value, ...patch };
      emit();
    },
    show(topic) {
      const trail = value.open && value.topic && value.topic !== topic ? [...value.trail, value.topic].slice(-30) : value.open ? value.trail : [];
      value = { open: true, topic, query: '', trail, editing: undefined };
      emit();
    },
    close() {
      value = CLOSED;
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  states.set(app, state);
  return state;
}
