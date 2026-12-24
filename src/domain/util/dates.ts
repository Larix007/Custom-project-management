// Pure date helpers. A date is an ISO text "yyyy-mm-dd"; no time zone is ever
// involved. Port of the Tracker's Dom_Dates (R-SCH-21, R-SCH-22, R-SCH-23).
import { parseNumber } from './numbers';

/** A calendar date written "yyyy-mm-dd". */
export type IsoDate = `${number}-${number}-${number}`;
/** A month written "yyyy-mm". */
export type MonthKey = `${number}-${number}`;

const MS_PER_DAY = 86400000;
const MIN_YEAR = 1900;
const MAX_YEAR = 9999;
/** Excel serial of 1970-01-01. */
const SERIAL_OF_EPOCH = 25569;
const MAX_SERIAL = 2958466; // 10000-01-01
/** The oldest date accepted as typed in a grid (R-SCH-22). */
export const ENTRY_FLOOR: IsoDate = '2000-01-01';

// --------------------------------------------------------------------------
// Day numbers (days since 1970-01-01): the arithmetic form of a date
// --------------------------------------------------------------------------

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

/** A real calendar date only: 2026-02-30 is refused, never rolled over. */
export function buildDate(y: number, m: number, d: number): IsoDate | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < MIN_YEAR || y > MAX_YEAR || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}` as IsoDate;
}

export function isIsoDate(v: unknown): v is IsoDate {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  return buildDate(Number(v.slice(0, 4)), Number(v.slice(5, 7)), Number(v.slice(8, 10))) !== null;
}

export function partsOf(date: IsoDate): { y: number; m: number; d: number } {
  return { y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)), d: Number(date.slice(8, 10)) };
}

export function toDayNumber(date: IsoDate): number {
  const { y, m, d } = partsOf(date);
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function fromDayNumber(day: number): IsoDate {
  const t = new Date(day * MS_PER_DAY);
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1, 2)}-${pad(t.getUTCDate(), 2)}` as IsoDate;
}

/** Excel serial of a date (the 1900 numbering of the data workbooks). */
export function toSerial(date: IsoDate): number {
  const serial = toDayNumber(date) + SERIAL_OF_EPOCH;
  return serial < 61 ? serial - 1 : serial;
}

/**
 * Date of an Excel serial; the time fraction is dropped. Null outside
 * 1900-01-01..9999-12-31 and for serial 60, Excel's 1900-02-29 that never was.
 */
export function fromSerial(serial: number): IsoDate | null {
  if (!Number.isFinite(serial)) return null;
  const whole = Math.floor(serial);
  if (whole < 1 || whole >= MAX_SERIAL || whole === 60) return null;
  return fromDayNumber(whole < 60 ? whole + 1 - SERIAL_OF_EPOCH : whole - SERIAL_OF_EPOCH);
}

// --------------------------------------------------------------------------
// Parsing (R-SCH-21, R-SCH-22)
// --------------------------------------------------------------------------

export interface ParseDateOptions {
  /** Dates before this one are refused (ENTRY_FLOOR for a value typed in a grid, R-SCH-22). */
  floor?: IsoDate;
  /**
   * Only the writings that read the same everywhere: a serial number, a Date,
   * or "yyyy-mm-dd[ hh:mm[:ss]]" (imported files, R-SCH-21).
   */
  strict?: boolean;
  /** Month before day ("03/04/2027" is the 4th of March): a preference. A number over 12 is always the day. */
  monthFirst?: boolean;
}

/** hh:mm[:ss[.fff]] with an optional zone suffix (Z, +hh:mm). */
function isTime(text: string): boolean {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(text.trim());
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59 && Number(m[3] ?? 0) <= 59;
}

/** "yyyy-mm-dd", optionally followed by " hh:mm[:ss]" or "Thh:mm[:ss]". */
function parseIsoText(text: string): IsoDate | null {
  if (text.length < 10) return null;
  const datePart = text.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  let timePart = text.slice(10).trim();
  if (timePart.startsWith('T')) timePart = timePart.slice(1);
  const date = buildDate(Number(datePart.slice(0, 4)), Number(datePart.slice(5, 7)), Number(datePart.slice(8, 10)));
  if (!date) return null;
  if (timePart.length > 0 && !isTime(timePart)) return null;
  return date;
}

/** A two-digit year in the 1930-2029 window. */
function pivotYear(twoDigits: number): number {
  return twoDigits < 30 ? 2000 + twoDigits : 1900 + twoDigits;
}

/** The three numeric parts of "a-b-c", "a/b/c" or "a.b.c" (time aside), else null. */
function structuredParts(text: string): { parts: string[]; timePart: string } | null {
  const spaceAt = text.indexOf(' ');
  const datePart = spaceAt >= 0 ? text.slice(0, spaceAt) : text;
  const timePart = spaceAt >= 0 ? text.slice(spaceAt + 1).trim() : '';
  const separator = datePart.includes('-') ? '-' : datePart.includes('/') ? '/' : datePart.includes('.') ? '.' : '';
  if (!separator) return null;
  const parts = datePart.split(separator);
  if (parts.length !== 3 || !parts.every((p) => /^\d+$/.test(p))) return null;
  return { parts, timePart };
}

/**
 * dd-mm-yyyy, dd/mm/yyyy, dd.mm.yyyy, yyyy/mm/dd; month first only when the
 * second number is over 12 and the first is not.
 */
function parseStructured(text: string, monthFirst = false): IsoDate | null {
  const found = structuredParts(text);
  if (!found) return null;
  const [p0, p1, p2] = found.parts as [string, string, string];
  if (p0.length > 4 || p1.length > 2 || p2.length > 4) return null;
  const a = Number(p0);
  const b = Number(p1);
  let c = Number(p2);
  let date: IsoDate | null = null;
  if (p0.length === 4) {
    date = buildDate(a, b, c);
  } else if (p2.length === 4 || (p2.length === 2 && p0.length <= 2)) {
    if (p2.length === 2) c = pivotYear(c);
    const dayFirst = monthFirst ? a > 12 && b <= 12 : !(b > 12 && a <= 12);
    date = dayFirst ? buildDate(c, b, a) : buildDate(c, a, b);
  }
  if (!date) return null;
  if (found.timePart.length > 0 && !isTime(found.timePart)) return null;
  return date;
}

/** Three numeric parts with a year written on 4 digits, or last on 2: never guessed in another order. */
function hasExplicitYear(text: string): boolean {
  let head = text.trim();
  const spaceAt = head.indexOf(' ');
  if (spaceAt >= 0) head = head.slice(0, spaceAt);
  const fourDigitHead = head.includes('T') ? head.slice(0, head.indexOf('T')) : head;
  const split = (s: string): string[] | null => {
    const parts = s.replace(/[/.]/g, '-').split('-');
    return parts.length === 3 && parts.every((p) => /^\d+$/.test(p)) ? parts : null;
  };
  const four = split(fourDigitHead);
  if (four && (four[0]!.length === 4 || four[2]!.length === 4)) return true;
  const two = split(head);
  return !!two && two[2]!.length === 2 && two[0]!.length <= 2 && two[1]!.length <= 2;
}

const MONTH_NAMES: Record<string, number> = (() => {
  const names: string[][] = [
    ['january', 'janvier'], ['february', 'fevrier'], ['march', 'mars'], ['april', 'avril'], ['may', 'mai'],
    ['june', 'juin'], ['july', 'juillet'], ['august', 'aout'], ['september', 'septembre'],
    ['october', 'octobre'], ['november', 'novembre'], ['december', 'decembre'],
  ];
  const map: Record<string, number> = {};
  names.forEach((forms, index) => {
    for (const form of forms) {
      map[form] = index + 1;
      // Abbreviations: "nov", "sept", "juil"… ("juin" and "juil" stay distinct).
      for (let length = 3; length < form.length; length++) {
        const short = form.slice(0, length);
        if (!(short in map)) map[short] = index + 1;
      }
    }
  });
  // "jui" could be juin or juillet: never guessed.
  delete map.jui;
  return map;
})();

function monthOfName(token: string): number | null {
  const plain = token.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\.$/, '');
  return MONTH_NAMES[plain] ?? null;
}

/** "05-Nov-2026", "5 novembre 2026", "November 5, 2026", "2026 Nov 5". */
function parseMonthName(text: string): IsoDate | null {
  const tokens = text.split(/[\s,\-/]+/).filter((t) => t.length > 0);
  if (tokens.length !== 3) return null;
  const monthAt = tokens.findIndex((t) => /^\p{L}/u.test(t));
  if (monthAt < 0) return null;
  const month = monthOfName(tokens[monthAt]!);
  if (!month) return null;
  const numbers = tokens.filter((_, i) => i !== monthAt);
  if (!numbers.every((n) => /^\d{1,4}$/.test(n))) return null;
  const [first, second] = numbers as [string, string];
  let day: number;
  let year: number;
  if (first.length === 4) {
    year = Number(first);
    day = Number(second);
  } else {
    day = Number(first);
    if (second.length === 4) year = Number(second);
    else if (second.length === 2) year = pivotYear(Number(second));
    else return null;
  }
  return buildDate(year, month, day);
}

function parseText(raw: string, strict: boolean, monthFirst: boolean): IsoDate | null {
  const text = raw.trim();
  if (text.length === 0) return null;
  const iso = parseIsoText(text);
  if (iso || strict) return iso;
  const structured = parseStructured(text, monthFirst);
  if (structured) return structured;
  if (hasExplicitYear(text)) return null;
  if (text.length >= 5) {
    const number = parseNumber(text);
    if (number !== null) return fromSerial(number);
  }
  return parseMonthName(text);
}

/**
 * Reads a date in any accepted writing (R-SCH-21): ISO first, then a serial
 * number, then day-first texts, then month names. Null for a blank or an
 * unreadable value: nothing is ever guessed in another order.
 */
export function parseDate(v: unknown, opts: ParseDateOptions = {}): IsoDate | null {
  let date: IsoDate | null = null;
  if (v instanceof Date) {
    date = Number.isNaN(v.getTime()) ? null : buildDate(v.getFullYear(), v.getMonth() + 1, v.getDate());
  } else if (typeof v === 'number') {
    date = fromSerial(v);
  } else if (typeof v === 'string') {
    date = parseText(v, opts.strict === true, opts.monthFirst === true);
  }
  if (date && opts.floor && date < opts.floor) return null;
  return date;
}

/** A date typed or pasted in a grid: an implausible one (a bare 15 or 2026) is refused (R-SCH-22). */
export function parseDateEntry(v: unknown, opts: Pick<ParseDateOptions, 'monthFirst'> = {}): IsoDate | null {
  return parseDate(v, { floor: ENTRY_FLOOR, monthFirst: opts.monthFirst });
}

/** The invariant reading used for imported files (R-SCH-21). */
export function parseDateStrict(v: unknown): IsoDate | null {
  return parseDate(v, { strict: true });
}

// --------------------------------------------------------------------------
// Basics
// --------------------------------------------------------------------------

/** The date part of an ISO timestamp ("2026-11-07T14:05:09Z"). */
export function dateOfTimestamp(timestamp: string): IsoDate | null {
  const head = timestamp.slice(0, 10);
  return isIsoDate(head) ? head : null;
}

/** Today's date according to a clock that returns an ISO timestamp. */
export function today(clock: () => string): IsoDate {
  const date = dateOfTimestamp(clock());
  if (!date) throw new Error('The clock did not return an ISO timestamp.');
  return date;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromDayNumber(toDayNumber(date) + days);
}

/** Calendar days from `first` to `second` (negative when second is before). */
export function diffDays(first: IsoDate, second: IsoDate): number {
  return toDayNumber(second) - toDayNumber(first);
}

export function compareDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function minDate(...dates: (IsoDate | null | undefined)[]): IsoDate | null {
  let result: IsoDate | null = null;
  for (const d of dates) if (d && (result === null || d < result)) result = d;
  return result;
}

export function maxDate(...dates: (IsoDate | null | undefined)[]): IsoDate | null {
  let result: IsoDate | null = null;
  for (const d of dates) if (d && (result === null || d > result)) result = d;
  return result;
}

// --------------------------------------------------------------------------
// Weeks: Monday first, ISO 8601 numbers (R-SCH-23)
// --------------------------------------------------------------------------

/** 1 = Monday … 7 = Sunday. */
export function weekday(date: IsoDate): number {
  // 1970-01-01 (day 0) was a Thursday.
  return ((((toDayNumber(date) + 3) % 7) + 7) % 7) + 1;
}

export function weekStart(date: IsoDate): IsoDate {
  return addDays(date, 1 - weekday(date));
}

export function weekEnd(date: IsoDate): IsoDate {
  return addDays(weekStart(date), 6);
}

export function isSameWeek(a: IsoDate, b: IsoDate): boolean {
  return weekStart(a) === weekStart(b);
}

/** ISO week number (1..53): week 1 holds the year's first Thursday. */
export function isoWeek(date: IsoDate): number {
  const thursday = addDays(weekStart(date), 3);
  const yearStartDay = toDayNumber(yearStart(thursday));
  return Math.floor((toDayNumber(thursday) - yearStartDay) / 7) + 1;
}

/** The year an ISO week belongs to (2024-12-30 is in 2025-W01). */
export function isoWeekYear(date: IsoDate): number {
  return partsOf(addDays(weekStart(date), 3)).y;
}

/** "2026-W05". */
export function weekLabel(date: IsoDate): string {
  return `${pad(isoWeekYear(date), 4)}-W${pad(isoWeek(date), 2)}`;
}

// --------------------------------------------------------------------------
// Months and years
// --------------------------------------------------------------------------

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthStart(date: IsoDate): IsoDate {
  return `${date.slice(0, 7)}-01` as IsoDate;
}

export function monthEnd(date: IsoDate): IsoDate {
  const { y, m } = partsOf(date);
  return `${date.slice(0, 7)}-${pad(daysInMonth(y, m), 2)}` as IsoDate;
}

/** Same day n months later, clamped to the month's last day (Jan 31 + 1 → Feb 28/29). */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const { y, m, d } = partsOf(date);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12 + 12) % 12 + 1;
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(Math.min(d, daysInMonth(year, month)), 2)}` as IsoDate;
}

/** Whole months from the month of `first` to the month of `second`. */
export function monthsBetween(first: IsoDate, second: IsoDate): number {
  const a = partsOf(first);
  const b = partsOf(second);
  return (b.y - a.y) * 12 + (b.m - a.m);
}

/** "2026-11". */
export function monthKey(date: IsoDate): MonthKey {
  return date.slice(0, 7) as MonthKey;
}

export function isMonthKey(v: unknown): v is MonthKey {
  return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && Number(v.slice(0, 4)) >= MIN_YEAR;
}

/** First day of a month key. */
export function monthKeyStart(key: MonthKey): IsoDate {
  return `${key}-01` as IsoDate;
}

export function addMonthsToKey(key: MonthKey, months: number): MonthKey {
  return monthKey(addMonths(monthKeyStart(key), months));
}

/** Every month key from `first` to `last`, both included (empty when last is before first). */
export function monthKeysBetween(first: MonthKey, last: MonthKey): MonthKey[] {
  const keys: MonthKey[] = [];
  for (let key = first; key <= last; key = addMonthsToKey(key, 1)) keys.push(key);
  return keys;
}

export function yearStart(date: IsoDate): IsoDate {
  return `${date.slice(0, 4)}-01-01` as IsoDate;
}

// --------------------------------------------------------------------------
// Working days: Monday to Friday, no holiday (R-SCH-23)
// --------------------------------------------------------------------------

export function isWeekend(date: IsoDate): boolean {
  return weekday(date) > 5;
}

/**
 * n working days after (n < 0: before) the date; the start day does not count.
 * A weekend start counts as the Friday before (forward) or the Monday after
 * (backward), as Excel's WORKDAY.
 */
export function addWorkdays(date: IsoDate, days: number): IsoDate {
  if (days === 0) return date;
  const step = days > 0 ? 1 : -1;
  let remaining = Math.abs(Math.trunc(days));
  let current = toDayNumber(date);
  const weekendAt = (day: number): boolean => ((((day + 3) % 7) + 7) % 7) > 4;
  while (weekendAt(current)) current -= step;
  current += step * 7 * Math.floor(remaining / 5);
  remaining %= 5;
  while (remaining > 0) {
    current += step;
    if (!weekendAt(current)) remaining -= 1;
  }
  return fromDayNumber(current);
}

/** Working days from first to second, both included (NETWORKDAYS); negative when second is before first. */
export function workdaysBetween(first: IsoDate, second: IsoDate): number {
  let a = toDayNumber(first);
  let b = toDayNumber(second);
  let sign = 1;
  if (b < a) {
    sign = -1;
    [a, b] = [b, a];
  }
  const wholeWeeks = Math.floor((b - a + 1) / 7);
  let total = wholeWeeks * 5;
  for (let day = a + wholeWeeks * 7; day <= b; day++) {
    if (((((day + 3) % 7) + 7) % 7) <= 4) total += 1;
  }
  return sign * total;
}
