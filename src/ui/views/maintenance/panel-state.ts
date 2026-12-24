// Which maintenance window is open: the report of a verification, the
// activity log, "About", the developer tools or the keyboard sheet. One at a
// time; a small observable kept per running application.
import type { VerifyOutcome } from '../../../application/maintenance';
import type { App } from '../../shell/app-model';

export type Panel =
  | { kind: 'verify'; outcome: VerifyOutcome; repaired?: number }
  | { kind: 'log' }
  | { kind: 'about' }
  | { kind: 'developer' }
  | { kind: 'keys' };

export interface PanelState {
  get(): Panel | null;
  set(panel: Panel | null): void;
  subscribe(listener: () => void): () => void;
}

const states = new WeakMap<App, PanelState>();

export function panelOf(app: App): PanelState {
  const known = states.get(app);
  if (known) return known;
  let panel: Panel | null = null;
  const listeners = new Set<() => void>();
  const state: PanelState = {
    get: () => panel,
    set(next) {
      panel = next;
      for (const listener of Array.from(listeners)) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  states.set(app, state);
  return state;
}
