// What a row of the report offers (F-VAR-14, R-VAR-46) and what a double
// click on it opens (F-VAR-09, F-VAR-12): decided here, from the row and the
// state of the workspace, so that the menu, the double click and the tests
// read the same rule. The interface only names the actions and runs them.
import type { MonthKey } from '../../domain/util/dates';
import type { ReportRow } from '../../domain/variance/report';
import type { VarianceContext } from './context';
import { eventOptions } from './events';

/** `quick`: shown only when it can run; `open`: the records of the row; `view`: always there. */
export type ActionGroup = 'quick' | 'open' | 'view';
export type ActionId = 'order' | 'comment' | 'item' | 'line' | 'events' | 'project' | 'back' | 'filters';

export interface RowAction {
  id: ActionId;
  group: ActionGroup;
  /** The record or the month the action is about. */
  target?: string;
}

export interface ActionState {
  /** The workspace cannot be written: nothing that writes is offered. */
  readOnly: boolean;
  /** The reader came from another view, or the pack names one to go back to (F-VAR-15). */
  back: boolean;
  /** The months that carry an event. */
  eventMonths?: { has(month: MonthKey): boolean };
}

const target = (row: ReportRow | undefined, kind: string): string | undefined => row?.targets?.find((candidate) => candidate.kind === kind)?.id;

/** The record still exists and is not deleted. */
export function recordExists(ctx: VarianceContext, entity: string | undefined, id: string | undefined): boolean {
  const { reader } = ctx.budget;
  return !!entity && !!id && !!reader.table(entity).get(id) && !reader.isHidden(entity, id);
}

export const orderEntity = (ctx: VarianceContext): string | undefined => ctx.budget.options.orders?.entity;
export const itemEntity = (ctx: VarianceContext): string | undefined => ctx.budget.work?.options.item.entity;

/**
 * F-VAR-14, R-VAR-46, C-VAR-57: the actions of a row, in the order of the
 * menu. Editing the order needs a row that names an order that still exists;
 * commenting needs a month row and a workspace that can be written: neither
 * is shown otherwise. The project, the events, the filters and the way back
 * are always offered.
 */
export function rowActions(ctx: VarianceContext, row: ReportRow | undefined, state: ActionState): RowAction[] {
  const actions: RowAction[] = [];
  const order = target(row, 'order');
  const item = target(row, 'item');
  const line = target(row, 'line');
  const month = target(row, 'month');
  const events = !!eventOptions(ctx);
  if (recordExists(ctx, orderEntity(ctx), order)) actions.push({ id: 'order', group: 'quick', target: order });
  if (month && events && !state.readOnly) actions.push({ id: 'comment', group: 'quick', target: month });
  if (recordExists(ctx, itemEntity(ctx), item)) actions.push({ id: 'item', group: 'open', target: item });
  if (recordExists(ctx, ctx.lineEntity, line)) actions.push({ id: 'line', group: 'open', target: line });
  if (events) actions.push({ id: 'events', group: 'open', target: month });
  actions.push({ id: 'project', group: 'open' });
  if (state.back) actions.push({ id: 'back', group: 'view' });
  actions.push({ id: 'filters', group: 'view' });
  return actions;
}

/**
 * F-VAR-09, F-VAR-12: what a double click opens: the order of an order row or
 * of one of its lines (`gone` when it was deleted since), the work item or
 * the line of the hierarchy, the events of a month that has some — a month
 * without one begins its comment (F-VAR-11), unless nothing can be written —
 * the project on its total row. Nothing on any other row.
 */
export function openAction(ctx: VarianceContext, row: ReportRow, state: ActionState): { id: ActionId | 'gone'; target?: string } | undefined {
  const order = target(row, 'order');
  if (order !== undefined) return recordExists(ctx, orderEntity(ctx), order) ? { id: 'order', target: order } : { id: 'gone' };
  const item = target(row, 'item');
  if (recordExists(ctx, itemEntity(ctx), item)) return { id: 'item', target: item };
  const line = target(row, 'line');
  if (recordExists(ctx, ctx.lineEntity, line)) return { id: 'line', target: line };
  const month = target(row, 'month') as MonthKey | undefined;
  if (month && eventOptions(ctx)) return { id: state.eventMonths?.has(month) || state.readOnly ? 'events' : 'comment', target: month };
  return target(row, 'project') !== undefined ? { id: 'project' } : undefined;
}
