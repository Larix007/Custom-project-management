// What the documents show beside the grids: the services in the language of
// the interface, the library of the files of this device, and the windows
// opened by the commands (a link typed, the limits of the library).
import { useEffect, useState } from 'preact/hooks';
import type { DocumentServices } from '../../../application/documents/context';
import { libraryOf, type Library } from '../../../application/documents/library';
import { DOCUMENT_TEXTS } from '../../../application/documents/texts';
import { fillTemplate } from '../../../domain/util/text';
import type { App } from '../../shell/app-model';

export interface DocumentDialogState {
  /** The address of a page typed for a record without file. */
  link?: { entity: string; id: string };
  library?: boolean;
}

let state: DocumentDialogState = {};
const listeners = new Set<() => void>();

export const documentDialogs = {
  get: (): DocumentDialogState => state,
  set(next: DocumentDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the documents, worded in the language of the interface (a pack label of the same key wins). */
export function servicesOf(app: App): DocumentServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  const own = (key: string): string | undefined => DOCUMENT_TEXTS[app.locale][key] ?? DOCUMENT_TEXTS.en[key];
  const t = (key: string, params?: Record<string, unknown>): string => {
    const said = app.t(key, params);
    const text = said === key ? own(key) : undefined;
    return text === undefined ? said : fillTemplate(text, params ?? {});
  };
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t, has: (key) => app.t(key) !== key } };
}

/** The library of this device; undefined where the application keeps no file (a test without gateway). */
export const libraryFor = (app: App): Library | undefined => (app.env.documents ? libraryOf(app.env.documents.files) : undefined);

const NO_LIBRARY: Pick<Library, 'state' | 'has'> = { state: () => 'unavailable', has: () => false };
export const libraryOrNone = (app: App): Pick<Library, 'state' | 'has'> => libraryFor(app) ?? NO_LIBRARY;

/** Redraws when the library is read or receives a file. */
export function useLibrary(app: App): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const library = libraryFor(app);
    if (!library) return undefined;
    void library.ready().then(() => setVersion((value) => value + 1));
    return library.subscribe(() => setVersion((value) => value + 1));
  }, [app]);
  return version;
}
