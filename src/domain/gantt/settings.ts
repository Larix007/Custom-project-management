// What the user chose for a Gantt chart, pure (port of the words of
// Dom_GanttBar and of the reading of Gnt_Settings, R-PLN-52): the levels drawn,
// the scale, the scope, closed items, the critical path - as the settings of a
// pack store them - and the state a saved view carries (zoom, links, floats,
// folded rows) over them.
import { clampZoom, SCALE_ZOOM, scaleOfZoom, type Scale } from './axis';
import { BASE_LEVELS, LEVEL_KEYS, type GanttOptions, type LevelKey } from './options';
import type { LevelFlags } from './rows';

const flagsOf = (keys: readonly LevelKey[]): LevelFlags => ({
  root: keys.includes('root'), line: keys.includes('line'), item: keys.includes('item'),
  stages: keys.includes('stages'), markers: keys.includes('markers'), subItems: keys.includes('subItems'),
});
export const keysOf = (flags: LevelFlags): LevelKey[] => LEVEL_KEYS.filter((key) => flags[key]);

/** C-PLN-32: the levels as their setting stores them: the words of the levels drawn, in order, joined. */
export function levelsText(flags: LevelFlags, options: Pick<GanttOptions, 'levelWords' | 'levelSeparator'>): string {
  return keysOf(flags).map((key) => options.levelWords[key]).join(options.levelSeparator);
}

/** R-PLN-52: reads the levels of a setting (a text, or the values of a list); without a base level the default ones are drawn besides what reads. */
export function parseLevels(stored: unknown, options: Pick<GanttOptions, 'levelWords' | 'levelSeparator' | 'defaultLevels'>): LevelFlags {
  const parts = (Array.isArray(stored) ? stored.map(String) : String(stored ?? '').split(options.levelSeparator)).map((part) => part.replace(/\s+/g, '').toUpperCase());
  const keys = LEVEL_KEYS.filter((key) => parts.includes(options.levelWords[key].toUpperCase()));
  if (!keys.some((key) => BASE_LEVELS.includes(key))) for (const key of options.defaultLevels.filter((level) => BASE_LEVELS.includes(level))) keys.push(key);
  return flagsOf(keys);
}

/** C-PLN-30: the scale a word names (spaces and case ignored); an unknown word reads the default scale. */
export function scaleOfWord(word: unknown, options: Pick<GanttOptions, 'scaleWords' | 'defaultScale'>): Scale {
  const wanted = String(word ?? '').trim().toUpperCase();
  for (const [scale, text] of Object.entries(options.scaleWords)) if (text !== undefined && text.toUpperCase() === wanted && wanted !== '') return scale as Scale;
  return options.defaultScale;
}

/** The word a scale is stored under; a scale the pack has no word for is stored as the default one. */
export const scaleWord = (scale: Scale, options: Pick<GanttOptions, 'scaleWords' | 'defaultScale'>): string =>
  options.scaleWords[scale] ?? options.scaleWords[options.defaultScale] ?? '';

export interface GanttSettings {
  /** C-PLN-29: the scope setting holds something: the chart was set up once. */
  configured: boolean;
  /** Every project (the word of the pack), else one project. */
  all: boolean;
  /** What the scope setting names when it is not "all" (a project). */
  scopeText: string;
  scale: Scale;
  showClosed: boolean;
  levels: LevelFlags;
  critical: boolean;
}

export interface StoredSettings { scope?: unknown; scale?: unknown; showClosed?: unknown; levels?: unknown; critical?: unknown }

/** R-PLN-52: an absent scope = never set up; an unknown scale = the default; an unknown critical word = shown; levels as `parseLevels`. */
export function readSettings(stored: StoredSettings, options: GanttOptions): GanttSettings {
  const scope = String(stored.scope ?? '').trim();
  const critical = String(stored.critical ?? '').trim().toUpperCase();
  return {
    configured: scope !== '',
    all: scope.toUpperCase() === options.allWord.toUpperCase(),
    scopeText: scope.toUpperCase() === options.allWord.toUpperCase() ? '' : scope,
    scale: scaleOfWord(stored.scale, options),
    showClosed: stored.showClosed === true || /^(true|yes|1)$/i.test(String(stored.showClosed ?? '')),
    levels: stored.levels === undefined || stored.levels === null || stored.levels === '' ? flagsOf(options.defaultLevels) : parseLevels(stored.levels, options),
    critical: critical !== options.criticalWords.hidden.toUpperCase(),
  };
}

/** What a saved view carries of a chart: each choice left out follows the settings. */
export interface GanttState {
  /** Pixels per day. */
  zoom?: number;
  levels?: LevelKey[];
  showClosed?: boolean;
  critical?: boolean;
  all?: boolean;
  /** Dependency links drawn. */
  links: boolean;
  /** Days of float written beside the bars. */
  floats: boolean;
  /** Ids of the folded rows. */
  collapsed: string[];
  /** Width of the table, in pixels. */
  split?: number;
  /** The accessible table instead of the drawing. */
  table: boolean;
}

export const DEFAULT_STATE: GanttState = { links: true, floats: false, collapsed: [], table: false };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads the state a view saved; what does not read is left out (the settings rule). */
export function readGanttState(raw: unknown): GanttState {
  if (!isRecord(raw)) return { ...DEFAULT_STATE };
  const state: GanttState = { ...DEFAULT_STATE };
  if (typeof raw.zoom === 'number' && Number.isFinite(raw.zoom) && raw.zoom > 0) state.zoom = clampZoom(raw.zoom);
  if (Array.isArray(raw.levels)) {
    const keys = LEVEL_KEYS.filter((key) => (raw.levels as unknown[]).includes(key));
    if (keys.some((key) => BASE_LEVELS.includes(key))) state.levels = keys;
  }
  if (typeof raw.showClosed === 'boolean') state.showClosed = raw.showClosed;
  if (typeof raw.critical === 'boolean') state.critical = raw.critical;
  if (typeof raw.all === 'boolean') state.all = raw.all;
  if (typeof raw.links === 'boolean') state.links = raw.links;
  if (typeof raw.floats === 'boolean') state.floats = raw.floats;
  if (Array.isArray(raw.collapsed)) state.collapsed = raw.collapsed.filter((id): id is string => typeof id === 'string').slice(0, 5000);
  if (typeof raw.split === 'number' && Number.isFinite(raw.split)) state.split = Math.max(160, Math.min(1200, Math.round(raw.split)));
  if (raw.table === true) state.table = true;
  return state;
}

/** What is saved of a state: nothing for what follows the defaults. */
export function writeGanttState(state: GanttState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (state.zoom !== undefined) out.zoom = Math.round(state.zoom * 1000) / 1000;
  if (state.levels) out.levels = state.levels;
  if (state.showClosed !== undefined) out.showClosed = state.showClosed;
  if (state.critical !== undefined) out.critical = state.critical;
  if (state.all !== undefined) out.all = state.all;
  if (!state.links) out.links = false;
  if (state.floats) out.floats = true;
  if (state.collapsed.length > 0) out.collapsed = state.collapsed;
  if (state.split !== undefined) out.split = state.split;
  if (state.table) out.table = true;
  return out;
}

export interface Effective {
  zoom: number;
  scale: Scale;
  levels: LevelFlags;
  showClosed: boolean;
  critical: boolean;
  all: boolean;
  links: boolean;
  floats: boolean;
}

/** What the chart draws: the choice of the view, else the setting of the user, else the default of the pack. */
export function effective(state: GanttState, settings: GanttSettings): Effective {
  const zoom = state.zoom ?? SCALE_ZOOM[settings.scale];
  return {
    zoom, scale: scaleOfZoom(zoom), levels: state.levels ? flagsOf(state.levels) : settings.levels,
    showClosed: state.showClosed ?? settings.showClosed, critical: state.critical ?? settings.critical, all: state.all ?? settings.all,
    links: state.links, floats: state.floats,
  };
}
