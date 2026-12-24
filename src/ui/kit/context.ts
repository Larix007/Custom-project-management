// What the kit needs from the application: translated texts, and the place
// where the grid on screen makes itself known to the commands. The kit knows
// nothing of the domain (entities, projects, commands' meaning).
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { createI18n } from '../../application/i18n/i18n';
import type { GridHub } from './grid/hub';
import { KIT_TEXTS } from './texts';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

export interface KitEnv {
  t: Translate;
  /** Which grid the commands of the application act upon; none outside an application (a test, a story). */
  grids?: GridHub;
  /** How this user reads dates and numbers (a preference); the stored writing when absent. */
  formats?: DisplayFormats;
}

export interface DisplayFormats {
  /** Thousands separator ("" for none) and decimal sign of the numbers shown. */
  group: string;
  decimal: string;
  /** A stored date (yyyy-mm-dd) as the user reads it. */
  date(iso: string): string;
  /** The user types dates month first. */
  monthFirst: boolean;
  /** 1 = Monday … 7 = Sunday: the first day of the week in the calendars (a preference); Monday when absent. */
  firstWeekday?: number;
}

const PLAIN_FORMATS: DisplayFormats = { group: ' ', decimal: '.', date: (iso) => iso, monthFirst: false };

const fallback = createI18n({ locale: 'en', extra: KIT_TEXTS });

/** Provided by the shell with the i18n of the workspace; English by default. */
export const KitContext = createContext<KitEnv>({ t: (key, params) => fallback.t(key, params) });

export function useT(): Translate {
  return useContext(KitContext).t;
}

export function useFormats(): DisplayFormats {
  return useContext(KitContext).formats ?? PLAIN_FORMATS;
}
