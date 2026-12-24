// What the delivered widgets of a dashboard show (architecture § 8 bis D),
// computed on any pack: the entities, their fields and the semantic roles of
// the list values tell what a status, a deadline and a person in charge are.
// No name of a business entity is ever written here. Pure functions.
import type { History, Rec } from '../model/records';
import type { ListLookup, Reader } from '../model/reading';
import type { EntityDef, FieldDef } from '../model/schema';
import { containerField, recordTitle } from '../records';
import { diffDays, isIsoDate, type IsoDate } from '../util/dates';

export interface WidgetScope {
  /** The entity whose records are the projects, and the project shown (a project dashboard). */
  projectEntity?: string;
  projectId?: string;
}

export interface WidgetItem {
  entity: string;
  entityLabel: string;
  id: string;
  title: string;
  /** The date the item is listed for. */
  date?: IsoDate;
  /** Days from today to that date: negative when it is passed. */
  days?: number;
  status?: { label: string; color?: string };
}

/** The work entities of a pack: what a dashboard counts and lists. */
export function workEntities(entities: readonly EntityDef[]): EntityDef[] {
  return entities.filter((def) => def.class === 'work' && !def.key.startsWith('_'));
}

/** The field that tells the state of a record: the first list field whose list has a closing value. */
export function statusField(def: EntityDef, lists: ListLookup): FieldDef | undefined {
  const named = typeof def.options?.statusField === 'string' ? def.fields.find((field) => field.key === def.options!.statusField) : undefined;
  if (named) return named;
  return def.fields.find((field) => field.kind === 'list' && lists.withRole(field.list ?? '', 'closed').length > 0)
    ?? def.fields.find((field) => field.kind === 'list' && field.options?.hidden !== true);
}

/** The date a record is due: the field the pack names (`options.deadlineField`), else the last date of the entity that is not a start. */
export function deadlineField(def: EntityDef): FieldDef | undefined {
  const named = typeof def.options?.deadlineField === 'string' ? def.fields.find((field) => field.key === def.options!.deadlineField) : undefined;
  if (named) return named;
  const dates = def.fields.filter((field) => field.kind === 'date' && field.options?.hidden !== true && !field.derived);
  if (dates.length === 0) return undefined;
  const preferred = dates.find((field) => /^(due|deadline|end|finish|target|date)/i.test(field.key));
  return preferred ?? (dates.length > 1 ? dates[dates.length - 1] : undefined);
}

/** The field that names who is in charge: a `user` field, else the first reference to a reference entity of people the pack marks or names. */
export function ownerField(def: EntityDef, entities: readonly EntityDef[]): FieldDef | undefined {
  const named = typeof def.options?.ownerField === 'string' ? def.fields.find((field) => field.key === def.options!.ownerField) : undefined;
  if (named) return named;
  const user = def.fields.find((field) => field.kind === 'user' && !['createdBy', 'updatedBy'].includes(field.key));
  if (user) return user;
  return def.fields.find((field) => {
    if (field.kind !== 'ref') return false;
    const target = entities.find((entity) => entity.key === field.ref);
    return target?.class === 'reference' && (target.options?.people === true || /^(person|people|user|member|resource)/i.test(target.key));
  });
}

function inScope(def: EntityDef, rec: Rec, scope: WidgetScope): boolean {
  if (!scope.projectId || !scope.projectEntity) return true;
  if (def.key === scope.projectEntity) return rec.id === scope.projectId;
  const field = containerField(def, scope.projectEntity);
  return field !== undefined && rec[field] === scope.projectId;
}

function living(reader: Reader, def: EntityDef, scope: WidgetScope): Rec[] {
  if (!reader.entityDef(def.key)) return [];
  return reader.table(def.key).all().filter((rec) => !reader.isHidden(def.key, rec.id) && inScope(def, rec, scope));
}

function isClosed(def: EntityDef, rec: Rec, lists: ListLookup): boolean {
  const field = statusField(def, lists);
  return field !== undefined && lists.hasRole(field.list ?? '', rec[field.key], 'closed');
}

function itemOf(def: EntityDef, rec: Rec, lists: ListLookup, date?: IsoDate, today?: IsoDate): WidgetItem {
  const field = statusField(def, lists);
  const value = field ? rec[field.key] : undefined;
  const entry = field && value ? lists.values(field.list ?? '').find((item) => item.value === value) : undefined;
  return {
    entity: def.key, entityLabel: def.label, id: rec.id, title: recordTitle(def, rec),
    ...(date ? { date } : {}), ...(date && today ? { days: diffDays(today, date) } : {}),
    ...(field && value ? { status: { label: lists.label(field.list ?? '', value), ...(entry?.color ? { color: entry.color } : {}) } } : {}),
  };
}

export interface StatusCount {
  value: string;
  label: string;
  color?: string;
  count: number;
  closed: boolean;
}

export interface StatusCounts {
  entity: string;
  entityLabel: string;
  fieldLabel: string;
  total: number;
  counts: StatusCount[];
}

/** The records of an entity counted by state, in the order of the list; a state nobody holds is left out. */
export function countsByStatus(reader: Reader, def: EntityDef, lists: ListLookup, scope: WidgetScope = {}): StatusCounts | null {
  const field = statusField(def, lists);
  if (!field) return null;
  const recs = living(reader, def, scope);
  const byValue = new Map<string, number>();
  for (const rec of recs) {
    const value = typeof rec[field.key] === 'string' ? (rec[field.key] as string) : '';
    byValue.set(value, (byValue.get(value) ?? 0) + 1);
  }
  const counts: StatusCount[] = [];
  for (const item of lists.values(field.list ?? '')) {
    const count = byValue.get(item.value);
    if (!count) continue;
    byValue.delete(item.value);
    counts.push({ value: item.value, label: lists.label(field.list ?? '', item.value), color: item.color, count, closed: item.roles.includes('closed') });
  }
  for (const [value, count] of byValue) counts.push({ value, label: value, count, closed: false });
  return { entity: def.key, entityLabel: def.labelPlural, fieldLabel: field.label, total: recs.length, counts };
}

interface DatedOptions {
  /** Today, yyyy-mm-dd. */
  today: IsoDate;
  /** How many days ahead "upcoming" looks. */
  days?: number;
  limit?: number;
}

function dated(reader: Reader, entities: readonly EntityDef[], lists: ListLookup, scope: WidgetScope, options: DatedOptions, keep: (days: number) => boolean): WidgetItem[] {
  const items: WidgetItem[] = [];
  for (const def of workEntities(entities)) {
    const field = deadlineField(def);
    if (!field) continue;
    for (const rec of living(reader, def, scope)) {
      const date = rec[field.key];
      if (!isIsoDate(date) || isClosed(def, rec, lists)) continue;
      if (keep(diffDays(options.today, date))) items.push(itemOf(def, rec, lists, date, options.today));
    }
  }
  items.sort((a, b) => a.date!.localeCompare(b.date!) || a.title.localeCompare(b.title));
  return items.slice(0, options.limit ?? 50);
}

/** What is still open and due from today within the days given (14 by default), the nearest first. */
export function upcomingDeadlines(reader: Reader, entities: readonly EntityDef[], lists: ListLookup, options: DatedOptions, scope: WidgetScope = {}): WidgetItem[] {
  const ahead = options.days ?? 14;
  return dated(reader, entities, lists, scope, options, (days) => days >= 0 && days <= ahead);
}

/** What is still open after its due date, the oldest first. */
export function lateItems(reader: Reader, entities: readonly EntityDef[], lists: ListLookup, options: DatedOptions, scope: WidgetScope = {}): WidgetItem[] {
  return dated(reader, entities, lists, scope, options, (days) => days < 0);
}

/**
 * What is still open and in the charge of the user: his name in a `user`
 * field, or a reference to the person who bears his name.
 */
export function myItems(
  reader: Reader, entities: readonly EntityDef[], lists: ListLookup, userName: string,
  options: { today?: IsoDate; limit?: number } = {}, scope: WidgetScope = {},
): WidgetItem[] {
  const wanted = userName.trim().toLowerCase();
  if (wanted.length === 0) return [];
  const items: WidgetItem[] = [];
  for (const def of workEntities(entities)) {
    const field = ownerField(def, entities);
    if (!field) continue;
    const target = field.kind === 'ref' ? entities.find((entity) => entity.key === field.ref) : undefined;
    const mine = new Set<string>();
    if (target && reader.entityDef(target.key)) {
      for (const person of reader.table(target.key).all()) {
        if (recordTitle(target, person).trim().toLowerCase() === wanted) mine.add(person.id);
      }
    }
    const due = deadlineField(def);
    for (const rec of living(reader, def, scope)) {
      const held = rec[field.key];
      const isMine = target ? typeof held === 'string' && mine.has(held) : typeof held === 'string' && held.trim().toLowerCase() === wanted;
      if (!isMine || isClosed(def, rec, lists)) continue;
      const date = due && isIsoDate(rec[due.key]) ? (rec[due.key] as IsoDate) : undefined;
      items.push(itemOf(def, rec, lists, date, options.today));
    }
  }
  // Dated items first, the nearest date first; then the others by title.
  items.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.title.localeCompare(b.title));
  return items.slice(0, options.limit ?? 50);
}

export interface RecentGesture {
  id: string;
  label: string;
  by: string;
  at: string;
  records: number;
}

/** The last gestures of the users that are still applied, the most recent first; what the application wrote itself is left out. */
export function recentGestures(history: Pick<History, 'undo'>, limit = 8): RecentGesture[] {
  const lines: RecentGesture[] = [];
  for (let index = history.undo.length - 1; index >= 0 && lines.length < limit; index--) {
    const gesture = history.undo[index]!.gesture;
    if (gesture.system) continue;
    lines.push({
      id: gesture.id ?? String(index), label: gesture.label, by: gesture.by ?? '', at: gesture.at ?? '',
      records: gesture.records ?? history.undo[index]!.changes.length,
    });
  }
  return lines;
}
