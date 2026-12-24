// What the windows of the archives show: a tiny observable set by the commands
// and read by the overlay, and the services worded in the language of the
// interface (a pack label of the same key wins).
import type { ArchiveServices } from '../../../application/archive/context';
import type { ImportPlan } from '../../../application/archive/import';
import { ARCHIVE_TEXTS } from '../../../application/archive/texts';
import { libraryOf, type Library } from '../../../application/documents/library';
import { fillTemplate } from '../../../domain/util/text';
import type { App } from '../../shell/app-model';

export interface ArchiveDialogState {
  /** Archive Projects: the choice of the projects that leave. */
  choose?: boolean;
  /** Import Archive: what the file would bring, before anything is written. */
  preview?: ImportPlan;
}

let state: ArchiveDialogState = {};
const listeners = new Set<() => void>();

export const archiveDialogs = {
  get: (): ArchiveDialogState => state,
  set(next: ArchiveDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

export function servicesOf(app: App): ArchiveServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  const own = (key: string): string | undefined => ARCHIVE_TEXTS[app.locale][key] ?? ARCHIVE_TEXTS.en[key];
  const t = (key: string, params?: Record<string, unknown>): string => {
    const said = app.t(key, params);
    const text = said === key ? own(key) : undefined;
    return text === undefined ? said : fillTemplate(text, params ?? {});
  };
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t, has: (key) => app.t(key) !== key } };
}

export const libraryFor = (app: App): Library | undefined => (app.env.documents ? libraryOf(app.env.documents.files) : undefined);
