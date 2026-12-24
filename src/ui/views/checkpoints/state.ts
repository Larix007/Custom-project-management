// What the checkpoints feature shows above the page: the drawer of a gate,
// the editor of the checkpoint templates. A tiny observable, set by the
// views and the commands, read by the overlay.
import type { CheckpointServices } from '../../../application/checkpoints/context';
import type { App } from '../../shell/app-model';

export interface CheckpointUiState {
  /** The gate whose drawer is open. */
  gateId?: string;
  /** The working-copy editor of the checkpoint templates. */
  templates?: true;
}

let state: CheckpointUiState = {};
const listeners = new Set<() => void>();

export const checkpointUi = {
  get: (): CheckpointUiState => state,
  set(next: CheckpointUiState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): CheckpointServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}

export const warn = (app: App, refusal: { code: string; message: string; params?: Record<string, unknown> }): void => app.notifier.note(app.say(refusal), { level: 'warning' });
