// The preferences every workspace offers its users, whatever the pack
// (architecture § 8 bis D): declared as settings of scope `user`, each with a
// delivered default the pack or the workspace may change, and "restore the
// default". Plain data: the screens are generated from these definitions.
import type { SettingDef } from './schema';

/** Keys of the user preferences. */
export const PREFS = {
  theme: 'ui.theme',
  density: 'ui.density',
  language: 'ui.language',
  dateFormat: 'format.date',
  numberFormat: 'format.number',
  weekStart: 'format.weekStart',
  home: 'nav.home',
  /** Shown tabs of a project and their order: `{ order: string[]; hidden: string[] }`. */
  projectTabs: 'nav.projectTabs',
  /** Favourite and pinned records: `{ entity, id, pinned? }[]`. */
  favourites: 'nav.favourites',
  /** Changed shortcuts: command id → shortcut, `null` for none. */
  shortcuts: 'keys.shortcuts',
  noteSeconds: 'notes.seconds',
  notePosition: 'notes.position',
  noteSuccess: 'notes.success',
  dashboardHome: 'dashboard.home',
  dashboardProject: 'dashboard.project',
  /** The saved view each screen opens with: screen key → view id. */
  viewDefaults: 'views.defaults',
  /** Form layouts of the user, by entity, when the workspace allows them. */
  formLayouts: 'forms.layouts',
} as const;

/** Keys of the workspace settings that frame the personalisation. */
export const WORKSPACE_PREFS = {
  /** Whether a user may arrange the forms for himself. */
  userFormLayouts: 'forms.userLayouts',
} as const;

export type ThemeChoice = 'light' | 'dark' | 'system';
export type DensityChoice = 'compact' | 'normal' | 'comfortable';
export type LanguageChoice = 'auto' | 'fr' | 'en';
export type DateFormat = 'iso' | 'dmy' | 'mdy' | 'dots';
export type NumberFormat = 'space-point' | 'space-comma' | 'comma-point' | 'point-comma' | 'plain';
export type WeekStart = 'monday' | 'sunday' | 'saturday';
export type HomeChoice = 'projects' | 'dashboard' | 'templates' | 'last';
export type NotePosition = 'bottom' | 'bottom-start' | 'bottom-end' | 'top';

export const DEFAULT_NOTE_SECONDS = 5;

/** One choice of a setting that is picked among a few values (SettingDef.options.choices). */
export interface SettingChoice {
  value: string;
  label: string;
}

/** Keys of the workspace settings of the upkeep: the activity log and the automatic backups (R-APP-40, C-APP-20). */
export const UPKEEP_PREFS = {
  /** Lines the activity log of a device keeps. */
  logLines: 'shell.logLines',
  /** Automatic backups (restore points taken at the opening, one a day) kept; 0 for none. */
  backups: 'shell.backupCopies',
} as const;

export const DEFAULT_LOG_LINES = 500;
export const DEFAULT_BACKUPS = 3;

type Text = readonly [en: string, fr: string];
type Choices = readonly (readonly [value: string, en: string, fr: string])[];

interface Declared {
  key: string;
  scope: 'user' | 'workspace';
  kind: SettingDef['kind'];
  group: Text;
  label: Text;
  help?: Text;
  default?: unknown;
  choices?: Choices;
  min?: number;
  max?: number;
}

const DISPLAY: Text = ['Display', 'Affichage'];
const FORMATS: Text = ['Formats', 'Formats'];
const NAVIGATION: Text = ['Navigation', 'Navigation'];
const NOTES: Text = ['Notifications', 'Notifications'];
const KEYS: Text = ['Keyboard', 'Clavier'];
const PERSONAL: Text = ['Personalisation', 'Personnalisation'];
const UPKEEP: Text = ['Upkeep', 'Entretien'];

const DECLARED: readonly Declared[] = [
  {
    key: PREFS.theme, scope: 'user', kind: 'text', group: DISPLAY, label: ['Theme', 'Thème'], default: 'light',
    choices: [['light', 'Light', 'Clair'], ['dark', 'Dark', 'Sombre'], ['system', 'As the system', 'Comme le système']],
  },
  {
    key: PREFS.density, scope: 'user', kind: 'text', group: DISPLAY, label: ['Density', 'Densité'], default: 'normal',
    help: ['Height of the rows of the tables and of the controls.', 'Hauteur des lignes des tableaux et des contrôles.'],
    choices: [['compact', 'Compact', 'Compacte'], ['normal', 'Normal', 'Normale'], ['comfortable', 'Comfortable', 'Confortable']],
  },
  {
    key: PREFS.language, scope: 'user', kind: 'text', group: DISPLAY, label: ['Language of the interface', 'Langue de l’interface'], default: 'auto',
    help: [
      'The names the configuration gives (entities, fields, lists) stay in its own language.',
      'Les noms donnés par la configuration (entités, champs, listes) restent dans sa langue.',
    ],
    choices: [['auto', 'As the configuration', 'Celle de la configuration'], ['fr', 'Français', 'Français'], ['en', 'English', 'English']],
  },
  {
    key: PREFS.dateFormat, scope: 'user', kind: 'text', group: FORMATS, label: ['Dates', 'Dates'], default: 'iso',
    choices: [['iso', '2027-01-31', '2027-01-31'], ['dmy', '31/01/2027', '31/01/2027'], ['mdy', '01/31/2027', '01/31/2027'], ['dots', '31.01.2027', '31.01.2027']],
  },
  {
    key: PREFS.numberFormat, scope: 'user', kind: 'text', group: FORMATS, label: ['Numbers', 'Nombres'], default: 'space-point',
    choices: [
      ['space-point', '1 234.50', '1 234.50'], ['space-comma', '1 234,50', '1 234,50'], ['comma-point', '1,234.50', '1,234.50'],
      ['point-comma', '1.234,50', '1.234,50'], ['plain', '1234.50', '1234.50'],
    ],
  },
  {
    key: PREFS.weekStart, scope: 'user', kind: 'text', group: FORMATS, label: ['First day of the week', 'Premier jour de la semaine'], default: 'monday',
    choices: [['monday', 'Monday', 'Lundi'], ['sunday', 'Sunday', 'Dimanche'], ['saturday', 'Saturday', 'Samedi']],
  },
  {
    key: PREFS.home, scope: 'user', kind: 'text', group: NAVIGATION, label: ['Home page', 'Page d’accueil'], default: 'projects',
    help: ['The page the application opens on.', 'La page sur laquelle l’application s’ouvre.'],
    choices: [
      ['projects', 'Projects', 'Projets'], ['dashboard', 'Dashboard', 'Tableau de bord'], ['templates', 'Templates', 'Modèles'],
      ['last', 'Where I was', 'Là où j’étais'],
    ],
  },
  { key: PREFS.projectTabs, scope: 'user', kind: 'json', group: NAVIGATION, label: ['Tabs of a project', 'Onglets d’un projet'] },
  { key: PREFS.favourites, scope: 'user', kind: 'json', group: NAVIGATION, label: ['Favourites', 'Favoris'] },
  { key: PREFS.shortcuts, scope: 'user', kind: 'json', group: KEYS, label: ['Keyboard shortcuts', 'Raccourcis clavier'] },
  {
    key: PREFS.noteSeconds, scope: 'user', kind: 'integer', group: NOTES, label: ['Time a note stays (seconds)', 'Durée d’affichage d’une note (secondes)'],
    help: ['A note that offers an action stays a little longer.', 'Une note qui propose une action reste un peu plus longtemps.'],
    default: DEFAULT_NOTE_SECONDS, min: 2, max: 60,
  },
  {
    key: PREFS.notePosition, scope: 'user', kind: 'text', group: NOTES, label: ['Where the notes show', 'Emplacement des notes'], default: 'bottom',
    choices: [
      ['bottom', 'Bottom, centred', 'En bas, au centre'], ['bottom-start', 'Bottom left', 'En bas à gauche'],
      ['bottom-end', 'Bottom right', 'En bas à droite'], ['top', 'Top, centred', 'En haut, au centre'],
    ],
  },
  {
    key: PREFS.noteSuccess, scope: 'user', kind: 'bool', group: NOTES, label: ['Confirm what succeeded', 'Confirmer ce qui a réussi'], default: true,
    help: [
      'Off: only warnings and errors are shown; a gesture that succeeds stays silent.',
      'Désactivé : seuls les avertissements et les erreurs sont affichés ; un geste réussi reste silencieux.',
    ],
  },
  { key: PREFS.dashboardHome, scope: 'user', kind: 'json', group: PERSONAL, label: ['Home dashboard', 'Tableau de bord d’accueil'] },
  { key: PREFS.dashboardProject, scope: 'user', kind: 'json', group: PERSONAL, label: ['Project dashboard', 'Tableau de bord d’un projet'] },
  { key: PREFS.viewDefaults, scope: 'user', kind: 'json', group: PERSONAL, label: ['Default views', 'Vues par défaut'] },
  { key: PREFS.formLayouts, scope: 'user', kind: 'json', group: PERSONAL, label: ['Form layouts', 'Dispositions des formulaires'] },
  {
    key: WORKSPACE_PREFS.userFormLayouts, scope: 'workspace', kind: 'bool', group: PERSONAL, default: true,
    label: ['Each user may arrange the forms', 'Chaque utilisateur peut disposer les formulaires'],
    help: [
      'Off: every user sees the forms as the workspace arranges them.',
      'Désactivé : chaque utilisateur voit les formulaires tels que l’espace les dispose.',
    ],
  },
  {
    key: UPKEEP_PREFS.logLines, scope: 'workspace', kind: 'integer', group: UPKEEP, default: DEFAULT_LOG_LINES, min: 50, max: 5000,
    label: ['Lines kept in the activity log', 'Lignes gardées au journal d’activité'],
    help: ['The activity log of a device keeps that many lines; the oldest go.', 'Le journal d’activité d’un appareil garde ce nombre de lignes ; les plus anciennes partent.'],
  },
  {
    key: UPKEEP_PREFS.backups, scope: 'workspace', kind: 'integer', group: UPKEEP, default: DEFAULT_BACKUPS, min: 0, max: 30,
    label: ['Automatic backups kept', 'Sauvegardes automatiques gardées'],
    help: [
      'A restore point is taken once a day when the workspace opens; that many are kept (0: no automatic backup).',
      'Un point de restauration est pris une fois par jour à l’ouverture de l’espace ; ce nombre est gardé (0 : aucune sauvegarde automatique).',
    ],
  },
];

/** The preference settings every workspace has, worded in a language. */
export function preferenceSettings(locale: 'fr' | 'en'): SettingDef[] {
  const at = locale === 'fr' ? 1 : 0;
  return DECLARED.map((item): SettingDef => ({
    key: item.key, label: item.label[at]!, kind: item.kind, scope: item.scope, group: item.group[at]!,
    ...(item.help ? { help: item.help[at]! } : {}),
    ...(item.default !== undefined ? { default: item.default } : {}),
    ...(item.min !== undefined ? { min: item.min } : {}),
    ...(item.max !== undefined ? { max: item.max } : {}),
    ...(item.choices ? { options: { choices: item.choices.map((choice): SettingChoice => ({ value: choice[0], label: choice[at + 1]! })) } } : {}),
  }));
}

/** The choices of a setting picked among a few values; undefined for a free one. */
export function settingChoices(def: Pick<SettingDef, 'options'> | undefined): SettingChoice[] | undefined {
  const raw = def?.options?.choices;
  if (!Array.isArray(raw)) return undefined;
  const choices = raw.filter((item): item is SettingChoice =>
    typeof item === 'object' && item !== null && typeof (item as SettingChoice).value === 'string' && typeof (item as SettingChoice).label === 'string');
  return choices.length > 0 ? choices : undefined;
}

/** A setting that holds SEVERAL of its choices, or names several records (`options.entity`), in one text keeps them joined by this (`options.separator`: "ROOT|ITEM"). */
export function settingSeparator(def: Pick<SettingDef, 'options'> | undefined): string | undefined {
  const separator = def?.options?.separator;
  return typeof separator === 'string' && separator !== '' && (settingChoices(def) || typeof def?.options?.entity === 'string') ? separator : undefined;
}

/** The choices a stored value of such a setting names, in the order it holds them. */
export function settingParts(def: Pick<SettingDef, 'options'> | undefined, value: unknown): string[] {
  const separator = settingSeparator(def);
  const parts = Array.isArray(value) ? value.map(String) : typeof value === 'string' && separator ? value.split(separator) : value === null || value === undefined || value === '' ? [] : [String(value)];
  return parts.map((part) => part.trim()).filter((part) => part !== '');
}

/**
 * PREFERENCES-RAW-CODES-NOT-VALIDATED: true when the value is one of the choices of the setting, or, for a setting
 * that takes several, when each of its parts is one. A setting without choices accepts everything its kind does.
 */
export function fitsChoices(def: Pick<SettingDef, 'options'> | undefined, value: unknown): boolean {
  const choices = settingChoices(def);
  if (!choices) return true;
  if (settingSeparator(def) === undefined) return choices.some((choice) => choice.value === value);
  return settingParts(def, value).every((part) => choices.some((choice) => choice.value === part));
}
