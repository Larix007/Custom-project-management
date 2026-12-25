// What the work rules read: the items, their line (the container of a level
// that carries them), their type, their sub-items. Every name comes from the
// options of the pack; nothing here knows an entity or a field.
import { isDeleted } from '../data/deleted';
import { effective } from '../data/effective';
import { isEmptyValue } from '../data/values';
import type { ListLookup, Reader, SettingReader } from '../model/reading';
import type { Rec } from '../model/records';
import type { LevelDef } from '../model/schema';
import { parseDate, type IsoDate } from '../util/dates';
import { parseNumber } from '../util/numbers';
import { textOf } from '../util/text';
import { orderedLevels, type WorkOptions } from './options';
import type { StatusContext } from './status';

export interface WorkContext {
  reader: Reader;
  options: WorkOptions;
  /** The levels of the pack, root first. */
  levels: readonly LevelDef[];
  lists: ListLookup;
  settings: SettingReader;
}

export function workContext(reader: Reader, options: WorkOptions, levels: readonly LevelDef[], lists: ListLookup, settings: SettingReader): WorkContext {
  return { reader, options, levels: orderedLevels(levels), lists, settings };
}

export const statusContext = (ctx: WorkContext): StatusContext => ({ lists: ctx.lists, list: ctx.options.statusList });

/** A line: the record of a level that carries work items. */
export interface LineRef {
  level: LevelDef;
  id: string;
}

const idOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The line of an item: the deepest level it names (an item of a lower level also names the levels above). */
export function lineOf(ctx: WorkContext, item: Record<string, unknown>): LineRef | undefined {
  for (let i = ctx.levels.length - 1; i >= 0; i--) {
    const level = ctx.levels[i]!;
    const id = level.workItemField ? idOf(item[level.workItemField]) : '';
    if (id !== '') return { level, id };
  }
  return undefined;
}

export const lineKey = (line: LineRef): string => `${line.level.key}:${line.id}`;

export function levelByKey(ctx: WorkContext, key: unknown): LevelDef | undefined {
  const wanted = textOf(key).toUpperCase();
  return wanted === '' ? undefined : ctx.levels.find((level) => level.key.toUpperCase() === wanted);
}

export function lineRecord(ctx: WorkContext, line: LineRef): Rec | undefined {
  return ctx.reader.table(line.level.entity).get(line.id);
}

/** The line and the lines above it, root first. */
export function lineChain(ctx: WorkContext, line: LineRef): { level: LevelDef; rec: Rec }[] {
  const chain: { level: LevelDef; rec: Rec }[] = [];
  let current: LineRef | undefined = line;
  for (let guard = 0; current && guard < 16; guard++) {
    const rec = lineRecord(ctx, current);
    if (!rec) break;
    chain.unshift({ level: current.level, rec });
    const parent: LevelDef | undefined = current.level.parent ? ctx.levels.find((level) => level.key === current!.level.parent) : undefined;
    const parentId: string = parent && current.level.parentField ? idOf(rec[current.level.parentField]) : '';
    current = parent && parentId !== '' ? { level: parent, id: parentId } : undefined;
  }
  return chain;
}

function ownLabel(ctx: WorkContext, level: LevelDef, rec: Rec): string {
  const def = ctx.reader.entityDef(level.entity);
  const field = ctx.options.lineLabels?.[level.key] ?? def?.titleField ?? def?.businessKey?.[0];
  return (field ? textOf(effective(ctx.reader, ctx.settings, level.entity, rec, field)) : '') || rec.id;
}

/** How a line is named: "P-100 / 0332417130" (R-SCH-83). */
export function lineLabel(ctx: WorkContext, line: LineRef): string {
  const parts = lineChain(ctx, line).map(({ level, rec }) => ownLabel(ctx, level, rec));
  return parts.length > 0 ? parts.join(' / ') : line.id;
}

/** The name of a line without the lines above it: "0332417130". */
export function lineOwnLabel(ctx: WorkContext, line: LineRef): string {
  const rec = lineRecord(ctx, line);
  return rec ? ownLabel(ctx, line.level, rec) : line.id;
}

/** The record of the root level an item belongs to (its project). */
export function rootIdOf(ctx: WorkContext, item: Record<string, unknown>): string {
  const root = ctx.levels[0];
  return root?.workItemField ? idOf(item[root.workItemField]) : '';
}

export function typeOfItem(ctx: WorkContext, item: Record<string, unknown>): Rec | undefined {
  const types = ctx.options.types;
  const field = ctx.options.item.fields.type;
  if (!types || !field) return undefined;
  const id = idOf(item[field]);
  return id === '' ? undefined : ctx.reader.table(types.entity).get(id);
}

export function typeName(ctx: WorkContext, type: Rec | undefined): string {
  return type && ctx.options.types ? textOf(type[ctx.options.types.fields.name]) || type.id : '';
}

/** R-SCH-08: the level of a type; empty or unknown reads as the level the field says empty means (the lowest by default). */
export function typeLevel(ctx: WorkContext, type: Rec | undefined): LevelDef | undefined {
  const types = ctx.options.types;
  if (!types?.fields.level || !type) return ctx.levels[ctx.levels.length - 1];
  const found = levelByKey(ctx, type[types.fields.level]);
  if (found) return found;
  const field = ctx.reader.entityDef(types.entity)?.fields.find((candidate) => candidate.key === types.fields.level);
  return levelByKey(ctx, field?.emptyMeans) ?? ctx.levels[ctx.levels.length - 1];
}

/** R-SCH-82: an empty active state reads as active. */
export function isTypeActive(ctx: WorkContext, type: Rec): boolean {
  const field = ctx.options.types?.fields.active;
  if (!field) return true;
  const value = type[field];
  return isEmptyValue(value) || value === true || /^(yes|true|1|active)$/i.test(textOf(value));
}

/** R-SCH-82: the types in display order: sort order, then name. */
export function typesInOrder(ctx: WorkContext): Rec[] {
  const types = ctx.options.types;
  if (!types) return [];
  const sortField = types.fields.sort;
  const rows = ctx.reader.table(types.entity).all().map((rec) => ({
    rec, sort: sortField ? parseNumber(rec[sortField]) ?? Number.POSITIVE_INFINITY : 0, name: typeName(ctx, rec).toUpperCase(),
  }));
  return rows.sort((a, b) => a.sort - b.sort || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((row) => row.rec);
}

/** The default lead time of the type of an item (the value an empty lead time follows). */
export function defaultLeadOf(ctx: WorkContext, item: Record<string, unknown>): unknown {
  const field = ctx.options.types?.fields.defaultLeadTime;
  return field ? typeOfItem(ctx, item)?.[field] : undefined;
}

export interface ItemQuery {
  includeDeleted?: boolean;
}

/** The items of a line (those of the lines below it are not its own). */
export function itemsOfLine(ctx: WorkContext, line: LineRef, query: ItemQuery = {}): Rec[] {
  if (!line.level.workItemField) return [];
  return ctx.reader.table(ctx.options.item.entity).find(line.level.workItemField, line.id, query)
    .filter((item) => lineOf(ctx, item)?.level.key === line.level.key && (query.includeDeleted || !ctx.reader.isHidden(ctx.options.item.entity, item.id)));
}

/** The lines of a level under a record of the level above. */
export function linesUnder(ctx: WorkContext, level: LevelDef, parentId: string): Rec[] {
  if (!level.parentField) return [];
  return ctx.reader.table(level.entity).find(level.parentField, parentId).filter((rec) => !ctx.reader.isHidden(level.entity, rec.id));
}

/** The item of a type on a line, deleted ones included when asked (one per type and per line, C-SCH-29). */
export function itemOfType(ctx: WorkContext, line: LineRef, typeId: string, query: ItemQuery = {}): Rec | undefined {
  const field = ctx.options.item.fields.type;
  if (!field) return undefined;
  const found = itemsOfLine(ctx, line, query).filter((item) => item[field] === typeId);
  return found.find((item) => !isDeleted(item)) ?? found[0];
}

/** "P-100 / 0332417130 - Pre-Gate A Meeting" (R-SCH-83); an item without type is named by its title. */
export function itemLabel(ctx: WorkContext, item: Record<string, unknown>): string {
  const line = lineOf(ctx, item);
  const fields = ctx.options.item.fields;
  const own = typeName(ctx, typeOfItem(ctx, item)) || (fields.title ? textOf(item[fields.title]) : '') || textOf(item.id);
  return line ? `${lineLabel(ctx, line)} - ${own}` : own;
}

/** The living sub-items of an item. */
export function subItemsOf(ctx: WorkContext, parentId: string, query: ItemQuery = {}): Rec[] {
  const sub = ctx.options.subItems;
  if (!sub) return [];
  return ctx.reader.table(sub.entity).find(sub.fields.parent, parentId, query)
    .filter((rec) => query.includeDeleted || !ctx.reader.isHidden(sub.entity, rec.id));
}

/** How deep a record sits under its ancestors of the same entity (0 = top). -1 when its parents loop. */
export function depthOf(ctx: WorkContext, entity: string, parentField: string, parentId: unknown): number {
  let depth = 0;
  const seen = new Set<string>();
  for (let id = idOf(parentId); id !== ''; depth++) {
    if (seen.has(id)) return -1;
    seen.add(id);
    id = idOf(ctx.reader.table(entity).get(id)?.[parentField]);
  }
  return depth;
}

/** Today as the rules read it: the date of the setting of the pack when it holds one (demonstrations, tests), else the clock's. */
export function workToday(ctx: Pick<WorkContext, 'options' | 'settings'>, clockToday: IsoDate): IsoDate {
  const key = ctx.options.todaySetting;
  const forced = key ? parseDate(ctx.settings.get<unknown>(key)) : null;
  return forced ?? clockToday;
}
