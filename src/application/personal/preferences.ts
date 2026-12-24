// The preferences of the user in use, read typed and written as settings of
// scope `user` (architecture § 8 bis D): each one has a delivered default the
// pack or the workspace may change, and goes back to it with "reset". A
// change is a gesture of the history like any other.
import {
  DEFAULT_NOTE_SECONDS, PREFS, WORKSPACE_PREFS, settingChoices,
  type DateFormat, type DensityChoice, type HomeChoice, type LanguageChoice, type NotePosition, type NumberFormat, type ThemeChoice, type WeekStart,
} from '../../domain/model/preferences';
import type { FormLayout } from '../../domain/model/pack';
import type { Result } from '../../domain/model/records';
import type { EntityDef } from '../../domain/model/schema';
import { cleanLayout, isEmptyLayout, mergeLayouts, workspaceLayout } from '../../domain/config/form-layout';
import { numberSigns, type NumberSigns } from '../../domain/personal/formats';
import {
  readFavourites, readTabChoice, toggleFavourite, togglePinned, type Favourite, type TabChoice,
} from '../../domain/personal/navigation';
import type { SettingsService } from '../ports/services';

export interface NoteBehaviour {
  /** How long a note stays, in milliseconds. */
  duration: number;
  position: NotePosition;
  /** False: only warnings and errors are shown. */
  success: boolean;
}

export interface Preferences {
  theme(): ThemeChoice;
  density(): DensityChoice;
  language(): LanguageChoice;
  dateFormat(): DateFormat;
  numberFormat(): NumberFormat;
  numberSigns(): NumberSigns;
  weekStart(): WeekStart;
  home(): HomeChoice;
  notes(): NoteBehaviour;
  tabs(): TabChoice;
  setTabs(choice: TabChoice): Result<void>;
  favourites(): Favourite[];
  toggleFavourite(entity: string, id: string): Result<void>;
  togglePinned(entity: string, id: string): Result<void>;
  /** The shortcuts the user changed: command id → shortcut, null for none. */
  shortcuts(): Record<string, string | null>;
  setShortcuts(map: Record<string, string | null>): Result<void>;
  /** Whether the workspace lets each user arrange the forms. */
  userLayoutsAllowed(): boolean;
  /** The layout the user gave the form of an entity, if any (and if the workspace allows it). */
  userLayout(def: EntityDef): FormLayout | undefined;
  setUserLayout(def: EntityDef, layout: FormLayout | undefined): Result<void>;
  /** The layout a form of the entity is drawn with: the one of the workspace, the user's over it. */
  formLayout(def: EntityDef): FormLayout;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createPreferences(settings: SettingsService): Preferences {
  /** A stored choice that is no longer offered reads as the default. */
  const choice = <T extends string>(key: string, fallback: T): T => {
    const value = settings.get<unknown>(key);
    const def = settings.def(key);
    const choices = settingChoices(def);
    if (typeof value === 'string' && (!choices || choices.some((item) => item.value === value))) return value as T;
    return typeof def?.default === 'string' ? (def.default as T) : fallback;
  };
  const layouts = (): Record<string, FormLayout> => {
    const raw = settings.get<unknown>(PREFS.formLayouts);
    return isRecord(raw) ? { ...(raw as Record<string, FormLayout>) } : {};
  };
  const storeJson = (key: string, value: unknown, empty: boolean): Result<void> => (empty ? settings.reset(key) : settings.set(key, value));

  const prefs: Preferences = {
    theme: () => choice<ThemeChoice>(PREFS.theme, 'light'),
    density: () => choice<DensityChoice>(PREFS.density, 'normal'),
    language: () => choice<LanguageChoice>(PREFS.language, 'auto'),
    dateFormat: () => choice<DateFormat>(PREFS.dateFormat, 'iso'),
    numberFormat: () => choice<NumberFormat>(PREFS.numberFormat, 'space-point'),
    numberSigns: () => numberSigns(prefs.numberFormat()),
    weekStart: () => choice<WeekStart>(PREFS.weekStart, 'monday'),
    home: () => choice<HomeChoice>(PREFS.home, 'projects'),
    notes: () => ({
      duration: Math.min(60, Math.max(2, settings.getNumber(PREFS.noteSeconds, DEFAULT_NOTE_SECONDS))) * 1000,
      position: choice<NotePosition>(PREFS.notePosition, 'bottom'),
      success: settings.getBool(PREFS.noteSuccess, true),
    }),

    tabs: () => readTabChoice(settings.get<unknown>(PREFS.projectTabs)),
    setTabs: (next) => storeJson(PREFS.projectTabs, next, next.order.length === 0 && next.hidden.length === 0),

    favourites: () => readFavourites(settings.get<unknown>(PREFS.favourites)),
    toggleFavourite(entity, id) {
      const next = toggleFavourite(prefs.favourites(), entity, id);
      return storeJson(PREFS.favourites, next, next.length === 0);
    },
    togglePinned(entity, id) {
      const next = togglePinned(prefs.favourites(), entity, id);
      return storeJson(PREFS.favourites, next, next.length === 0);
    },

    shortcuts() {
      const raw = settings.get<unknown>(PREFS.shortcuts);
      const map: Record<string, string | null> = {};
      if (isRecord(raw)) {
        for (const [id, shortcut] of Object.entries(raw)) {
          if (typeof shortcut === 'string' || shortcut === null) map[id] = shortcut;
        }
      }
      return map;
    },
    setShortcuts: (map) => storeJson(PREFS.shortcuts, map, Object.keys(map).length === 0),

    userLayoutsAllowed: () => settings.getBool(WORKSPACE_PREFS.userFormLayouts, true),
    userLayout(def) {
      if (!prefs.userLayoutsAllowed()) return undefined;
      const layout = cleanLayout(def, layouts()[def.key]);
      return isEmptyLayout(layout) ? undefined : layout;
    },
    setUserLayout(def, layout) {
      const map = layouts();
      const clean = cleanLayout(def, layout);
      if (isEmptyLayout(clean)) delete map[def.key];
      else map[def.key] = clean;
      return storeJson(PREFS.formLayouts, map, Object.keys(map).length === 0);
    },
    formLayout: (def) => mergeLayouts(cleanLayout(def, workspaceLayout(def)), prefs.userLayout(def)),
  };
  return prefs;
}
