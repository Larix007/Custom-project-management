// Sub-items: the checklist of an item (depth 1) or a recursive breakdown of
// items in themselves, by the options of the pack. Validation of a sub-item,
// the next deadline of an item, its progress and the roll-up of a parent.
import type { Rec, Refusal } from '../model/records';
import { maxDate, minDate, parseDate, type IsoDate } from '../util/dates';
import { clean, isBlank } from '../util/text';
import { workRefusal } from './messages';
import { depthOf, statusContext, subItemsOf, type WorkContext } from './model';
import { isRecursive } from './options';
import { isCancelled, isClosed, isDone } from './status';

const word = (ctx: WorkContext, entity: string): string => (ctx.reader.entityDef(entity)?.label ?? 'item').toLowerCase();

/**
 * R-SCH-101: a sub-item needs a title, unique on its parent (case and edge blanks aside; a deleted
 * one does not hold its title), and sits no deeper than the pack allows.
 */
export function subItemProblem(ctx: WorkContext, values: Record<string, unknown>): Refusal | null {
  const sub = ctx.options.subItems;
  if (!sub) return null;
  const recursive = isRecursive(ctx.options);
  const parentId = values[sub.fields.parent];
  // In a recursive breakdown, an item without parent is a top item, not a sub-item.
  if (recursive && isBlank(parentId)) return null;
  const item = word(ctx, sub.entity);
  const title = clean(values[sub.fields.title]);
  if (title === '') return workRefusal('WORK_TITLE_REQUIRED', { item }, { field: sub.fields.title });
  if (recursive) {
    if (parentId === values.id) return workRefusal('WORK_PARENT_LOOP', { item }, { field: sub.fields.parent });
    const depth = depthOf(ctx, sub.entity, sub.fields.parent, parentId);
    if (depth < 0 || isUnder(ctx, parentId, values.id)) return workRefusal('WORK_PARENT_LOOP', { item }, { field: sub.fields.parent });
    if (sub.maxDepth !== null && depth > sub.maxDepth) return workRefusal('WORK_TOO_DEEP', { item, max: sub.maxDepth }, { field: sub.fields.parent });
    return null;
  }
  const parentEntity = ctx.reader.entityDef(sub.entity)?.fields.find((field) => field.key === sub.fields.parent)?.ref ?? ctx.options.item.entity;
  const twin = subItemsOf(ctx, String(parentId ?? '')).find((other) => other.id !== values.id && clean(other[sub.fields.title]).toLowerCase() === title.toLowerCase());
  if (twin) return workRefusal('WORK_TITLE_TAKEN', { item, parent: word(ctx, parentEntity), title }, { field: sub.fields.title, id: twin.id });
  return null;
}

function isUnder(ctx: WorkContext, parentId: unknown, id: unknown): boolean {
  const sub = ctx.options.subItems!;
  const seen = new Set<string>();
  for (let current = typeof parentId === 'string' ? parentId : ''; current !== '' && !seen.has(current);) {
    if (current === id) return true;
    seen.add(current);
    const next = ctx.reader.table(sub.entity).get(current)?.[sub.fields.parent];
    current = typeof next === 'string' ? next : '';
  }
  return false;
}

/** R-SCH-104: the next deadline of an item: the earliest end of its living sub-items that are not closed. */
export function nextDeadline(ctx: WorkContext, itemId: string): IsoDate | null {
  const sub = ctx.options.subItems;
  if (!sub?.fields.end) return null;
  const status = statusContext(ctx);
  return minDate(...subItemsOf(ctx, itemId).filter((rec) => !isClosed(status, rec[sub.fields.status])).map((rec) => parseDate(rec[sub.fields.end!])));
}

export interface Progress {
  total: number;
  closed: number;
  done: number;
  cancelled: number;
  open: number;
  /** Share of the sub-items that count (cancelled ones aside) that are done, 0..1; null without any. */
  ratio: number | null;
}

/** The progress of an item through its sub-items, all depths included when they nest. */
export function progressOf(ctx: WorkContext, itemId: string): Progress {
  const sub = ctx.options.subItems;
  const out: Progress = { total: 0, closed: 0, done: 0, cancelled: 0, open: 0, ratio: null };
  if (!sub) return out;
  const status = statusContext(ctx);
  const recursive = isRecursive(ctx.options);
  const visit = (parentId: string, depth: number): void => {
    for (const rec of subItemsOf(ctx, parentId)) {
      const children = recursive && depth < 64 ? subItemsOf(ctx, rec.id) : [];
      // A sub-item that has its own breakdown counts through it.
      if (children.length > 0) { visit(rec.id, depth + 1); continue; }
      out.total += 1;
      if (isCancelled(status, rec[sub.fields.status])) out.cancelled += 1;
      else if (isDone(status, rec[sub.fields.status])) out.done += 1;
      if (isClosed(status, rec[sub.fields.status])) out.closed += 1; else out.open += 1;
    }
  };
  visit(itemId, 0);
  const counted = out.total - out.cancelled;
  out.ratio = counted > 0 ? out.done / counted : null;
  return out;
}

export interface RollUp {
  /** Earliest start and latest end of the sub-items that are not cancelled. */
  start: IsoDate | null;
  end: IsoDate | null;
  progress: Progress;
}

/** What a parent shows of its breakdown (recursive packs): the span of its sub-items and their progress. */
export function rollUp(ctx: WorkContext, itemId: string): RollUp {
  const sub = ctx.options.subItems;
  const fields = ctx.options.item.fields;
  const out: RollUp = { start: null, end: null, progress: progressOf(ctx, itemId) };
  if (!sub || !isRecursive(ctx.options)) return out;
  const status = statusContext(ctx);
  const visit = (parentId: string, depth: number): void => {
    for (const rec of subItemsOf(ctx, parentId)) {
      if (isCancelled(status, rec[fields.status])) continue;
      const end = parseDate(rec[fields.end]);
      const start = fields.start ? parseDate(rec[fields.start]) : null;
      out.start = minDate(out.start, start ?? end);
      out.end = maxDate(out.end, end ?? start);
      if (depth < 64) visit(rec.id, depth + 1);
    }
  };
  visit(itemId, 0);
  return out;
}

/** Every sub-item under an item, all depths (a flat checklist has one). */
export function descendants(ctx: WorkContext, itemId: string): Rec[] {
  const out: Rec[] = [];
  const recursive = isRecursive(ctx.options);
  const visit = (parentId: string, depth: number): void => {
    for (const rec of subItemsOf(ctx, parentId)) {
      out.push(rec);
      if (recursive && depth < 64) visit(rec.id, depth + 1);
    }
  };
  visit(itemId, 0);
  return out;
}
