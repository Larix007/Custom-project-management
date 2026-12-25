// Creating a work item: the conditions (the line exists, the type is known,
// active and of the level of the line, one item per type and per line), the
// values it starts with, and the checklist its type seeds. The same checks
// serve the form, the grid cell, the batch wizard, a template applied and the
// import: they run in the store rule of the feature.
import { deletedPhrase, isDeleted } from '../data/deleted';
import type { Rec, Refusal } from '../model/records';
import { clean, isBlank, textOf } from '../util/text';
import { parseLeadTime } from './dates';
import { workRefusal } from './messages';
import {
  itemLabel, itemsOfLine, levelByKey, lineLabel, lineOf, lineRecord, statusContext, typeLevel, typeName, typeOfItem, isTypeActive, type WorkContext,
} from './model';
import { initialStatus, resolveStatus } from './status';

const itemWord = (ctx: WorkContext): string => (ctx.reader.entityDef(ctx.options.item.entity)?.label ?? 'item').toLowerCase();

/**
 * R-SCH-86: the conditions of a creation, in the order of the original: (1) the line exists,
 * (2) a line of a lower level still belongs to the line above it, (3) the type is in the
 * catalogue, (4) it is active, (5) its level is the level of the line, (6) one item per type and
 * per line: a living one refuses, a deleted one keeps the place (it is restored, never recreated).
 */
export function checkNewItem(ctx: WorkContext, values: Record<string, unknown>, asStored = false): Refusal | null {
  const fields = ctx.options.item.fields;
  const line = lineOf(ctx, values);
  const root = ctx.levels[0];
  if (!line || !root) return workRefusal('WORK_LINE_MISSING', { level: root?.label ?? 'line', line: '' }, { field: root?.workItemField });
  // (1) every level the item names, root first.
  for (const level of ctx.levels) {
    const id = level.workItemField ? textOf(values[level.workItemField]) : '';
    if (id === '') continue;
    const rec = ctx.reader.table(level.entity).get(id);
    if (!rec || isDeleted(rec) || ctx.reader.isHidden(level.entity, id)) {
      return level === root
        ? workRefusal('WORK_LINE_MISSING', { level: level.label, line: id }, { field: level.workItemField })
        : workRefusal('WORK_LINE_DETACHED', { level: level.label, parent: root.label, line: rec ? lineLabel(ctx, { level, id }) : id }, { field: level.workItemField });
    }
    // (2) a lower line names the same upper line as the item does.
    const parent = level.parent ? levelByKey(ctx, level.parent) : undefined;
    if (parent?.workItemField && level.parentField) {
      const said = textOf(values[parent.workItemField]);
      if (said !== '' && said !== textOf(rec[level.parentField])) {
        return workRefusal('WORK_LINE_DETACHED', { level: level.label, parent: parent.label, line: lineLabel(ctx, { level, id }) }, { field: level.workItemField });
      }
    }
  }
  if (!lineRecord(ctx, line)) return workRefusal('WORK_LINE_MISSING', { level: line.level.label, line: line.id });
  if (!ctx.options.types || !fields.type) return null;
  const typeField = ctx.reader.entityDef(ctx.options.item.entity)?.fields.find((field) => field.key === fields.type);
  // (3) (4) (5)
  if (isBlank(values[fields.type])) return workRefusal('WORK_TYPE_REQUIRED', { field: typeField?.label ?? 'Type' }, { field: fields.type });
  const type = typeOfItem(ctx, values);
  if (!type) return workRefusal('WORK_TYPE_UNKNOWN', { type: textOf(values[fields.type]) }, { field: fields.type });
  const name = typeName(ctx, type);
  // R-SCH-60: an item that comes back as it was stored (an archive) keeps its type and its line, even off level: it is told, never refused.
  if (!asStored && !isTypeActive(ctx, type)) return workRefusal('WORK_TYPE_INACTIVE', { type: name }, { field: fields.type });
  const level = typeLevel(ctx, type);
  if (!asStored && level && level.key !== line.level.key) {
    return workRefusal('WORK_TYPE_LEVEL', { type: name, level: level.label, lineLevel: line.level.label, variant: level.key }, { field: fields.type });
  }
  // (6)
  if (ctx.options.onePerTypePerLine) {
    // The record being created is already in its table: it is not its own twin.
    const twins = itemsOfLine(ctx, line, { includeDeleted: true }).filter((other) => other[fields.type!] === type.id && other.id !== values.id);
    const twin = twins.find((other) => !isDeleted(other)) ?? twins[0];
    if (twin) {
      const label = itemLabel(ctx, twin);
      return workRefusal(isDeleted(twin) ? 'WORK_ITEM_DELETED_TWIN' : 'WORK_ITEM_EXISTS', { item: itemWord(ctx), label, phrase: deletedPhrase(twin), deletedOn: textOf(twin._deletedOn).slice(0, 10), deletedBy: textOf(twin._deletedBy) }, { id: twin.id });
    }
  }
  return null;
}

/**
 * R-SCH-87: what a new item starts with when the caller gave nothing: the default status of its
 * type when it is one of the list, else the default of the list; and, when the pack says so
 * (`newItemCopiesLead`), the default lead time of its type, COPIED when it reads - a later change
 * of the default then leaves the item where it is. Without the option the lead time stays EMPTY:
 * it follows the default of its type, live (architecture § 4, principle 3). A record that comes
 * back as it was stored (`asStored`) keeps the lead time it had, even empty.
 */
export function initialValues(ctx: WorkContext, values: Record<string, unknown>, asStored = false): Record<string, unknown> {
  const fields = ctx.options.item.fields;
  const types = ctx.options.types;
  const out: Record<string, unknown> = {};
  if (resolveStatus(statusContext(ctx), values[fields.status]) === undefined) {
    const typeDefault = types?.fields.defaultStatus ? typeOfItem(ctx, values)?.[types.fields.defaultStatus] : undefined;
    out[fields.status] = initialStatus(statusContext(ctx), typeDefault);
  }
  if (ctx.options.newItemCopiesLead && !asStored && fields.leadTime && types?.fields.defaultLeadTime && isBlank(values[fields.leadTime])) {
    const days = parseLeadTime(typeOfItem(ctx, values)?.[types.fields.defaultLeadTime], ctx.options.maxLeadTime);
    if (days !== null) out[fields.leadTime] = days;
  }
  return out;
}

/** R-SCH-09: the titles of a checklist: trimmed, blanks and doubles (case aside) removed, line breaks read as separators. */
export function checklistTitles(template: unknown, separator = '|'): string[] {
  const raw = Array.isArray(template) ? template.map(textOf) : textOf(template).replace(/\r\n|\r|\n/g, separator).split(separator);
  const kept: string[] = [];
  for (const part of raw) {
    const title = part.trim();
    if (title !== '' && !kept.some((other) => other.toLowerCase() === title.toLowerCase())) kept.push(title);
  }
  return kept;
}

export const normalizeChecklist = (template: unknown, separator = '|'): string => checklistTitles(template, separator).join(separator);

/** R-SCH-103: the titles of a checklist an item does not have yet (case and edge blanks aside). */
export function missingTitles(existing: readonly Rec[], titleField: string, titles: readonly string[]): string[] {
  const held = new Set(existing.map((rec) => clean(rec[titleField]).toLowerCase()));
  return titles.filter((title) => !held.has(title.toLowerCase()));
}

/** The checklist a new item is seeded with: the one given by its creator (a template item), else its type's. */
export function seedTitles(ctx: WorkContext, item: Record<string, unknown>, given?: unknown): string[] {
  const types = ctx.options.types;
  const separator = types?.checklistSeparator ?? '|';
  if (given !== undefined && !isBlank(given)) return checklistTitles(given, separator);
  return types?.fields.checklist ? checklistTitles(typeOfItem(ctx, item)?.[types.fields.checklist], separator) : [];
}
