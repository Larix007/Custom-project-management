// How dates and numbers are written for one user (architecture § 8 bis D):
// the stored values never change, only what the screens show.
import type { DateFormat, NumberFormat, WeekStart } from '../model/preferences';
import { isIsoDate, weekday, addDays, type IsoDate } from '../util/dates';

/** A stored date (yyyy-mm-dd) as the user reads it; any other text is left as it is. */
export function formatDate(value: string, format: DateFormat): string {
  const head = value.slice(0, 10);
  if (format === 'iso' || !isIsoDate(head)) return value;
  const [y, m, d] = head.split('-') as [string, string, string];
  const rest = value.slice(10);
  switch (format) {
    case 'dmy': return `${d}/${m}/${y}${rest}`;
    case 'mdy': return `${m}/${d}/${y}${rest}`;
    case 'dots': return `${d}.${m}.${y}${rest}`;
  }
}

export interface NumberSigns {
  /** Thousands separator ("" for none). */
  group: string;
  decimal: string;
}

export function numberSigns(format: NumberFormat): NumberSigns {
  switch (format) {
    case 'space-comma': return { group: ' ', decimal: ',' };
    case 'comma-point': return { group: ',', decimal: '.' };
    case 'point-comma': return { group: '.', decimal: ',' };
    case 'plain': return { group: '', decimal: '.' };
    default: return { group: ' ', decimal: '.' };
  }
}

/** A number written with a point (what the kernel produces) in the signs of the user. */
export function withNumberSigns(text: string, signs: NumberSigns): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?(.*)$/.exec(text);
  if (!match) return text;
  const whole = signs.group ? match[2]!.replace(/\B(?=(\d{3})+(?!\d))/g, signs.group) : match[2]!;
  return `${match[1]}${whole}${match[3] !== undefined ? signs.decimal + match[3] : ''}${match[4]}`;
}

/** 1 = Monday … 7 = Sunday: the first day of the week of the user. */
export function firstWeekday(start: WeekStart): number {
  return start === 'sunday' ? 7 : start === 'saturday' ? 6 : 1;
}

/** The first day of the week a date falls in, for a week that starts on the day the user chose. */
export function weekStartFor(date: IsoDate, start: WeekStart): IsoDate {
  const back = (weekday(date) - firstWeekday(start) + 7) % 7;
  return addDays(date, -back);
}

/** The theme the interface takes: `system` follows what the device asks for. */
export function resolveTheme(choice: 'light' | 'dark' | 'system', prefersDark: boolean): 'light' | 'dark' {
  if (choice === 'system') return prefersDark ? 'dark' : 'light';
  return choice;
}
