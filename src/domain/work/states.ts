// The state of an item relative to "today" (an injected date, never the clock):
// closed, late, soon, on time, or without a date.
import { addDays, parseDate, type IsoDate } from '../util/dates';
import { isBlank } from '../util/text';
import { isClosed, type StatusContext } from './status';

export type TimeState = 'closed' | 'late' | 'soon' | 'onTime' | 'undated';

/** Late = the end is before today; soon = at most `soonDays` away; a closed item is never late. */
export function timeState(ctx: StatusContext, status: unknown, end: unknown, today: IsoDate, soonDays: number): TimeState {
  if (isClosed(ctx, status)) return 'closed';
  const due = isBlank(end) ? null : parseDate(end);
  if (!due) return 'undated';
  if (due < today) return 'late';
  return due <= addDays(today, soonDays) ? 'soon' : 'onTime';
}

/** Whole days from today to the end: negative when late; null without a date. */
export function daysLeft(end: unknown, today: IsoDate): number | null {
  const due = isBlank(end) ? null : parseDate(end);
  return due ? Math.round((Date.parse(due) - Date.parse(today)) / 86400000) : null;
}
