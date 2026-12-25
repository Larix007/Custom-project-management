// A pivot view of the budget (Tracker Budget Matrix: Bmx_View.LoadState,
// Dom_BudgetFilters, R-BUD-71, R-BUD-72): what the pack declares for the view
// (the layouts of scenarios it offers, the dimension filtered, the blocks of
// totals) and what a user chose in it (period, depth, filters, groups folded).
// The state is plain data kept with the saved views (architecture § 8 bis D);
// whatever was stored is read for the workspace of today: an unknown layout,
// a level that no longer exists or a period upside down never break the view.
import { addMonthsToKey, isMonthKey, type MonthKey } from '../util/dates';
import { clean } from '../util/text';

/** C-BUD-02: a layout of the view: the scenarios shown, in the order of their rows. One = plain rows, several = one row per scenario. */
export interface PivotLayout {
  key: string;
  label?: string;
  scenarios: string[];
}

/** C-BUD-41: the classes of status the view filters the work items by. */
export type StatusClass = 'all' | 'active' | 'done' | 'cancelled';
export const STATUS_CLASSES: readonly StatusClass[] = ['all', 'active', 'done', 'cancelled'];

/** What a pack declares in the options of a view of kind `pivot`. Everything has a default: `{}` is a working view. */
export interface PivotOptions {
  /** The layouts offered; by default one per scenario of the list, then all of them together. */
  layouts?: PivotLayout[];
  defaultLayout?: string;
  /** The dimensions of the ledger offered as filters of values (C-BUD-03); by default every dimension of kind `value`. */
  filters?: string[];
  /** R-BUD-70: the dimensions the block of totals adds up by, outermost first; none = no block. */
  groupTotals?: string[];
  /** C-BUD-12, C-BUD-13: filters by type and by status of the work items. */
  itemFilter?: boolean;
  /** C-BUD-04: the period starts in January of the current year and ends in December this many years later. */
  yearsAhead?: number;
  /** C-BUD-05: months detailed one by one when the user chose none (the budget options otherwise). */
  detailedMonths?: number;
  /** A ceiling of the detailed months (the Tracker window took 60); none by default (§ 8 bis A). */
  detailedMax?: number;
  /** C-BUD-34: the highest version number accepted; none by default. */
  versionMax?: number;
  /** R-BUD-71: settings of the pack that give the state its first values (a migrated workspace opens as it was left). */
  defaultsFrom?: Partial<Record<'layout' | 'from' | 'to' | 'detailed' | 'depth' | 'pastByYear' | 'total' | 'groups' | 'status' | 'types', string>>;
  /** By dimension key, the setting that gives the first value of its filter (one value; empty or `ALL` = all). */
  filterDefaultsFrom?: Record<string, string>;
  /** How the setting of the level names each level of the tree, outermost first (PN_LEVEL, BUDGET_TYPE, ...); the keys of the levels by default. */
  levelCodes?: string[];
  /** R-BUD-75: the fields of the project that name it in the line of filters ("NUMBER - Name"); the label of its line by default. */
  projectName?: string[];
  /** Lines of the context menu the pack adds: command ids, '-' for a separator (F-BUD-47). */
  menu?: string[];
}

export interface PivotState {
  layout: string;
  /** By dimension key, the values kept; no key or an empty list = all. */
  filter: Record<string, string[]>;
  /** Null = the default bound (R-BUD-71). */
  from: MonthKey | null;
  to: MonthKey | null;
  /** 0 = the default of the view. */
  detailed: number;
  /** How many levels the rows go down; 0 = every level. */
  depth: number;
  pastByYear: boolean;
  total: boolean;
  groups: boolean;
  /** The types of work items kept; empty = all. */
  types: string[];
  status: StatusClass;
  /** The keys of the nodes folded. */
  collapsed: string[];
  /** Per-project memory: the version of the snapshot scenario shown ('' = the active one). */
  versions: Record<string, string>;
}

export const DEFAULT_PIVOT_STATE: PivotState = {
  layout: '', filter: {}, from: null, to: null, detailed: 0, depth: 0, pastByYear: false, total: false, groups: false,
  types: [], status: 'all', collapsed: [], versions: {},
};

/** "FORECAST + ACTUAL" is read without its spaces, with an underscore, in any case (Dom_BudgetGrid.ResolveView). */
const layoutKey = (text: unknown): string => clean(text).toUpperCase().replace(/_/g, '+').replace(/\s+/g, '');

/**
 * C-BUD-02: the layouts of a view: the pack's, else one per scenario then all together. `labels`: how each
 * scenario is named in its list ("Prévision" for FORECAST): the layout made for it shows that name, never its code.
 */
export function layoutsOf(options: PivotOptions, scenarios: readonly string[], allLabel = 'ALL', labels: Readonly<Record<string, string>> = {}): PivotLayout[] {
  if (options.layouts && options.layouts.length > 0) return options.layouts;
  const single = scenarios.map((scenario) => ({ key: scenario, ...(labels[scenario] ? { label: labels[scenario] } : {}), scenarios: [scenario] }));
  return scenarios.length > 1 ? [...single, { key: 'ALL', label: allLabel, scenarios: [...scenarios] }] : single;
}

/** C-BUD-02: the layout a text names; the default one for anything unreadable. */
export function resolveLayout(layouts: readonly PivotLayout[], text: unknown, fallback?: string): PivotLayout {
  const wanted = layoutKey(text);
  const found = wanted === '' ? undefined : layouts.find((layout) => layoutKey(layout.key) === wanted);
  return found ?? layouts.find((layout) => layoutKey(layout.key) === layoutKey(fallback)) ?? layouts[0] ?? { key: '', scenarios: [] };
}

export const isMultiLayout = (layout: PivotLayout): boolean => layout.scenarios.length > 1;
export const layoutShows = (layout: PivotLayout, scenario: unknown): boolean => layout.scenarios.some((held) => held.toUpperCase() === clean(scenario).toUpperCase());

export interface Period { from: MonthKey; to: MonthKey }

/** R-BUD-71: January of the current year to December `yearsAhead` years later (two by default). */
export function defaultPeriod(current: MonthKey, yearsAhead = 2): Period {
  const year = Number(current.slice(0, 4));
  return { from: `${year}-01` as MonthKey, to: `${year + Math.max(0, Math.floor(yearsAhead))}-12` as MonthKey };
}

/** R-BUD-71, R-BUD-72: the period shown: the bounds chosen, the default for a bound left empty; swapped when upside down. */
export function periodOf(state: Pick<PivotState, 'from' | 'to'>, current: MonthKey, yearsAhead?: number): Period {
  const base = defaultPeriod(current, yearsAhead);
  const from = state.from ?? base.from;
  const to = state.to ?? base.to;
  return to < from ? { from: to, to: from } : { from, to };
}

export type Checked<T> = { ok: true; value: T } | { ok: false; code: 'version' | 'detailed' | 'project' | 'currency' };

/** R-BUD-72 (Dom_BudgetFilters.TryVersion): blank = the active version; else a whole number from 1 to the ceiling. */
export function tryVersion(text: unknown, max?: number): Checked<number> {
  const typed = clean(text);
  if (typed === '') return { ok: true, value: 0 };
  if (!/^\d+$/.test(typed)) return { ok: false, code: 'version' };
  const value = Number(typed);
  return value >= 1 && (max === undefined || value <= max) ? { ok: true, value } : { ok: false, code: 'version' };
}

/** R-BUD-71 (Dom_BudgetFilters.VersionText): the active version shows blank. */
export const versionText = (version: number): string => (version > 0 ? String(version) : '');

/** R-BUD-72 (Dom_BudgetFilters.TryDetailedMonths): blank = the default; else a whole number from 1, to the ceiling when the pack sets one. */
export function tryDetailedMonths(text: unknown, fallback = 12, max?: number): Checked<number> {
  const typed = clean(text);
  if (typed === '') return { ok: true, value: fallback };
  if (!/^\d+$/.test(typed)) return { ok: false, code: 'detailed' };
  const value = Number(typed);
  return value >= 1 && (max === undefined || value <= max) ? { ok: true, value } : { ok: false, code: 'detailed' };
}

/** R-BUD-72 (Dom_BudgetFilters.TryProject): the project a label "NUMBER - Name" names; blank = none. */
export function tryChoice(label: unknown, known: readonly string[], code: 'project' | 'currency' = 'project'): Checked<string> {
  const typed = clean(label);
  if (typed === '') return { ok: true, value: '' };
  const head = clean(typed.split(' - ')[0]);
  const found = known.find((value) => value.toUpperCase() === typed.toUpperCase()) ?? known.find((value) => value.toUpperCase() === head.toUpperCase());
  return found !== undefined ? { ok: true, value: found } : { ok: false, code };
}

/** R-BUD-72 (Dom_BudgetFilters.TryChangedMonth): the month typed when it is another month than the one shown; null = unchanged. */
export function changedMonth(typed: unknown, shown: MonthKey): MonthKey | null {
  const text = clean(typed);
  const month = isMonthKey(text) ? text : /^\d{4}-\d{2}-\d{2}$/.test(text) && isMonthKey(text.slice(0, 7)) ? (text.slice(0, 7) as MonthKey) : null;
  return month !== null && month !== shown ? month : null;
}

const texts = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item !== ''))] : []);
const flag = (value: unknown): boolean => value === true;
const whole = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 0);

export interface StateFacts {
  layouts: readonly PivotLayout[];
  defaultLayout?: string;
  /** The number of levels of the tree. */
  levels: number;
  /** The dimension keys a filter may name. */
  filters: readonly string[];
  detailedMax?: number;
}

/** R-BUD-71: the state a stored value reads as, for the workspace of today. Never throws. */
export function readPivotState(raw: unknown, facts: StateFacts, defaults: Partial<PivotState> = {}): PivotState {
  const base: PivotState = { ...DEFAULT_PIVOT_STATE, ...defaults };
  const stored = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pick = <K extends keyof PivotState>(key: K): unknown => (key in stored ? stored[key] : base[key]);
  const filter: Record<string, string[]> = {};
  const rawFilter = pick('filter');
  if (rawFilter !== null && typeof rawFilter === 'object') {
    for (const key of facts.filters) {
      const values = texts((rawFilter as Record<string, unknown>)[key]);
      if (values.length > 0) filter[key] = values;
    }
  }
  const versions: Record<string, string> = {};
  const rawVersions = pick('versions');
  if (rawVersions !== null && typeof rawVersions === 'object') {
    for (const [project, version] of Object.entries(rawVersions as Record<string, unknown>)) if (typeof version === 'string' && version !== '') versions[project] = version;
  }
  const depth = whole(pick('depth'));
  const detailed = whole(pick('detailed'));
  const status = pick('status');
  const from = pick('from');
  const to = pick('to');
  return {
    layout: resolveLayout(facts.layouts, pick('layout'), facts.defaultLayout).key,
    filter,
    from: isMonthKey(from) ? from : null,
    to: isMonthKey(to) ? to : null,
    detailed: facts.detailedMax !== undefined && detailed > facts.detailedMax ? 0 : detailed,
    depth: depth >= facts.levels ? 0 : depth,
    pastByYear: flag(pick('pastByYear')), total: flag(pick('total')), groups: flag(pick('groups')),
    types: texts(pick('types')),
    status: STATUS_CLASSES.includes(status as StatusClass) ? (status as StatusClass) : 'all',
    collapsed: texts(pick('collapsed')),
    versions,
  };
}

/** What is kept of a state: only what differs from the defaults (a view left as delivered stores nothing). */
export function writePivotState(state: PivotState, defaults: Partial<PivotState> = {}): Record<string, unknown> {
  const base: PivotState = { ...DEFAULT_PIVOT_STATE, ...defaults };
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(state) as (keyof PivotState)[]) {
    if (JSON.stringify(state[key]) !== JSON.stringify(base[key])) out[key] = state[key];
  }
  return out;
}

/** The depth shown, as a number of levels. */
export const depthOf = (state: Pick<PivotState, 'depth'>, levels: number): number => (state.depth >= 1 && state.depth < levels ? state.depth : levels);

/** A group is folded when its key, or the key of one of its ancestors, is. `ancestors` are the keys from the outermost node down to the parent. */
export function isHiddenBy(collapsed: ReadonlySet<string>, ancestors: readonly string[]): boolean {
  return ancestors.some((key) => collapsed.has(key));
}

export const toggled = (collapsed: readonly string[], key: string): string[] => (collapsed.includes(key) ? collapsed.filter((held) => held !== key) : [...collapsed, key]);

/** Moves a sliding period by a number of months (the arrows of the bar). */
export function shiftPeriod(period: Period, months: number): Period {
  return { from: addMonthsToKey(period.from, months), to: addMonthsToKey(period.to, months) };
}
