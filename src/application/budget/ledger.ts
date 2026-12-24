// Reading the ledger: the entries of a project as the rules see them, which
// ones are hidden (their item or their line was deleted: R-BUD-15), the label
// of a line. Writing goes through the use cases (entries.ts).
import { granularity, type LedgerEntry } from '../../domain/budget/entries';
import { scenarioNature, type LedgerDimension, type ScenarioNature } from '../../domain/budget/options';
import type { Rec } from '../../domain/model/records';
import { isMonthKey, type MonthKey } from '../../domain/util/dates';
import { clean, textOf } from '../../domain/util/text';
import { itemLabel, lineLabel, levelByKey } from '../../domain/work/model';
import type { BudgetContext } from './context';

export interface StoredEntry extends LedgerEntry {
  id: string;
  rec: Rec;
}

/** The entity a 'line' or 'item' dimension points at (the reference of its field). */
export function dimensionEntity(ctx: BudgetContext, dimension: LedgerDimension): string | undefined {
  if (dimension.kind === 'value') return undefined;
  const field = ctx.reader.entityDef(ctx.options.ledger.entity)?.fields.find((candidate) => candidate.key === dimension.field);
  return field?.ref ?? (dimension.kind === 'item' ? ctx.work?.options.item.entity : undefined);
}

export function dimsOfRec(ctx: BudgetContext, rec: Record<string, unknown>): Record<string, string> {
  const dims: Record<string, string> = {};
  for (const dimension of ctx.options.ledger.dimensions) dims[dimension.key] = clean(textOf(rec[dimension.field]));
  return dims;
}

/** R-BUD-15: an entry is hidden when the item or the line it sits on is deleted (or gone). */
export function isHiddenDims(ctx: BudgetContext, dims: Record<string, string>): boolean {
  for (const dimension of ctx.options.ledger.dimensions) {
    const id = dims[dimension.key];
    const entity = dimensionEntity(ctx, dimension);
    if (!entity || !id) continue;
    if (!ctx.reader.table(entity).get(id) || ctx.reader.isHidden(entity, id)) return true;
  }
  return false;
}

export function entryOfRec(ctx: BudgetContext, rec: Rec): StoredEntry {
  const { fields } = ctx.options.ledger;
  const dims = dimsOfRec(ctx, rec);
  const month = rec[fields.month];
  const amount = rec[fields.amount];
  return {
    id: rec.id, rec, scenario: textOf(rec[fields.scenario]), dims, month: isMonthKey(month) ? month : null,
    amount: typeof amount === 'number' ? amount : 0, version: fields.version ? textOf(rec[fields.version]) : '',
    order: fields.order ? textOf(rec[fields.order]) : '', hidden: isHiddenDims(ctx, dims),
  };
}

export const natureOf = (ctx: BudgetContext, scenario: unknown): ScenarioNature => scenarioNature(ctx.lists, ctx.options.scenarios, scenario);

/** True for a stored row of the computed scenario or one the engine derived: read by other ways (R-BUD-14). */
export function isDerivedRec(ctx: BudgetContext, rec: Rec): boolean {
  const { fields, sourceList, sourceRoles } = ctx.options.ledger;
  return !!(fields.source && sourceList && sourceRoles && ctx.lists.hasRole(sourceList, rec[fields.source], sourceRoles.derived));
}

export interface EntryQuery {
  /** Keep the entries of deleted items and lines (the level check reads them: R-BUD-07). */
  includeHidden?: boolean;
  scenario?: string;
}

/**
 * R-BUD-14: the entries of a project the budget reads: every row typed (the
 * stored copies of the computed scenario and what is not an entry of the
 * engine's source roles are left out).
 */
export function projectEntries(ctx: BudgetContext, projectId: string, query: EntryQuery = {}): StoredEntry[] {
  const { entity, fields, sourceList, sourceRoles } = ctx.options.ledger;
  const entries: StoredEntry[] = [];
  for (const rec of ctx.reader.table(entity).find(fields.project, projectId)) {
    if (natureOf(ctx, rec[fields.scenario]) === 'computed') continue;
    if (fields.source && sourceList && sourceRoles && !isBlankSource(rec[fields.source]) && !ctx.lists.hasRole(sourceList, rec[fields.source], sourceRoles.entered)
      && ctx.lists.hasRole(sourceList, rec[fields.source], 'adjustment')) continue;
    if (query.scenario !== undefined && clean(textOf(rec[fields.scenario])).toUpperCase() !== query.scenario.toUpperCase()) continue;
    const entry = entryOfRec(ctx, rec);
    if (entry.hidden && !query.includeHidden) continue;
    entries.push(entry);
  }
  return entries;
}

const isBlankSource = (value: unknown): boolean => clean(textOf(value)) === '';

/** How a line of the ledger is named: the labels of its dimensions, widest first ("MANAGED | TOOLING | P-100 / 0332"). */
export function dimensionLabel(ctx: BudgetContext, dimension: LedgerDimension, value: string): string {
  if (value === '') return '';
  if (dimension.kind === 'value') return dimension.list ? ctx.lists.label(dimension.list, value) || value : value;
  const entity = dimensionEntity(ctx, dimension);
  const rec = entity ? ctx.reader.table(entity).get(value) : undefined;
  if (!rec || !ctx.work) return value;
  if (dimension.kind === 'item') return itemLabel(ctx.work, rec);
  const level = ctx.work.levels.find((candidate) => candidate.entity === entity) ?? levelByKey(ctx.work, dimension.key);
  return level ? lineLabel(ctx.work, { level, id: rec.id }) : value;
}

export function lineText(ctx: BudgetContext, dims: Record<string, string>): string {
  return ctx.options.ledger.dimensions.map((dimension) => dimensionLabel(ctx, dimension, dims[dimension.key] ?? '')).filter((part) => part !== '').join(' | ');
}

/** The deepest dimension an entry holds. */
export const levelOf = (ctx: BudgetContext, entry: Pick<LedgerEntry, 'dims'>): LedgerDimension => ctx.options.ledger.dimensions[granularity(ctx.options, entry)]!;

export const monthOf = (value: unknown): MonthKey | null => (isMonthKey(value) ? value : null);
