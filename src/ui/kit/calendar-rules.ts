// The month a date picker shows: weeks that start on the day the user chose
// (preference "first day of the week"), six rows so that the panel keeps its
// height from one month to the next. Pure: tested without a screen.

export interface CalendarDay {
  /** yyyy-mm-dd */
  iso: string;
  day: number;
  /** False for the days of the months before and after that fill the rows. */
  inMonth: boolean;
}

const pad = (value: number): string => String(value).padStart(2, '0');
const isoOf = (date: Date): string => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** 1 = Monday … 7 = Sunday, in the order of the columns of a week that starts on `firstWeekday`. */
export function weekdayOrder(firstWeekday = 1): number[] {
  const first = firstWeekday >= 1 && firstWeekday <= 7 ? Math.floor(firstWeekday) : 1;
  return Array.from({ length: 7 }, (_, index) => ((first - 1 + index) % 7) + 1);
}

/** The six weeks shown for a month (1 = January), each of seven days from the first day of the week. */
export function monthGrid(year: number, month: number, firstWeekday = 1): CalendarDay[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  // getUTCDay: 0 = Sunday … 6 = Saturday; ours: 1 = Monday … 7 = Sunday.
  const weekday = first.getUTCDay() === 0 ? 7 : first.getUTCDay();
  const back = (weekday - weekdayOrder(firstWeekday)[0]! + 7) % 7;
  const rows: CalendarDay[][] = [];
  for (let row = 0; row < 6; row += 1) {
    const week: CalendarDay[] = [];
    for (let column = 0; column < 7; column += 1) {
      const date = new Date(Date.UTC(year, month - 1, 1 - back + row * 7 + column));
      week.push({ iso: isoOf(date), day: date.getUTCDate(), inMonth: date.getUTCMonth() === month - 1 && date.getUTCFullYear() === year });
    }
    rows.push(week);
  }
  return rows;
}

/** The month `delta` months away. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

/** The month a picker opens on: the one of the date held when it reads, else the one of today. */
export function openingMonth(value: string | null | undefined, today: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(value ?? '') ?? /^(\d{4})-(\d{2})-\d{2}/.exec(today);
  return match ? { year: Number(match[1]), month: Number(match[2]) } : { year: 2000, month: 1 };
}
