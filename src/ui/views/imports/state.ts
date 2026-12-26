// What the imports feature shows above the page: the wizard of an import, the
// editor of the profiles. A tiny observable, set by the commands, read by
// the overlay.
import type { KernelServices } from '../../../application/ports/services';
import type { App } from '../../shell/app-model';

export interface ImportUiState {
  /** The wizard is open, on this profile when one is given. */
  wizard?: { profileId?: string };
  profiles?: true;
  /** A structured import is open: its spec, and whether a folder imported earlier is opened again. */
  estimate?: { specId: string; edit?: boolean; /** R-CFG-45: the project chosen first; with `edit`, the folder opened again at once. */ project?: string; folder?: string };
}

let state: ImportUiState = {};
const listeners = new Set<() => void>();

export const importUi = {
  get: (): ImportUiState => state,
  set(next: ImportUiState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): KernelServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}
