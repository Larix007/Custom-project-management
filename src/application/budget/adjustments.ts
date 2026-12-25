// Reading the adjustment rows of the ledger (Tracker Dat_Adjustments,
// Bud_Adjustments.GroupEntries): the totals and subtotals typed over what the
// lines add up to. Every reader of the budget counts them (the grid, the
// variance, the snapshot of a version); the gestures that write them live in
// application/budget-adjust.
import { adjustmentKind, placedDims, placedSnapshot } from '../../domain/budget/adjustments';
import type { LedgerEntry } from '../../domain/budget/entries';
import type { ScenarioNature } from '../../domain/budget/options';
import type { Rec } from '../../domain/model/records';
import type { Cents } from '../../domain/util/money';
import { clean, textOf } from '../../domain/util/text';
import type { BudgetContext } from './context';
import { dimsOfRec, isHiddenDims, monthOf, natureOf } from './ledger';

export interface AdjustmentRow {
  id: string;
  rec: Rec;
  kind: 'total' | 'group';
  scenario: string;
  nature: ScenarioNature;
  /** The dimensions as stored. */
  dims: Record<string, string>;
  month: LedgerEntry['month'];
  amount: Cents;
  /** What the source reference holds: the scope of the total typed. */
  scope: string;
  /** The total typed; null when none reads. */
  target: Cents | null;
  reason: string;
  by: string;
  on: string;
}

/** True for a row of the ledger that holds an adjustment (its source says so). */
export function isAdjustmentRec(ctx: BudgetContext, rec: Record<string, unknown>): boolean {
  const { fields, sourceList } = ctx.options.ledger;
  const role = ctx.options.adjustments?.sourceRole;
  return !!(role && fields.source && sourceList && ctx.lists.hasRole(sourceList, rec[fields.source], role));
}

/** R-BUD-47, R-BUD-53: the adjustments of a project; those of a deleted line are left out (R-BUD-15). */
export function adjustmentRows(ctx: BudgetContext, projectId: string): AdjustmentRow[] {
  const adjustments = ctx.options.adjustments;
  if (!adjustments) return [];
  const { entity, fields, dimensions } = ctx.options.ledger;
  const category = dimensions.find((dimension) => dimension.key === adjustments.category);
  const line = dimensions.find((dimension) => dimension.kind === 'line');
  const rows: AdjustmentRow[] = [];
  // R-DAT-68, R-DAT-81 (Dat_Forecast.ProjectAdjustments): none is read for a deleted project.
  const root = ctx.work?.levels[0];
  if (root && ctx.reader.isHidden(root.entity, projectId)) return rows;
  for (const rec of ctx.reader.table(entity).find(fields.project, projectId)) {
    if (!isAdjustmentRec(ctx, rec)) continue;
    const dims = dimsOfRec(ctx, rec);
    const nature = natureOf(ctx, rec[fields.scenario]);
    const scope = fields.sourceReference ? clean(textOf(rec[fields.sourceReference])) : '';
    const reserved = !category || !category.list || !adjustments.adjustmentRole || ctx.lists.hasRole(category.list, dims[category.key], adjustments.adjustmentRole) || dims[category.key] === '';
    const kind = adjustmentKind(adjustments, nature, reserved, line ? dims[line.key] ?? '' : '', scope);
    if (!kind || isHiddenDims(ctx, dims)) continue;
    const amount = rec[fields.amount];
    const target = fields.target ? rec[fields.target] : null;
    rows.push({
      id: rec.id, rec, kind, scenario: textOf(rec[fields.scenario]), nature, dims, month: monthOf(rec[fields.month]), amount: typeof amount === 'number' ? amount : 0, scope,
      target: typeof target === 'number' ? target : null, reason: fields.comments ? clean(textOf(rec[fields.comments])) : '',
      by: adjustments.fields?.updatedBy ? clean(textOf(rec[adjustments.fields.updatedBy])) : '', on: adjustments.fields?.updatedOn ? textOf(rec[adjustments.fields.updatedOn]) : '',
    });
  }
  return rows;
}

/** An adjustment as an entry at its place in the rows (domain/budget/adjustments.placedDims). */
export const entryOfAdjustment = (ctx: BudgetContext, row: AdjustmentRow): LedgerEntry =>
  ({ id: row.id, scenario: row.scenario, dims: placedDims(ctx.options, row.kind, row.dims, row.scope), month: row.month, amount: row.amount, adjustment: row.kind });

/**
 * The dated adjustments as entries of the grid. Those of the computed scenario are part of the forecast
 * of the project (forecast.forecastEntries): a reader that holds it asks only for the others (`except`).
 */
export function adjustmentEntries(ctx: BudgetContext, projectId: string, options: { except?: ScenarioNature } = {}): LedgerEntry[] {
  return adjustmentRows(ctx, projectId).filter((row) => row.month !== null && row.nature !== options.except).map((row) => entryOfAdjustment(ctx, row));
}

/** An entry of the snapshot scenario at its place in the rows: the copy of an adjustment of the computed total sits beside the lines, as the adjustment does. */
export function placedEntry(ctx: BudgetContext, entry: LedgerEntry): LedgerEntry {
  const adjustments = ctx.options.adjustments;
  if (!adjustments?.category || !adjustments.adjustmentRole || natureOf(ctx, entry.scenario) !== 'snapshot') return entry;
  const category = ctx.options.ledger.dimensions.find((dimension) => dimension.key === adjustments.category);
  const reserved = !!category?.list && ctx.lists.hasRole(category.list, entry.dims[category.key], adjustments.adjustmentRole);
  const dims = placedSnapshot(ctx.options, reserved, entry.dims);
  return dims === entry.dims ? entry : { ...entry, dims };
}
