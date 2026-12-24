// The journal of a project: events that explain a variance; they count in no
// total (R-SCH-74..77). The rule checks an event on every write path; the
// queries give its list in chronological order and its one-line texts.
import type { Rec } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { clean, isBlank } from '../../domain/util/text';
import { workRefusal } from '../../domain/work/messages';
import { contextOf, type WorkServices } from './context';

export const EVENT_LINE_LENGTH = 160;

/** R-SCH-77: a description on one line: breaks read " / ", cut at 160 characters with "...". */
export function eventLine(description: unknown, max = EVENT_LINE_LENGTH): string {
  const text = clean(String(description ?? '').replace(/\r?\n+/g, ' / '));
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

/** R-SCH-77: what the monthly cell says: "1 event" / "N events"; '' when none. */
export const eventCount = (count: number): string => (count <= 0 ? '' : count === 1 ? '1 event' : `${count} events`);

/** R-SCH-74: an event has a date and a description of its own, within the length the pack gives. */
export function eventRule(services: WorkServices): StoreRule {
  return {
    name: 'work.events',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.events;
      if (!ctx || !options || write.entity !== options.entity) return;
      const label = (key: string): string => write.def.fields.find((field) => field.key === key)?.label ?? key;
      if (isBlank(write.after[options.fields.date])) return workRefusal('WORK_EVENT_REQUIRED', { field: label(options.fields.date) }, { field: options.fields.date });
      const description = String(write.after[options.fields.description] ?? '');
      if (clean(description) === '') return workRefusal('WORK_EVENT_REQUIRED', { field: label(options.fields.description) }, { field: options.fields.description });
      if (description.length > options.maxDescription) {
        return workRefusal('WORK_EVENT_TOO_LONG', { field: label(options.fields.description), length: description.length, max: options.maxDescription }, { field: options.fields.description });
      }
      // A category is stored in upper case (R-SCH-76); the month is a month value of the kernel (yyyy-mm).
      const category = options.fields.category ? write.after[options.fields.category] : undefined;
      if (options.fields.category && typeof category === 'string' && category !== category.toUpperCase() && ctx.reader.entityDef(options.entity)?.fields.find((field) => field.key === options.fields.category)?.kind !== 'ref') {
        write.set(options.fields.category, category.trim().toUpperCase());
      }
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
