// A row added in place: what the new record holds so that it appears where
// the user asked for it - under a project, a line, a group or another item,
// last of its siblings or right after one of them. Pure: the use case writes
// what is returned in one transaction.
// A row added under an item whose sub-items are another entity is one of its
// checklist (F-MAN-64: the tasks of an activity of the Tracker).
import type { Result } from '../model/records';
import { ok, refused } from '../model/records';
import { sortFieldOf, SORT_STEP } from '../records';
import type { WorkContext } from '../work/model';
import { isRecursive } from '../work/options';
import { outlineRefusal } from './messages';
import type { RecordPatch } from './moves';
import type { OutlineOptions } from './options';
import type { OutlineNode } from './tree';

export interface NewRow {
  entity: string;
  values: Record<string, unknown>;
  /** The order of the rows that follow it, when room had to be made. */
  shifts: RecordPatch[];
}

const numberOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** The order of a row placed after `after` among `siblings` (last when `after` is absent), and the rows to shift when no number is free. */
function orderAfter(siblings: readonly OutlineNode[], field: string, after: OutlineNode | undefined): { sort: number; shifts: RecordPatch[] } {
  const at = after ? siblings.indexOf(after) : siblings.length - 1;
  const previous = at >= 0 ? numberOf(siblings[at]!.rec[field]) : null;
  const next = at + 1 < siblings.length ? numberOf(siblings[at + 1]!.rec[field]) : null;
  if (at + 1 >= siblings.length) return { sort: (previous ?? siblings.length * SORT_STEP) + SORT_STEP, shifts: [] };
  if (previous !== null && next !== null && next - previous > 1) return { sort: Math.floor((previous + next) / 2), shifts: [] };
  // No free number between the two: the siblings are numbered again around the new row.
  const shifts: RecordPatch[] = [];
  siblings.forEach((node, position) => {
    const wanted = (position + (position > at ? 2 : 1)) * SORT_STEP;
    if (node.rec[field] !== wanted) shifts.push({ entity: node.entity, id: node.id, patch: { [field]: wanted } });
  });
  return { sort: (at + 2) * SORT_STEP, shifts };
}

/**
 * The record of a row titled `title` created under `parent` (the project, a line, a group or an
 * item), after its sibling `after` when given, else last. Under an item of a pack whose sub-items
 * live in another entity (a checklist), the row is a sub-item.
 */
export function newRow(ctx: WorkContext, options: OutlineOptions, parent: OutlineNode, title: string, after?: OutlineNode): Result<NewRow> {
  const sub = ctx.options.subItems;
  const fields = ctx.options.item.fields;
  const recursive = isRecursive(ctx.options);
  if (parent.kind === 'subItem') return refused(outlineRefusal('OUTLINE_FLAT', { item: (ctx.reader.entityDef(parent.entity)?.labelPlural ?? 'items').toLowerCase() }));
  if (parent.kind === 'item' && !recursive) {
    if (!sub) return refused(outlineRefusal('OUTLINE_FLAT', { item: (ctx.reader.entityDef(parent.entity)?.labelPlural ?? 'items').toLowerCase() }));
    const def = ctx.reader.entityDef(sub.entity);
    const field = def ? sortFieldOf(def)?.key : undefined;
    const order = field ? orderAfter(parent.children, field, after) : undefined;
    return ok({ entity: sub.entity, values: { [sub.fields.parent]: parent.id, [sub.fields.title]: title, ...(field && order ? { [field]: order.sort } : {}) }, shifts: order?.shifts ?? [] });
  }
  const values: Record<string, unknown> = {};
  if (fields.title) values[fields.title] = title;
  // The line: every level down to the line of the parent names its container.
  const line = parent.line;
  const depth = ctx.levels.indexOf(line.level);
  const root = ctx.levels[0];
  if (root?.workItemField) values[root.workItemField] = parent.kind === 'root' ? parent.id : rootIdOf(parent);
  if (depth > 0 && line.level.workItemField) values[line.level.workItemField] = line.id;
  if (parent.kind === 'item' && sub) values[sub.fields.parent] = parent.id;
  let holder: OutlineNode | null = parent;
  while (holder && holder.kind === 'item') holder = holder.parent;
  if (options.group?.via === 'field' && holder?.kind === 'group') values[options.group.field] = holder.id;
  const siblings = parent.children.filter((child) => child.kind === 'item');
  if (options.fields.sort) {
    const order = orderAfter(siblings, options.fields.sort, after && siblings.includes(after) ? after : undefined);
    values[options.fields.sort] = order.sort;
    return ok({ entity: ctx.options.item.entity, values, shifts: order.shifts });
  }
  return ok({ entity: ctx.options.item.entity, values, shifts: [] });
}

function rootIdOf(node: OutlineNode): string {
  let current: OutlineNode = node;
  while (current.parent) current = current.parent;
  return current.id;
}

/**
 * Whether a title is enough to create a row of this entity in place: every other required field
 * has a default or is given by where the row is created. When not, the form asks for the rest.
 */
export function titleIsEnough(ctx: WorkContext, entity: string, given: Record<string, unknown>): boolean {
  const def = ctx.reader.entityDef(entity);
  if (!def) return false;
  return !def.fields.some((field) => field.required && field.default === undefined && !(field.key in given) && !field.derived && field.kind !== 'timestamp');
}
