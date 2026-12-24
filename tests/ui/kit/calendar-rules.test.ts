// The first day of the week is a preference (format.weekStart): the calendar
// of the date entries, the week columns of the Gantt and the bands of the
// agenda all start their weeks on it; Monday, as in the Tracker, by default.
import { describe, expect, it } from 'vitest';
import { bandKey, horizonDaysForWeeks, weekOf } from '../../../src/domain/agenda/agenda';
import { periodStart, ticksOf } from '../../../src/domain/gantt/axis';
import { firstWeekday } from '../../../src/domain/personal/formats';
import { toSerial } from '../../../src/domain/util/dates';
import type { IsoDate } from '../../../src/domain/util/dates';
import { monthGrid, openingMonth, shiftMonth, weekdayOrder } from '../../../src/ui/kit/calendar-rules';

const iso = (text: string): IsoDate => text as IsoDate;

describe('first day of the week in the date pickers', () => {
  it('the columns of a week follow the day the user chose', () => {
    expect(weekdayOrder(firstWeekday('monday'))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(weekdayOrder(firstWeekday('sunday'))).toEqual([7, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder(firstWeekday('saturday'))).toEqual([6, 7, 1, 2, 3, 4, 5]);
    expect(weekdayOrder(0)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('a month shows six weeks from the first day of the week: March 2026 starts on a Sunday', () => {
    const monday = monthGrid(2026, 3, 1);
    expect(monday).toHaveLength(6);
    expect(monday[0]!.map((day) => day.iso)).toEqual(['2026-02-23', '2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27', '2026-02-28', '2026-03-01']);
    expect(monday[0]!.map((day) => day.inMonth)).toEqual([false, false, false, false, false, false, true]);
    const sunday = monthGrid(2026, 3, 7);
    expect(sunday[0]!.map((day) => day.iso)).toEqual(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07']);
    expect(sunday[5]![6]).toEqual({ iso: '2026-04-11', day: 11, inMonth: false });
    const saturday = monthGrid(2026, 3, 6);
    expect(saturday[0]![0]!.iso).toBe('2026-02-28');
    // Every day of the month is there once, whatever the first day.
    for (const grid of [monday, sunday, saturday]) expect(grid.flat().filter((day) => day.inMonth)).toHaveLength(31);
  });

  it('the picker opens on the month of the date held, else on the month of today, and moves by months across years', () => {
    expect(openingMonth('2025-11-30', '2026-03-02')).toEqual({ year: 2025, month: 11 });
    expect(openingMonth('', '2026-03-02')).toEqual({ year: 2026, month: 3 });
    expect(openingMonth('not a date', '2026-03-02')).toEqual({ year: 2026, month: 3 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
  });
});

describe('first day of the week in the Gantt and the agenda', () => {
  // 2026-03-04 is a Wednesday.
  const wednesday = toSerial(iso('2026-03-04'))!;

  it('R-PLN-46 a week column of the Gantt starts on Monday, or on the day the user chose', () => {
    expect(periodStart(wednesday, 'week')).toBe(toSerial(iso('2026-03-02')));
    expect(periodStart(wednesday, 'week', firstWeekday('sunday'))).toBe(toSerial(iso('2026-03-01')));
    expect(periodStart(wednesday, 'week', firstWeekday('saturday'))).toBe(toSerial(iso('2026-02-28')));
    // The day that starts the week is its own period start; the other scales never move.
    expect(periodStart(toSerial(iso('2026-03-01'))!, 'week', 7)).toBe(toSerial(iso('2026-03-01')));
    expect(periodStart(wednesday, 'month', 7)).toBe(periodStart(wednesday, 'month'));
    const ticks = ticksOf('week', wednesday, wednesday + 14, undefined, undefined, 7);
    expect(ticks.map((tick) => tick.start)).toEqual([toSerial(iso('2026-03-01')), toSerial(iso('2026-03-08')), toSerial(iso('2026-03-15'))]);
  });

  it('R-PLN-67 R-PLN-69 the bands of the agenda are the weeks of the user; N weeks end on their last day', () => {
    expect(weekOf(iso('2026-03-04'))).toBe('2026-03-02');
    expect(weekOf(iso('2026-03-04'), 7)).toBe('2026-03-01');
    expect(bandKey(iso('2026-03-08'), iso('2026-03-04'))).toBe('2026-03-02');
    expect(bandKey(iso('2026-03-08'), iso('2026-03-04'), 7)).toBe('2026-03-08');
    expect(bandKey(iso('2026-03-01'), iso('2026-03-04'), 7)).toBe('overdue');
    // From Wednesday, one week ends on Sunday (4 days ahead) when weeks start on Monday, on Saturday (3 days) when they start on Sunday.
    expect(horizonDaysForWeeks(iso('2026-03-04'), 1)).toBe(4);
    expect(horizonDaysForWeeks(iso('2026-03-04'), 1, 7)).toBe(3);
    expect(horizonDaysForWeeks(iso('2026-03-04'), 2, 7)).toBe(10);
    expect(horizonDaysForWeeks(iso('2026-03-04'), 0, 7)).toBe(0);
  });
});
