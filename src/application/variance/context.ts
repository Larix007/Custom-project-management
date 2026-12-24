// What the variance report reads of the workspace: the budget (its ledger, its
// scenarios, its orders), the options of the report as the workspace changed
// them, and the names the pack gives to the dimensions. Built on demand.
import { TOTAL_LINE, type LedgerDimension } from '../../domain/budget/options';
import type { Rec } from '../../domain/model/records';
import { ITEM_LEVEL, LINE_LEVEL, knownFirst, sortedValues, type TreeConfig } from '../../domain/variance/lines';
import { readVarianceOptions, VARIANCE_FEATURE, type VarianceOptions } from '../../domain/variance/options';
import { lineChain, lineLabel, lineOf, typeName, typeOfItem, type WorkContext } from '../../domain/work/model';
import { textOf } from '../../domain/util/text';
import { budgetContext, type BudgetContext, type BudgetServices } from '../budget/context';
import { dimensionEntity, dimensionLabel } from '../budget/ledger';
import { VARIANCE_TEXTS } from './texts';

export type VarianceServices = BudgetServices;

export interface VarianceContext {
  services: VarianceServices;
  budget: BudgetContext;
  options: VarianceOptions;
  /** The dimension of the ledger that holds a line of the hierarchy, and the one that holds a work item. */
  lineDimension?: LedgerDimension;
  itemDimension?: LedgerDimension;
  /** The entity of the lines the tree and the orders name. */
  lineEntity?: string;
}

const worded = new WeakSet<object>();

/** The engine's wording of the report, for every use case that speaks: registered once per workspace (a pack label of the same key wins). */
function registerTexts(services: VarianceServices): void {
  if (worded.has(services.i18n)) return;
  worded.add(services.i18n);
  const texts = services.i18n as { register?: (locale: 'en' | 'fr', dictionary: Record<string, string>) => void };
  texts.register?.('en', VARIANCE_TEXTS.en);
  texts.register?.('fr', VARIANCE_TEXTS.fr);
}

/** The context of the report; undefined when the pack has no budget or no report. */
export function varianceContext(services: VarianceServices): VarianceContext | undefined {
  registerTexts(services);
  const budget = budgetContext(services);
  const options = readVarianceOptions(services.config.feature(VARIANCE_FEATURE));
  if (!budget || !options) return undefined;
  const lineDimension = budget.options.ledger.dimensions.find((dimension) => dimension.kind === 'line');
  const itemDimension = budget.options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  return { services, budget, options, lineDimension, itemDimension, lineEntity: lineDimension ? dimensionEntity(budget, lineDimension) : undefined };
}

export const dimensionOf = (ctx: VarianceContext, key: string | undefined): LedgerDimension | undefined =>
  (key ? ctx.budget.options.ledger.dimensions.find((dimension) => dimension.key === key) : undefined);

/** The values of the list of a dimension, in order; `role` keeps those that carry it, `without` drops them. */
export function listValues(ctx: VarianceContext, key: string | undefined, filter: { role?: string; without?: string } = {}): string[] {
  const list = dimensionOf(ctx, key)?.list;
  if (!list) return [];
  return ctx.budget.lists.values(list)
    .filter((value) => (filter.role === undefined || (value.roles ?? []).includes(filter.role)) && (filter.without === undefined || !(value.roles ?? []).includes(filter.without)))
    .map((value) => value.value);
}

/** The level of the tree a dimension of the ledger makes. */
export const levelOfDimension = (dimension: LedgerDimension): string => (dimension.kind === 'line' ? LINE_LEVEL : dimension.kind === 'item' ? ITEM_LEVEL : dimension.key);

/** The line of the hierarchy an item belongs to, when its level is the one the ledger names; '' otherwise. */
export function lineOfItem(ctx: VarianceContext, item: Rec | undefined): string {
  const work = ctx.budget.work;
  if (!work || !item || !ctx.lineEntity) return '';
  const line = lineOf(work, item);
  return line && line.level.entity === ctx.lineEntity ? line.id : '';
}

/** What names a line among those of its parent ("P-100 / 0332417130" reads "0332417130"). */
export function ownLineLabel(work: WorkContext, entity: string, id: string): string {
  const level = work.levels.find((candidate) => candidate.entity === entity);
  if (!level) return id;
  const full = lineLabel(work, { level, id });
  const chain = lineChain(work, { level, id });
  const parent = chain.length > 1 ? chain[chain.length - 2] : undefined;
  if (!parent) return full;
  const prefix = `${lineLabel(work, { level: parent.level, id: parent.rec.id })} / `;
  return full.startsWith(prefix) ? full.slice(prefix.length) : full;
}

/** What names an item under its line: the name of its type, else its title. */
export function ownItemLabel(work: WorkContext, item: Rec): string {
  const title = work.options.item.fields.title;
  return typeName(work, typeOfItem(work, item)) || (title ? textOf(item[title]) : '') || item.id;
}

/** How a value of a level of the tree is named; the pack words a line and an item its way. */
export function valueLabel(ctx: VarianceContext, level: string, value: string): string {
  const { budget, services } = ctx;
  const work = budget.work;
  if (level === LINE_LEVEL || level === ctx.lineDimension?.key) {
    // C-VAR-21: the adjustment of a total of the project belongs to no line.
    if (value === TOTAL_LINE) return services.i18n.t('variance.row.totalsLine');
    const name = work && ctx.lineEntity && budget.reader.table(ctx.lineEntity).get(value) ? ownLineLabel(work, ctx.lineEntity, value) : value;
    return services.i18n.t('variance.row.line', { name });
  }
  if (level === ITEM_LEVEL || level === ctx.itemDimension?.key) {
    const item = work ? budget.reader.table(work.options.item.entity).get(value) : undefined;
    if (!work || !item) return value;
    const line = lineOfItem(ctx, item);
    const name = ownItemLabel(work, item);
    return line !== '' && ctx.lineEntity ? services.i18n.t('variance.row.item', { line: ownLineLabel(work, ctx.lineEntity, line), name }) : services.i18n.t('variance.row.itemAlone', { name });
  }
  const dimension = dimensionOf(ctx, level);
  return dimension ? dimensionLabel(budget, dimension, value) || value : value;
}

/** R-VAR-08..11, C-VAR-16..19: the tree of the report: its levels, what is drawn, what is an adjustment, the order of each level. */
export function treeConfig(ctx: VarianceContext, projectId: string): TreeConfig {
  const { budget, options } = ctx;
  const keys = options.tree.levels ?? budget.options.tree?.levels ?? budget.options.ledger.dimensions.map((dimension) => dimension.key);
  const levels = keys.map((key) => { const dimension = dimensionOf(ctx, key); return dimension ? levelOfDimension(dimension) : key; });
  const listOrder = options.tree.listOrder ?? budget.options.tree?.listOrder ?? [];
  const adjustment = options.tree.adjustment;
  // R-VAR-10: the lines of the project in the order of their table, then the others sorted.
  const lineOrder = (): string[] => {
    const work = budget.work;
    const level = work?.levels.find((candidate) => candidate.entity === ctx.lineEntity);
    if (!work || !level) return [];
    const root = work.levels[0];
    return budget.reader.table(level.entity).all().filter((rec) => !root || lineChain(work, { level, id: rec.id })[0]?.rec.id === projectId).map((rec) => rec.id);
  };
  let lines: string[] | undefined;
  return {
    levels,
    gate: options.tree.gateDimension ? { dimension: options.tree.gateDimension, known: listValues(ctx, options.tree.gateDimension) } : undefined,
    adjustment: adjustment ? { dimension: adjustment.dimension, values: listValues(ctx, adjustment.dimension, { role: adjustment.role }), by: adjustment.by } : undefined,
    order(level, values) {
      if (level === LINE_LEVEL) {
        const none = values.filter((value) => value === '');
        const totals = values.filter((value) => value === TOTAL_LINE);
        return [...none, ...knownFirst(values.filter((value) => value !== '' && value !== TOTAL_LINE), (lines ??= lineOrder())), ...totals];
      }
      if (level === ITEM_LEVEL) {
        // R-VAR-10: the items by what names them (the original sorted them by their key: the part, then the name of the type), never by an identifier.
        const order = sortedValues(values.map((value) => `${valueLabel(ctx, ITEM_LEVEL, value)}\u0000${value}`));
        return order.map((key) => key.slice(key.lastIndexOf('\u0000') + 1));
      }
      return listOrder.includes(level) ? knownFirst(values, listValues(ctx, level)) : sortedValues(values);
    },
  };
}
