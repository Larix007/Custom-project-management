// What the Gantt reads of the planning, pure (port of the data rules of
// Dom_GanttBar and Dom_GanttBaseline): the bar of an item, the baseline
// chosen per project and the bar it draws under the current one. Drawing,
// axis and order belong to the view; these are its descriptors.
import { CALENDAR_DAYS, type PlanCalendar } from './calendar';

export type BarKind = 'bar' | 'milestone' | 'none';
export type BarState = 'completed' | 'cancelled' | 'overdue' | 'near' | 'normal';
export interface Bar { kind: BarKind; state: BarState; start: number; end: number }

const validDay = (day: number): boolean => day >= 1 && day < 2958466;

export interface BarInput {
  done: boolean;
  cancelled: boolean;
  /** The end the item is read at (completion date once closed, else its end); 0 = none. */
  end: number;
  /** The effective lead time in days; null when none reads. */
  lead: number | null;
  today: number;
  nearDays: number;
}

/**
 * R-PLN-41, R-PLN-42: an item without end draws nothing; with an end and a readable lead time, a bar
 * from (end - lead time) to its end; else a milestone on its end. Open: overdue before today, near
 * within `nearDays` (bounds included).
 */
export function describeBar(input: BarInput, calendar: PlanCalendar = CALENDAR_DAYS): Bar {
  const { end } = input;
  const state: BarState = input.done ? 'completed' : input.cancelled ? 'cancelled'
    : end <= 0 ? 'normal' : end < input.today ? 'overdue' : end <= input.today + input.nearDays ? 'near' : 'normal';
  if (end <= 0) return { kind: 'none', state, start: 0, end: 0 };
  const start = input.lead === null ? 0 : calendar.add(end, -input.lead);
  if (input.lead === null || !validDay(start)) return { kind: 'milestone', state, start: end, end };
  return { kind: 'bar', state, start, end };
}

const codeOf = (text: string): string => text.replace(/\s+/g, '').toUpperCase();

function splitPair(pair: string): { project: string; baseline: string } | null {
  const at = pair.lastIndexOf('=');
  if (at <= 0) return null;
  const project = pair.slice(0, at).trim();
  const baseline = pair.slice(at + 1).trim();
  return project !== '' && baseline !== '' ? { project, baseline } : null;
}

/** R-PLN-51: the baseline chosen for a project in the setting ("project=baseline" pairs joined by ";"); "" = none. */
export function choiceOf(choices: string, project: string): string {
  const wanted = codeOf(project);
  if (wanted === '') return '';
  for (const text of choices.split(';')) {
    const pair = splitPair(text);
    if (pair && codeOf(pair.project) === wanted) return pair.baseline;
  }
  return '';
}

/** R-PLN-51: the setting with the choice of a project replaced (an empty baseline removes it); broken pairs are dropped. */
export function withChoice(choices: string, project: string, baseline: string): string {
  const wanted = codeOf(project);
  const kept: string[] = [];
  for (const text of choices.split(';')) {
    const pair = splitPair(text);
    if (pair && codeOf(pair.project) !== wanted) kept.push(`${pair.project}=${pair.baseline}`);
  }
  if (wanted !== '' && baseline.trim() !== '' && !/[;=]/.test(project) && !/[;=]/.test(baseline)) kept.push(`${project.trim()}=${baseline.trim()}`);
  return kept.join(';');
}

/**
 * R-PLN-51: the bar of the baseline of an item: it ends on the frozen day and is as long as the
 * current bar (one day for a milestone or an item without a date); null when the frozen day is no date.
 */
export function baselineSpan(frozenDay: number, isDated: boolean, barStart: number, barEnd: number): { start: number; end: number } | null {
  if (!validDay(frozenDay)) return null;
  const end = Math.floor(frozenDay);
  const days = isDated ? Math.max(0, Math.floor(barEnd) - Math.floor(barStart)) : 0;
  const start = end - days;
  return { start: validDay(start) ? start : end, end };
}
