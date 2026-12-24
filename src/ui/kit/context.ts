// What the kit needs from the application: translated texts only. The kit
// knows nothing of the domain (entities, projects, commands' meaning).
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { createI18n } from '../../core/i18n';
import { KIT_TEXTS } from './texts';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

export interface KitEnv {
  t: Translate;
}

const fallback = createI18n({ locale: 'en', extra: KIT_TEXTS });

/** Provided by the shell with the i18n of the workspace; English by default. */
export const KitContext = createContext<KitEnv>({ t: (key, params) => fallback.t(key, params) });

export function useT(): Translate {
  return useContext(KitContext).t;
}
