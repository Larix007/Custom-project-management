// What the kit needs from the application: translated texts, and the place
// where the grid on screen makes itself known to the commands. The kit knows
// nothing of the domain (entities, projects, commands' meaning).
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { createI18n } from '../../application/i18n/i18n';
import type { SheetTable } from '../../application/ports/tables';
import type { GridHub } from './grid/hub';
import { KIT_TEXTS } from './texts';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

export interface KitEnv {
  t: Translate;
  /** Which grid the commands of the application act upon; none outside an application (a test, a story). */
  grids?: GridHub;
  /** How this user reads dates and numbers (a preference); the stored writing when absent. */
  formats?: DisplayFormats;
  /** Saves a displayed table as a file: what a grid does when its screen brings no export of its own. */
  exportTable?(table: SheetTable, format: 'csv' | 'xlsx'): void;
  /** Where a grid that keeps its own arrangement remembers it, for the user in use. */
  gridStates?: GridStateMemory;
}

/** The arrangements the grids keep by themselves (`stateKey`), per user; the values are opaque to whoever stores them. */
export interface GridStateMemory {
  read(key: string): unknown;
  /** `previous` is what the arrangement replaced (`spelled`: the same, every column written out): an arrangement is a gesture that can be undone. */
  write(key: string, next: unknown, previous: unknown, spelled?: unknown): void;
  /** A grid on screen says how to put an arrangement back (undo, redo); the function returned is called when it leaves. */
  attach?(key: string, show: (state: unknown) => void): () => void;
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
