// The cost of a work item as a cell of a schedule shows it (Tracker
// Dom_CostView, R-SMX-22..24, R-SMX-49): what the item brings to the budget
// of its project, in the currency of the project; whether the amount can be
// typed there; and the tool that changes it when it cannot.
import type { Rec } from '../../domain/model/records';
import type { Cents } from '../../domain/util/money';
import { rootIdOf, statusContext } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import type { BudgetContext } from './context';
import { countsInBudget, factorBetween, itemCurrency, itemSpread, kindOfItem, projectCurrency } from './forecast';
import { convertedAmounts } from '../../domain/budget/forecast';

export type CostState = 'editable' | 'converted' | 'closed' | 'manual';
export type CostTool = 'spread' | 'form' | null;

export interface CostCell {
  /** In the currency of the project, to the cent; null when no rate converts it. */
  value: Cents | null;
  /** The currencies without a rate, when the item is left out of the budget for want of one. */
  noRate: string[];
  /** R-SMX-23, by priority: converted, closed, manual, editable. Only an editable cell takes an amount. */
  state: CostState;
  closed: 'done' | 'cancelled' | null;
  currency: string;
  projectCurrency: string;
  /** R-SMX-49: what opens to change a locked cell: the spread tool, else the form of the item. */
  tool: CostTool;
  manual: boolean;
}

/** True when the pack's budget computes its forecast from this field of the items. */
export const isCostField = (ctx: BudgetContext | undefined, field: string): boolean => !!ctx?.work && ctx.options.forecast?.fields.cost === field;

export function costCell(ctx: BudgetContext, item: Rec): CostCell {
  const work = ctx.work!;
  const projectId = rootIdOf(work, item);
  const own = itemCurrency(ctx, item, projectId);
  const project = projectCurrency(ctx, projectId);
  const status = statusContext(work);
  const value = item[work.options.item.fields.status];
  const closed = isCancelled(status, value) ? 'cancelled' : isClosed(status, value) ? 'done' : null;
  const manual = kindOfItem(ctx, item) === 'manual';
  const state: CostState = own !== project ? 'converted' : closed ? 'closed' : manual ? 'manual' : 'editable';
  const tool: CostTool = state === 'manual' ? 'spread' : state === 'closed' ? 'form' : state === 'converted' ? (!closed && manual ? 'spread' : 'form') : null;
  const base = { state, closed, currency: own, projectCurrency: project, tool, manual } as const;
  // An item the budget does not count (cancelled, deleted) brings nothing to it.
  if (!countsInBudget(ctx, item)) return { ...base, value: 0, noRate: [] };
  const { factor, missing } = factorBetween(ctx, own, project);
  if (!factor) return { ...base, value: null, noRate: missing };
  const converted = convertedAmounts(itemSpread(ctx, item), factor);
  const months = converted.months.reduce((total, month) => total + month.amount, 0);
  return { ...base, value: Math.max(converted.convertedTarget, months + converted.notDated), noRate: [] };
}

/** R-SMX-24: the total of the costs of a row: every item once, those without a rate left out and counted. */
export function costTotal(cells: readonly CostCell[]): { value: Cents | null; noRate: number } {
  if (cells.length === 0) return { value: null, noRate: 0 };
  let sum = 0;
  let noRate = 0;
  for (const cell of cells) {
    if (cell.value === null) noRate += 1; else sum += cell.value;
  }
  return { value: sum, noRate };
}
