// What a pack says of its Gantt chart (`features.gantt`): the words its settings
// store, the colours, the symbols, the columns of the table on the left and
// where the marks of milestones come from. Nothing here names an entity or a
// field of a given pack; the workspace changes these options in the application
// (overrides of the feature), like every other configuration.
import type { BarState } from '../planning/gantt';
import type { Scale } from './axis';
import type { LevelFlags } from './rows';
import { hexToRgb, rgbText } from '../util/colors';

export const GANTT_FEATURE = 'gantt';

export type LevelKey = keyof LevelFlags;
export const LEVEL_KEYS: readonly LevelKey[] = ['root', 'line', 'item', 'stages', 'markers', 'subItems'];
/** R-PLN-52: a chart draws at least one of these. */
export const BASE_LEVELS: readonly LevelKey[] = ['root', 'line', 'item'];

export interface GanttColors {
  /** C-PLN-36: fill and text of a bar by state. */
  states: Record<BarState, { fill: string; text: string }>;
  /** C-PLN-37. */
  header: string;
  rootRow: string;
  lineRow: string;
  today: string;
  separator: string;
  baseline: string;
  missing: string;
  /** C-PLN-38: a stage whose colour does not read, and the items without a stage. */
  stageFallback: string;
  noStage: string;
  darkText: string;
  /** C-PLN-40: the marks of milestones by state. */
  markers: Record<'done' | 'late' | 'soon' | 'open' | 'other', string>;
  link: string;
  critical: string;
}

export type ColumnId = 'item' | 'root' | 'line' | 'stage' | 'status' | 'start' | 'end' | 'float';
export const COLUMN_IDS: readonly ColumnId[] = ['item', 'root', 'line', 'stage', 'status', 'start', 'end', 'float'];

export interface GanttOptions {
  /** C-PLN-32: the word each level is stored under, and what joins them. */
  levelWords: Record<LevelKey, string>;
  levelSeparator: string;
  defaultLevels: LevelKey[];
  /** C-PLN-30: the word of each scale the setting may hold; an unknown word reads `defaultScale`. */
  scaleWords: Partial<Record<Scale, string>>;
  defaultScale: Scale;
  /** C-PLN-29..33: the settings that keep the choices of the user; one left out is kept with the view only. */
  settings: { scope?: string; scale?: string; showClosed?: string; levels?: string; critical?: string };
  /** C-PLN-29: what the scope setting holds for "every project". */
  allWord: string;
  /** C-PLN-33. */
  criticalWords: { shown: string; hidden: string };
  colors: GanttColors;
  /** C-PLN-39. */
  symbols: { milestone: string; critical: string; marker: string };
  /** R-PLN-49: days before its date a milestone reads "soon"; `gates`: dated records placed on their project (a pack without milestone templates). */
  markers: {
    soonDays: number;
    gates?: { entity: string; fields: { project: string; name: string; date: string; status?: string }; statusList?: string; closedRoles?: string[] };
  };
  /** The field of an item that names its stage when no catalogue of types does. */
  itemStageField?: string;
  /** The stages of a pack whose work options name none (the phases of a project). */
  stages?: { entity: string; fields: { name: string; color?: string; sort?: string; lowerLevels?: string } };
  /** Colours given in turn to the stages that carry none; empty: the fallback colour (C-PLN-38). */
  stagePalette: string[];
  /** Fields of the root record that name a project ("number - name"). */
  rootName: string[];
  /** Fields of a line record whose referenced record the menu of a row offers to open (the part of a PN Level). */
  lineRefs: string[];
  /** C-PLN-43: the columns of the table, in order; those not listed are offered hidden. */
  columns: ColumnId[];
  /** R-PLN-44: `type`: by the order of the catalogue; `date`: by end date. */
  itemOrder: 'type' | 'date';
  /** Command ids offered at the end of the menu of a row. */
  menu: string[];
}

export const DEFAULT_COLORS: GanttColors = {
  states: {
    normal: { fill: '#5b9bd5', text: '#1f2d3d' }, completed: { fill: '#c0e6f5', text: '#153d64' }, cancelled: { fill: '#d9d9d9', text: '#595959' },
    overdue: { fill: '#ffcdce', text: '#9e0000' }, near: { fill: '#ffffcc', text: '#706d00' },
  },
  header: '#1f2d3d', rootRow: '#e2e8f0', lineRow: '#f1f5f9', today: '#9e0000', separator: '#dee2e6', baseline: '#404040', missing: '#ff8c00',
  stageFallback: '#b0b7bf', noStage: '#bfbfbf', darkText: '#373a40',
  markers: { done: '#1e5631', late: '#d92d20', soon: '#f2c500', open: '#3fae5a', other: '#eceff2' },
  link: '#6b7785', critical: '#d92d20',
};

/** The surface the chart is drawn on in the dark theme (the `--surface` of the kit), and the light its marks go towards. */
const DARK_SURFACE = '#18191d';
const LIGHT = '#ffffff';

/** `share` of `over` laid on `color`; a colour that does not read is kept. */
function mixed(color: string, over: string, share: number): string {
  const [a, b] = [hexToRgb(color), hexToRgb(over)];
  if (!a || !b) return color;
  const part = (from: number, to: number): number => Math.round(from + (to - from) * share);
  return rgbText({ r: part(a.r, b.r), g: part(a.g, b.g), b: part(a.b, b.b) });
}

/**
 * The colours of a pack on a dark screen: what is a surface (rows, lines, header) goes down to the dark background, what is drawn
 * straight on it (texts, links, the line of today, the mark of what is done) goes up to be read; the states, the stages and the marks keep the colours that
 * name them. The files exported and the printed page always take the colours of the pack.
 */
export function onDarkScreen(colors: GanttColors): GanttColors {
  return {
    ...colors,
    header: mixed(colors.header, DARK_SURFACE, 0.35), rootRow: mixed(colors.rootRow, DARK_SURFACE, 0.82), lineRow: mixed(colors.lineRow, DARK_SURFACE, 0.9),
    separator: mixed(colors.separator, DARK_SURFACE, 0.82), baseline: mixed(colors.baseline, LIGHT, 0.6), darkText: mixed(colors.darkText, LIGHT, 0.75),
    link: mixed(colors.link, LIGHT, 0.4), today: mixed(colors.today, LIGHT, 0.45), critical: mixed(colors.critical, LIGHT, 0.35),
    // The darkest of the marks would be lost on the row it stands on.
    markers: { ...colors.markers, done: mixed(colors.markers.done, LIGHT, 0.3) },
  };
}

export const DEFAULT_GANTT_OPTIONS: GanttOptions = {
  levelWords: { root: 'ROOT', line: 'LINE', item: 'ITEM', stages: 'STAGES', markers: 'MARKERS', subItems: 'SUBITEMS' },
  levelSeparator: '|',
  defaultLevels: ['root', 'line', 'item'],
  scaleWords: { day: 'DAYS', week: 'WEEKS', month: 'MONTHS', quarter: 'QUARTERS', year: 'YEARS' },
  defaultScale: 'week',
  settings: {},
  allWord: '*ALL*',
  criticalWords: { shown: 'SHOWN', hidden: 'HIDDEN' },
  colors: DEFAULT_COLORS,
  symbols: { milestone: '\u25C6', critical: '\u25B6', marker: '\u25B2' },
  markers: { soonDays: 28 },
  stagePalette: [],
  rootName: [],
  lineRefs: [],
  columns: ['item', 'line', 'stage', 'status', 'start', 'end'],
  itemOrder: 'type',
  menu: [],
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []);
const color = (value: unknown, fallback: string): string => (hexToRgb(value) ? `#${String(value).trim().replace(/^#/, '').toLowerCase()}` : fallback);

function readColors(raw: unknown): GanttColors {
  const given = isRecord(raw) ? raw : {};
  const states = isRecord(given.states) ? given.states : {};
  const markers = isRecord(given.markers) ? given.markers : {};
  const out: GanttColors = { ...DEFAULT_COLORS, states: { ...DEFAULT_COLORS.states }, markers: { ...DEFAULT_COLORS.markers } };
  for (const key of Object.keys(DEFAULT_COLORS.states) as BarState[]) {
    const pair = isRecord(states[key]) ? (states[key] as Record<string, unknown>) : {};
    out.states[key] = { fill: color(pair.fill, DEFAULT_COLORS.states[key].fill), text: color(pair.text, DEFAULT_COLORS.states[key].text) };
  }
  for (const key of Object.keys(DEFAULT_COLORS.markers) as (keyof GanttColors['markers'])[]) out.markers[key] = color(markers[key], DEFAULT_COLORS.markers[key]);
  for (const key of ['header', 'rootRow', 'lineRow', 'today', 'separator', 'baseline', 'missing', 'stageFallback', 'noStage', 'darkText', 'link', 'critical'] as const) {
    out[key] = color(given[key], DEFAULT_COLORS[key]);
  }
  return out;
}

/** The options of a pack as written in its configuration, completed with the defaults; what does not read is left to its default. */
export function readGanttOptions(raw: unknown): GanttOptions {
  const given = isRecord(raw) ? raw : {};
  const base = DEFAULT_GANTT_OPTIONS;
  const words = isRecord(given.levelWords) ? given.levelWords : {};
  const levelWords = { ...base.levelWords };
  for (const key of LEVEL_KEYS) if (typeof words[key] === 'string' && (words[key] as string).trim() !== '') levelWords[key] = (words[key] as string).trim().toUpperCase();
  const scaleWords: GanttOptions['scaleWords'] = {};
  const scales = isRecord(given.scaleWords) ? given.scaleWords : base.scaleWords;
  for (const key of ['day', 'week', 'month', 'quarter', 'year'] as Scale[]) {
    const word = (scales as Record<string, unknown>)[key];
    if (typeof word === 'string' && word.trim() !== '') scaleWords[key] = word.trim().toUpperCase();
  }
  const levels = texts(given.defaultLevels).filter((key): key is LevelKey => (LEVEL_KEYS as readonly string[]).includes(key));
  const settings = isRecord(given.settings) ? given.settings : {};
  const keyOf = (name: string): string | undefined => (typeof settings[name] === 'string' && settings[name] !== '' ? (settings[name] as string) : undefined);
  const critical = isRecord(given.criticalWords) ? given.criticalWords : {};
  const symbols = isRecord(given.symbols) ? given.symbols : {};
  const symbol = (name: keyof GanttOptions['symbols']): string => (typeof symbols[name] === 'string' && symbols[name] !== '' ? (symbols[name] as string) : base.symbols[name]);
  const markers = isRecord(given.markers) ? given.markers : {};
  const gates = isRecord(markers.gates) && typeof markers.gates.entity === 'string' && isRecord(markers.gates.fields) ? (markers.gates as GanttOptions['markers']['gates']) : undefined;
  const soon = typeof markers.soonDays === 'number' && Number.isInteger(markers.soonDays) && markers.soonDays >= 0 ? markers.soonDays : base.markers.soonDays;
  const columns = texts(given.columns).filter((id): id is ColumnId => (COLUMN_IDS as readonly string[]).includes(id));
  const defaultScale = (['day', 'week', 'month', 'quarter', 'year'] as Scale[]).find((scale) => scale === given.defaultScale) ?? base.defaultScale;
  return {
    levelWords,
    levelSeparator: typeof given.levelSeparator === 'string' && given.levelSeparator !== '' ? given.levelSeparator : base.levelSeparator,
    defaultLevels: levels.some((key) => BASE_LEVELS.includes(key)) ? levels : base.defaultLevels,
    scaleWords, defaultScale,
    settings: { scope: keyOf('scope'), scale: keyOf('scale'), showClosed: keyOf('showClosed'), levels: keyOf('levels'), critical: keyOf('critical') },
    allWord: typeof given.allWord === 'string' && given.allWord !== '' ? given.allWord : base.allWord,
    criticalWords: {
      shown: typeof critical.shown === 'string' && critical.shown !== '' ? critical.shown : base.criticalWords.shown,
      hidden: typeof critical.hidden === 'string' && critical.hidden !== '' ? critical.hidden : base.criticalWords.hidden,
    },
    colors: readColors(given.colors),
    symbols: { milestone: symbol('milestone'), critical: symbol('critical'), marker: symbol('marker') },
    markers: { soonDays: soon, ...(gates ? { gates } : {}) },
    ...(typeof given.itemStageField === 'string' && given.itemStageField !== '' ? { itemStageField: given.itemStageField } : {}),
    ...(isRecord(given.stages) && typeof given.stages.entity === 'string' && isRecord(given.stages.fields) && typeof given.stages.fields.name === 'string'
      ? { stages: given.stages as NonNullable<GanttOptions['stages']> } : {}),
    stagePalette: texts(given.stagePalette).filter((entry) => hexToRgb(entry) !== null),
    rootName: texts(given.rootName),
    lineRefs: texts(given.lineRefs),
    columns: columns.length > 0 ? columns : base.columns,
    itemOrder: given.itemOrder === 'date' ? 'date' : given.itemOrder === 'type' ? 'type' : base.itemOrder,
    menu: texts(given.menu),
  };
}
