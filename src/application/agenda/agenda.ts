// The agenda read from the workspace (F-PLN-49..58): the open work items and
// their open sub-items, ranked by the pure rules; the follow-up date and the
// comments written in place, each gesture as one history entry. The same
// query serves the view and the widgets of the dashboards.
import {
  buildAgenda, horizonDaysForWeeks, postponementWarnings, weekCountOf, type AgendaItem, type AgendaResult, type AgendaRow, type AgendaSub,
} from '../../domain/agenda/agenda';
import { AGENDA_FEATURE, readAgendaOptions, type AgendaOptions } from '../../domain/agenda/options';
import { labelOf } from '../../domain/agenda/wording';
import { refusal, refused, type Rec, type Result } from '../../domain/model/records';
import { isIsoDate, parseDate, toDayNumber, type IsoDate } from '../../domain/util/dates';
import { clean, textOf } from '../../domain/util/text';
import { defaultLeadOf, lineLabel, lineOf, rootIdOf, statusContext, typeName, typeOfItem, type WorkContext } from '../../domain/work/model';
import { personName } from '../../domain/work/people';
import { doneStatus, isBlocked, isClosed } from '../../domain/work/status';
import type { KernelServices } from '../ports/services';
import { contextOf, todayOf } from '../work/context';

export type AgendaServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user'>;

/** The agenda options of the workspace; undefined when the pack has no agenda. */
export const agendaOptions = (services: Pick<KernelServices, 'config'>): AgendaOptions | undefined => readAgendaOptions(services.config.feature<unknown>(AGENDA_FEATURE));

export interface AgendaQuery {
  /** Only the items of this project. */
  projectId?: string;
  /** Only the items of this person (per-user "my items"). */
  mine?: string;
  /** The weeks shown; the stored number of the user by default (R-PLN-75). */
  weeks?: number;
  /** 1 = Monday … 7 = Sunday: the first day of the week of the user (his preference); Monday when absent. */
  firstWeekday?: number;
}
/** A row of the agenda with what the screen needs to act on it. */
export interface AgendaLine extends AgendaRow {
  entity: string;
  projectId: string;
  status: unknown;
  followUp: IsoDate | null;
}
export interface AgendaView { result: AgendaResult; lines: AgendaLine[]; weeks: number; today: IsoDate; options: AgendaOptions }

const dateOf = (value: unknown): IsoDate | null => (isIsoDate(value) ? value : value === null || value === undefined || value === '' ? null : parseDate(value));

/** R-PLN-75: the number of weeks the user keeps; anything unreadable is the default. */
export function agendaWeeks(services: AgendaServices, options: AgendaOptions): number {
  return weekCountOf(options.weeksSetting ? services.settings.get(options.weeksSetting) : undefined, options.weeks);
}

/** The lines (level:id) a person holds through the assignments, and the people the name designates. */
function holdings(ctx: WorkContext, name: string): { lines: Set<string>; persons: Set<string> } {
  const wanted = name.trim().toLowerCase();
  const people = ctx.options.people;
  const persons = new Set<string>();
  const lines = new Set<string>();
  if (people?.persons) {
    const fields = people.persons.fields;
    for (const person of ctx.reader.table(people.persons.entity).all()) {
      const first = fields.firstName ? textOf(person[fields.firstName]).trim() : '';
      const last = fields.lastName ? textOf(person[fields.lastName]).trim() : '';
      // A person is designated by its id, its name either way round, or its e-mail address (the name of a profile is free text).
      const names = [person.id, personName(first, last), `${first} ${last}`.trim(), `${last} ${first}`.trim(), fields.email ? textOf(person[fields.email]) : ''];
      if (names.some((candidate) => candidate !== '' && candidate.trim().toLowerCase() === wanted)) persons.add(person.id);
    }
  }
  const held = people?.assignments;
  if (held) {
    for (const rec of ctx.reader.table(held.entity).all()) {
      if (ctx.reader.isHidden(held.entity, rec.id) || !persons.has(textOf(rec[held.fields.person]))) continue;
      // An assignment names its line and the lines above it: the deepest one is the one held.
      const deepest = [...ctx.levels].reverse().find((level) => held.lineFields[level.key] !== undefined && textOf(rec[held.lineFields[level.key]!]) !== '');
      if (deepest) lines.add(`${deepest.key}:${textOf(rec[held.lineFields[deepest.key]!])}`);
    }
  }
  return { lines, persons };
}

function isMine(ctx: WorkContext, options: AgendaOptions, item: Rec, name: string, held: { lines: Set<string>; persons: Set<string> }): boolean {
  const wanted = name.trim().toLowerCase();
  for (const field of options.mine?.fields ?? []) {
    const value = textOf(item[field]);
    if (value !== '' && (held.persons.has(value) || value.trim().toLowerCase() === wanted)) return true;
  }
  if (options.mine?.assignments) {
    for (const level of ctx.levels) if (level.workItemField && held.lines.has(`${level.key}:${textOf(item[level.workItemField])}`)) return true;
  }
  return false;
}

/** F-PLN-51, R-PLN-64: the agenda of the workspace, of a project, or of one person. */
export function readAgenda(services: AgendaServices, query: AgendaQuery = {}): AgendaView | undefined {
  const options = agendaOptions(services);
  const ctx = contextOf(services);
  if (!options || !ctx) return undefined;
  const { item, subItems } = ctx.options;
  const status = statusContext(ctx);
  const today = todayOf(services, ctx);
  const weeks = query.weeks ?? agendaWeeks(services, options);
  const nested = subItems?.entity === item.entity;
  const held = query.mine ? holdings(ctx, query.mine) : undefined;
  const meta = new Map<string, { entity: string; projectId: string; status: unknown; followUp: IsoDate | null }>();
  const items: AgendaItem[] = [];
  const subs: AgendaSub[] = [];
  const commentOf = (rec: Rec, field: string | undefined): string => (field ? clean(rec[field]) : '');
  const itemComments = options.commentFields?.item ?? item.fields.comments;
  const subComments = options.commentFields?.sub ?? (nested ? itemComments : undefined);
  const living = (entity: string): Rec[] => ctx.reader.table(entity).all().filter((rec) => !ctx.reader.isHidden(entity, rec.id));

  const addSubs = (itemId: string, parentId: string, projectId: string, depth: number, seen: Set<string>): void => {
    if (!subItems || seen.has(parentId)) return;
    seen.add(parentId);
    for (const sub of ctx.reader.table(subItems.entity).find(subItems.fields.parent, parentId)) {
      if (ctx.reader.isHidden(subItems.entity, sub.id)) continue;
      const followUp = subItems.fields.followUp ? dateOf(sub[subItems.fields.followUp]) : null;
      subs.push({
        id: sub.id, parent: itemId, title: textOf(sub[subItems.fields.title]), closed: isClosed(status, sub[subItems.fields.status]),
        blocked: isBlocked(status, sub[subItems.fields.status]), due: subItems.fields.end ? dateOf(sub[subItems.fields.end]) : null, followUp, comments: commentOf(sub, subComments), depth,
      });
      meta.set(`sub:${sub.id}`, { entity: subItems.entity, projectId, status: sub[subItems.fields.status], followUp });
      // Sub-items that nest in themselves are all listed under the item, each one step deeper.
      if (nested) addSubs(itemId, sub.id, projectId, depth + 1, seen);
    }
  };

  for (const rec of living(item.entity)) {
    if (nested && subItems && textOf(rec[subItems.fields.parent]) !== '') continue;
    const projectId = rootIdOf(ctx, rec);
    if (query.projectId !== undefined && projectId !== query.projectId) continue;
    if (query.mine && held && !isMine(ctx, options, rec, query.mine, held)) continue;
    const fields = item.fields;
    const line = lineOf(ctx, rec);
    const own = typeName(ctx, typeOfItem(ctx, rec)) || (fields.title ? textOf(rec[fields.title]) : '') || rec.id;
    const start = fields.start ? dateOf(rec[fields.start]) : null;
    const due = dateOf(rec[fields.end]);
    const followUp = fields.followUp ? dateOf(rec[fields.followUp]) : null;
    // R-PLN-65: the lead time of the item, else the one of its type; a pack without lead times reads it from the start date.
    const lead = fields.leadTime ? rec[fields.leadTime] : start && due && start <= due ? toDayNumber(due) - toDayNumber(start) : undefined;
    items.push({
      id: rec.id, label: labelOf(line ? lineLabel(ctx, line) : '', own), closed: isClosed(status, rec[fields.status]), blocked: isBlocked(status, rec[fields.status]),
      due, lead, defaultLead: defaultLeadOf(ctx, rec), followUp, comments: commentOf(rec, itemComments),
    });
    meta.set(`item:${rec.id}`, { entity: item.entity, projectId, status: rec[fields.status], followUp });
    addSubs(rec.id, rec.id, projectId, 1, new Set());
  }
  const result = buildAgenda(items, subItems ? subs : null, today, options.warningDays, horizonDaysForWeeks(today, weeks, query.firstWeekday), subItems !== undefined, query.firstWeekday);
  const lines = result.rows.map((row): AgendaLine => ({ ...row, ...meta.get(`${row.kind}:${row.id}`)! }));
  return { result, lines, weeks, today, options };
}

export interface AgendaTarget { kind: 'item' | 'sub'; id: string }

function fieldsOf(ctx: WorkContext, options: AgendaOptions, target: AgendaTarget): { entity: string; followUp?: string; comments?: string; end?: string } | undefined {
  const { item, subItems } = ctx.options;
  const itemComments = options.commentFields?.item ?? item.fields.comments;
  if (target.kind === 'item') return { entity: item.entity, followUp: item.fields.followUp, comments: itemComments, end: item.fields.end };
  if (!subItems) return undefined;
  return { entity: subItems.entity, followUp: subItems.fields.followUp, comments: options.commentFields?.sub ?? (subItems.entity === item.entity ? itemComments : undefined), end: subItems.fields.end };
}

const GONE = refusal('AGENDA_LINE_GONE', 'This line no longer exists.');

/** R-PLN-74: the questions a follow-up date raises before it is written (already past, after the due date). */
export function followUpWarnings(services: AgendaServices, target: AgendaTarget, date: IsoDate | null): Result<{ kind: 'past' | 'late'; date: IsoDate }[]> {
  const options = agendaOptions(services);
  const ctx = contextOf(services);
  const fields = options && ctx ? fieldsOf(ctx, options, target) : undefined;
  const rec = fields ? services.store.table(fields.entity).get(target.id) : undefined;
  if (!ctx || !fields || !rec || services.store.isHidden(fields.entity, rec.id)) return refused(GONE);
  return { ok: true, value: postponementWarnings(date, fields.end ? dateOf(rec[fields.end]) : null, todayOf(services, ctx), fields.followUp ? dateOf(rec[fields.followUp]) : null) };
}

/** F-PLN-55, R-PLN-74: sets or clears the follow-up date of a line; no planning date is ever moved. One gesture. */
export function postponeFollowUp(services: AgendaServices, target: AgendaTarget, date: IsoDate | null, label: string): Result<Rec> {
  const options = agendaOptions(services);
  const ctx = contextOf(services);
  const fields = options && ctx ? fieldsOf(ctx, options, target) : undefined;
  if (!fields?.followUp) return refused(GONE);
  const field = fields.followUp;
  return services.store.tryTx({ label, command: 'agenda.postpone' }, (w) => {
    const rec = w.table(fields.entity).get(target.id);
    if (!rec || w.isHidden(fields.entity, rec.id)) return w.refuse(GONE.code, GONE.message);
    return w.update(fields.entity, target.id, { [field]: date });
  });
}

/** F-PLN-57 ("Close Activity"): the item of a line takes the status that says "done"; the rules of the work items do the rest. One gesture. */
export function closeLineItem(services: AgendaServices, itemId: string, label: string): Result<Rec> {
  const ctx = contextOf(services);
  const done = ctx ? doneStatus(statusContext(ctx)) : undefined;
  if (!ctx || done === undefined) return refused(GONE);
  const { entity, fields } = ctx.options.item;
  return services.store.tryTx({ label, command: 'agenda.close' }, (w) => {
    const rec = w.table(entity).get(itemId);
    if (!rec || w.isHidden(entity, rec.id)) return w.refuse(GONE.code, GONE.message);
    return w.update(entity, itemId, { [fields.status]: done });
  });
}

/** F-PLN-57 ("Edit PN Level..."): the record of the line an item belongs to, below the project; undefined for an item of the project itself. */
export function lineRecordOf(services: AgendaServices, itemId: string): { entity: string; id: string } | undefined {
  const ctx = contextOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  const line = ctx && item ? lineOf(ctx, item) : undefined;
  if (!ctx || !line || line.level === ctx.levels[0] || ctx.reader.isHidden(line.level.entity, line.id)) return undefined;
  return { entity: line.level.entity, id: line.id };
}

export interface CommentEdit extends AgendaTarget {
  value: string;
  /** What the agenda showed when the user typed: a comment changed since is not overwritten (R-PLN-76). */
  shown: string;
}
export interface CommentReport { written: number; gone: number; changed: number }

/** F-PLN-53, R-PLN-76: writes the comments typed in the agenda, in one gesture; the lines gone or changed elsewhere are left and counted. */
export function saveComments(services: AgendaServices, edits: readonly CommentEdit[], label: string): Result<CommentReport> {
  const options = agendaOptions(services);
  const ctx = contextOf(services);
  if (!options || !ctx) return refused(GONE);
  return services.store.tryTx({ label, command: 'agenda.comment' }, (w) => {
    const report: CommentReport = { written: 0, gone: 0, changed: 0 };
    for (const edit of edits) {
      const fields = fieldsOf(ctx, options, edit);
      const rec = fields ? w.table(fields.entity).get(edit.id) : undefined;
      if (!fields?.comments || !rec || w.isHidden(fields.entity, rec.id)) { report.gone++; continue; }
      const current = clean(rec[fields.comments]);
      if (current !== clean(edit.shown)) { report.changed++; continue; }
      if (current === clean(edit.value)) continue;
      w.update(fields.entity, edit.id, { [fields.comments]: clean(edit.value) === '' ? null : clean(edit.value) });
      report.written++;
    }
    return report;
  });
}
