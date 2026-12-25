// The computed scenario (R-BUD-27..38, R-DAT-58..67, R-DAT-70): what each
// work item of a project costs, month by month, in the currency of the item,
// then in the currency of the project. Nothing is stored: the entries are
// computed from the items each time something they read has changed.
import { missingRateRefusal, normalizedCode, retainedCurrency } from '../../domain/budget/currency';
import { suggestValue, type LedgerEntry } from '../../domain/budget/entries';
import { convertedAmounts, hasBudgetAmount, itemAmounts, type ConvertedSpread, type ManualLine, type SpreadResult } from '../../domain/budget/forecast';
import { needsReview } from '../../domain/budget/manual';
import { scenarioValue, spreadKindOf, type LedgerDimension } from '../../domain/budget/options';
import type { SpreadKind } from '../../domain/budget/spread';
import { effective } from '../../domain/data/effective';
import { isEmptyValue } from '../../domain/data/values';
import type { Rec, Refusal } from '../../domain/model/records';
import { conversionFactor, parseRate, type Factor, type Rate } from '../../domain/util/decimal';
import { diffDays, isMonthKey, parseDate } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean, textOf } from '../../domain/util/text';
import { effectiveLead } from '../../domain/work/dates';
import { defaultLeadOf, itemLabel, typeName, typeOfItem } from '../../domain/work/model';
import { isCancelled } from '../../domain/work/status';
import { statusContext } from '../../domain/work/model';
import { adjustmentRows, entryOfAdjustment, type AdjustmentRow } from './adjustments';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';

const cents = (value: unknown): Cents | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** R-DAT-51: the default (pivot) currency of the workspace. */
export function defaultCurrency(ctx: BudgetContext): string {
  const currencies = ctx.options.currencies;
  if (!currencies) return '';
  // An empty setting reads as the first protected code (the currency the pack delivers as its default).
  return normalizedCode(ctx.settings.get(currencies.defaultSetting, '')) || normalizedCode(currencies.protectedCodes?.[0]);
}

/** R-DAT-54: the rate of a currency towards the default one: always 1 for the default currency; null without a rate. */
export function rateOf(ctx: BudgetContext, code: string): Rate | null {
  const currencies = ctx.options.currencies;
  if (!currencies) return null;
  if (normalizedCode(code) === defaultCurrency(ctx)) return parseRate('1');
  const rec = ctx.reader.table(currencies.entity).get(normalizedCode(code)) ?? ctx.reader.table(currencies.entity).all().find((candidate) => normalizedCode(candidate.id) === normalizedCode(code));
  return rec ? parseRate(rec[currencies.fields.rate]) : null;
}

/** R-DAT-55: the factor from a currency to another, or the codes without a rate. */
export function factorBetween(ctx: BudgetContext, from: string, to: string): { factor: Factor | null; missing: string[] } {
  if (normalizedCode(from) === normalizedCode(to)) return { factor: conversionFactor(from, null, to, null), missing: [] };
  const fromRate = rateOf(ctx, from);
  const toRate = rateOf(ctx, to);
  const missing = [fromRate === null ? normalizedCode(from) : '', toRate === null ? normalizedCode(to) : ''].filter((code) => code !== '');
  return { factor: conversionFactor(from, fromRate, to, toRate), missing };
}

/** R-DAT-56: the budget currency of a project: its own, else the default one. */
export function projectCurrency(ctx: BudgetContext, projectId: string): string {
  const root = ctx.work?.levels[0];
  const field = ctx.options.currencies?.projectField;
  const project = root ? ctx.reader.table(root.entity).get(projectId) : undefined;
  const own = project && field && root ? effective(ctx.reader, ctx.settings, root.entity, project, field) : '';
  return retainedCurrency(own, '', defaultCurrency(ctx));
}

/** R-DAT-56: the currency of an item: its own, else the one of its project, else the default one. */
export function itemCurrency(ctx: BudgetContext, item: Rec, projectId: string): string {
  const field = ctx.options.forecast?.fields.currency;
  return retainedCurrency(field ? item[field] : '', projectCurrency(ctx, projectId), defaultCurrency(ctx));
}

/**
 * R-BUD-02, R-BUD-03: the value an item brings to a dimension: its own when
 * the list knows it, else the default of its type, else the one the name of
 * its type suggests, else the default of the list.
 */
export function retainedValue(ctx: BudgetContext, item: Rec, dimension: LedgerDimension): string {
  const work = ctx.work!;
  const field = ctx.options.forecast?.fields.dimensions?.[dimension.key];
  const list = dimension.list;
  const known = (value: unknown): string | undefined => {
    if (isEmptyValue(value)) return undefined;
    if (!list) return textOf(value);
    const resolved = ctx.lists.resolve(list, value);
    return resolved !== undefined && !ctx.lists.hasRole(list, resolved, 'reserved') ? resolved : undefined;
  };
  if (!field) return '';
  const own = known(item[field]);
  if (own !== undefined) return own;
  const def = ctx.reader.entityDef(work.options.item.entity)?.fields.find((candidate) => candidate.key === field);
  const inherited = known(effective(ctx.reader, ctx.settings, work.options.item.entity, { ...item, [field]: null }, field));
  const fromType = def?.inherit?.some((step) => 'via' in step) ? known(inheritedOnly(ctx, item, field)) : undefined;
  if (fromType !== undefined) return fromType;
  if (ctx.options.forecast?.suggestFromTypeName === dimension.key && list) {
    const candidates = ctx.lists.values(list).filter((value) => !value.roles.includes('reserved') && !value.roles.includes('default')).map((value) => value.value);
    const suggested = suggestValue(typeName(work, typeOfItem(work, item)), candidates);
    if (suggested !== '') return suggested;
  }
  return inherited ?? (list ? ctx.lists.withRole(list, 'default')[0]?.value ?? '' : '');
}

/** What the references of the field give (the default of the type), without what an empty value stands for. */
function inheritedOnly(ctx: BudgetContext, item: Rec, field: string): unknown {
  const entity = ctx.work!.options.item.entity;
  const def = ctx.reader.entityDef(entity);
  for (const step of def?.fields.find((candidate) => candidate.key === field)?.inherit ?? []) {
    if (!('via' in step)) continue;
    const link = def?.fields.find((candidate) => candidate.key === step.via);
    const target = link?.ref ? ctx.reader.table(link.ref).get(textOf(item[step.via])) : undefined;
    const value = target && link?.ref ? effective(ctx.reader, ctx.settings, link.ref, target, step.field) : undefined;
    if (!isEmptyValue(value)) return value;
  }
  return undefined;
}

export const kindOfItem = (ctx: BudgetContext, item: Record<string, unknown>): SpreadKind =>
  spreadKindOf(ctx.lists, ctx.options.forecast, ctx.options.forecast?.fields.mode ? item[ctx.options.forecast.fields.mode] : undefined);

/** R-DAT-76: the manual lines of an item: a month and an amount, else a percentage; the amount wins. */
export function manualLines(ctx: BudgetContext, itemId: string): (ManualLine & { rec: Rec })[] {
  const spread = ctx.options.forecast?.spread;
  if (!spread || !ctx.reader.entityDef(spread.entity)) return [];
  const lines: (ManualLine & { rec: Rec })[] = [];
  for (const rec of ctx.reader.table(spread.entity).find(spread.fields.item, itemId)) {
    const month = rec[spread.fields.month];
    if (!isMonthKey(month)) continue;
    const amount = cents(rec[spread.fields.amount]);
    const percent = spread.fields.percent ? rec[spread.fields.percent] : undefined;
    if (amount !== null) lines.push({ month, value: amount, percent: false, rec });
    else if (!isEmptyValue(percent)) lines.push({ month, value: percent, percent: true, rec });
  }
  return lines;
}

/** R-BUD-28: an item counts unless it is deleted or cancelled (a completed one stays). */
export function countsInBudget(ctx: BudgetContext, item: Rec): boolean {
  const work = ctx.work!;
  return !ctx.reader.isHidden(work.options.item.entity, item.id) && !isCancelled(statusContext(work), item[work.options.item.fields.status]);
}

/** R-BUD-27..36: what an item costs by month, in its own currency. */
/**
 * R-BUD-30: the days the cost of an item spreads over before its end: its lead
 * time (else the default of its type); for an item that has a start date and
 * no lead time, the days from its start to its end.
 */
export function leadOfItem(ctx: BudgetContext, item: Rec): number | null {
  const work = ctx.work!;
  const fields = work.options.item.fields;
  if (!fields.leadTime && fields.start) {
    const start = parseDate(item[fields.start]);
    const end = parseDate(item[fields.end]);
    if (start && end && start <= end) return diffDays(start, end);
  }
  return effectiveLead(fields.leadTime ? item[fields.leadTime] : undefined, defaultLeadOf(work, item));
}

export function itemSpread(ctx: BudgetContext, item: Rec): SpreadResult {
  const work = ctx.work!;
  const forecast = ctx.options.forecast!;
  const fields = work.options.item.fields;
  const kind = kindOfItem(ctx, item);
  return itemAmounts({
    counts: countsInBudget(ctx, item), cost: cents(item[forecast.fields.cost]), kind, end: item[fields.end],
    leadDays: leadOfItem(ctx, item),
    lines: kind === 'manual' ? manualLines(ctx, item.id) : undefined, countsRemainingDays: forecast.countsRemainingDays,
  });
}

export interface ForecastItem {
  item: Rec;
  dims: Record<string, string>;
  currency: string;
  /** In the currency of the item. */
  spread: SpreadResult;
  /** In the currency of the project; null when a rate is missing (the item is left out and named: R-BUD-38). */
  converted: ConvertedSpread | null;
  missing: string[];
}

export interface ProjectForecast {
  project: string;
  currency: string;
  items: ForecastItem[];
  /**
   * The computed part: one entry per item and month of an amount, plus one without month for what
   * is not dated (R-BUD-36). The forecast of the project is this AND `adjustments`: `forecastEntries`.
   */
  entries: LedgerEntry[];
  /**
   * R-BUD-47, R-BUD-53 (Dat_Forecast.ProjectEntries, V-222, V-271): the stored adjustments of the computed
   * scenario, the totals and the subtotals typed, as entries at their place in the rows, in the order
   * of the table. They belong to the forecast of the project: every reader counts them.
   */
  adjustments: LedgerEntry[];
  /** The rows of the ledger `adjustments` is read from, in the same order. */
  adjustmentRows: AdjustmentRow[];
  /** The items left out for want of a rate: "P-100 / 0332 - Design (CAD)". */
  noRate: { item: string; label: string; codes: string[] }[];
  /** R-DAT-69: the living items in the manual mode whose lines are to review (percentages beyond 100, a negative line). */
  review: string[];
}

function compute(ctx: BudgetContext, projectId: string): ProjectForecast {
  const result: ProjectForecast = { project: projectId, currency: projectCurrency(ctx, projectId), items: [], entries: [], adjustments: [], adjustmentRows: [], noRate: [], review: [] };
  // The adjustments first: they are stored, and count even when no item computes anything.
  result.adjustmentRows = adjustmentRows(ctx, projectId).filter((row) => row.nature === 'computed' && row.month !== null);
  result.adjustments = result.adjustmentRows.map((row) => entryOfAdjustment(ctx, row));
  const work = ctx.work;
  const forecast = ctx.options.forecast;
  const root = work?.levels[0];
  const scenario = scenarioValue(ctx.lists, ctx.options.scenarios, 'computed');
  if (!work || !forecast || !root?.workItemField || scenario === undefined || ctx.reader.isHidden(root.entity, projectId)) return result;
  const itemDimension = ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  // In the order of the table, whatever was written last.
  for (const item of ctx.reader.table(work.options.item.entity).all()) {
    if (textOf(item[root.workItemField]) !== projectId) continue;
    // R-DAT-69: only the living items in the manual mode that hold lines are looked at.
    if (kindOfItem(ctx, item) === 'manual' && !ctx.reader.isHidden(work.options.item.entity, item.id) && needsReview(manualLines(ctx, item.id))) result.review.push(item.id);
    if (!hasBudgetAmount(countsInBudget(ctx, item), cents(item[forecast.fields.cost]), kindOfItem(ctx, item))) continue;
    const spread = itemSpread(ctx, item);
    if (spread.months.length === 0 && spread.notDated === 0) continue;
    const dims: Record<string, string> = {};
    for (const dimension of ctx.options.ledger.dimensions) dims[dimension.key] = dimension.kind === 'value' ? retainedValue(ctx, item, dimension) : '';
    if (itemDimension) dims[itemDimension.key] = item.id;
    const currency = itemCurrency(ctx, item, projectId);
    const { factor, missing } = factorBetween(ctx, currency, result.currency);
    const converted = factor ? convertedAmounts(spread, factor) : null;
    result.items.push({ item, dims, currency, spread, converted, missing });
    if (!converted) {
      result.noRate.push({ item: item.id, label: `${itemLabel(work, item)} (${missing.join(', ')})`, codes: missing });
      continue;
    }
    for (const month of converted.months) result.entries.push({ id: `${item.id}:${month.month}`, scenario, dims, month: month.month, amount: month.amount });
    if (converted.notDated !== 0) result.entries.push({ id: `${item.id}:`, scenario, dims, month: null, amount: converted.notDated });
  }
  return result;
}

const cache = new WeakMap<object, { revision: number; unsubscribe: () => void; byProject: Map<string, ProjectForecast> }>();

/** R-DAT-70: the computed scenario of a project, kept until something in the workspace changes. */
export function projectForecast(services: BudgetServices, projectId: string): ProjectForecast | undefined {
  const ctx = budgetContext(services);
  if (!ctx) return undefined;
  let held = cache.get(services.store);
  if (!held) {
    const fresh = { revision: 0, byProject: new Map<string, ProjectForecast>(), unsubscribe: (): void => undefined };
    fresh.unsubscribe = services.store.subscribe(() => { fresh.revision += 1; fresh.byProject.clear(); });
    cache.set(services.store, fresh);
    held = fresh;
  }
  let found = held.byProject.get(projectId);
  if (!found) held.byProject.set(projectId, (found = compute(ctx, projectId)));
  return found;
}

/**
 * Dat_Forecast.ProjectEntries: the forecast of a project as every reader counts it: what its items
 * compute, then its stored adjustments (the totals, then the subtotals: V-222, V-271). `adjustments:
 * false` is the computed part alone (its `withAdjustments False`: the copy at the save, the cost view).
 */
export function forecastEntries(forecast: ProjectForecast | undefined, options: { adjustments?: boolean } = {}): LedgerEntry[] {
  if (!forecast) return [];
  return options.adjustments === false ? forecast.entries : [...forecast.entries, ...forecast.adjustments];
}

/** The computed scenario read through a transaction (nothing cached). */
export const forecastThrough = (ctx: BudgetContext, projectId: string): ProjectForecast => compute(ctx, projectId);

/** R-DAT-67: what the form of an item shows: what it costs in the currency of its project, the months, what is not dated; or why not. */
export function itemTotals(ctx: BudgetContext, item: Rec, projectId: string): { retained: Cents; spreadTotal: Cents; notDated: Cents; problem?: Refusal; currency: string } {
  const spread = itemSpread(ctx, item);
  const currency = projectCurrency(ctx, projectId);
  const { factor, missing } = factorBetween(ctx, itemCurrency(ctx, item, projectId), currency);
  if (!factor) return { retained: 0, spreadTotal: 0, notDated: 0, problem: missingRateRefusal(missing), currency };
  const converted = convertedAmounts(spread, factor);
  const spreadTotal = converted.months.reduce((total, month) => total + month.amount, 0);
  return { retained: Math.max(converted.convertedTarget, spreadTotal + converted.notDated), spreadTotal, notDated: converted.notDated, currency };
}

export { clean };
