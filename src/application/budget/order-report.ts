// What a gesture on another record means for the budget, said and never
// blocking: a purchase order once it is saved (R-BUD-88, R-BUD-91: the link
// between an entry and an order is a number in text, nothing follows by
// itself, nothing is converted), work items about to be deleted (R-SCH-62).
import type { ChangeSet, Rec } from '../../domain/model/records';
import { formatCents, type Cents } from '../../domain/util/money';
import { clean, normalizeCode, textOf } from '../../domain/util/text';
import { lineLabel, statusContext } from '../../domain/work/model';
import { isCancelled } from '../../domain/work/status';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';
import { itemSpread, projectCurrency } from './forecast';
import { isDerivedRec } from './ledger';

const money = (cents: Cents): string => formatCents(cents, { group: ',' });

function projectName(ctx: BudgetContext, projectId: string): string {
  const level = ctx.work?.levels[0];
  return level && ctx.work && ctx.reader.table(level.entity).get(projectId) ? lineLabel(ctx.work, { level, id: projectId }) : projectId;
}

/** The entries of a project that cite the number of an order: how many, and for how much. */
export function entriesOfOrder(ctx: BudgetContext, projectId: string, number: unknown): { count: number; total: Cents } {
  const { entity, fields } = ctx.options.ledger;
  const wanted = normalizeCode(number);
  const found = { count: 0, total: 0 };
  if (!fields.order || wanted === '') return found;
  for (const rec of ctx.reader.table(entity).find(fields.project, projectId)) {
    if (normalizeCode(rec[fields.order]) !== wanted) continue;
    found.count += 1;
    found.total += typeof rec[fields.amount] === 'number' ? (rec[fields.amount] as number) : 0;
  }
  return found;
}

/**
 * R-BUD-88: after an order changed its amount, its status or its project,
 * the entries that cite it, in its project and in the former one; '' when
 * nothing changed or nothing cites it. No entry is changed.
 */
export function orderImpact(services: BudgetServices, before: Rec, after: Rec): string {
  const ctx = budgetContext(services);
  const orders = ctx?.options.orders;
  if (!ctx || !orders) return '';
  const { t } = services.i18n;
  const { fields } = orders;
  const amountOf = (rec: Rec): Cents => (typeof rec[fields.amount] === 'number' ? (rec[fields.amount] as number) : 0);
  const statusOf = (rec: Rec): string => clean(ctx.lists.resolve(orders.statusList, rec[fields.status]) ?? rec[fields.status]);
  const amountChanged = amountOf(before) !== amountOf(after);
  const statusChanged = statusOf(before) !== statusOf(after);
  const projectChanged = textOf(before[fields.project]) !== textOf(after[fields.project]);
  if (!amountChanged && !statusChanged && !projectChanged) return '';
  const number = after[fields.number];
  const current = entriesOfOrder(ctx, textOf(after[fields.project]), number);
  const former = projectChanged ? entriesOfOrder(ctx, textOf(before[fields.project]), number) : { count: 0, total: 0 };
  if (current.count === 0 && former.count === 0) return '';
  const head: string[] = [];
  if (statusChanged) {
    head.push(ctx.lists.hasRole(orders.statusList, statusOf(after), 'cancelled') ? t('budget.order.impact.cancelled') : t('budget.order.impact.status', { old: statusOf(before), next: statusOf(after) }));
  }
  if (amountChanged) head.push(t('budget.order.impact.amount', { old: money(amountOf(before)), next: money(amountOf(after)), currency: fields.currency ? clean(after[fields.currency]).toUpperCase() : '' }).trimEnd());
  if (projectChanged) head.push(t('budget.order.impact.project', { old: projectName(ctx, textOf(before[fields.project])), next: projectName(ctx, textOf(after[fields.project])) }));
  const parts = [head.join('\n')];
  if (current.count > 0) parts.push(t('budget.order.impact.current', { count: current.count, project: projectName(ctx, textOf(after[fields.project])), amount: money(current.total) }));
  if (former.count > 0) parts.push(t('budget.order.impact.former', { count: former.count, project: projectName(ctx, textOf(before[fields.project])), amount: money(former.total) }));
  parts.push(t('budget.order.impact.none'));
  return parts.join('\n\n');
}

/** R-BUD-91: an entry that cites an order in another currency than the budget of its project is saved as typed, with a word. */
export function citedOrderWarning(services: BudgetServices, projectId: string, number: unknown): string {
  const ctx = budgetContext(services);
  const orders = ctx?.options.orders;
  const wanted = normalizeCode(number);
  if (!ctx || !orders?.fields.currency || wanted === '') return '';
  const order = ctx.reader.table(orders.entity).all().find((rec) => normalizeCode(rec[orders.fields.number]) === wanted);
  const orderCurrency = order ? clean(order[orders.fields.currency]).toUpperCase() : '';
  const budgetCurrency = projectCurrency(ctx, projectId);
  if (orderCurrency === '' || orderCurrency === budgetCurrency) return '';
  return services.i18n.t('budget.order.otherCurrency', { project: budgetCurrency, name: projectName(ctx, projectId), number: clean(order![orders.fields.number]), order: orderCurrency });
}

/** R-BUD-88: what a gesture of the user that changed orders means for the entries that cite them: one report per order, said once the gesture is written (never on an undo). */
export function orderImpacts(services: BudgetServices, change: ChangeSet): string[] {
  const orders = budgetContext(services)?.options.orders;
  if (!orders || change.kind !== 'tx') return [];
  return change.changes
    .filter((one) => one.entity === orders.entity && one.op === 'update' && one.before !== undefined && one.after !== undefined)
    .map((one) => orderImpact(services, one.before!, one.after!))
    .filter((text) => text !== '');
}

/**
 * R-SCH-62: what deleting work items takes out of the budget: said before the
 * deletion when one of them holds typed entries or a counted forecast; ''
 * otherwise. The advice to cancel instead is left out when all are cancelled
 * already; `convertOffered` words it for a change of level.
 */
export function itemDeletionWarning(services: BudgetServices, itemIds: readonly string[], convertOffered = false): string {
  const ctx = budgetContext(services);
  const work = ctx?.work;
  const itemDimension = ctx?.options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  if (!ctx || !work || !itemDimension || itemIds.length === 0) return '';
  const ids = new Set(itemIds);
  const { entity } = ctx.options.ledger;
  const hasLines = ctx.reader.table(entity).all().some((rec) => ids.has(textOf(rec[itemDimension.field])) && !isDerivedRec(ctx, rec));
  const items = itemIds.map((id) => ctx.reader.table(work.options.item.entity).get(id)).filter((rec): rec is Rec => rec !== undefined);
  const hasForecast = items.some((item) => { const spread = itemSpread(ctx, item); return spread.target !== 0 || spread.months.length > 0 || spread.notDated !== 0; });
  if (!hasLines && !hasForecast) return '';
  const { t } = services.i18n;
  const many = itemIds.length > 1 ? 'many' : 'one';
  const status = statusContext(work);
  const allCancelled = items.length > 0 && items.every((item) => isCancelled(status, item[work.options.item.fields.status]));
  const head = t(`budget.delete.warning.${many}`);
  if (convertOffered) return `${head} ${t('budget.delete.convert')}`;
  return allCancelled ? head : `${head} ${t(`budget.delete.cancel.${many}`)} ${t('budget.delete.stays')}`;
}
