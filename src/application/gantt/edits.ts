// The gestures of the chart on the schedule (architecture § 8 bis A): dragging a
// bar moves its end, dragging an edge changes its duration, dragging from a
// bar to another links them. Each is prepared first - what it would write on
// the item and, downstream, the dates a calculation "from this date" would
// replace - and written in ONE gesture of the history once confirmed. The
// rules of the work items apply as they do in a form or a grid.
import { ok, refused, type Result } from '../../domain/model/records';
import type { Reader, Table } from '../../domain/model/reading';
import type { Rec } from '../../domain/model/records';
import { msg } from '../../domain/planning/messages';
import { readLead, nodesOf } from '../../domain/planning/reading';
import { planLine, planProject } from '../../domain/planning/run';
import { fromSerial, parseDate, toSerial, type IsoDate } from '../../domain/util/dates';
import { textOf } from '../../domain/util/text';
import { normalizePredecessors, splitCodes } from '../../domain/work/deps/graph';
import { effectivePredecessors, ownPredecessorProblem } from '../../domain/work/deps/network';
import { itemLabel, lineKey, lineOf, rootIdOf, statusContext, type WorkContext } from '../../domain/work/model';
import { doneStatus, isClosed } from '../../domain/work/status';
import { bookOf, todaySerial } from '../planning/context';
import { ganttData } from '../planning/gantt';
import { planRefusal } from '../planning/plan';
import { contextOf, FORM_COMMAND } from '../work/context';
import { ganttRefusal, type GanttServices } from './context';

export const DRAG_COMMAND = 'gantt.drag';
export const LINK_COMMAND = 'gantt.link';

export type DragKind = 'move' | 'start' | 'end';

export interface DownstreamRow { itemId: string; label: string; line: string; oldDate: IsoDate | null; newDate: IsoDate; shift: number | null }

export interface DragPlan {
  itemId: string;
  label: string;
  kind: DragKind;
  /** What the gesture writes on the item. */
  patch: Record<string, unknown>;
  from: { start: IsoDate | null; end: IsoDate };
  to: { start: IsoDate | null; end: IsoDate };
  /** The dates of the items that follow, as a calculation from the new date would write them. */
  downstream: DownstreamRow[];
  /** Why nothing is proposed downstream, when the calculation could not run. */
  note: string;
}

/** The workspace as it would read once a record is patched: the preview of a gesture reads it without writing. */
function patchedReader(store: Reader, entity: string, id: string, patch: Record<string, unknown>): Reader {
  const swap = (rec: Rec): Rec => (rec.id === id ? ({ ...rec, ...patch } as Rec) : rec);
  const table = <T extends Rec>(name: string): Table<T> => {
    const inner = store.table<T>(name);
    if (name !== entity) return inner;
    return {
      entity: name,
      get: (key) => { const rec = inner.get(key); return rec ? (swap(rec) as T) : rec; },
      all: (opts) => inner.all(opts).map((rec) => swap(rec) as T),
      where: (pred, opts) => inner.all(opts).map((rec) => swap(rec) as T).filter(pred),
      byKey: (values, opts) => { const rec = inner.byKey(values, opts); return rec ? (swap(rec) as T) : rec; },
      find: (field, value, opts) => inner.find(field, value, opts).map((rec) => swap(rec) as T),
      count: (opts) => inner.count(opts),
    };
  };
  return { table, entityDef: (name) => store.entityDef(name), isHidden: (name, key) => store.isHidden(name, key) };
}

function downstreamOf(services: GanttServices, ctx: WorkContext, item: Rec, patch: Record<string, unknown>): { rows: DownstreamRow[]; note: string } {
  const entity = ctx.options.item.entity;
  const book = bookOf(services, patchedReader(services.store, entity, item.id, patch));
  const line = lineOf(ctx, item);
  if (!book || !line) return { rows: [], note: '' };
  const projectId = rootIdOf(ctx, item);
  const typeField = ctx.options.types ? ctx.options.item.fields.type : undefined;
  const anchor = typeField ? textOf(item[typeField]) : item.id;
  const today = todaySerial(services, book);
  const upper = line.level.key === ctx.levels[0]?.key;
  const outcome = upper && ctx.levels.length > 1 ? planProject(book, projectId, anchor, today) : planLine(book, projectId, lineKey(line), 'selected', anchor, today);
  if (outcome.reason) return { rows: [], note: planRefusal(services, outcome.reason).message };
  // Downstream: the items that follow the one moved, by the links of the planning, to any depth; the others keep their dates.
  const after = new Map<string, string[]>();
  for (const link of ganttData(services, { projectId, showClosed: true, links: true }).links) after.set(link.from, [...(after.get(link.from) ?? []), link.to]);
  const follows = new Set<string>();
  const queue = [item.id];
  while (queue.length > 0) for (const next of after.get(queue.pop()!) ?? []) if (!follows.has(next)) { follows.add(next); queue.push(next); }
  const rows = outcome.updates.filter((update) => update.itemId !== item.id && follows.has(update.itemId)).map((update): DownstreamRow => ({
    itemId: update.itemId, label: update.type, line: update.upper ? '' : update.line, oldDate: update.oldDate > 0 ? fromSerial(update.oldDate) : null, newDate: fromSerial(update.newDate)!,
    shift: update.oldDate > 0 ? update.newDate - update.oldDate : null,
  }));
  return { rows, note: '' };
}

/**
 * Prepares the drag of a bar by `deltaDays`: `move` shifts its end (its duration is kept), `start` changes its duration
 * (the end stays), `end` moves the end and keeps the start. Refused on a closed item, on one without an end date and,
 * for a change of duration, when the pack keeps no duration on its items. Nothing is written.
 */
export function planDrag(services: GanttServices, itemId: string, kind: DragKind, deltaDays: number): Result<DragPlan> {
  const ctx = contextOf(services);
  const book = bookOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  if (!ctx || !book || !item || ctx.reader.isHidden(ctx.options.item.entity, itemId)) return refused(ganttRefusal('GANTT_NO_ITEM'));
  const fields = ctx.options.item.fields;
  if (isClosed(statusContext(ctx), item[fields.status])) return refused(ganttRefusal('GANTT_CLOSED'));
  const endDate = parseDate(item[fields.end]);
  if (!endDate) return refused(ganttRefusal('GANTT_NO_DATE'));
  const end = toSerial(endDate);
  const delta = Math.round(deltaDays);
  const project = book.projects.get(rootIdOf(ctx, item));
  const set = project ? nodesOf(book, project) : undefined;
  const node = set?.nodeOf.get((book.typed ? textOf(item[fields.type!]) : item.id).trim().toUpperCase());
  const lead = set && node !== undefined ? readLead(book, set, item, node) : null;
  const days = lead && !lead.fail ? lead.days : null;
  const start = days === null ? null : book.calendar.add(end, -days);
  const patch: Record<string, unknown> = {};
  let newEnd = end;
  let newStart = start;
  if (kind === 'move' || (kind === 'end' && (start === null || !book.leadField))) {
    newEnd = end + delta;
    newStart = days === null ? null : book.calendar.add(newEnd, -days);
  } else {
    if (!book.leadField) return refused(ganttRefusal('GANTT_NO_LEAD'));
    const first = start ?? end;
    if (kind === 'start') newStart = Math.min(end, first + delta);
    else newEnd = Math.max(first, end + delta);
    if (kind === 'end') newStart = first;
    patch[book.leadField] = Math.max(0, book.calendar.between(newStart ?? newEnd, newEnd));
  }
  if (newEnd !== end) patch[fields.end] = fromSerial(newEnd);
  const down = Object.keys(patch).length === 0 ? { rows: [], note: '' } : downstreamOf(services, ctx, item, patch);
  return ok({
    itemId, label: itemLabel(ctx, item), kind, patch, from: { start: start === null ? null : fromSerial(start), end: endDate },
    to: { start: newStart === null ? null : fromSerial(newStart), end: fromSerial(newEnd)! }, downstream: down.rows, note: down.note,
  });
}

/**
 * Writes a prepared drag: the item and, when `cascade`, the dates downstream - ONE gesture, undone as one.
 * Refused whole when a date changed since the plan was prepared.
 */
export function applyDrag(services: GanttServices, plan: DragPlan, cascade: boolean, label = 'Move on the Gantt chart'): Result<{ written: number }> {
  const ctx = contextOf(services);
  if (!ctx) return refused(ganttRefusal('GANTT_NO_ITEM'));
  const entity = ctx.options.item.entity;
  const endField = ctx.options.item.fields.end;
  const table = services.store.table(entity);
  const item = table.get(plan.itemId);
  if (!item || services.store.isHidden(entity, plan.itemId) || parseDate(item[endField]) !== plan.from.end) return refused(planRefusal(services, msg('STALE')));
  const rows = cascade ? plan.downstream : [];
  for (const row of rows) {
    const other = table.get(row.itemId);
    if (!other || services.store.isHidden(entity, row.itemId) || parseDate(other[endField]) !== row.oldDate) return refused(planRefusal(services, msg('STALE')));
  }
  if (Object.keys(plan.patch).length === 0 && rows.length === 0) return ok({ written: 0 });
  return services.store.tryTx({ label, command: DRAG_COMMAND }, (w) => {
    if (Object.keys(plan.patch).length > 0) w.update(entity, plan.itemId, plan.patch);
    for (const row of rows) w.update(entity, row.itemId, { [endField]: row.newDate });
    return { written: rows.length + (Object.keys(plan.patch).length > 0 ? 1 : 0) };
  });
}

const ids = (value: unknown): string[] => (Array.isArray(value) ? value.map(textOf) : textOf(value).split(';')).map((id) => id.trim()).filter((id) => id !== '');

interface LinkEnds { ctx: WorkContext; field: string; from: Rec; to: Rec; typed: boolean }

function endsOf(services: GanttServices, fromId: string, toId: string): Result<LinkEnds> {
  const ctx = contextOf(services);
  const book = bookOf(services);
  const table = ctx?.reader.table(ctx.options.item.entity);
  const from = table?.get(fromId);
  const to = table?.get(toId);
  if (!ctx || !book || !from || !to) return refused(ganttRefusal('GANTT_NO_ITEM'));
  if (!book.predecessorField) return refused(ganttRefusal('GANTT_LINK_NONE'));
  return ok({ ctx, field: book.predecessorField, from, to, typed: book.typed });
}

/** Whether the items of this workspace can be linked on the chart (the pack keeps predecessors on its items). */
export function canLink(services: GanttServices): boolean {
  return bookOf(services)?.predecessorField !== undefined;
}

/**
 * Links two items: `to` follows `from` (finish to start). With a catalogue of types the link is one of the item's own
 * predecessors (its type code), added to those it follows today; without one, the item itself is named. A link that
 * exists or that would close a loop is refused; one gesture.
 */
export function linkItems(services: GanttServices, fromId: string, toId: string, label = 'Link on the Gantt chart'): Result<void> {
  const ends = endsOf(services, fromId, toId);
  if (!ends.ok) return ends;
  const { ctx, field, from, to, typed } = ends.value;
  const entity = ctx.options.item.entity;
  const names = { from: itemLabel(ctx, from), to: itemLabel(ctx, to) };
  let value: unknown;
  if (typed) {
    const typeField = ctx.options.item.fields.type!;
    const code = textOf(from[typeField]).trim().toUpperCase();
    if (fromId === toId || code === textOf(to[typeField]).trim().toUpperCase()) return refused(ganttRefusal('GANTT_SAME_ITEM'));
    const own = splitCodes(to[field]);
    // The links the item follows today stay: its own, else those of its type.
    const base = own.length > 0 ? own : effectivePredecessors(ctx, to).filter((link) => link.source !== 'first' && link.type).map((link) => link.type!.id.trim().toUpperCase());
    if (base.includes(code)) return refused(ganttRefusal('GANTT_LINK_EXISTS', names));
    // The field keeps the codes as the pack declares it: a list of codes, or one text.
    const codes = splitCodes([...base, code].join(';'));
    value = Array.isArray(to[field]) || ctx.reader.entityDef(entity)?.fields.find((candidate) => candidate.key === field)?.kind !== 'text' ? codes : normalizePredecessors(codes.join(';'));
    const problem = ownPredecessorProblem(ctx, to, value);
    if (problem) return refused(problem);
  } else {
    if (fromId === toId) return refused(ganttRefusal('GANTT_SAME_ITEM'));
    const own = ids(to[field]);
    if (own.includes(fromId)) return refused(ganttRefusal('GANTT_LINK_EXISTS', names));
    // A loop: `from` already follows `to`, directly or not.
    const table = ctx.reader.table(entity);
    const seen = new Set<string>();
    const stack = [fromId];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id === toId) return refused(ganttRefusal('GANTT_LINK_LOOP', names));
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...ids(table.get(id)?.[field]));
    }
    value = [...own, fromId];
  }
  const saved = services.store.tryTx({ label, command: LINK_COMMAND }, (w) => { w.update(entity, toId, { [field]: value }); });
  return saved.ok ? ok(undefined) : saved;
}

/** Removes a link of the item's own; a link that comes from the catalogue of types is not one. */
export function unlinkItems(services: GanttServices, fromId: string, toId: string, label = 'Remove a link on the Gantt chart'): Result<void> {
  const ends = endsOf(services, fromId, toId);
  if (!ends.ok) return ends;
  const { ctx, field, from, to, typed } = ends.value;
  const key = typed ? textOf(from[ctx.options.item.fields.type!]).trim().toUpperCase() : fromId;
  const own = typed ? splitCodes(to[field]) : ids(to[field]);
  if (!own.includes(key)) return refused(ganttRefusal('GANTT_LINK_ABSENT', { from: itemLabel(ctx, from), to: itemLabel(ctx, to) }));
  const left = own.filter((entry) => entry !== key);
  const saved = services.store.tryTx({ label, command: LINK_COMMAND }, (w) => { w.update(ctx.options.item.entity, toId, { [field]: typed && !Array.isArray(to[field]) && typeof to[field] === 'string' ? left.join(';') : left }); });
  return saved.ok ? ok(undefined) : saved;
}

/** Closes an item from the chart (its menu): the status that says "done"; the rules of the work items do the rest. One gesture. */
export function closeItem(services: GanttServices, itemId: string, label = 'Close'): Result<void> {
  const ctx = contextOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  const done = ctx ? doneStatus(statusContext(ctx)) : undefined;
  if (!ctx || !item || done === undefined) return refused(ganttRefusal('GANTT_NO_ITEM'));
  const saved = services.store.tryTx({ label, command: FORM_COMMAND }, (w) => { w.update(ctx.options.item.entity, itemId, { [ctx.options.item.fields.status]: done }); });
  return saved.ok ? ok(undefined) : saved;
}

/** The items an item follows by a link of its own, as the menu of its row offers to remove them. */
export function ownLinksOf(services: GanttServices, itemId: string): { fromId: string; label: string }[] {
  const ctx = contextOf(services);
  const book = bookOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  if (!ctx || !book || !item || !book.predecessorField) return [];
  if (!book.typed) {
    return ids(item[book.predecessorField]).flatMap((id) => {
      const other = ctx.reader.table(ctx.options.item.entity).get(id);
      return other ? [{ fromId: id, label: itemLabel(ctx, other) }] : [];
    });
  }
  const own = new Set(splitCodes(item[book.predecessorField]));
  return effectivePredecessors(ctx, item).filter((link) => link.source === 'own' && link.item && link.type && own.has(link.type.id.trim().toUpperCase()))
    .map((link) => ({ fromId: link.item!.id, label: itemLabel(ctx, link.item!) }));
}
