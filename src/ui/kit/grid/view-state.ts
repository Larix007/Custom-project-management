// The state of a grid as a view (architecture § 8 bis B and D): which columns
// are shown, in which order and width, which are frozen, the sort, the
// filters, the grouping, the frozen rows and the density. Serialisable: a
// saved view stores it as it is. The grid receives it and emits the next
// state; nothing here touches the DOM.
import { AGGREGATE_KINDS, type AggregateKind } from './aggregate';
import type { ColumnFilter, ConditionOp, ConditionRule, Filters } from './filter';
import { readFormatRules, type FormatRule } from './format-rules';
import { MIN_COLUMN_WIDTH } from './layout';
import type { GridSort } from './sort';

export const GRID_VIEW_VERSION = 1;
export const MAX_COLUMN_WIDTH = 1200;
export const MAX_FROZEN_ROWS = 20;

export type Density = 'compact' | 'normal' | 'comfortable';
export const DENSITIES: readonly Density[] = ['compact', 'normal', 'comfortable'];
export const ROW_HEIGHTS: Record<Density, number> = { compact: 26, normal: 34, comfortable: 42 };

export type ColumnPin = 'left' | 'right';

export interface ColumnState {
  id: string;
  width?: number;
  hidden?: boolean;
  /** `null`: not frozen, even when the column is frozen by default. */
  pin?: ColumnPin | null;
}

export interface GridViewState {
  version: number;
  /** The columns in the order shown; a column that is not listed keeps the place and the look it is declared with. */
  columns: ColumnState[];
  sort: GridSort[];
  filters: Filters;
  /** Columns the rows are grouped by, outermost first. */
  groupBy: string[];
  /** Keys of the groups that are folded. */
  collapsed: string[];
  /** The aggregate a column shows in group rows; "none" hides the default one. */
  subtotals: Record<string, AggregateKind | 'none'>;
  /** Number of first rows that stay under the header. */
  frozenRows: number;
  density: Density;
  /** Conditional formats written by the user, the first satisfied wins; absent when there is none. */
  formats?: FormatRule[];
  /**
   * What the hosting screen keeps with the view besides the grid's own state (the mode of a matrix, its hidden
   * stages…): opaque here, saved and compared with the rest. Absent when the screen keeps nothing.
   */
  extra?: Record<string, unknown>;
}

export const EMPTY_VIEW: GridViewState = {
  version: GRID_VIEW_VERSION, columns: [], sort: [], filters: {}, groupBy: [], collapsed: [], subtotals: {}, frozenRows: 0, density: 'normal',
};

/** What the view needs to know of a column: its id and how it is declared. */
export interface ColumnSeed {
  id: string;
  width?: number;
  hidden?: boolean;
  pin?: ColumnPin;
}

export interface ResolvedColumn {
  id: string;
  width?: number;
  hidden: boolean;
  pin: ColumnPin | null;
}

/**
 * Every column of the grid with its place and its look: the order of the
 * view first, then each column the view does not know after the one it is
 * declared after. What the view says wins over what the column declares.
 */
export function resolveColumns(columns: readonly ColumnSeed[], state: GridViewState): ResolvedColumn[] {
  const seeds = new Map(columns.map((column) => [column.id, column]));
  const stated = new Map(state.columns.filter((column) => seeds.has(column.id)).map((column) => [column.id, column]));
  const order = Array.from(stated.keys());
  columns.forEach((column, index) => {
    if (stated.has(column.id)) return;
    // After its declared left neighbour when that one is placed, else first.
    const before = columns.slice(0, index).reverse().find((other) => order.includes(other.id));
    order.splice(before ? order.indexOf(before.id) + 1 : 0, 0, column.id);
  });
  return order.map((id) => {
    const seed = seeds.get(id)!;
    const own = stated.get(id);
    return {
      id, width: own?.width ?? seed.width, hidden: own?.hidden ?? seed.hidden ?? false,
      pin: own?.pin === null ? null : own?.pin ?? seed.pin ?? null,
    };
  });
}

export interface Arrangement<C> {
  /** Frozen on the left, then free, then frozen on the right: the order drawn. */
  left: C[];
  center: C[];
  right: C[];
  all: C[];
  hidden: C[];
}

/** The columns as they are drawn, with the width the view gives them. */
export function arrangeColumns<C extends ColumnSeed>(columns: readonly C[], state: GridViewState): Arrangement<C> & { widths: Map<string, number | undefined> } {
  const byId = new Map(columns.map((column) => [column.id, column]));
  const resolved = resolveColumns(columns, state);
  const shown = resolved.filter((column) => !column.hidden);
  const pick = (pin: ColumnPin | null): C[] => shown.filter((column) => column.pin === pin).map((column) => byId.get(column.id)!);
  const left = pick('left');
  const center = pick(null);
  const right = pick('right');
  return {
    left, center, right, all: [...left, ...center, ...right],
    hidden: resolved.filter((column) => column.hidden).map((column) => byId.get(column.id)!),
    widths: new Map(resolved.map((column) => [column.id, column.width])),
  };
}

function toState(resolved: readonly ResolvedColumn[]): ColumnState[] {
  return resolved.map((column) => ({
    // Written in full: what the view says wins over a column declared hidden or frozen.
    id: column.id, ...(column.width !== undefined ? { width: column.width } : {}), hidden: column.hidden, pin: column.pin,
  }));
}

/** The same look with every column written out: what a gesture on one column is compared with (which one it changed, and how). */
export const spelledOut = (columns: readonly ColumnSeed[], state: GridViewState): GridViewState =>
  ({ ...state, columns: toState(resolveColumns(columns, state)) });

function editColumn(columns: readonly ColumnSeed[], state: GridViewState, id: string, change: (column: ResolvedColumn) => ResolvedColumn): GridViewState {
  const resolved = resolveColumns(columns, state);
  if (!resolved.some((column) => column.id === id)) return state;
  return { ...state, columns: toState(resolved.map((column) => (column.id === id ? change(column) : column))) };
}

export function clampWidth(width: number): number {
  return Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, Math.round(width)));
}

export function setColumnWidth(columns: readonly ColumnSeed[], state: GridViewState, id: string, width: number): GridViewState {
  return editColumn(columns, state, id, (column) => ({ ...column, width: clampWidth(width) }));
}

/** Hides or shows a column; the last column shown cannot be hidden. */
export function setColumnHidden(columns: readonly ColumnSeed[], state: GridViewState, id: string, hidden: boolean): GridViewState {
  const shown = resolveColumns(columns, state).filter((column) => !column.hidden);
  if (hidden && shown.length <= 1 && shown[0]?.id === id) return state;
  return editColumn(columns, state, id, (column) => ({ ...column, hidden }));
}

export function setColumnPin(columns: readonly ColumnSeed[], state: GridViewState, id: string, pin: ColumnPin | null): GridViewState {
  return editColumn(columns, state, id, (column) => ({ ...column, pin }));
}

/** Freezes on the left every shown column up to this one, and frees the ones after it ("freeze up to here"). */
export function freezeUpTo(columns: readonly ColumnSeed[], state: GridViewState, id: string | null): GridViewState {
  const { all } = arrangeColumns(columns, state);
  const last = id === null ? -1 : all.findIndex((column) => column.id === id);
  const frozen = new Set(all.slice(0, last + 1).map((column) => column.id));
  const resolved = resolveColumns(columns, state).map((column) =>
    (column.pin === 'right' ? column : { ...column, pin: frozen.has(column.id) ? ('left' as const) : null }));
  return { ...state, columns: toState(resolved) };
}

/**
 * Moves a column before or after another one. It takes the frozen side of
 * the column it is dropped on: dropping among frozen columns freezes it.
 */
export function moveColumn(columns: readonly ColumnSeed[], state: GridViewState, id: string, targetId: string, side: 'before' | 'after'): GridViewState {
  if (id === targetId) return state;
  const resolved = resolveColumns(columns, state);
  const moved = resolved.find((column) => column.id === id);
  const target = resolved.find((column) => column.id === targetId);
  if (!moved || !target) return state;
  const rest = resolved.filter((column) => column.id !== id);
  const at = rest.findIndex((column) => column.id === targetId) + (side === 'after' ? 1 : 0);
  rest.splice(at, 0, { ...moved, pin: target.pin });
  return { ...state, columns: toState(rest) };
}

/** Adds the column to the grouping, or takes it out. */
export function toggleGroupBy(state: GridViewState, columnId: string): GridViewState {
  const groupBy = state.groupBy.includes(columnId) ? state.groupBy.filter((id) => id !== columnId) : [...state.groupBy, columnId];
  // The keys of folded groups are paths through the grouping: they mean nothing in another one.
  return { ...state, groupBy, collapsed: [] };
}

export function toggleCollapsed(state: GridViewState, key: string): GridViewState {
  const collapsed = state.collapsed.includes(key) ? state.collapsed.filter((other) => other !== key) : [...state.collapsed, key];
  return { ...state, collapsed };
}

export function setFrozenRows(state: GridViewState, count: number): GridViewState {
  return { ...state, frozenRows: Math.max(0, Math.min(MAX_FROZEN_ROWS, Math.floor(Number.isFinite(count) ? count : 0))) };
}

const OPS: readonly ConditionOp[] = [
  'contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith', 'eq', 'ne', 'gt', 'ge', 'lt', 'le', 'between', 'blank', 'notBlank',
];
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? Array.from(new Set(value.filter((item): item is string => typeof item === 'string'))) : []);
const optionalText = (value: unknown): string | undefined => (typeof value === 'string' && value.length > 0 ? value : undefined);

function readRule(raw: unknown): ConditionRule | null {
  if (!isObject(raw) || !OPS.includes(raw.op as ConditionOp)) return null;
  const rule: ConditionRule = { op: raw.op as ConditionOp };
  if (typeof raw.value === 'string') rule.value = raw.value;
  if (typeof raw.value2 === 'string') rule.value2 = raw.value2;
  return rule;
}

/** A stored filter read back; null when it is not one this version understands. */
export function readFilter(raw: unknown): ColumnFilter | null {
  if (!isObject(raw)) return null;
  switch (raw.kind) {
    case 'values': return { kind: 'values', values: strings(raw.values) };
    case 'state': return { kind: 'state', states: strings(raw.states) };
    case 'text': return typeof raw.contains === 'string' ? { kind: 'text', contains: raw.contains } : null;
    case 'date': {
      const filter: ColumnFilter = { kind: 'date' };
      const from = optionalText(raw.from);
      const to = optionalText(raw.to);
      if (from) filter.from = from;
      if (to) filter.to = to;
      if (typeof raw.blanks === 'boolean') filter.blanks = raw.blanks;
      return filter;
    }
    case 'condition': {
      if (raw.type !== 'text' && raw.type !== 'number' && raw.type !== 'date') return null;
      const rules = (Array.isArray(raw.rules) ? raw.rules : []).map(readRule).filter((rule): rule is ConditionRule => rule !== null);
      if (rules.length === 0) return null;
      return { kind: 'condition', type: raw.type, rules, ...(raw.join === 'or' ? { join: 'or' as const } : {}) };
    }
    default: return null;
  }
}

export interface SanitizedView {
  state: GridViewState;
  /** Ids of columns the stored view names and the grid no longer has, once each. */
  dropped: string[];
}

/**
 * A stored view made safe for the grid of today (a saved view, a state
 * written by another version): unknown columns are dropped and reported,
 * anything unreadable falls back to the default, nothing throws.
 */
export function sanitizeViewState(raw: unknown, columnIds: readonly string[]): SanitizedView {
  const known = new Set(columnIds);
  const dropped = new Set<string>();
  const keep = (id: unknown): id is string => {
    if (typeof id !== 'string' || id.length === 0) return false;
    if (known.has(id)) return true;
    dropped.add(id);
    return false;
  };
  if (!isObject(raw)) return { state: { ...EMPTY_VIEW }, dropped: [] };

  const seen = new Set<string>();
  const columns: ColumnState[] = [];
  for (const item of Array.isArray(raw.columns) ? raw.columns : []) {
    if (!isObject(item) || !keep(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    const column: ColumnState = { id: item.id };
    if (typeof item.width === 'number' && Number.isFinite(item.width)) column.width = clampWidth(item.width);
    if (typeof item.hidden === 'boolean') column.hidden = item.hidden;
    if (item.pin === 'left' || item.pin === 'right' || item.pin === null) column.pin = item.pin;
    columns.push(column);
  }

  const sort: GridSort[] = [];
  for (const item of Array.isArray(raw.sort) ? raw.sort : []) {
    if (!isObject(item) || !keep(item.columnId) || sort.some((spec) => spec.columnId === item.columnId)) continue;
    sort.push({ columnId: item.columnId, dir: item.dir === 'desc' ? 'desc' : 'asc' });
  }

  const filters: Filters = {};
  for (const [columnId, value] of Object.entries(isObject(raw.filters) ? raw.filters : {})) {
    if (!keep(columnId)) continue;
    const filter = readFilter(value);
    if (filter) filters[columnId] = filter;
  }

  const subtotals: Record<string, AggregateKind | 'none'> = {};
  for (const [columnId, value] of Object.entries(isObject(raw.subtotals) ? raw.subtotals : {})) {
    if (keep(columnId) && (value === 'none' || AGGREGATE_KINDS.includes(value as AggregateKind))) subtotals[columnId] = value as AggregateKind | 'none';
  }

  const groupBy = strings(raw.groupBy).filter(keep);
  const state: GridViewState = {
    version: GRID_VIEW_VERSION, columns, sort, filters, groupBy,
    // Folded groups belong to the grouping they were folded in.
    collapsed: groupBy.length === strings(raw.groupBy).length ? strings(raw.collapsed) : [],
    subtotals,
    frozenRows: setFrozenRows(EMPTY_VIEW, typeof raw.frozenRows === 'number' ? raw.frozenRows : 0).frozenRows,
    density: DENSITIES.includes(raw.density as Density) ? (raw.density as Density) : 'normal',
  };
  // A rule of a column that no longer exists is left out without a word: the column is already reported.
  const formats = readFormatRules(raw.formats, (id) => known.has(id));
  if (formats.length > 0) state.formats = formats;
  if (isObject(raw.extra) && Object.keys(raw.extra).length > 0) state.extra = raw.extra;
  return { state, dropped: Array.from(dropped) };
}

/** True when the view changes nothing to the grid as it is declared. */
export function isDefaultView(state: GridViewState): boolean {
  return state.columns.length === 0 && state.sort.length === 0 && Object.keys(state.filters).length === 0 && state.groupBy.length === 0
    && Object.keys(state.subtotals).length === 0 && state.frozenRows === 0 && state.density === 'normal'
    && (state.formats ?? []).length === 0 && Object.keys(state.extra ?? {}).length === 0;
}
