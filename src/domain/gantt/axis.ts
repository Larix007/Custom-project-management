// The time axis of a Gantt chart, pure (port of the axis rules of Dom_GanttBar,
// R-PLN-46): where a period starts, the columns of a span, the header of a
// column and its band. Days are day serials (the numbering of the workbooks).
// The web axis is continuous (pixels per day, any zoom): the period rules give
// its ticks and its headers; the 520-column window of Excel is kept as a rule
// (`axisFirstDay`) for the table alternative and the exports that need columns.
import { buildDate, fromSerial, partsOf, toSerial, weekday } from '../util/dates';

export type Scale = 'day' | 'week' | 'month' | 'quarter' | 'year';
export const SCALES: readonly Scale[] = ['day', 'week', 'month', 'quarter', 'year'];

/** C-PLN-41: Excel drew at most this many time columns; kept for the column-based alternative. */
export const MAX_TIME_COLUMNS = 520;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Ymd { y: number; m: number; d: number }
const ymd = (day: number): Ymd => {
  const date = fromSerial(day);
  return date ? partsOf(date) : { y: 1900, m: 1, d: 1 };
};
const serialOf = (y: number, m: number, d = 1): number => {
  const zero = (y * 12 + (m - 1));
  const date = buildDate(Math.floor(zero / 12), (zero % 12 + 12) % 12 + 1, d);
  return date ? toSerial(date) : 0;
};

export const yearOf = (day: number): number => ymd(day).y;
export const monthOf = (day: number): number => ymd(day).m;

const monthsPerColumn = (scale: Scale): number => (scale === 'month' ? 1 : scale === 'quarter' ? 3 : scale === 'year' ? 12 : 0);

/**
 * R-PLN-46: the first day of the period a day falls in (weeks start on Monday, quarters in January, April, July and October).
 * `firstWeekday` (1 = Monday … 7 = Sunday) is the first day of the week the user chose in his preferences; Monday as in the Tracker when absent.
 */
export function periodStart(day: number, scale: Scale, firstWeekday = 1): number {
  const whole = Math.floor(day);
  if (scale === 'day') return whole;
  if (scale === 'week') {
    const date = fromSerial(whole);
    return date ? whole - ((weekday(date) - firstWeekday + 7) % 7) : whole;
  }
  const { y, m } = ymd(whole);
  if (scale === 'month') return serialOf(y, m);
  if (scale === 'quarter') return serialOf(y, m - ((m - 1) % 3));
  return serialOf(y, 1);
}

/** The start of the period `count` periods away from the period that starts on `start`. */
export function shiftPeriods(start: number, count: number, scale: Scale): number {
  if (scale === 'day') return start + count;
  if (scale === 'week') return start + 7 * count;
  const { y, m } = ymd(start);
  return serialOf(y, m + count * monthsPerColumn(scale));
}

export const nextPeriodStart = (start: number, scale: Scale): number => shiftPeriods(start, 1, scale);

export interface Periods {
  /** The start of each column, then the start of the period after the last one (count + 1 values). */
  starts: number[];
  count: number;
  /** The span needed more columns than allowed. */
  cut: boolean;
}

/** R-PLN-46: the columns that cover `first`..`last`, at most `maxColumns` of them. `starts[i]` is the column i + 1 of the Tracker. */
export function buildPeriods(first: number, last: number, scale: Scale, maxColumns: number = MAX_TIME_COLUMNS): Periods {
  const starts: number[] = [];
  let start = periodStart(first, scale);
  const end = Math.max(first, last);
  let cut = false;
  while (start <= end) {
    if (starts.length >= Math.max(1, maxColumns)) { cut = true; break; }
    starts.push(start);
    start = nextPeriodStart(start, scale);
  }
  const count = starts.length;
  starts.push(start);
  return { starts, count, cut };
}

/** How many periods lie between two period starts. */
export function periodsBetween(first: number, last: number, scale: Scale): number {
  if (scale === 'day') return last - first;
  if (scale === 'week') return Math.round((last - first) / 7);
  const a = ymd(first);
  const b = ymd(last);
  return Math.trunc(((b.y - a.y) * 12 + (b.m - a.m)) / monthsPerColumn(scale));
}

/**
 * R-PLN-46, C-PLN-41: where a cut axis starts: the whole span when it fits, else a window around today,
 * pulled back so that it ends on the last period, never before the first one.
 */
export function axisFirstDay(firstDay: number, lastDay: number, asOf: number, scale: Scale, maxColumns: number = MAX_TIME_COLUMNS): number {
  const max = Math.max(1, maxColumns);
  const periodFirst = periodStart(firstDay, scale);
  const periodLast = periodStart(lastDay, scale);
  if (periodsBetween(periodFirst, periodLast, scale) + 1 <= max) return periodFirst;
  let result = shiftPeriods(periodStart(asOf, scale), -Math.trunc(max / 2), scale);
  const latest = shiftPeriods(periodLast, -(max - 1), scale);
  if (latest < result) result = latest;
  return result < periodFirst ? periodFirst : result;
}

/** The column (1-based) a day falls in; 0 when it is off the axis. */
export function timeColumnOf(periods: Periods, day: number): number {
  const { starts, count } = periods;
  if (count === 0 || day < starts[0]! || day >= starts[count]!) return 0;
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle]! <= day) low = middle; else high = middle - 1;
  }
  return low + 1;
}

/** R-PLN-46: whether a band (the line above the headers) starts at this column (1-based): a new month over weeks and days, a new year over months and quarters, none over years. */
export function bandStartsAt(starts: readonly number[], column: number, scale: Scale): boolean {
  if (scale === 'year') return false;
  if (column <= 1) return true;
  const here = starts[column - 1]!;
  const before = starts[column - 2]!;
  return scale === 'week' || scale === 'day' ? monthOf(here) !== monthOf(before) || yearOf(here) !== yearOf(before) : yearOf(here) !== yearOf(before);
}

/** R-PLN-46: "Nov 2026" over weeks (and days), "2026" over months and quarters, nothing over years. */
export function bandLabel(start: number, scale: Scale, months: readonly string[] = MONTH_NAMES): string {
  const { y, m } = ymd(start);
  if (scale === 'year') return '';
  return scale === 'week' || scale === 'day' ? `${months[m - 1]} ${y}` : String(y);
}

/** R-PLN-46: the header of a column: the day of the month ("02"), "Nov", "Q4", "2026". */
export function headerLabel(start: number, scale: Scale, months: readonly string[] = MONTH_NAMES): string {
  const { y, m, d } = ymd(start);
  if (scale === 'year') return String(y);
  if (scale === 'quarter') return `Q${Math.floor((m - 1) / 3) + 1}`;
  if (scale === 'month') return months[m - 1]!;
  return String(d).padStart(2, '0');
}

/** R-PLN-47: a period belongs to a bar when the bar starts before the next period and ends on or after its first day. */
export const inBar = (barStart: number, barEnd: number, columnStart: number, nextStart: number): boolean => barStart < nextStart && barEnd >= columnStart;

// ---------------------------------------------------------------------------
// The continuous axis of the web chart: any zoom, the unit of its ticks follows.
// ---------------------------------------------------------------------------

/** Pixels per day each scale opens with (a week of 56 px, a month of about 72 px...). */
export const SCALE_ZOOM: Record<Scale, number> = { day: 28, week: 8, month: 2.4, quarter: 0.9, year: 0.3 };
export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 64;

export const clampZoom = (zoom: number): number => (Number.isFinite(zoom) && zoom > 0 ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) : SCALE_ZOOM.week);

/** The unit the headers count in at a zoom: the smallest one whose columns stay readable. */
export function scaleOfZoom(zoom: number): Scale {
  if (zoom >= 16) return 'day';
  if (zoom >= 4) return 'week';
  if (zoom >= 1.4) return 'month';
  if (zoom >= 0.5) return 'quarter';
  return 'year';
}

/** The zoom that shows `first`..`last` in `width` pixels (Fit). */
export function fitZoom(first: number, last: number, width: number): number {
  return clampZoom(Math.max(1, width) / Math.max(1, last - first + 1));
}

export interface Tick { start: number; next: number; label: string; band: string | null }

/** The ticks of the visible days only (virtualised axis): each with its header and, where a band starts, the label of the band. */
export function ticksOf(scale: Scale, fromDay: number, toDay: number, months: readonly string[] = MONTH_NAMES, limit = 2000, firstWeekday = 1): Tick[] {
  const ticks: Tick[] = [];
  let start = periodStart(fromDay, scale, firstWeekday);
  let previous: number | null = null;
  while (start <= toDay && ticks.length < limit) {
    const next = nextPeriodStart(start, scale);
    const starts = previous === null ? [start] : [previous, start];
    const band = scale !== 'year' && bandStartsAt(starts, starts.length, scale) ? bandLabel(start, scale, months) : null;
    ticks.push({ start, next, label: headerLabel(start, scale, months), band });
    previous = start;
    start = next;
  }
  return ticks;
}
