// The model of a pivot view of the budget (Tracker Bmx_View.LoadState,
// Bmx_ActivityFilter, Bmx_Groups; F-BUD-01, F-BUD-04..10, R-BUD-70..75): the
// state of the view read for the workspace of today, the query of the grid it
// makes, the rows as shown (the block of totals inserted, the folded groups
// left out) and what each cell takes — with the sentence that says why when
// it takes nothing (R-BUD-69). Built again whenever the workspace changes:
// nothing is ever stale (R-BUD-79).
import type { PeriodColumn, RowAmounts } from '../../domain/budget/columns';
import { conflictProblem, type LedgerEntry } from '../../domain/budget/entries';
import { budgetRefusal } from '../../domain/budget/messages';
import { ADJUSTMENT_LEAF, type ScenarioNature } from '../../domain/budget/options';
import { closedThrough, monthLabel, monthState, type MonthState } from '../../domain/budget/periods';
import { cellRule, type CellRule, type LockCode, type PivotRole } from '../../domain/budget/pivot-cells';
import { groupRows, withGroupTotals, type GroupRow } from '../../domain/budget/pivot-groups';
import { keptItems, statusClass, typeLabel, type ItemFact, type TypeChoice } from '../../domain/budget/pivot-items';
import {
  depthOf, layoutsOf, periodOf, readPivotState, resolveLayout, type Period, type PivotLayout, type PivotOptions, type PivotState,
} from '../../domain/budget/pivot-state';
import { isMonthKey, type MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean, parseBool, textOf } from '../../domain/util/text';
import { isTypeActive, rootIdOf, statusContext, typeName, typeOfItem, typesInOrder } from '../../domain/work/model';
import { isCancelled, isDone } from '../../domain/work/status';
import { refusalText } from '../i18n/i18n';
import { budgetContext, periodContext, type BudgetContext, type BudgetServices } from './context';
import { displayCurrency, type DisplayCurrency } from './currencies';
import { projectForecast } from './forecast';
import { budgetGrid, treeWord, type BudgetGrid, type GridEntry, type GridRow } from './grid';
import { dimensionLabel, natureOf, projectEntries } from './ledger';

export interface PivotRow {
  id: string;
  role: PivotRole;
  /** The indent of the label. */
  indent: number;
  label: string;
  scenario: string | null;
  nature: ScenarioNature | null;
  path: string[];
  notBrokenDown: boolean;
  amounts: RowAmounts;
  entries: GridEntry[];
  /** The key of the node this row heads when rows can be folded under it. */
  node?: string;
  folded: boolean;
  /** The dimensions an amount typed on the row is written with (a row of direct entries). */
  dims: Record<string, string> | null;
  /** The work items the row adds up. */
  items: string[];
  /** The record of the line the row sits under ('' for none). */
  line: string;
}

/** A level of the tree: `label` is how the filters name it (the pack may keep a code), `name` the label of its dimension (the header of the rows). */
export interface PivotLevel { key: string; label: string; name: string }

export interface PivotModel {
  ctx: BudgetContext;
  projectId: string;
  options: PivotOptions;
  state: PivotState;
  layouts: PivotLayout[];
  layout: PivotLayout;
  levels: PivotLevel[];
  /** The header of the column of the rows: the pack's words (`budget.pivot.rows`), else the dimensions of the tree. */
  rowsTitle: string;
  period: Period;
  detailed: number;
  columns: PeriodColumn[];
  headers: string[];
  /** The rows shown (the folded ones left out). */
  rows: PivotRow[];
  currency: string;
  display: DisplayCurrency | undefined;
  /** The ids of the work items the filter keeps; null when nothing is filtered. */
  kept: Set<string> | null;
  /** The snapshot version on display: its id, and its number as shown ('' = the active one). */
  version: { id: string | undefined; shown: string; missing: string };
  readOnly: boolean;
  noRate: string[];
  tooMany?: string;
  foldable: string[];
  types: TypeChoice[];
  current: MonthKey;
  /** R-BUD-75: the closed month IN FORCE (the stored one, never older than the floor of the calendar), when the pack keeps periods and the view shows the rows it closes; null otherwise. */
  closedThrough: MonthKey | null;
  /** The entries of the project the level rule reads, by scenario and month. */
  slots: Map<string, LedgerEntry[]>;
  grid: BudgetGrid;
}

const NODE_SEPARATOR = '\u001f';
/** The key of a node of the tree: never empty (the line "no value" folds too). */
export const nodeKey = (path: readonly string[]): string => `n${NODE_SEPARATOR}${path.join(NODE_SEPARATOR)}`;

const levelsOf = (ctx: BudgetContext): string[] => ctx.options.tree?.levels ?? ctx.options.ledger.dimensions.map((dimension) => dimension.key);

/** The facts the state of a view is read with: the layouts, the levels, the dimensions filtered. */
export function pivotFacts(ctx: BudgetContext, options: PivotOptions, allLabel?: string) {
  const values = ctx.lists.values(ctx.options.scenarios.list);
  const scenarios = values.map((value) => value.value);
  const layouts = layoutsOf(options, scenarios, allLabel, Object.fromEntries(values.filter((value) => clean(value.label) !== '').map((value) => [value.value, value.label!])));
  const filters = options.filters ?? ctx.options.ledger.dimensions.filter((dimension) => dimension.kind === 'value').map((dimension) => dimension.key);
  return { layouts, defaultLayout: options.defaultLayout, levels: levelsOf(ctx).length, filters, detailedMax: options.detailedMax };
}

/** R-BUD-71: the first values of a view: the settings the pack names (a workspace left with its filters opens as it was). */
export function pivotDefaults(ctx: BudgetContext, options: PivotOptions): Partial<PivotState> {
  const from = options.defaultsFrom ?? {};
  const read = (key: keyof NonNullable<PivotOptions['defaultsFrom']>): unknown => (from[key] ? ctx.settings.get(from[key]!, null) : null);
  const month = (value: unknown): MonthKey | null => { const text = clean(textOf(value)).slice(0, 7); return isMonthKey(text) ? text : null; };
  const defaults: Partial<PivotState> = {};
  const levels = levelsOf(ctx);
  if (clean(textOf(read('layout'))) !== '') defaults.layout = clean(textOf(read('layout')));
  if (month(read('from'))) defaults.from = month(read('from'));
  if (month(read('to'))) defaults.to = month(read('to'));
  if (typeof read('detailed') === 'number') defaults.detailed = read('detailed') as number;
  // The level is stored by the name of its dimension, or by its position.
  const depth = read('depth');
  const codes = options.levelCodes ?? levels;
  const position = typeof depth === 'number' ? depth : codes.findIndex((key) => key.toUpperCase() === clean(textOf(depth)).toUpperCase()) + 1;
  if (position >= 1) defaults.depth = position;
  if (/year/i.test(textOf(read('pastByYear'))) || read('pastByYear') === true) defaults.pastByYear = true;
  if (parseBool(read('total'))) defaults.total = true;
  if (parseBool(read('groups'))) defaults.groups = true;
  for (const [key, setting] of Object.entries(options.filterDefaultsFrom ?? {})) {
    const value = clean(textOf(ctx.settings.get(setting, '')));
    if (value !== '' && value.toUpperCase() !== 'ALL') defaults.filter = { ...defaults.filter, [key]: [value] };
  }
  const status = clean(textOf(read('status'))).toLowerCase();
  if (status === 'active') defaults.status = 'active';
  else if (status === 'completed' || status === 'done') defaults.status = 'done';
  else if (status.startsWith('cancel')) defaults.status = 'cancelled';
  const types = clean(textOf(read('types')));
  if (types !== '') defaults.types = types.split('|').map((code) => code.trim()).filter((code) => code !== '');
  return defaults;
}

/** C-BUD-41: what the filter knows of each work item of a project: its type and the class of its status. */
export function itemFacts(ctx: BudgetContext, projectId: string): Map<string, ItemFact> {
  const facts = new Map<string, ItemFact>();
  const work = ctx.work;
  if (!work) return facts;
  const status = statusContext(work);
  for (const item of work.reader.table(work.options.item.entity).all()) {
    if (rootIdOf(work, item) !== projectId) continue;
    const held = item[work.options.item.fields.status];
    facts.set(item.id, { type: typeOfItem(work, item)?.id ?? '', status: statusClass({ done: isDone(status, held), cancelled: isCancelled(status, held) }) });
  }
  return facts;
}

/** C-BUD-12: the types of work items offered by the filter, inactive ones included. */
export function typeCatalogue(ctx: BudgetContext, inactiveWord?: string): TypeChoice[] {
  const work = ctx.work;
  if (!work?.options.types) return [];
  // A type whose id reads as a code shows it beside its name ("Design (DSG)"); a technical id is not shown.
  return typesInOrder(work).map((type) => ({ code: type.id, label: typeLabel(/^[A-Z0-9_]+$/.test(type.id) ? type.id : typeName(work, type), typeName(work, type), isTypeActive(work, type), inactiveWord) }));
}

interface VersionRec { id: string; number: string; current: boolean; draft: boolean }

/** C-BUD-08: the versions of the snapshot scenario of a project, when the pack keeps some. */
function versionsOf(ctx: BudgetContext, projectId: string): VersionRec[] {
  const field = ctx.options.ledger.fields.version;
  const def = field ? ctx.reader.entityDef(ctx.options.ledger.entity)?.fields.find((candidate) => candidate.key === field) : undefined;
  const entity = def?.ref ? ctx.reader.entityDef(def.ref) : undefined;
  if (!entity) return [];
  const parent = Array.isArray(entity.parent) ? entity.parent[0] : entity.parent;
  const status = entity.fields.find((candidate) => candidate.kind === 'list' && candidate.key === 'status') ?? entity.fields.find((candidate) => candidate.kind === 'list');
  const number = entity.titleField ?? 'version';
  return ctx.reader.table(entity.key).all().filter((rec) => !parent || rec[parent.field] === projectId).map((rec) => ({
    id: rec.id, number: textOf(rec[number]),
    current: !!status?.list && ctx.lists.hasRole(status.list, rec[status.key], 'current'),
    draft: !!status?.list && ctx.lists.hasRole(status.list, rec[status.key], 'draft'),
  }));
}

function shownVersion(ctx: BudgetContext, projectId: string, chosen: string): PivotModel['version'] {
  const versions = versionsOf(ctx, projectId);
  if (versions.length === 0) return { id: undefined, shown: '', missing: chosen };
  const wanted = chosen === '' ? undefined : versions.find((version) => version.number === chosen);
  // R-BUD-71: a version that no longer exists gives way to the active one, and it is said.
  const active = versions.find((version) => version.draft) ?? versions.find((version) => version.current);
  return { id: (wanted ?? active)?.id, shown: wanted ? wanted.number : '', missing: wanted || chosen === '' ? '' : chosen };
}

function dimsOfPath(ctx: BudgetContext, path: readonly string[]): Record<string, string> {
  const levels = levelsOf(ctx);
  const dims: Record<string, string> = {};
  for (const dimension of ctx.options.ledger.dimensions) dims[dimension.key] = '';
  path.forEach((value, index) => { if (levels[index]) dims[levels[index]!] = value; });
  // An entry carries its item OR its line: the item already says where it sits.
  const item = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  if (item && dims[item.key] !== '') for (const dimension of ctx.options.ledger.dimensions) if (dimension.kind === 'line') dims[dimension.key] = '';
  return dims;
}

const itemsOf = (ctx: BudgetContext, entries: readonly GridEntry[]): string[] => {
  const key = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item')?.key;
  return key ? [...new Set(entries.map((entry) => entry.entry.dims[key] ?? '').filter((id) => id !== ''))] : [];
};

/** F-BUD-01: the view of a project as its state asks for it. `raw` is what the saved view holds. */
export function buildPivot(services: BudgetServices, options: PivotOptions, raw: unknown, projectId: string): PivotModel | undefined {
  const ctx = budgetContext(services);
  if (!ctx) return undefined;
  const { i18n } = services;
  const facts = pivotFacts(ctx, options, i18n.t('budget.pivot.layout.all'));
  const state = readPivotState(raw, facts, pivotDefaults(ctx, options));
  const layout = resolveLayout(facts.layouts, state.layout, options.defaultLayout);
  const levelKeys = levelsOf(ctx);
  const levels = levelKeys.map((key) => {
    const name = ctx.options.ledger.dimensions.find((dimension) => dimension.key === key)?.label ?? key;
    return { key, name, label: i18n.has(`budget.pivot.level.${key}`) ? i18n.t(`budget.pivot.level.${key}`) : name };
  });
  const period = periodContext(services, ctx);
  const shownPeriod = periodOf(state, period.current, options.yearsAhead);
  const detailed = state.detailed > 0 ? state.detailed : options.detailedMonths ?? ctx.options.tree?.detailedMonths ?? 12;
  const depth = depthOf(state, levelKeys.length);
  const kept = options.itemFilter === false ? null : keptItems(itemFacts(ctx, projectId), state.types, state.status);
  const itemKey = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item')?.key;
  const version = shownVersion(ctx, projectId, state.versions[projectId] ?? '');
  const forecast = projectForecast(services, projectId);
  const typedShown = layout.scenarios.some((scenario) => { const nature = natureOf(ctx, scenario); return nature === 'actual' || nature === 'plain'; });
  const keep = kept === null ? undefined : (entry: LedgerEntry): boolean => { const item = itemKey ? entry.dims[itemKey] ?? '' : ''; return item !== '' && kept.has(item); };
  const grid = budgetGrid(services, {
    project: projectId, scenarios: layout.scenarios, from: shownPeriod.from, to: shownPeriod.to, detailed, pastByYear: state.pastByYear, depth, total: state.total,
    filter: state.filter, version: version.id, keep, maxColumns: null,
    // A line of the computed scenario is a line to type on, even before its first amount (at full depth: a line cut above it adds up).
    emptyLines: typedShown && depth === levelKeys.length ? (forecast?.entries ?? []).filter((entry) => (keep ? keep(entry) : true) && Object.entries(state.filter).every(([key, values]) => values.length === 0 || values.includes(entry.dims[key] ?? ''))) : [],
  });
  if (!grid) return undefined;
  const display = displayCurrency(services, projectId);
  const lineKey = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'line')?.key;
  const lineIndex = lineKey ? levelKeys.indexOf(lineKey) : -1;
  const multi = layout.scenarios.length > 1;
  const scenarioLabel = (scenario: string): string => ctx.lists.label(ctx.options.scenarios.list, scenario) || scenario;
  const collapsed = new Set(state.collapsed);
  const foldable = new Set<string>();
  const all: (PivotRow & { ancestors: string[] })[] = grid.rows.map((row: GridRow) => {
    const own = row.notBrokenDown ? row.path : row.path.slice(0, -1);
    const ancestors = own.map((_value, index) => nodeKey(own.slice(0, index + 1)));
    ancestors.forEach((key) => foldable.add(key));
    const heads = !row.notBrokenDown && (multi ? row.role === 'structure' : row.role === 'rollup');
    // A row of direct entries is written with the dimensions of what it holds, else with those its place says.
    const dims = row.role === 'direct' && row.scenario !== null ? row.entries[0]?.entry.dims ?? dimsOfPath(ctx, row.path) : null;
    return {
      id: row.key, role: row.role, indent: Math.max(0, row.depth - 1) + (multi && row.role !== 'structure' && row.role !== 'total' ? 1 : 0), label: row.label, scenario: row.scenario,
      nature: row.scenario === null ? null : natureOf(ctx, row.scenario), path: row.path, notBrokenDown: row.notBrokenDown, amounts: row.amounts, entries: row.entries,
      node: heads ? nodeKey(row.path) : undefined, folded: false,
      dims, items: dims && itemKey && dims[itemKey] ? [dims[itemKey]!] : itemsOf(ctx, row.entries), line: lineIndex >= 0 ? row.path[lineIndex] ?? '' : '', ancestors,
    };
  });
  // R-BUD-70: the block of totals, right after the total rows.
  const groupDimensions = state.groups ? (options.groupTotals ?? []).map((key) => ctx.options.ledger.dimensions.find((dimension) => dimension.key === key)).filter((dimension) => dimension !== undefined) : [];
  let block: (PivotRow & { ancestors: string[] })[] = [];
  if (groupDimensions.length > 0) {
    // Each entry once: a row that adds up holds the entries of the rows below it.
    const entries = [...new Set(grid.rows.flatMap((row) => row.entries))];
    const first = groupDimensions[0]!;
    const ranks = groupDimensions.map((dimension) => new Map((dimension.list ? ctx.lists.values(dimension.list) : []).map((value, index, values) => [value.value, (ctx.options.tree?.lastRole && value.roles.includes(ctx.options.tree.lastRole) ? values.length : 0) + (ctx.options.tree?.listOrder?.includes(dimension.key) ? index : 0)])));
    const built: GroupRow[] = groupRows({
      entries: entries.map((entry) => ({ scenario: entry.scenario, values: groupDimensions.map((dimension) => entry.entry.dims[dimension.key] ?? ''), month: entry.month, amount: entry.amount })),
      scenarios: layout.scenarios, columns: grid.columns.filter((column) => column.kind !== 'before' && column.kind !== 'after' && column.kind !== 'notDated'),
      known: (value) => !first.list || ctx.lists.resolve(first.list, value) !== undefined,
      compare: (level, a, b) => (ranks[level]?.get(a) ?? Number.MAX_SAFE_INTEGER) - (ranks[level]?.get(b) ?? Number.MAX_SAFE_INTEGER) || (a.toUpperCase() < b.toUpperCase() ? -1 : a.toUpperCase() > b.toUpperCase() ? 1 : 0),
    });
    block = built.map((row) => {
      const dimension = groupDimensions[row.depth - 1]!;
      const value = row.path[row.path.length - 1] ?? '';
      const name = value === '' ? treeWord(services, ctx, 'notBrokenDown', dimension.key) : dimensionLabel(ctx, dimension, value);
      const label = row.depth === 1 ? i18n.t('budget.pivot.group.label', { label: name }) : name;
      return {
        id: row.key, role: 'grouped' as const, indent: row.depth - 1, label: multi ? i18n.t('budget.pivot.group.scenario', { label, scenario: scenarioLabel(row.scenario) }) : label, scenario: row.scenario,
        nature: natureOf(ctx, row.scenario), path: row.path, notBrokenDown: value === '', amounts: row.amounts, entries: [], folded: false, dims: null, items: [], line: '', ancestors: [],
      };
    });
  }
  const withBlock = withGroupTotals(all, block, (row) => row.role === 'total') as (PivotRow & { ancestors: string[] })[];
  const rows: PivotRow[] = [];
  for (const row of withBlock) {
    if (row.ancestors.some((key) => collapsed.has(key))) continue;
    const { ancestors: _ancestors, ...shown } = row;
    rows.push(shown.node && foldable.has(shown.node) ? { ...shown, folded: collapsed.has(shown.node) } : { ...shown, node: undefined });
  }
  const slots = new Map<string, LedgerEntry[]>();
  for (const entry of projectEntries(ctx, projectId, { includeHidden: true })) {
    const key = `${entry.scenario}|${entry.month ?? ''}`;
    const held = slots.get(key);
    if (held) held.push(entry); else slots.set(key, [entry]);
  }
  return {
    ctx, projectId, options, state, layouts: facts.layouts, layout, levels, rowsTitle: i18n.has('budget.pivot.rows') ? i18n.t('budget.pivot.rows') : levels.map((level) => level.name).join(' / '), period: shownPeriod, detailed, columns: grid.columns, headers: grid.headers, rows,
    currency: grid.currency, display, kept, version, readOnly: services.store.readOnly().on, noRate: grid.noRate, tooMany: grid.tooMany,
    foldable: [...foldable], types: typeCatalogue(ctx, i18n.t('budget.pivot.types.inactive')), current: period.current,
    closedThrough: ctx.options.periods && layout.scenarios.some((scenario) => natureOf(ctx, scenario) === 'actual') ? closedThrough(period.stored, period.current, period.rules) : null, slots, grid,
  };
}

/** The amount a row shows in a column (null: no entry — empty is not zero, R-BUD-09). */
export function cellAmount(model: PivotModel, row: PivotRow, index: number): Cents | null {
  const column = model.columns[index];
  if (!column) return null;
  if (column.kind === 'before') return row.amounts.before;
  if (column.kind === 'after') return row.amounts.after;
  if (column.kind === 'notDated') return row.amounts.notDated;
  return row.amounts.cells[index] ?? null;
}

export interface PivotCell {
  rule: CellRule;
  /** Why the cell takes nothing ('' when it takes an amount). */
  reason: string;
  /** The state of the month for a scenario typed a month at a time. */
  month?: MonthState;
}

const cells = new WeakMap<PivotModel, Map<string, PivotCell>>();

/** The sentence of a lock, as the pack words it (R-BUD-69: every cell that takes nothing says why). */
export function lockText(services: BudgetServices, model: PivotModel, code: LockCode, row?: Pick<PivotRow, 'scenario'>): string {
  const { i18n } = services;
  const scenario = row?.scenario ? model.ctx.lists.label(model.ctx.options.scenarios.list, row.scenario) || row.scenario : '';
  const say = (refusal: ReturnType<typeof budgetRefusal>): string => refusalText(i18n, refusal);
  switch (code) {
    case 'converted': return model.display?.readOnlyText || i18n.t('budget.pivot.lock.converted');
    case 'snapshot': return say(budgetRefusal('BUD_SNAPSHOT_LOCKED', { scenario }));
    case 'severalMonths': return say(budgetRefusal('BUD_ONE_MONTH_COLUMN', { scenario }));
    case 'computedRollup': return say(budgetRefusal('BUD_FC_ROLLUP'));
    case 'computedColumn': return say(budgetRefusal('BUD_FC_COLUMN'));
    case 'computedNotDated': return say(budgetRefusal('BUD_FC_NOT_DATED'));
    case 'outside': return i18n.t('budget.column.outside');
    default: return i18n.t(`budget.pivot.lock.${code}`, { scenario });
  }
}

/** R-BUD-69, R-BUD-76: what a cell takes, and the sentence that says why it takes nothing. */
export function pivotCell(services: BudgetServices, model: PivotModel, row: PivotRow, index: number): PivotCell {
  let cache = cells.get(model);
  if (!cache) cells.set(model, (cache = new Map()));
  const key = `${row.id}\u0001${index}`;
  const held = cache.get(key);
  if (held) return held;
  const column = model.columns[index]!;
  const { ctx } = model;
  let heldElsewhere = false;
  if (row.role === 'direct' && row.dims && column.kind === 'month' && column.start && (row.nature === 'actual' || row.nature === 'plain')) {
    const candidate: LedgerEntry = { scenario: row.scenario!, dims: row.dims, month: column.start, amount: 0 };
    heldElsewhere = conflictProblem(ctx.options, candidate, model.slots.get(`${row.scenario}|${column.start}`) ?? []) !== null;
  }
  const ruled = cellRule({ role: row.role, nature: row.nature, column: column.kind, readOnly: model.readOnly, converted: model.display?.converted === true, filtered: model.kept !== null, heldElsewhere });
  // The line of an adjustment is changed by the gesture of its total; a line of the computed scenario without a work item has nothing to change.
  const rule: CellRule = ruled.mode === 'locked' ? ruled
    : row.path[row.path.length - 1] === ADJUSTMENT_LEAF ? { mode: 'locked', code: 'adjustment' }
      : ruled.mode === 'computed' && row.items.length === 0 ? { mode: 'locked', code: 'computedNoItem' } : ruled;
  const cell: PivotCell = { rule, reason: rule.mode === 'locked' ? lockText(services, model, rule.code, row) : '' };
  if (row.nature === 'actual' && column.kind === 'month' && column.start) {
    const period = periodContext(services, ctx);
    cell.month = monthState(column.start, period.stored, period.current, period.rules);
  }
  cache.set(key, cell);
  return cell;
}

/** How a cell is named in a message: its line and its month ("MANAGED | TOOLING | P/N 0332 - Mar 2027"). */
export function cellName(model: PivotModel, row: PivotRow, month: MonthKey | null, names?: readonly string[]): string {
  const dims = row.dims ?? {};
  const line = model.ctx.options.ledger.dimensions.map((dimension) => dimensionLabel(model.ctx, dimension, dims[dimension.key] ?? '')).filter((part) => part !== '').join(' | ') || row.label;
  return month ? `${line} - ${monthLabel(month, names)}` : line;
}

/** The rows that head a row, outermost first, then the row itself: where several scenarios are shown, the line that names the place (the scenario rows only say their scenario). */
function headings(model: PivotModel, row: PivotRow): PivotRow[] {
  if (row.role === 'total' || row.role === 'grouped' || row.path.length === 0) return [row];
  return row.path.map((_value, index) => {
    const at = model.rows.filter((other) => other.role !== 'total' && other.role !== 'grouped' && other.path.length === index + 1 && other.path.every((value, position) => row.path[position] === value));
    return at.find((other) => other.scenario === null) ?? at.find((other) => other.scenario === row.scenario);
  }).filter((other): other is PivotRow => other !== undefined);
}

/** Where a row sits, whatever the scenarios shown: "P/N 0332417130 / MANAGED / TOOLING" (Dom_BudgetRows.RowPath); a total by its own name. */
export const rowPlace = (model: PivotModel, row: PivotRow): string => headings(model, row).map((held) => held.label).join(' / ') || row.label;
/** The name of a row alone: "TOOLING", also on its line of one scenario among several. */
export const rowName = (model: PivotModel, row: PivotRow): string => headings(model, row).at(-1)?.label ?? row.label;
