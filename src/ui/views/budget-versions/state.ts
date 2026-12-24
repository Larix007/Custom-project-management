// What the windows of the versions of the baseline show: a tiny observable,
// set by the commands and read by the overlay. The services speak the
// language of the interface; a text of the versions the application does not
// know is read in their own dictionary (a pack label of the same key wins).
import type { BudgetServices } from '../../../application/budget/context';
import { VERSION_TEXTS } from '../../../application/budget-versions/texts';
import { fillTemplate } from '../../../domain/util/text';
import type { App } from '../../shell/app-model';

export interface VersionDialogState {
  /** The versions of a project and their gestures. */
  manager?: { projectId: string };
  /** A version consulted (a draft: typed). */
  view?: { projectId: string; versionId: string };
  compare?: { projectId: string };
}

let state: VersionDialogState = {};
const listeners = new Set<() => void>();

export const versionDialogs = {
  get: (): VersionDialogState => state,
  set(next: VersionDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

export function servicesOf(app: App): BudgetServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  const own = (key: string): string | undefined => VERSION_TEXTS[app.locale][key] ?? VERSION_TEXTS.en[key];
  const t = (key: string, params?: Record<string, unknown>): string => {
    const said = app.t(key, params);
    const text = said === key ? own(key) : undefined;
    return text === undefined ? said : fillTemplate(text, params ?? {});
  };
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t, has: (key) => app.t(key) !== key || own(key) !== undefined } };
}
