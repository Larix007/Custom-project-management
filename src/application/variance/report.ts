// The variance report of a project as a use case (F-VAR-01, R-VAR-03..05,
// R-VAR-38, R-VAR-45, R-VAR-47, R-VAR-48): every measure is computed from the
// ledger, the forecast and the work items each time the report is asked for —
// nothing of it is stored, so it follows every change of what it reads.
import { monthLabel } from '../../domain/budget/periods';
import { monthKey, type MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { monthRows, undatedTotals, type MonthRecord } from '../../domain/variance/alerts';
import { curveMonths, varianceBars, type BarDatum, type CurvePoint } from '../../domain/variance/charts';
import { budgetChanges, indicators, noBudgetChanges, originalVersion } from '../../domain/variance/cost';
import { effectiveStatusMonth, measures } from '../../domain/variance/earned';
import { baselineTotal, isCancelledActual, referenceVersion, totalsOf, withCancelledActuals, type Reference, type VarEntry } from '../../domain/variance/entries';
import { buildLines, knownFirst, sortedValues } from '../../domain/variance/lines';
import { buildCommitments } from '../../domain/variance/orders';
import { amountText, PLAIN_SIGNS, type Report, type Signs } from '../../domain/variance/report';
import { buildReport } from '../../domain/variance/sections-more';
import type { ReportData, Words } from '../../domain/variance/sections';
import { budgetToday } from '../budget/context';
import { defaultCurrency, projectCurrency, projectForecast } from '../budget/forecast';
import { dimensionOf, listValues, treeConfig, valueLabel, varianceContext, type VarianceContext, type VarianceServices } from './context';
import { monthEvents } from './events';
import { limitsOf, readFilters, type VarianceFilters } from './filters';
import { cancelledItems, entriesOf, hasVersions, itemsOfProject, ordersOf, progressIndex, versionsOf } from './reader';

export interface ReportRequest {
  /** The title of the report: the label of its view. */
  title?: string;
  /** The filters; those stored when absent. */
  filters?: VarianceFilters;
  /** The signs of the numbers of the reader; a comma and a point by default. */
  signs?: Signs;
}

export interface VarianceResult {
  ctx: VarianceContext;
  projectId: string;
  filters: VarianceFilters;
  /** R-VAR-02: the version shown, and the one asked for when the project does not have it. */
  reference: Reference;
  data: ReportData;
  report: Report;
  /** The entries the measures were computed from (the actuals of cancelled items counted in the estimate). */
  entries: readonly VarEntry[];
  curve: CurvePoint[];
  bars: BarDatum[];
}

/** How the report names things, in the language of the reader. */
export function wordsOf(ctx: VarianceContext, signs: Signs = PLAIN_SIGNS): Words {
  const { i18n } = ctx.services;
  const levelDimension = dimensionOf(ctx, ctx.options.levelDimension);
  const monthNames = i18n.t('variance.monthNames').split(',').map((name) => name.trim());
  return {
    say: (key, params) => i18n.t(key, params),
    money: (cents: Cents) => amountText(cents, signs),
    // The twelve short names of the months are a text like any other: the language of the reader, or a label of the pack.
    month: (month: MonthKey) => monthLabel(month, monthNames.length === 12 ? monthNames : undefined),
    value: (level, value) => valueLabel(ctx, level, value),
    levelValue: (value) => (levelDimension ? valueLabel(ctx, levelDimension.key, value) : value),
  };
}

/** R-VAR-47: the items left out of the forecast for want of a rate: the first ones named, the others counted. */
function noRateText(ctx: VarianceContext, labels: readonly string[]): string {
  if (labels.length === 0) return '';
  const { i18n } = ctx.services;
  const max = ctx.options.caps.noRate;
  return i18n.t('variance.info.noRate', {
    names: labels.slice(0, max).join('; '), others: labels.length > max ? i18n.t('variance.info.noRateOthers', { count: labels.length - max }) : '',
  });
}

/** The S-curve: the measures of the project at the end of each month, the earned value and the actual up to the status month only. */
function curveOf(ctx: VarianceContext, entries: readonly VarEntry[], items: ReturnType<typeof itemsOfProject>, statusMonth: MonthKey, baseline: boolean): CurvePoint[] {
  return curveMonths(entries, statusMonth).map((month) => {
    const level = measures(entries, progressIndex(ctx, items, month, false), baseline, undefined, []).levels[0]!;
    const past = month <= statusMonth;
    return { month, pv: baseline ? level.pv : null, ev: baseline && past ? level.ev : null, ac: past ? level.ac : null };
  });
}

/**
 * F-VAR-01: the report of a project. Undefined when the pack has no report or
 * the project is gone.
 */
export function varianceReport(services: VarianceServices, projectId: string, request: ReportRequest = {}): VarianceResult | undefined {
  const ctx = varianceContext(services);
  const root = ctx?.budget.work?.levels[0];
  if (!ctx || !root) return undefined;
  const project = ctx.budget.reader.table(root.entity).get(projectId);
  if (!project || ctx.budget.reader.isHidden(root.entity, projectId)) return undefined;
  const { budget, options } = ctx;
  const filters = request.filters ?? readFilters(ctx);
  const words = wordsOf(ctx, request.signs);
  const today = budgetToday(services, budget);

  // R-VAR-02: the version of reference.
  const versioned = hasVersions(ctx);
  const versions = versionsOf(ctx, projectId);
  const reference = versioned ? referenceVersion(filters.version, versions) : { version: 0 };
  const baseline = !versioned || reference.version !== 0;

  // R-VAR-03..05: the entries; the actuals of cancelled items count in the estimate.
  const forecast = projectForecast(services, projectId);
  const currency = forecast?.currency ?? projectCurrency(budget, projectId);
  const raw = entriesOf(ctx, projectId, reference.version, forecast);
  const items = itemsOfProject(ctx, projectId);
  const cancelled = cancelledItems(ctx, items);
  const isCancelled = (id: string): boolean => cancelled.has(id);
  const counted = withCancelledActuals(raw, isCancelled);
  const entries = counted.entries;
  const totals = totalsOf(entries);

  const levelValues = listValues(ctx, options.levelDimension, { without: 'reserved' });
  const original = originalVersion(versions);
  const changes = versioned
    ? budgetChanges(versions, reference.version, original === reference.version ? totals.baseline : baselineTotal(entriesOf(ctx, projectId, original, undefined)))
    : noBudgetChanges();

  // R-VAR-21: the orders, when the pack has some and the report shows them.
  const orders = options.sections.includes('orders') || options.sections.includes('commitments')
    ? ordersOf(ctx, projectId, budget.options.currencies ? defaultCurrency(budget) : currency) : null;

  // R-VAR-26..35: the earned value at the end of the status month.
  const statusMonth = effectiveStatusMonth(filters.statusMonth, today);
  const showsEarned = options.sections.includes('earned');
  const earned = showsEarned ? measures(entries, progressIndex(ctx, items, statusMonth, filters.statusMonth !== null), baseline, options.levelDimension, levelValues) : null;

  // R-VAR-38: the months: the baseline and the actual as stored, the forecast with the actuals of cancelled items in their month.
  const monthly: MonthRecord[] = raw.map((entry) => ({ slot: entry.slot, month: entry.month, amount: entry.amount }));
  for (const entry of raw) if (isCancelledActual(entry, isCancelled)) monthly.push({ slot: 'forecast', month: entry.month, amount: entry.amount });
  const limits = limitsOf(ctx);
  const currentMonth = monthKey(today);

  const data: ReportData = {
    title: request.title ?? services.i18n.t('variance.title'),
    project: { id: projectId, label: projectLabel(ctx, projectId) },
    currency, hasVersions: versioned, version: reference.version, showTotal: filters.showTotal, totals,
    lines: buildLines(entries, treeConfig(ctx, projectId)),
    indicators: indicators(entries, options.levelDimension, levelValues),
    cancelledActuals: counted.added,
    hasOrders: !!budget.options.orders,
    commitments: orders ? buildCommitments(entries, orders, currency, !!ctx.lineEntity) : null,
    changes, earned, enteredProgress: !!options.progressField,
    months: monthRows(monthly, currentMonth, limits), undated: undatedTotals(monthly), limits, currentMonth,
    events: options.sections.includes('monthly') ? monthEvents(ctx, projectId) : new Map(),
    noRate: noRateText(ctx, (forecast?.noRate ?? []).map((item) => item.label)),
  };

  const chartDimension = options.chartDimension ?? options.levelDimension;
  const listed = listValues(ctx, chartDimension);
  return {
    ctx, projectId, filters, reference, data, entries, report: buildReport(data, options, words),
    curve: showsEarned && options.charts.includes('sCurve') ? curveOf(ctx, entries, items, statusMonth, baseline) : [],
    bars: chartDimension && options.charts.includes('bars')
      ? varianceBars(entries, chartDimension, (values) => (listed.length > 0 ? knownFirst(values, listed) : sortedValues(values)),
        (value) => (value === '' ? services.i18n.t('variance.chart.none') : valueLabel(ctx, chartDimension, value)))
      : [],
  };
}

/** How the project is named in the information line: its own label. */
export function projectLabel(ctx: VarianceContext, projectId: string): string {
  const work = ctx.budget.work;
  const root = work?.levels[0];
  if (!work || !root) return projectId;
  const def = ctx.budget.reader.entityDef(root.entity);
  const rec = ctx.budget.reader.table(root.entity).get(projectId);
  const field = work.options.lineLabels?.[root.key] ?? def?.titleField ?? def?.businessKey?.[0];
  const text = rec && field ? rec[field] : undefined;
  return typeof text === 'string' && text.trim() !== '' ? text.trim() : projectId;
}
