// The budget of one work item as its form shows it (F-SCH-15, R-SCH-99,
// R-SCH-100): the cost, the estimate, the gap, what the budget puts on
// months and what it counts without a month, in the currency of the
// project, and whether the spread tool applies (manual mode only). The
// project a selection designates is what "Open Budget" shows (F-SCH-05,
// C-SCH-49). The words come from the pack (`forecast.summary`).
import { gapText, noRateText, SUMMARY_WORDS, type SummaryWords } from '../../domain/budget/item-summary';
import { amountWithCode } from '../../domain/budget/manual';
import type { Rec } from '../../domain/model/records';
import type { Cents } from '../../domain/util/money';
import { rootIdOf } from '../../domain/work/model';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';
import { itemCurrency, kindOfItem, projectCurrency, projectForecast } from './forecast';

export interface ItemBudgetSummary {
  item: Rec;
  projectId: string;
  /** The currency of the item, and the one of its project (the two parts are shown in the latter). */
  currency: string;
  projectCurrency: string;
  cost: string;
  estimate: string;
  /** "+200.00 CAD", "-300.00 CAD", "0.00 CAD", "--", "negative, counted 0". */
  gap: string;
  /** What the budget puts on months: "1,200.00 CAD"; "no rate (EUR)" when a currency has no rate. */
  months: string;
  /** What the budget counts without a month. */
  notDated: string;
  /** The spread tool applies: the item is in the manual mode. */
  manual: boolean;
  /** The lines of the manual spread are to review (percentages beyond 100, a negative line). */
  review: boolean;
}

const wordsOf = (ctx: BudgetContext): SummaryWords => ({ ...SUMMARY_WORDS, ...(ctx.options.forecast?.summary ?? {}) });

const cents = (value: unknown): Cents | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** The summary of the budget of an item; undefined when the pack counts no forecast or the item does not exist. */
export function itemBudgetSummary(services: BudgetServices, itemId: string): ItemBudgetSummary | undefined {
  const ctx = budgetContext(services);
  const work = ctx?.work;
  const forecast = ctx?.options.forecast;
  const item = work ? ctx!.reader.table(work.options.item.entity).get(itemId) : undefined;
  if (!ctx || !work || !forecast || !item) return undefined;
  const words = wordsOf(ctx);
  const projectId = rootIdOf(work, item);
  const currency = itemCurrency(ctx, item, projectId);
  const inProject = projectCurrency(ctx, projectId);
  const cost = cents(item[forecast.fields.cost]);
  const estimate = forecast.fields.estimate ? cents(item[forecast.fields.estimate]) : null;
  const computed = projectForecast(services, projectId);
  const own = computed?.items.find((candidate) => candidate.item.id === itemId);
  // An item the forecast leaves out (cancelled, deleted, without amount) counts 0 on both parts.
  let months = amountWithCode(0, inProject);
  let notDated = months;
  if (own && own.converted === null) months = notDated = noRateText(own.missing.length > 0 ? own.missing : [currency], words);
  else if (own?.converted) {
    months = amountWithCode(own.converted.months.reduce((sum, month) => sum + month.amount, 0), inProject);
    notDated = amountWithCode(own.converted.notDated, inProject);
  }
  return {
    item, projectId, currency, projectCurrency: inProject,
    cost: cost === null ? words.none : amountWithCode(cost, currency),
    estimate: estimate === null ? words.none : amountWithCode(estimate, currency),
    gap: gapText(cost, estimate, currency, words),
    months, notDated,
    manual: kindOfItem(ctx, item) === 'manual',
    review: computed?.review.includes(itemId) ?? false,
  };
}

/**
 * F-SCH-05, C-SCH-49: the project "Open Budget" shows for what is selected: the project itself, the project of a
 * line of a lower level, of a work item, or of any record that names its project; undefined when nothing tells.
 */
export function budgetProjectOf(services: BudgetServices, selection: { entity: string; ids: readonly string[] } | undefined): string | undefined {
  const ctx = budgetContext(services);
  const first = selection?.ids[0];
  if (!ctx || !selection || first === undefined) return undefined;
  const rootEntity = ctx.options.ledger.fields.project ? ctx.reader.entityDef(ctx.options.ledger.entity)?.fields.find((field) => field.key === ctx.options.ledger.fields.project)?.ref : undefined;
  const levels = ctx.work?.levels ?? [];
  const root = levels[0]?.entity ?? rootEntity;
  const rec = ctx.reader.table(selection.entity).get(first);
  if (!rec || !root) return undefined;
  if (selection.entity === root) return rec.id;
  if (ctx.work && selection.entity === ctx.work.options.item.entity) return rootIdOf(ctx.work, rec) || undefined;
  // A line of a lower level, or any record of the project: its link to the project.
  const def = ctx.reader.entityDef(selection.entity);
  const link = def?.fields.find((field) => field.ref === root && field.kind === 'ref');
  const value = link ? rec[link.key] : undefined;
  return typeof value === 'string' && value !== '' && ctx.reader.table(root).get(value) ? value : undefined;
}
