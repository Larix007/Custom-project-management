// What the dialogs of the planning show: a tiny observable, set by the
// commands and read by the overlay. `servicesOf` gives the use cases the
// texts of the interface, so that a message is said in its language.
import type { PlanningServices } from '../../../application/planning/context';
import type { PlanPreview } from '../../../application/planning/plan';
import type { App } from '../../shell/app-model';

export interface PlanningDialogState {
  /** A calculation to confirm: its heading and what it would write. */
  preview?: { heading: string; preview: PlanPreview };
  /** Take a baseline: of this project, or of one to choose. */
  take?: { projectId?: string };
  /** The versions of a project, and their comparison. */
  versions?: { projectId: string };
  /** F-SCH-34: the Dependencies window, on an item, on a line, or on the list of the lines. */
  deps?: { itemId?: string; line?: { projectId: string; key: string } };
  /** The options of the planning: calendar, modes, thresholds. */
  options?: true;
}

let state: PlanningDialogState = {};
const listeners = new Set<() => void>();

export const planningDialogs = {
  get: (): PlanningDialogState => state,
  set(next: PlanningDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): PlanningServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}
