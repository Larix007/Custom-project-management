// The Budget section of the window of a work item (F-SCH-15): the gap between
// the cost AS TYPED and the estimate, in the currency picked in the form,
// then what the budget puts on months and what it counts without a month
// for the item as the form holds it. Read-only lines of the generated form: the fields
// themselves (cost, currency, category, type, spread) are ordinary entries.
import { gapText, noRateText, SUMMARY_WORDS, type SummaryWords } from '../../domain/budget/item-summary';
import { amountWithCode, typedEntry } from '../../domain/budget/manual';
import type { Rec } from '../../domain/model/records';
import { isIsoDate } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { rootIdOf } from '../../domain/work/model';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';
import { factorBetween, itemCurrency, itemTotals, projectCurrency } from './forecast';
import { itemBudgetSummary } from './item-summary';

export interface LiveItemBudget {
  /** "+200.00 CAD", "--", "negative, counted 0": the cost typed against the estimate. */
  gap: string;
  /** What the budget puts on months / counts without a month, for the item as the form holds it; "--" before it exists. */
  months: string;
  notDated: string;
  /** The spread tool applies to the item as saved. */
  manual: boolean;
  /** The lines of the manual spread are to review. */
  review: boolean;
}

const clean = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

/** True when the entity holds the work items whose forecast the budget counts. */
export function hasItemForecast(services: BudgetServices, entity: string): boolean {
  const ctx = budgetContext(services);
  return ctx?.options.forecast !== undefined && ctx.work?.options.item.entity === entity;
}

/** F-SCH-15: the lines of the Budget section, from what the form holds now. Undefined when the pack counts no forecast. */
export function liveItemBudget(services: BudgetServices, entries: { record?: Rec; draft: Readonly<Record<string, unknown>> }): LiveItemBudget | undefined {
  const ctx = budgetContext(services);
  const forecast = ctx?.options.forecast;
  if (!ctx || !ctx.work || !forecast) return undefined;
  const words: SummaryWords = { ...SUMMARY_WORDS, ...(forecast.summary ?? {}) };
  const merged = { ...(entries.record ?? {}), ...entries.draft };
  const projectId = rootIdOf(ctx.work, merged);
  // The currency picked in the form; none picked: the one the item counts in (its own, else its project's).
  const picked = forecast.fields.currency ? clean(entries.draft[forecast.fields.currency]) : '';
  const code = picked || (entries.record ? itemCurrency(ctx, entries.record, projectId) : projectCurrency(ctx, projectId));
  const typed = typedEntry(entries.draft[forecast.fields.cost], false);
  // A cost that does not read as a number has no gap ("--"); the save says what is wrong.
  // R-SCH-99 (GapTexts, V-231): a negative cost typed reads "negative, counted 0" (the save refuses it unless it is the amount saved).
  const negative = 'refusal' in typed && typed.refusal.code === 'BUD_SPREAD_AMOUNT_NEGATIVE';
  const cost: Cents | null | undefined = typed.blank ? null : 'cents' in typed ? typed.cents : negative ? -1 : undefined;
  const held = forecast.fields.estimate ? merged[forecast.fields.estimate] : null;
  const estimate: Cents | null = typeof held === 'number' && Number.isFinite(held) ? held : null;
  const saved = entries.record ? itemBudgetSummary(services, entries.record.id) : undefined;
  const live = entries.record && saved ? typedTotals(ctx, typedItem(ctx, entries.record, entries.draft, cost), projectId, code, words) : undefined;
  return {
    gap: gapText(cost, estimate, code, words),
    months: live?.months ?? words.none, notDated: live?.notDated ?? words.none,
    manual: saved?.manual ?? false, review: saved?.review ?? false,
  };
}

/**
 * The item as the form holds it: the cost typed (a negative one counts 0, R-SCH-99), the currency, the way of spreading,
 * the end, the lead time and the status picked. An entry that does not read keeps the value saved: the save says what is wrong.
 */
function typedItem(ctx: BudgetContext, record: Rec, draft: Readonly<Record<string, unknown>>, cost: Cents | null | undefined): Rec {
  const forecast = ctx.options.forecast!;
  const fields = ctx.work!.options.item.fields;
  const next: Rec = { ...record };
  if (cost !== undefined && forecast.fields.cost in draft) next[forecast.fields.cost] = cost === null ? null : Math.max(cost, 0);
  for (const key of [forecast.fields.currency, forecast.fields.mode, fields.status]) if (key && key in draft) next[key] = clean(draft[key]) || null;
  if (fields.end in draft) {
    const typed = clean(draft[fields.end]);
    if (typed === '' || isIsoDate(typed)) next[fields.end] = typed || null;
  }
  if (fields.leadTime && fields.leadTime in draft) {
    const typed = clean(draft[fields.leadTime]);
    if (typed === '' || /^\d+$/.test(typed)) next[fields.leadTime] = typed === '' ? null : Number(typed);
  }
  return next;
}

/** F-SCH-15 (ShowTypedSummary): what the budget puts on months and counts without a month for that item, in the currency of its project. */
function typedTotals(ctx: BudgetContext, item: Rec, projectId: string, code: string, words: SummaryWords): { months: string; notDated: string } {
  const totals = itemTotals(ctx, item, projectId);
  if (totals.problem) {
    const missing = factorBetween(ctx, itemCurrency(ctx, item, projectId), totals.currency).missing;
    const said = noRateText(missing.length > 0 ? missing : [code], words);
    return { months: said, notDated: said };
  }
  return { months: amountWithCode(totals.spreadTotal, totals.currency), notDated: amountWithCode(totals.notDated, totals.currency) };
}
