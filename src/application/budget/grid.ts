// The query behind the budget grid and the variance report (R-BUD-14,
// R-BUD-63..69): the entries of a project — typed, and computed from the
// work items — as rows grouped by the levels the pack declares and sliding
// period columns. One query for both screens: the grid shows the cells, the
// variance report the totals by scenario.
import { needsReason } from '../../domain/budget/actuals';
import { buildColumns, columnHeader, outsideColumns, rowAmounts, tooManyColumns, type ColumnWords, type PeriodColumn, type RowAmounts } from '../../domain/budget/columns';
import { conflictProblem, type LedgerEntry } from '../../domain/budget/entries';
import { ADJUSTMENT_LEAF, ADJUSTMENTS_LINE } from '../../domain/budget/options';
import { monthState } from '../../domain/budget/periods';
import { buildRows, scenarioTotals, type TreeEntry, type TreeRow } from '../../domain/budget/tree';
import type { MonthKey } from '../../domain/util/dates';
import { convertCents } from '../../domain/util/decimal';
import type { Cents } from '../../domain/util/money';
import { textOf } from '../../domain/util/text';
import { lineOf } from '../../domain/work/model';
import { adjustmentEntries, placedEntry } from './adjustments';
import { budgetContext, monthText, periodContext, type BudgetContext, type BudgetServices } from './context';
import { displayCurrency } from './currencies';
import { forecastEntries, projectForecast } from './forecast';
import { dimensionEntity, dimensionLabel, natureOf, projectEntries } from './ledger';

export interface GridQuery {
  project: string;
  /** The scenarios shown (list values), in order; one = plain rows, several = one row per scenario under each label. */
  scenarios: readonly string[];
  from: MonthKey;
  to: MonthKey;
  /** Months detailed one by one (the pack's default otherwise). */
  detailed?: number;
  pastByYear?: boolean;
  /** How many levels the rows go down. */
  depth?: number;
  total?: boolean;
  /** Only the entries holding these values (a filter by dimension key). */
  filter?: Record<string, readonly string[]>;
  /** The snapshot version shown (the entries of the snapshot scenario of another version are left out). */
  version?: string;
  /** False to read the amounts in the currency of the project whatever the display choice. */
  converted?: boolean;
  /** Only the entries this says yes to (a filter by work item: R-BUD-73). */
  keep?: (entry: LedgerEntry) => boolean;
  /** Lines shown even without an amount of the scenarios shown (a line to type on): entries of any scenario, read for their place only. */
  emptyLines?: readonly Pick<LedgerEntry, 'dims'>[];
  /** Replaces the ceiling of columns of the pack: null = no ceiling (architecture § 8 bis A). */
  maxColumns?: number | null;
}

export interface GridEntry extends TreeEntry {
  entry: LedgerEntry;
}

export interface GridRow extends TreeRow<GridEntry> {
  label: string;
  amounts: RowAmounts;
  /** The total of the row for each scenario shown (the measures of a variance report). */
  totals: Record<string, Cents | null>;
}

export interface BudgetGrid {
  columns: PeriodColumn[];
  headers: string[];
  rows: GridRow[];
  currency: string;
  /** Why nothing can be typed (the amounts are shown converted), or ''. */
  readOnlyText: string;
  /** The items left out of the computed scenario for want of a rate, named (R-BUD-38). */
  noRate: string[];
  /** Set when the period gives more columns than a grid may show: no row is built (R-BUD-64). */
  tooMany?: string;
}

/** The value an entry brings to each level of the tree: an item entry sits under the line of its item. */
export function treePath(ctx: BudgetContext, entry: Pick<LedgerEntry, 'dims'>): string[] {
  const levels = ctx.options.tree?.levels ?? ctx.options.ledger.dimensions.map((dimension) => dimension.key);
  const dimensions = ctx.options.ledger.dimensions;
  const itemDimension = dimensions.find((dimension) => dimension.kind === 'item');
  return levels.map((key) => {
    const own = entry.dims[key] ?? '';
    const dimension = dimensions.find((candidate) => candidate.key === key);
    if (own !== '' || dimension?.kind !== 'line' || !itemDimension || !ctx.work) return own;
    const item = ctx.reader.table(ctx.work.options.item.entity).get(entry.dims[itemDimension.key] ?? '');
    const line = item ? lineOf(ctx.work, item) : undefined;
    return line && line.level.entity === dimensionEntity(ctx, dimension) ? line.id : '';
  });
}

/** A word of the tree for a level: the pack's own ("Project level"), else the generic one with the name of the level. */
export function treeWord(services: BudgetServices, ctx: BudgetContext, kind: 'notBrokenDown' | 'none' | 'unknown', level: string): string {
  const own = `budget.tree.${kind}.${level}`;
  if (services.i18n.has(own)) return services.i18n.t(own);
  return services.i18n.t(`budget.tree.${kind}`, { level: ctx.options.ledger.dimensions.find((dimension) => dimension.key === level)?.label ?? level });
}

function rowLabel(services: BudgetServices, ctx: BudgetContext, row: TreeRow<GridEntry>, several: boolean): string {
  const { i18n } = services;
  const levels = ctx.options.tree?.levels ?? ctx.options.ledger.dimensions.map((dimension) => dimension.key);
  const scenario = row.scenario === null ? '' : ctx.lists.label(ctx.options.scenarios.list, row.scenario) || row.scenario;
  if (row.role === 'total') return several ? i18n.t('budget.tree.totalOf', { scenario }) : i18n.t('budget.tree.total');
  if (row.role !== 'structure' && several) return scenario;
  if (row.notBrokenDown) return treeWord(services, ctx, 'notBrokenDown', levels[row.path.length] ?? '');
  const key = levels[row.path.length - 1] ?? '';
  const value = row.path[row.path.length - 1] ?? '';
  const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.key === key);
  if (value === '') return treeWord(services, ctx, 'none', key);
  if (!dimension) return value;
  if (value === ADJUSTMENT_LEAF) return i18n.t('budget.tree.adjustment');
  if (dimension.kind === 'line') {
    if (value === ADJUSTMENTS_LINE) return i18n.t('budget.tree.adjustments');
    const entity = dimensionEntity(ctx, dimension);
    if (entity && !ctx.reader.table(entity).get(value)) return treeWord(services, ctx, 'unknown', key);
    const label = dimensionLabel(ctx, dimension, value);
    return i18n.has(`budget.tree.${key}`) ? i18n.t(`budget.tree.${key}`, { label: label.split(' / ').pop() ?? label }) : label;
  }
  const label = dimensionLabel(ctx, dimension, value);
  // An item under its line reads by what tells it apart there (its type or title).
  return dimension.kind === 'item' ? label.split(' - ').slice(1).join(' - ') || label : label;
}

/** A total shows 0 where nothing is held (Tst_BudgetGrid.TestSingleView: "a total shows zero"); every other row keeps empty apart from 0. */
const shownAsZero = (amounts: RowAmounts): RowAmounts => ({ ...amounts, cells: amounts.cells.map((cell) => cell ?? 0), total: amounts.total ?? 0 });

export function budgetGrid(services: BudgetServices, query: GridQuery): BudgetGrid | undefined {
  const ctx = budgetContext(services);
  if (!ctx) return undefined;
  const tree = ctx.options.tree;
  const display = query.converted === false ? undefined : displayCurrency(services, query.project);
  const forecast = projectForecast(services, query.project);
  const current = periodContext(services, ctx).current;
  const columns = buildColumns({ from: query.from, to: query.to, detailed: query.detailed ?? tree?.detailedMonths ?? 0, pastByYear: query.pastByYear === true, current });
  const words: ColumnWords = {
    remaining: services.i18n.t('budget.column.remaining'), total: services.i18n.t('budget.column.total'), past: services.i18n.t('budget.column.past'), partial: services.i18n.t('budget.column.partial'),
    before: services.i18n.t('budget.column.before'), after: services.i18n.t('budget.column.after'), notDated: services.i18n.t('budget.column.notDated'),
  };
  const grid: BudgetGrid = {
    columns, headers: [], rows: [], currency: display?.shown ?? forecast?.currency ?? '', readOnlyText: display?.converted ? display.readOnlyText : '',
    noRate: (forecast?.noRate ?? []).map((item) => item.label),
  };
  const maxColumns = query.maxColumns === undefined ? tree?.maxColumns : query.maxColumns ?? undefined;
  if (tooManyColumns(columns, maxColumns)) {
    grid.tooMany = services.i18n.t('budget.tree.tooManyColumns', { count: columns.length, max: maxColumns ?? 0, hint: query.pastByYear ? '' : services.i18n.t('budget.tree.tooManyColumns.hint') });
    return grid;
  }
  const shown = new Set(query.scenarios);
  // R-BUD-47, R-BUD-53: the totals typed count: their adjustments are entries of the grid, each on its own line.
  // Those of the computed scenario come with the forecast of the project (one reading for every reader).
  const all: LedgerEntry[] = [
    ...projectEntries(ctx, query.project).map((entry) => placedEntry(ctx, entry)), ...forecastEntries(forecast), ...adjustmentEntries(ctx, query.project, { except: 'computed' }),
  ];
  const entries: GridEntry[] = [];
  for (const entry of all) {
    if (!shown.has(entry.scenario)) continue;
    if (query.version !== undefined && natureOf(ctx, entry.scenario) === 'snapshot' && textOf(entry.version) !== query.version) continue;
    if (Object.entries(query.filter ?? {}).some(([key, values]) => values.length > 0 && !values.includes(entry.dims[key] ?? ''))) continue;
    if (query.keep && !query.keep(entry)) continue;
    // Each entry is converted on its own, to the cent, then added up (R-VAR-59).
    const amount = display?.converted ? convertCents(entry.amount, display.factor, 'half-even') : entry.amount;
    entries.push({ scenario: entry.scenario, path: treePath(ctx, entry), month: entry.month, amount, id: entry.id, entry });
  }
  const order = new Map<string, number>();
  const lineDimension = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'line');
  const lineEntity = lineDimension ? dimensionEntity(ctx, lineDimension) : undefined;
  if (lineEntity) ctx.reader.table(lineEntity).all().forEach((rec, index) => order.set(rec.id, index));
  const levels = tree?.levels ?? ctx.options.ledger.dimensions.map((dimension) => dimension.key);
  // Dom_BudgetRows.ItemSortKey: a level follows the order of its list when the pack says so; the reserved values come last.
  const ranksByLevel = new Map<number, Map<string, number> | undefined>();
  const rankOf = (level: number): Map<string, number> | undefined => {
    if (ranksByLevel.has(level)) return ranksByLevel.get(level);
    const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.key === levels[level]);
    let ranks: Map<string, number> | undefined;
    if (dimension?.kind === 'value' && dimension.list) {
      const listed = tree?.listOrder?.includes(dimension.key) === true;
      const values = ctx.lists.values(dimension.list);
      ranks = new Map(values.map((value, index) => [value.value, (tree?.lastRole && value.roles.includes(tree.lastRole) ? values.length : 0) + (listed ? index : 0)]));
    }
    ranksByLevel.set(level, ranks);
    return ranks;
  };
  // Dom_BudgetRows.ChildKeys: the items of a level follow what names them (upper case, compared byte by byte), never their identifiers; a reserved value stays last.
  const itemDimension = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  const itemTexts = new Map<string, string>();
  const itemText = (value: string): string => {
    let text = itemTexts.get(value);
    if (text === undefined) {
      const label = itemDimension ? dimensionLabel(ctx, itemDimension, value) : value;
      text = value.startsWith('~') ? '\uffff' + value : (label.split(' - ').slice(1).join(' - ') || label).toUpperCase();
      itemTexts.set(value, text);
    }
    return text;
  };
  const compare = (level: number, a: string, b: string): number => {
    if (a === '' || b === '') return a === b ? 0 : a === '' ? -1 : 1;
    if (levels[level] === lineDimension?.key) return (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER) || (a < b ? -1 : a > b ? 1 : 0);
    if (itemDimension && levels[level] === itemDimension.key) {
      const [ta, tb] = [itemText(a), itemText(b)];
      return ta < tb ? -1 : ta > tb ? 1 : a < b ? -1 : a > b ? 1 : 0;
    }
    const ranks = rankOf(level);
    const byRank = ranks ? (ranks.get(a) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(b) ?? Number.MAX_SAFE_INTEGER) : 0;
    return byRank || (a < b ? -1 : a > b ? 1 : 0);
  };
  const empty = (query.emptyLines ?? []).map((line) => treePath(ctx, line));
  const rows = buildRows<GridEntry>({ entries, depth: query.depth, scenarios: query.scenarios, total: query.total, compare, empty });
  const several = query.scenarios.length > 1;
  grid.rows = rows.map((row) => ({ ...row, label: rowLabel(services, ctx, row, several), amounts: row.role === 'total' ? shownAsZero(rowAmounts(row.entries, columns)) : rowAmounts(row.entries, columns), totals: scenarioTotals(row.entries, query.scenarios) }));
  grid.columns = [...columns, ...outsideColumns(grid.rows.map((row) => row.amounts))];
  grid.headers = grid.columns.map((column) => columnHeader(column, (month) => monthText(services, month), words));
  return grid;
}

export type CellState = 'editable' | 'reason' | 'future' | 'computed' | 'locked';

/**
 * R-BUD-69: what a cell of a DIRECT row takes: an amount ('editable'), an
 * amount with a reason (a closed month of the actuals), nothing because the
 * month has not started, the computed scenario (typed through its item), or
 * nothing at all (another level already holds the slot, a column of several
 * months, a row that adds up, the grid shown converted).
 */
export function cellState(services: BudgetServices, grid: BudgetGrid, row: GridRow, column: PeriodColumn, project: string): CellState {
  const ctx = budgetContext(services);
  if (!ctx || row.role !== 'direct' || row.scenario === null || column.kind !== 'month' || !column.start || grid.readOnlyText !== '') return 'locked';
  if (row.entries.some((held) => held.entry.adjustment)) return 'locked';
  const nature = natureOf(ctx, row.scenario);
  if (nature === 'computed') return 'computed';
  const levels = ctx.options.tree?.levels ?? ctx.options.ledger.dimensions.map((dimension) => dimension.key);
  const dims: Record<string, string> = {};
  ctx.options.ledger.dimensions.forEach((dimension) => { dims[dimension.key] = ''; });
  const held = row.entries[0]?.entry.dims;
  if (held) Object.assign(dims, held);
  else row.path.forEach((value, index) => { if (levels[index]) dims[levels[index]!] = value; });
  const candidate: LedgerEntry = { scenario: row.scenario, dims, month: column.start, amount: 0 };
  if (conflictProblem(ctx.options, candidate, projectEntries(ctx, project, { includeHidden: true }))) return 'locked';
  if (nature !== 'actual') return 'editable';
  const period = periodContext(services, ctx);
  const state = monthState(column.start, period.stored, period.current, period.rules);
  if (state === 'future') return 'future';
  return state === 'closed' || needsReason(true, column.start, null, 0, period) ? 'reason' : 'editable';
}
