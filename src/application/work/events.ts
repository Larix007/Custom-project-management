// The journal of a project: events that explain a variance; they count in no
// total (R-SCH-74..77). The rule checks an event on every write path; the
// queries give its list in chronological order and its one-line texts.
import type { Rec, Refusal } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { clean, cleanBlock, isBlank } from '../../domain/util/text';
import { EVENT_CHOICE_WORDS, eventFilterMonthChoices, eventMonthChoices, type EventChoiceWords } from '../../domain/work/event-choices';
import { workRefusal } from '../../domain/work/messages';
import { lineOwnLabel, linesUnder } from '../../domain/work/model';
import type { KernelServices } from '../ports/services';
import { contextOf, todayOf, type WorkServices } from './context';

export const EVENT_LINE_LENGTH = 160;

/** R-SCH-77: a description on one line: breaks read " / ", cut at 160 characters with "...". */
export function eventLine(description: unknown, max = EVENT_LINE_LENGTH): string {
  const text = clean(String(description ?? '').replace(/\r?\n+/g, ' / '));
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

/** R-SCH-77: what the monthly cell says: "1 event" / "N events"; '' when none. */
export const eventCount = (count: number): string => (count <= 0 ? '' : count === 1 ? '1 event' : `${count} events`);

/**
 * R-SCH-74 (Dom_ProjectEvent.NewRecord, EventProblem): an event has a date and a description of its own, within the
 * length the pack gives, kept trimmed with one kind of line end; a value the engine reserves is no category.
 * The refusals carry the field they speak of (`variant`), for a pack that words each of them.
 */
export function eventRule(services: WorkServices): StoreRule {
  return {
    name: 'work.events',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.events;
      if (!ctx || !options || write.entity !== options.entity) return;
      const { fields } = options;
      const defOf = (key: string) => write.def.fields.find((field) => field.key === key);
      const refuse = (code: 'WORK_EVENT_REQUIRED' | 'WORK_EVENT_TOO_LONG' | 'WORK_EVENT_CATEGORY', field: string, params: Record<string, unknown> = {}): Refusal =>
        workRefusal(code, { field: defOf(field)?.label ?? field, ...params, variant: `${write.entity}.${field}` }, { field });
      if (isBlank(write.after[fields.date])) return refuse('WORK_EVENT_REQUIRED', fields.date);
      const description = cleanBlock(write.after[fields.description]);
      if (description === '') return refuse('WORK_EVENT_REQUIRED', fields.description);
      if (description.length > options.maxDescription) return refuse('WORK_EVENT_TOO_LONG', fields.description, { length: description.length, max: options.maxDescription });
      if (description !== write.after[fields.description]) write.set(fields.description, description);
      // A category is stored in upper case (R-SCH-76); the month is a month value of the kernel (yyyy-mm).
      const categoryField = fields.category;
      const category = categoryField ? write.after[categoryField] : undefined;
      if (!categoryField || typeof category !== 'string') return;
      const list = defOf(categoryField)?.list;
      const typed = category !== write.before?.[categoryField] && !write.gesture.asStored && !write.gesture.system;
      if (typed && list && ctx.lists.hasRole(list, category, 'reserved')) return refuse('WORK_EVENT_CATEGORY', categoryField, { value: category.trim() });
      if (category !== category.toUpperCase() && defOf(categoryField)?.kind !== 'ref') write.set(categoryField, category.trim().toUpperCase());
    },
  };
}

/** R-SCH-75: the events of a project, the oldest first (date, then creation, then id); `month` (yyyy-mm) keeps one month. */
export function projectEvents(services: WorkServices, projectId: string, month?: string): Rec[] {
  const ctx = contextOf(services);
  const options = ctx?.options.events;
  if (!ctx || !options) return [];
  const key = (rec: Rec): string => `${clean(rec[options.fields.date])}|${clean(rec._createdOn)}|${rec.id}`;
  return ctx.reader.table(options.entity).find(options.fields.project, projectId)
    .filter((rec) => !isDeleted(rec) && (!month || !options.fields.month || clean(rec[options.fields.month]).slice(0, 7) === month))
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

export interface EventFormChoices {
  /** `yyyy-mm` values with their caption ("Nov 2026"); the first one ('' value) means no month. */
  months: { value: string; label: string }[];
  /** The same months for a filter: the first one means every month. */
  filterMonths: { value: string; label: string }[];
  /** The lines of the project an event may concern: '' = the project itself. */
  lines: { value: string; label: string }[];
  /** '' = no category; then the categories of the list, the reserved ones left out. */
  categories: { value: string; label: string }[];
}

/** R-SCH-76: the words of the first item of each list: `work.events.<key>` of the interface or of the pack. */
export function eventChoiceWords(services: WorkServices & Partial<Pick<KernelServices, 'i18n'>>): EventChoiceWords {
  const i18n = services.i18n;
  const word = (key: keyof EventChoiceWords): string => (i18n?.has(`work.events.${key}`) ? i18n.t(`work.events.${key}`) : EVENT_CHOICE_WORDS[key]);
  return { noMonth: word('noMonth'), everyMonth: word('everyMonth'), rootLevel: word('rootLevel'), noCategory: word('noCategory') };
}

/**
 * R-SCH-76: the choices of the form of an event of a project: the months around today (the month of
 * the event kept in its place), the living lines of the project (the line of the event kept when it
 * was deleted since), the categories. `eventId`: the event edited, if any; `shownMonth`: the month a
 * list is filtered on, kept in the choices as the month of an event is.
 */
export function eventFormChoices(services: WorkServices & Partial<Pick<KernelServices, 'i18n'>>, projectId: string, eventId?: string, shownMonth?: string): EventFormChoices {
  const ctx = contextOf(services);
  const options = ctx?.options.events;
  if (!ctx || !options) return { months: [], filterMonths: [], lines: [], categories: [] };
  const words = eventChoiceWords(services);
  const event = eventId ? ctx.reader.table(options.entity).get(eventId) : undefined;
  const today = todayOf(services, ctx);
  const keptMonth = shownMonth ?? (event && options.fields.month ? clean(event[options.fields.month]) : '');
  const lineField = options.fields.line;
  const lineLevel = lineField ? ctx.levels.find((level) => level.entity === ctx.reader.entityDef(options.entity)?.fields.find((field) => field.key === lineField)?.ref) : undefined;
  const lines: { value: string; label: string }[] = [{ value: '', label: words.rootLevel }];
  if (lineLevel) {
    const label = (id: string): string => lineOwnLabel(ctx, { level: lineLevel, id });
    for (const rec of linesUnder(ctx, lineLevel, projectId)) lines.push({ value: rec.id, label: label(rec.id) });
    const kept = event ? clean(event[lineField!]) : '';
    if (kept !== '' && !lines.some((line) => line.value === kept)) lines.push({ value: kept, label: label(kept) });
  }
  const categoryField = options.fields.category;
  const list = categoryField ? ctx.reader.entityDef(options.entity)?.fields.find((field) => field.key === categoryField)?.list : undefined;
  const categories = list ? ctx.lists.values(list).filter((value) => value.active && !value.roles.includes('reserved')) : [];
  return {
    months: eventMonthChoices(today, keptMonth, words),
    filterMonths: eventFilterMonthChoices(today, keptMonth, words),
    lines,
    categories: [{ value: '', label: words.noCategory }, ...categories.map((value) => ({ value: value.value, label: value.label ?? value.value }))],
  };
}
