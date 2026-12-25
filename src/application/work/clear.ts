// The Delete key over cells that show a STATE (port of the plan of
// Smx_Delete): what a cleared cell aims at is read from what it showed. A
// state aims at its record (item or sub-item), which is deleted; a date is
// cleared; the items a milestone requires are set aside as failures; the
// sub-items of a deleted item go with it, unasked. One question, one gesture.
import type { Rec, Result } from '../../domain/model/records';
import { isDeleted } from '../../domain/data/deleted';
import { nounOf } from '../../domain/records';
import { isBlank } from '../../domain/util/text';
import { workRefusal } from '../../domain/work/messages';
import { itemLabel, type WorkContext } from '../../domain/work/model';
import { requiringMilestone } from './catalogue-rules';
import { contextOf, type WorkServices } from './context';

export interface ClearedCell { entity: string; id: string; /** What the cell showed: a state (missing, completed, cancelled...) or the value of a field. */ showed: 'state' | { field: string } }

export interface ClearPlan {
  items: Rec[];
  subItems: Rec[];
  cleared: { entity: string; id: string; field: string }[];
  failures: { label: string; reason: string }[];
  /** The one question asked before anything is written; '' when nothing is deleted. */
  question: string;
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? `1 ${one}` : `${count} ${many}`);

/** R-SCH-92, R-SCH-105: what clearing these cells would do. Reads only. */
export function planClear(services: WorkServices, cells: readonly ClearedCell[]): ClearPlan {
  const plan: ClearPlan = { items: [], subItems: [], cleared: [], failures: [], question: '' };
  const ctx = contextOf(services);
  if (!ctx) return plan;
  const item = ctx.options.item;
  const sub = ctx.options.subItems;
  const isSub = (rec: Rec, entity: string): boolean => sub !== undefined && entity === sub.entity && (sub.entity !== item.entity || !isBlank(rec[sub.fields.parent]));
  for (const cell of cells) {
    const rec = ctx.reader.table(cell.entity).get(cell.id);
    // A cell without record is ignored.
    if (!rec || isDeleted(rec)) continue;
    if (cell.showed !== 'state') { if (!isBlank(rec[cell.showed.field])) plan.cleared.push({ entity: cell.entity, id: cell.id, field: cell.showed.field }); continue; }
    if (isSub(rec, cell.entity)) { if (!plan.subItems.includes(rec)) plan.subItems.push(rec); continue; }
    if (cell.entity !== item.entity || plan.items.includes(rec)) continue;
    const milestone = requiringMilestone(ctx, rec);
    if (milestone) plan.failures.push({ label: itemLabel(ctx, rec), reason: workRefusal('WORK_REQUIRED_BY_MILESTONE', { item: itemNoun(ctx), milestone: String(milestone[ctx.options.milestones!.fields.name] ?? '') }).message });
    else plan.items.push(rec);
  }
  // The sub-items of a deleted item go with it, unasked.
  const going = new Set(plan.items.map((rec) => rec.id));
  if (sub) plan.subItems = plan.subItems.filter((rec) => !going.has(String(rec[sub.fields.parent] ?? '')));
  plan.cleared = plan.cleared.filter((cell) => !going.has(cell.id));
  const parts = [
    plan.items.length > 0 ? plural(plan.items.length, itemNoun(ctx), itemNoun(ctx, true)) : '',
    plan.subItems.length > 0 ? plural(plan.subItems.length, subNoun(ctx), subNoun(ctx, true)) : '',
  ].filter((part) => part !== '');
  if (parts.length > 0) {
    plan.question = `Pressing Delete removes ${parts.join(' and ')} (Restore Deleted brings them back)${plan.cleared.length > 0 ? `, and empties ${plural(plan.cleared.length, 'cell', 'cells')}` : ''}. Continue?`;
  }
  return plan;
}

/** The entity read as a common noun, in the singular or in the plural of its definition ("activity", "activities", "PN Levels"). */
function nounFor(ctx: WorkContext, entity: string | undefined, fallback: string, many: boolean): string {
  const def = entity === undefined ? undefined : ctx.reader.entityDef(entity);
  return nounOf((many ? def?.labelPlural : def?.label) ?? (many ? `${fallback}s` : fallback));
}
const itemNoun = (ctx: WorkContext, many = false): string => nounFor(ctx, ctx.options.item.entity, 'item', many);
const subNoun = (ctx: WorkContext, many = false): string => nounFor(ctx, ctx.options.subItems?.entity, 'sub-item', many);

export interface ClearOutcome { deleted: number; cleared: number; failures: ClearPlan['failures'] }

/** R-SCH-92, R-SCH-105: applies a plan the user confirmed: dates, then sub-items, then items; one history entry. */
export function applyClear(services: WorkServices, plan: ClearPlan): Result<ClearOutcome> {
  const ctx = contextOf(services);
  if (!ctx || plan.items.length + plan.subItems.length + plan.cleared.length === 0) return { ok: false, refusal: workRefusal('WORK_NOTHING_TO_DO') };
  return services.store.tryTx({ label: 'Delete', command: 'work.clear' }, (w) => {
    for (const cell of plan.cleared) w.update(cell.entity, cell.id, { [cell.field]: null });
    if (ctx.options.subItems && plan.subItems.length > 0) w.softDelete(ctx.options.subItems.entity, plan.subItems.map((rec) => rec.id));
    if (plan.items.length > 0) w.softDelete(ctx.options.item.entity, plan.items.map((rec) => rec.id));
    return { deleted: plan.items.length + plan.subItems.length, cleared: plan.cleared.length, failures: plan.failures };
  });
}
