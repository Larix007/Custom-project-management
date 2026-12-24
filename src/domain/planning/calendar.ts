// The calendar the planning counts durations on. The Tracker counts calendar
// days (R-PLN-06, C-PLN-13: no working calendar, no holiday); a pack may ask
// for a working week and holidays: a duration is then a number of WORKING
// days. Days are whole day serials (domain/util/dates: toSerial), 0 = none.
import { parseDate, toSerial } from '../util/dates';

export interface PlanCalendar {
  /** True when every day counts (calendar days). */
  readonly everyDay: boolean;
  /** The day `days` counted days after `from` (before it when negative); `from` itself for 0. */
  add(from: number, days: number): number;
  /** Counted days from `first` to `second` (negative when `second` is earlier). */
  between(first: number, second: number): number;
  isWorking(day: number): boolean;
}

/** R-PLN-06: calendar days, the rule of the Tracker. */
export const CALENDAR_DAYS: PlanCalendar = {
  everyDay: true,
  add: (from, days) => from + days,
  between: (first, second) => second - first,
  isWorking: () => true,
};

export interface CalendarOptions {
  /** `calendar`: every day counts; `working`: only the days of the week below, holidays aside. */
  mode: 'calendar' | 'working';
  /** The working days of the week, 1 = Monday ... 7 = Sunday. */
  week: number[];
  /** Days off, as dates (ISO or any date the application reads). */
  holidays: string[];
}

export const DEFAULT_CALENDAR: CalendarOptions = { mode: 'calendar', week: [1, 2, 3, 4, 5], holidays: [] };

/** 0 = Monday ... 6 = Sunday, for a serial of the 1900 numbering (from 1900-03-01 on). */
const weekdayOf = (day: number): number => (((Math.floor(day) + 5) % 7) + 7) % 7;

/** A week of working days and holidays; a week without any working day counts every day. */
export function workingCalendar(week: readonly number[], holidays: readonly string[] = []): PlanCalendar {
  const mask = [false, false, false, false, false, false, false];
  for (const day of week) if (Number.isInteger(day) && day >= 1 && day <= 7) mask[day - 1] = true;
  if (!mask.some(Boolean)) return CALENDAR_DAYS;
  const off = new Set<number>();
  for (const text of holidays) {
    const date = parseDate(text);
    if (date) off.add(toSerial(date));
  }
  if (mask.every(Boolean) && off.size === 0) return CALENDAR_DAYS;
  const isWorking = (day: number): boolean => mask[weekdayOf(day)]! && !off.has(day);
  const add = (from: number, days: number): number => {
    let day = from;
    const step = days < 0 ? -1 : 1;
    // A run of holidays longer than this is a configuration that leaves no working day.
    for (let left = Math.abs(days), guard = 0; left > 0 && guard < 4_000_000; guard++) {
      day += step;
      if (isWorking(day)) left--;
    }
    return day;
  };
  const between = (first: number, second: number): number => {
    if (second === first) return 0;
    const [low, high, sign] = second > first ? [first, second, 1] : [second, first, -1];
    let count = 0;
    for (let day = low + 1; day <= high; day++) if (isWorking(day)) count++;
    return sign * count;
  };
  return { everyDay: false, add, between, isWorking };
}

export function calendarOf(options: CalendarOptions | undefined): PlanCalendar {
  if (!options || options.mode !== 'working') return CALENDAR_DAYS;
  return workingCalendar(options.week ?? DEFAULT_CALENDAR.week, options.holidays ?? []);
}
