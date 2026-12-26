// The events of a project beside the months of the report (R-VAR-42, F-VAR-11..13): how many a month has, what they say, and the event a comment of
// a variance starts from. An event explains a month; it changes no amount.
import type { Rec, Refusal } from '../../domain/model/records';
import { isMonthKey, type MonthKey } from '../../domain/util/dates';
import { clean, cleanBlock } from '../../domain/util/text';
import { workRefusal } from '../../domain/work/messages';
import { budgetToday } from '../budget/context';
import { eventLine, projectEvents } from '../work/events';
import type { VarianceContext } from './context';

/** The options of the journal of events of the pack; undefined when it keeps none. */
export const eventOptions = (ctx: VarianceContext) => ctx.budget.work?.options.events;

const monthOf = (value: unknown): MonthKey | null => {
  const text = clean(value).slice(0, 7);
  return isMonthKey(text) ? text : null;
};

/** R-VAR-42: the note of a month: its events, the oldest first, one line each, cut at `max` characters. */
export function monthNote(events: readonly Rec[], dateField: string, descriptionField: string, max: number): string {
  const text = events.map((event) => `${clean(event[dateField]).slice(0, 10)} - ${eventLine(event[descriptionField], Number.MAX_SAFE_INTEGER)}`).join('\n');
  return max > 3 && text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

/** R-VAR-42: by month, how many events of the project name it and what they say. */
export function monthEvents(ctx: VarianceContext, projectId: string): Map<MonthKey, { count: number; note: string }> {
  const result = new Map<MonthKey, { count: number; note: string }>();
  const options = eventOptions(ctx);
  if (!options?.fields.month) return result;
  const byMonth = new Map<MonthKey, Rec[]>();
  for (const event of projectEvents(ctx.services, projectId)) {
    const month = monthOf(event[options.fields.month]);
    if (!month) continue;
    const list = byMonth.get(month);
    if (list) list.push(event); else byMonth.set(month, [event]);
  }
  for (const [month, events] of byMonth) {
    result.set(month, { count: events.length, note: monthNote(events, options.fields.date, options.fields.description, ctx.options.caps.eventNote) });
  }
  return result;
}

/** The events of a project, the oldest first; `month` keeps those of one month (F-VAR-12, F-VAR-13). */
export function eventsOf(ctx: VarianceContext, projectId: string, month?: MonthKey): Rec[] {
  return eventOptions(ctx) ? projectEvents(ctx.services, projectId, month) : [];
}

/**
 * F-VAR-11, R-VAR-42, C-VAR-45: the event a comment of the variance of a month starts
 * from: the project, today, the month, and the description begun by the pack's
 * prefix ("Variance of Nov 2026: "). Saved with that prefix alone it is
 * refused (commentProblem): a description of its own is required.
 */
export function commentPreset(ctx: VarianceContext, projectId: string, month: MonthKey, monthText: string): { entity: string; values: Record<string, unknown>; hidden: string[] } | undefined {
  const options = eventOptions(ctx);
  if (!options) return undefined;
  const values: Record<string, unknown> = {
    [options.fields.project]: projectId, [options.fields.date]: budgetToday(ctx.services, ctx.budget),
    [options.fields.description]: ctx.services.i18n.t('variance.comment.prefill', { month: monthText }),
  };
  if (options.fields.month) values[options.fields.month] = month;
  return { entity: options.entity, values, hidden: [options.fields.project] };
}

/**
 * V-134, R-SCH-74 (Dom_ProjectEvent.EventProblem, `prefill`): a comment left as it was begun explains nothing. `opening`: what
 * the window opened with; a description that did not come from commentPreset is judged by the rule of the events alone.
 */
export function commentProblem(ctx: VarianceContext, opening: Readonly<Record<string, unknown>>, description: unknown, monthText: (month: MonthKey) => string): Refusal | undefined {
  const options = eventOptions(ctx);
  const month = options?.fields.month ? monthOf(opening[options.fields.month]) : null;
  if (!options || !month) return undefined;
  const begun = cleanBlock(ctx.services.i18n.t('variance.comment.prefill', { month: monthText(month) }));
  if (cleanBlock(opening[options.fields.description]) !== begun || cleanBlock(description) !== begun) return undefined;
  const field = options.fields.description;
  const label = ctx.budget.reader.entityDef(options.entity)?.fields.find((candidate) => candidate.key === field)?.label ?? field;
  return workRefusal('WORK_EVENT_REQUIRED', { field: label, variant: `${options.entity}.${field}` }, { field });
}
