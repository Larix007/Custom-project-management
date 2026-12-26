// What the templates feature shows above the page: the templates of the
// projects (follow, preview, apply), a project saved as a template, a project
// created from one. Set by the commands, read by the overlay.
import type { TemplateServices } from '../../../application/templates/phase-templates';
import type { App } from '../../shell/app-model';

export interface TemplateUiState {
  guide?: true;
  /** Save this project as a template. */
  save?: { projectId?: string };
  /** Create a project from a template (this one preselected). */
  create?: { templateId?: string };
  /** Add steps kept on their own to a project. */
  steps?: { projectId?: string; stepIds?: string[] };
}

let state: TemplateUiState = {};
const listeners = new Set<() => void>();

export const templateUi = {
  get: (): TemplateUiState => state,
  set(next: TemplateUiState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): TemplateServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}
