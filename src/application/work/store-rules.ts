// The work rules plugged into the store (architecture § 5.2): they run inside
// every transaction, whatever wrote (a form, a grid cell, a paste, an import,
// a mass update), so that the same rule serves them all. What a write entails
// for the record itself is set in `onWrite`; what it entails for other
// records (sub-items closed, checklist seeded) in `afterWrite`.
import { isDeleted } from '../../domain/data/deleted';
import { sameValue } from '../../domain/data/values';
import type { Rec, Refusal } from '../../domain/model/records';
import type { AfterWriteContext, Derivation, StoreRule, WriteContext } from '../../domain/model/rules';
import { isBlank } from '../../domain/util/text';
import type { IsoDate } from '../../domain/util/dates';
import { derivedStart, hasTextLead, leadKeepingStart, parseLeadTime } from '../../domain/work/dates';
import { checkNewItem, initialValues, missingTitles, seedTitles } from '../../domain/work/items';
import { workRefusal } from '../../domain/work/messages';
import { defaultLeadOf, statusContext, subItemsOf, typeOfItem, type WorkContext } from '../../domain/work/model';
import { isRecursive } from '../../domain/work/options';
import { closingLike, defaultStatus, doneStatus, isClosed, isClosingTransition, isDone, isReopening, reopenStatus, selfEffects } from '../../domain/work/status';
import { descendants, subItemProblem } from '../../domain/work/subitems';
import { contextOf, FORM_COMMAND, todayOf, type WorkServices } from './context';

const label = (ctx: WorkContext, entity: string, field: string | undefined): string =>
  ctx.reader.entityDef(entity)?.fields.find((candidate) => candidate.key === field)?.label ?? field ?? '';

/** R-SCH-24, R-SCH-28, R-SCH-29, R-DAT-86, F-DAT-20: the stored start of an item. */
export function startDerivation(services: WorkServices): Derivation {
  return (rec) => {
    const ctx = contextOf(services);
    const fields = ctx?.options.item.fields;
    if (!ctx || !fields?.start) return undefined;
    const stored = rec[fields.start] ?? null;
    // A closed or deleted item keeps the start it had; so does an open one without end or with a lead time that does not read.
    if (isDeleted(rec) || isClosed(statusContext(ctx), rec[fields.status]) || !fields.leadTime || hasTextLead(rec[fields.leadTime])) return stored;
    return derivedStart(rec[fields.end], rec[fields.leadTime], defaultLeadOf(ctx, rec)) ?? stored;
  };
}

const OWN_CHECKLISTS = new WeakMap<object, Set<string>>();

/**
 * The items created with a checklist of their own (from a template: R-SCH-133), by id: the rule
 * does not seed the checklist of their type, even when their own is empty.
 */
export function ownChecklist(services: Pick<WorkServices, 'store'>): Set<string> {
  let ids = OWN_CHECKLISTS.get(services.store);
  if (!ids) OWN_CHECKLISTS.set(services.store, ids = new Set());
  return ids;
}

function itemOnWrite(services: WorkServices, ctx: WorkContext, write: WriteContext): Refusal | void {
  const { options } = ctx;
  const fields = options.item.fields;
  const { before, after, set } = write;
  if (!before) {
    for (const [field, value] of Object.entries(initialValues(ctx, after, write.gesture.asStored === true))) set(field, value);
    const refusal = checkNewItem(ctx, after, write.gesture.asStored === true);
    if (refusal) return refusal;
  }
  if (isRecursive(options) && (!before || !sameValue(before[options.subItems!.fields.parent], after[options.subItems!.fields.parent]) || isBlank(after[options.subItems!.fields.title]))) {
    const refusal = subItemProblem(ctx, after);
    if (refusal) return refusal;
  }
  if (fields.leadTime && !isBlank(after[fields.leadTime]) && parseLeadTime(after[fields.leadTime], options.maxLeadTime) === null) {
    return workRefusal('WORK_LEAD_NOT_DAYS', { lead: label(ctx, write.entity, fields.leadTime) }, { field: fields.leadTime });
  }
  const today = todayOf(services, ctx);
  const effects = selfEffects({
    ctx: statusContext(ctx), fields, before, after, today, user: services.user(), stamps: 'closed',
    endDateReopens: options.cascades.endDateReopens && write.gesture.command !== FORM_COMMAND,
  });
  for (const [field, value] of Object.entries(effects)) set(field, value);
  // R-SCH-95: the stored copy of the next deadline is emptied at each save (the value is computed).
  if (fields.nextDeadline && !isBlank(after[fields.nextDeadline])) set(fields.nextDeadline, null);
}

/** R-SCH-102: closing an item closes its open sub-items like it; a sub-item already closed keeps its own status. */
function closeSubItems(ctx: WorkContext, write: AfterWriteContext, today: string): void {
  const sub = ctx.options.subItems!;
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const closing = closingLike(status, write.after[fields.status]);
  if (closing === undefined) return;
  const completedOn = (fields.completedOn ? write.after[fields.completedOn] : undefined) ?? today;
  for (const rec of descendants(ctx, write.after.id)) {
    if (isClosed(status, rec[sub.fields.status])) continue;
    write.writer.update(sub.entity, rec.id, { [sub.fields.status]: closing, ...(sub.fields.completedOn ? { [sub.fields.completedOn]: completedOn } : {}) });
  }
}

/** R-SCH-103: the checklist of the type becomes sub-items, unless the creator already gave the item its own. */
function seedChecklist(ctx: WorkContext, write: AfterWriteContext): void {
  const sub = ctx.options.subItems!;
  if (subItemsOf(ctx, write.after.id, { includeDeleted: true }).length > 0) return;
  const status = defaultStatus(statusContext(ctx));
  const closed = isClosed(statusContext(ctx), write.after[ctx.options.item.fields.status]);
  for (const title of missingTitles([], sub.fields.title, seedTitles(ctx, write.after))) {
    const values: Record<string, unknown> = { [sub.fields.parent]: write.after.id, [sub.fields.title]: title, [sub.fields.status]: status };
    // In a recursive breakdown the sub-item is an item: it sits on the line of its parent.
    if (isRecursive(ctx.options)) for (const level of ctx.levels) if (level.workItemField) values[level.workItemField] = write.after[level.workItemField];
    // R-SCH-87: an item created closed has its checklist closed with it.
    if (closed) values[sub.fields.status] = closingLike(statusContext(ctx), write.after[ctx.options.item.fields.status]) ?? status;
    write.writer.insert(sub.entity, values);
  }
}

/** What a sub-item written entails for its parent, by the options of the pack. */
function followSubItem(ctx: WorkContext, write: AfterWriteContext, parentEntity: string): void {
  const sub = ctx.options.subItems!;
  const status = statusContext(ctx);
  const parentId = write.after[sub.fields.parent];
  if (typeof parentId !== 'string' || parentId === '') return;
  const parent = ctx.reader.table(parentEntity).get(parentId);
  const parentStatus = parentEntity === ctx.options.item.entity ? ctx.options.item.fields.status : sub.fields.status;
  if (!parent || isDeleted(parent)) return;
  const open = !isClosed(status, write.after[sub.fields.status]);
  const wasOpen = write.before !== undefined && !isClosed(status, write.before[sub.fields.status]);
  if (ctx.options.cascades.subItemReopensParent && open && !wasOpen && isClosed(status, parent[parentStatus])) {
    write.writer.update(parentEntity, parent.id, { [parentStatus]: reopenStatus(status) });
  }
  if (ctx.options.cascades.parentFollowsSubItems && isDone(status, write.after[sub.fields.status]) && !isClosed(status, parent[parentStatus])) {
    const siblings = subItemsOf(ctx, parent.id);
    const done = doneStatus(status);
    if (done !== undefined && siblings.every((rec) => isClosed(status, rec[sub.fields.status])) && siblings.some((rec) => isDone(status, rec[sub.fields.status]))) {
      write.writer.update(parentEntity, parent.id, { [parentStatus]: done });
    }
  }
}

function subItemOnWrite(services: WorkServices, ctx: WorkContext, write: WriteContext): Refusal | void {
  const sub = ctx.options.subItems!;
  const refusal = subItemProblem(ctx, write.after);
  if (refusal) return refusal;
  // R-SCH-101: only "done" stamps the completion date; a cancellation writes none; a date never reopens a sub-item.
  const effects = selfEffects({
    ctx: statusContext(ctx), fields: { status: sub.fields.status, completedOn: sub.fields.completedOn }, before: write.before, after: write.after,
    today: todayOf(services, ctx), user: services.user(), stamps: 'done', endDateReopens: false,
  });
  for (const [field, value] of Object.entries(effects)) write.set(field, value);
}

/** The rule of the work items and of their sub-items (R-SCH-86..90, R-SCH-101..103). */
export function workItemRule(services: WorkServices): StoreRule {
  const reading = (write: { reader: WriteContext['reader'] }): WorkContext | undefined => contextOf(services, write.reader);
  return {
    name: 'work.items',
    onWrite(write) {
      const ctx = reading(write);
      if (!ctx) return;
      if (write.entity === ctx.options.item.entity) return itemOnWrite(services, ctx, write);
      if (ctx.options.subItems && write.entity === ctx.options.subItems.entity) return subItemOnWrite(services, ctx, write);
    },
    afterWrite(write) {
      const ctx = reading(write);
      const sub = ctx?.options.subItems;
      if (!ctx || !sub) return;
      const status = statusContext(ctx);
      if (write.entity === ctx.options.item.entity) {
        const fields = ctx.options.item.fields;
        if (!write.before && !ownChecklist(services).delete(write.after.id)) seedChecklist(ctx, write);
        if (ctx.options.cascades.closeSubItems && isClosingTransition(status, fields.status, write.before, write.after)) {
          closeSubItems(ctx, write, todayOf(services, ctx));
        }
        if (isRecursive(ctx.options) && (isReopening(status, fields.status, write.before, write.after) || isClosingTransition(status, fields.status, write.before, write.after) || !write.before)) {
          followSubItem(ctx, write, ctx.options.item.entity);
        }
      } else if (write.entity === sub.entity) {
        followSubItem(ctx, write, ctx.options.item.entity);
      }
    },
  };
}

/** F-DAT-20: when the default lead time of a type changes, the items that follow it take their new start. */
export function typeFollowRule(services: WorkServices): StoreRule {
  return {
    name: 'work.typeDefaults',
    afterWrite(write) {
      const ctx = contextOf(services, write.reader);
      const types = ctx?.options.types;
      const fields = ctx?.options.item.fields;
      if (!ctx || !types || write.entity !== types.entity || !fields?.start || !fields.type || !fields.leadTime || !types.fields.defaultLeadTime) return;
      if (!write.before || sameValue(write.before[types.fields.defaultLeadTime], write.after[types.fields.defaultLeadTime])) return;
      const status = statusContext(ctx);
      for (const item of ctx.reader.table(ctx.options.item.entity).find(fields.type, write.after.id)) {
        if (isClosed(status, item[fields.status]) || !isBlank(item[fields.leadTime])) continue;
        const start = derivedStart(item[fields.end], null, write.after[types.fields.defaultLeadTime]);
        if (start && start !== item[fields.start]) write.writer.update(ctx.options.item.entity, item.id, { [fields.start]: start });
      }
    },
  };
}

/** The start an item shows: derived while it is open, stored once it is closed (R-SCH-24). */
export function shownStart(ctx: WorkContext, item: Rec): unknown {
  const fields = ctx.options.item.fields;
  if (!fields.start) return null;
  if (!fields.leadTime || isClosed(statusContext(ctx), item[fields.status]) || isDeleted(item)) return item[fields.start] ?? null;
  return derivedStart(item[fields.end], item[fields.leadTime], typeOfItem(ctx, item)?.[ctx.options.types?.fields.defaultLeadTime ?? '']) ?? item[fields.start] ?? null;
}

/**
 * R-SCH-26: what an end date TYPED by the user writes on an item (a cell of a schedule, the date
 * picker, a mass update without lead time; never a date that was calculated): the end, and the
 * lead time that keeps the start the item showed. A closed or deleted item keeps its lead time:
 * its start is its own, not a base of the planning (Sch_Activities.ApplyForecastDate, keepStart).
 */
export function typedEnd(ctx: WorkContext, item: Rec, end: IsoDate): Record<string, unknown> {
  const fields = ctx.options.item.fields;
  const patch: Record<string, unknown> = { [fields.end]: end };
  if (!fields.leadTime || !fields.start || isDeleted(item) || isClosed(statusContext(ctx), item[fields.status])) return patch;
  const lead = leadKeepingStart(shownStart(ctx, item), end, item[fields.leadTime], defaultLeadOf(ctx, item));
  if (lead !== undefined) patch[fields.leadTime] = lead;
  return patch;
}
