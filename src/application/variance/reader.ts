// What the report reads of a project (R-VAR-01..05, R-VAR-21, R-VAR-27..30):
// the entries of the three slots at the version of reference, the versions of
// the baseline, the orders, and the progress of the work items at the end of
// the status month. Reading only: the report never writes an amount.
import { windowOf } from '../../domain/budget/forecast';
import type { LedgerEntry } from '../../domain/budget/entries';
import { TOTAL_LINE } from '../../domain/budget/options';
import { effective } from '../../domain/data/effective';
import type { Rec } from '../../domain/model/records';
import type { MonthKey } from '../../domain/util/dates';
import { parseNumber } from '../../domain/util/numbers';
import { clean, normalizeCode, textOf } from '../../domain/util/text';
import { addItem, newProgressIndex, type ProgressIndex } from '../../domain/variance/earned';
import { chosenVersion, type Slot, type VarEntry, type VersionInfo } from '../../domain/variance/entries';
import { frac, ONE, ZERO, type Frac } from '../../domain/variance/frac';
import type { OrderInput } from '../../domain/variance/orders';
import { isCancelled, isDone } from '../../domain/work/status';
import { rootIdOf, statusContext } from '../../domain/work/model';
import { countsInBudget, kindOfItem, leadOfItem, type ProjectForecast } from '../budget/forecast';
import { entryOfRec, natureOf } from '../budget/ledger';
import { isOrderClosed, linesOfOrder } from '../budget/orders';
import { revisionsOf } from '../planning/revisions';
import { planningOptions } from '../planning/context';
import { lineOfItem, listValues, type VarianceContext } from './context';

/** The role of the source of a stored adjustment (the difference between a total typed and what its lines add up to). */
const ADJUSTMENT_ROLE = 'adjustment';
const adjustmentRole = (ctx: VarianceContext): string => ctx.budget.options.adjustments?.sourceRole ?? ADJUSTMENT_ROLE;

/** The pack keeps versions of its baseline: the ledger names one on its rows and the planning keeps their state. */
export function hasVersions(ctx: VarianceContext): boolean {
  return !!ctx.budget.options.ledger.fields.version && !!planningOptions(ctx.services).revisions;
}

/** R-VAR-02: the versions of the baseline of a project, with their state. */
export function versionsOf(ctx: VarianceContext, projectId: string): VersionInfo[] {
  return hasVersions(ctx) ? revisionsOf(ctx.services, projectId).filter((version) => version.number > 0) : [];
}

/**
 * How the rows of the ledger name a version of the baseline: by the record of
 * the version (a reference) or by its number. Empty for version 0: no row.
 */
function versionMarks(ctx: VarianceContext, projectId: string, version: number): Set<string> {
  const marks = new Set<string>();
  const revisions = planningOptions(ctx.services).revisions;
  if (version <= 0 || !revisions) return marks;
  marks.add(String(version));
  for (const rec of ctx.budget.reader.table(revisions.entity).find(revisions.fields.project, projectId)) {
    if (chosenVersion(parseNumber(rec[revisions.fields.version]) ?? rec[revisions.fields.version]) === version) marks.add(rec.id);
  }
  return marks;
}

function isAdjustmentRec(ctx: VarianceContext, rec: Rec): boolean {
  const { fields, sourceList } = ctx.budget.options.ledger;
  return !!(fields.source && sourceList && ctx.budget.lists.hasRole(sourceList, rec[fields.source], adjustmentRole(ctx)));
}

/** C-VAR-21: the adjustment of a total of the project: it belongs to no line of the hierarchy. */
function isTotalScope(ctx: VarianceContext, rec: Rec): boolean {
  const scope = ctx.budget.options.adjustments?.scopes.total;
  const field = ctx.budget.options.ledger.fields.sourceReference;
  return !!scope && !!field && normalizeCode(textOf(rec[field])) === normalizeCode(scope);
}

function toEntry(ctx: VarianceContext, slot: Slot, entry: Pick<LedgerEntry, 'dims' | 'month' | 'amount' | 'order'>): VarEntry {
  const item = ctx.itemDimension ? entry.dims[ctx.itemDimension.key] ?? '' : '';
  const ownLine = ctx.lineDimension ? entry.dims[ctx.lineDimension.key] ?? '' : '';
  const work = ctx.budget.work;
  const line = ownLine !== '' || item === '' || !work ? ownLine : lineOfItem(ctx, ctx.budget.reader.table(work.options.item.entity).get(item));
  return { slot, dims: entry.dims, line, item, onItem: item !== '' && ownLine === '', month: entry.month, amount: entry.amount, order: normalizeCode(entry.order ?? '') };
}

/**
 * R-VAR-04, R-BUD-47: an adjustment of the computed scenario comes on the
 * adjustment line of its type, without item nor line, whatever it adjusts:
 * the baseline taken from the forecast records it the same way.
 */
function adjustmentDims(ctx: VarianceContext, dims: Record<string, string>): Record<string, string> {
  const adjustment = ctx.options.tree.adjustment;
  if (!adjustment) return dims;
  const reserved = listValues(ctx, adjustment.dimension, { role: adjustment.role })[0];
  if (reserved === undefined) return dims;
  const kept: Record<string, string> = {};
  for (const dimension of ctx.budget.options.ledger.dimensions) kept[dimension.key] = '';
  kept[adjustment.dimension] = reserved;
  if (adjustment.by) kept[adjustment.by] = dims[adjustment.by] ?? '';
  return kept;
}

/**
 * R-VAR-03, R-VAR-04: the entries of a project at a version of the baseline:
 * every actual, the baseline of that version (all of it when the pack keeps
 * no version), the computed forecast and its stored adjustments. The rows of
 * a deleted item or line are left out (R-BUD-15).
 */
export function entriesOf(ctx: VarianceContext, projectId: string, version: number, forecast: ProjectForecast | undefined): VarEntry[] {
  const { budget } = ctx;
  const { entity, fields } = budget.options.ledger;
  const versioned = hasVersions(ctx);
  const marks = versioned ? versionMarks(ctx, projectId, version) : new Set<string>();
  const entries: VarEntry[] = [];
  for (const rec of budget.reader.table(entity).find(fields.project, projectId)) {
    const nature = natureOf(budget, rec[fields.scenario]);
    if (nature === 'plain') continue;
    if (nature === 'computed' && !isAdjustmentRec(ctx, rec)) continue;
    const entry = entryOfRec(budget, rec);
    if (entry.hidden) continue;
    // C-VAR-21: the adjustment of a total of the project belongs to no line: it sits apart, after the lines.
    const placed = (slot: 'actual' | 'baseline'): VarEntry => {
      const stored = toEntry(ctx, slot, entry);
      return isAdjustmentRec(ctx, rec) && isTotalScope(ctx, rec) ? { ...stored, line: TOTAL_LINE, item: '', onItem: false } : stored;
    };
    // R-VAR-04: an adjustment of the actual keeps its line.
    if (nature === 'actual') entries.push(placed('actual'));
    else if (nature === 'snapshot') {
      if (!versioned || marks.has(clean(entry.version))) entries.push(placed('baseline'));
    } else entries.push({ slot: 'forecast', dims: adjustmentDims(ctx, entry.dims), line: '', item: '', onItem: false, month: entry.month, amount: entry.amount, order: '' });
  }
  // The computed forecast: one entry per item and month (the stored adjustments were read above).
  const itemKey = ctx.itemDimension?.key;
  for (const entry of forecast?.entries ?? []) {
    if (itemKey && (entry.dims[itemKey] ?? '') === '') continue;
    entries.push(toEntry(ctx, 'forecast', entry));
  }
  return entries;
}

/** The living work items of a project, in the order of their table. */
export function itemsOfProject(ctx: VarianceContext, projectId: string): Rec[] {
  const work = ctx.budget.work;
  if (!work) return [];
  const entity = work.options.item.entity;
  return ctx.budget.reader.table(entity).all().filter((item) => rootIdOf(work, item) === projectId && !ctx.budget.reader.isHidden(entity, item.id));
}

/** R-VAR-05: the cancelled items of a project. */
export function cancelledItems(ctx: VarianceContext, items: readonly Rec[]): Set<string> {
  const work = ctx.budget.work;
  if (!work) return new Set();
  const status = statusContext(work);
  return new Set(items.filter((item) => isCancelled(status, item[work.options.item.fields.status])).map((item) => item.id));
}

/** C-VAR-35: a progress entered on an item, 0 to 100, as an exact share; null when the field is empty or does not read. */
function enteredProgress(ctx: VarianceContext, item: Rec): Frac | null {
  const field = ctx.options.progressField;
  if (!field) return null;
  const value = parseNumber(item[field]);
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (value <= 0) return ZERO;
  if (value >= 100) return ONE;
  return frac(Math.round(value * 10000), 1000000);
}

/** R-VAR-27, R-VAR-29: the progress of every living item of the project at the end of the status month. */
export function progressIndex(ctx: VarianceContext, items: readonly Rec[], statusMonth: MonthKey, chosen: boolean): ProgressIndex {
  const index = newProgressIndex(statusMonth, chosen);
  const work = ctx.budget.work;
  if (!work) return index;
  const fields = work.options.item.fields;
  const status = statusContext(work);
  for (const item of items) {
    const counts = countsInBudget(ctx.budget, item);
    const lead = leadOfItem(ctx.budget, item);
    addItem(index, item.id, {
      counts, completed: counts && isDone(status, item[fields.status]),
      window: windowOf(item[fields.end], lead),
      completedWindow: fields.completedOn ? windowOf(item[fields.completedOn], lead) : null,
      mode: kindOfItem(ctx.budget, item), entered: enteredProgress(ctx, item),
    });
  }
  return index;
}

/** A value as it reads on a row: a reference by the business key of its record (the supplier number), else by its title. */
function referenceText(ctx: VarianceContext, entity: string, field: string, value: unknown): string {
  const { reader } = ctx.budget;
  const id = clean(textOf(value));
  const def = reader.entityDef(entity)?.fields.find((candidate) => candidate.key === field);
  if (id === '' || def?.kind !== 'ref' || !def.ref) return id;
  const target = reader.table(def.ref).get(id);
  const targetDef = reader.entityDef(def.ref);
  if (!target || !targetDef) return id;
  const names = targetDef.businessKey ?? (targetDef.titleField ? [targetDef.titleField] : []);
  return names.map((name) => clean(textOf(target[name]))).filter((part) => part !== '').join(' / ') || id;
}

/**
 * R-VAR-21: the orders of a project, in the order of their table, each with
 * the lines of the hierarchy it covers (a line whose record is gone is left
 * out). Null when the pack has no order or their tables cannot be read.
 */
export function ordersOf(ctx: VarianceContext, projectId: string, fallbackCurrency: string): OrderInput[] | null {
  const { budget } = ctx;
  const orders = budget.options.orders;
  if (!orders || !budget.reader.entityDef(orders.entity) || !budget.reader.entityDef(orders.lines.entity)) return null;
  const amount = (value: unknown): number => (typeof value === 'number' ? value : 0);
  return budget.reader.table(orders.entity).find(orders.fields.project, projectId)
    .filter((order) => !budget.reader.isHidden(orders.entity, order.id))
    .map((order): OrderInput => ({
      id: order.id, number: clean(textOf(order[orders.fields.number])), key: normalizeCode(textOf(order[orders.fields.number])),
      supplier: orders.fields.supplier ? referenceText(ctx, orders.entity, orders.fields.supplier, order[orders.fields.supplier]) : '',
      // C-VAR-10: an order without a currency reads as its field says (what it inherits, what an empty value stands for).
      currency: (orders.fields.currency ? clean(textOf(effective(budget.reader, budget.settings, orders.entity, order, orders.fields.currency))).toUpperCase() : '') || fallbackCurrency,
      open: !isOrderClosed(budget, order), amount: amount(order[orders.fields.amount]),
      lines: linesOfOrder(budget.reader, orders, order.id)
        .filter((line) => !budget.reader.isHidden(orders.lines.entity, line.id))
        .map((line) => ({ line: textOf(line[orders.lines.fields.line]), amount: amount(line[orders.lines.fields.amount]) }))
        .filter((line) => line.line !== '' && (!ctx.lineEntity || (!!budget.reader.table(ctx.lineEntity).get(line.line) && !budget.reader.isHidden(ctx.lineEntity, line.line)))),
    }));
}
