import { describe, expect, it } from 'vitest';
import {
  addDays, addMonths, addMonthsToKey, addWorkdays, buildDate, dateOfTimestamp, diffDays, ENTRY_FLOOR, fromSerial,
  isIsoDate, isMonthKey, isoWeek, isoWeekYear, isSameWeek, isWeekend, maxDate, minDate, monthEnd, monthKey,
  monthKeysBetween, monthsBetween, monthStart, parseDate, parseDateEntry, parseDateStrict, toSerial, today, weekday,
  weekEnd, weekLabel, weekStart, workdaysBetween, yearStart,
} from '../../../src/domain/util/dates';

describe('parseDate — R-SCH-21', () => {
  it('reads the canonical yyyy-mm-dd, with an optional time', () => {
    expect(parseDate('2026-11-07')).toBe('2026-11-07');
    expect(parseDate('  2026-11-07  ')).toBe('2026-11-07');
    expect(parseDate('2026-11-07 14:05')).toBe('2026-11-07');
    expect(parseDate('2026-11-07 14:05:09')).toBe('2026-11-07');
    expect(parseDate('2026-11-07T14:05:09')).toBe('2026-11-07');
    expect(parseDate('2026-11-07T14:05:09Z')).toBe('2026-11-07');
    expect(parseDate('2026-11-07T14:05:09.123Z')).toBe('2026-11-07');
  });

  it('refuses an ISO date with an impossible time', () => {
    expect(parseDate('2026-11-07 25:00')).toBeNull();
    expect(parseDate('2026-11-07 12:60')).toBeNull();
    expect(parseDate('2026-11-07 noon')).toBeNull();
  });

  it('never rolls an impossible date over nor guesses another order', () => {
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('2026-13-01')).toBeNull();
    expect(parseDate('31/02/26')).toBeNull();
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('2025-02-29')).toBeNull();
    expect(parseDate('2024-02-29')).toBe('2024-02-29');
  });

  it('reads a serial number, dropping the time', () => {
    expect(parseDate(46333)).toBe('2026-11-07');
    expect(parseDate(46333.75)).toBe('2026-11-07');
    expect(parseDate(61)).toBe('1900-03-01');
    expect(parseDate(1)).toBe('1900-01-01');
    expect(parseDate(59)).toBe('1900-02-28');
    expect(parseDate(60)).toBeNull(); // Excel's 1900-02-29 never existed
    expect(parseDate(0)).toBeNull();
    expect(parseDate(-5)).toBeNull();
    expect(parseDate(2958465)).toBe('9999-12-31');
    expect(parseDate(2958466)).toBeNull();
    expect(parseDate(Number.NaN)).toBeNull();
  });

  it('reads a text of digits as a serial only from 5 characters on', () => {
    expect(parseDate('46333')).toBe('2026-11-07');
    expect(parseDate('2026')).toBeNull();
    expect(parseDate('15')).toBeNull();
    // A number is a serial whatever its size.
    expect(parseDate(2026)).toBe('1905-07-18');
  });

  it('reads structured texts day first', () => {
    expect(parseDate('07-11-2026')).toBe('2026-11-07');
    expect(parseDate('07/11/2026')).toBe('2026-11-07');
    expect(parseDate('07.11.2026')).toBe('2026-11-07');
    expect(parseDate('7/1/2026')).toBe('2026-01-07');
    expect(parseDate('2026/11/07')).toBe('2026-11-07');
    expect(parseDate('2026.11.07')).toBe('2026-11-07');
    expect(parseDate('07/11/2026 08:30')).toBe('2026-11-07');
  });

  it('reads month first only when the second number is over 12 and the first is not', () => {
    expect(parseDate('11/25/2026')).toBe('2026-11-25');
    expect(parseDate('12/13/2026')).toBe('2026-12-13');
    expect(parseDate('13/12/2026')).toBe('2026-12-13');
    expect(parseDate('25/13/2026')).toBeNull();
  });

  it('reads a two-digit year in the 1930-2029 window', () => {
    expect(parseDate('07/11/26')).toBe('2026-11-07');
    expect(parseDate('07/11/29')).toBe('2029-11-07');
    expect(parseDate('07/11/30')).toBe('1930-11-07');
    expect(parseDate('07/11/99')).toBe('1999-11-07');
    expect(parseDate('01-02-00')).toBe('2000-02-01');
  });

  it('refuses structured texts of another shape', () => {
    expect(parseDate('07/11/026')).toBeNull();
    expect(parseDate('07/11')).toBeNull();
    expect(parseDate('20261/11/07')).toBeNull();
    expect(parseDate('07/111/2026')).toBeNull();
    expect(parseDate('07/11/2026 nonsense')).toBeNull();
  });

  it('reads month names in English and in French', () => {
    expect(parseDate('05-Nov-2026')).toBe('2026-11-05');
    expect(parseDate('November 5, 2026')).toBe('2026-11-05');
    expect(parseDate('5 November 2026')).toBe('2026-11-05');
    expect(parseDate('5 novembre 2026')).toBe('2026-11-05');
    expect(parseDate('1 févr. 2026')).toBe('2026-02-01');
    expect(parseDate('1er août 2026')).toBeNull();
    expect(parseDate('15 août 2026')).toBe('2026-08-15');
    expect(parseDate('2026 Nov 5')).toBe('2026-11-05');
    expect(parseDate('5-Nov-26')).toBe('2026-11-05');
    expect(parseDate('31 Feb 2026')).toBeNull();
    expect(parseDate('5 jui 2026')).toBeNull(); // juin or juillet: never guessed
    expect(parseDate('5 juin 2026')).toBe('2026-06-05');
    expect(parseDate('5 juil 2026')).toBe('2026-07-05');
  });

  it('gives null for blank and foreign values', () => {
    for (const v of ['', '   ', null, undefined, true, {}, [], 'tomorrow', 'abc']) expect(parseDate(v)).toBeNull();
  });

  it('accepts years 1900 to 9999 only', () => {
    expect(parseDate('1900-01-01')).toBe('1900-01-01');
    expect(parseDate('1899-12-31')).toBeNull();
    expect(parseDate('9999-12-31')).toBe('9999-12-31');
  });

  it('reads a Date object by its local calendar day', () => {
    expect(parseDate(new Date(2026, 10, 7, 23, 59))).toBe('2026-11-07');
    expect(parseDate(new Date(Number.NaN))).toBeNull();
  });
});

describe('parseDateEntry — R-SCH-22', () => {
  it('refuses a date before 2000-01-01, such as a bare 15 or 2026 read as a serial', () => {
    expect(ENTRY_FLOOR).toBe('2000-01-01');
    expect(parseDateEntry(15)).toBeNull();
    expect(parseDateEntry(2026)).toBeNull();
    expect(parseDateEntry('1999-12-31')).toBeNull();
    expect(parseDateEntry('2000-01-01')).toBe('2000-01-01');
    expect(parseDateEntry(36526)).toBe('2000-01-01');
    expect(parseDateEntry(36525)).toBeNull();
    expect(parseDateEntry('07/11/99')).toBeNull();
  });

  it('keeps the 1900 floor for stored, imported and form dates', () => {
    expect(parseDate('1999-12-31')).toBe('1999-12-31');
    expect(parseDate('1950-06-01', { floor: '1950-06-01' })).toBe('1950-06-01');
  });
});

describe('parseDateStrict — R-SCH-21 (imported files)', () => {
  it('reads only a serial, a Date or yyyy-mm-dd[ hh:mm[:ss]]', () => {
    expect(parseDateStrict('2026-11-07')).toBe('2026-11-07');
    expect(parseDateStrict('2026-11-07 10:00:00')).toBe('2026-11-07');
    expect(parseDateStrict(46333)).toBe('2026-11-07');
    expect(parseDateStrict('07/11/2026')).toBeNull();
    expect(parseDateStrict('46333')).toBeNull();
    expect(parseDateStrict('5 Nov 2026')).toBeNull();
  });
});

describe('basics', () => {
  it('validates ISO dates and month keys', () => {
    expect(isIsoDate('2026-11-07')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-1-7')).toBe(false);
    expect(isIsoDate(20261107)).toBe(false);
    expect(isMonthKey('2026-11')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('2026-1')).toBe(false);
    expect(buildDate(2026, 2, 29)).toBeNull();
  });

  it('converts to and from serials', () => {
    expect(toSerial('2026-11-07')).toBe(46333);
    expect(toSerial('1900-01-01')).toBe(1);
    expect(toSerial('1900-02-28')).toBe(59);
    expect(toSerial('1900-03-01')).toBe(61);
    expect(toSerial('2000-01-01')).toBe(36526);
    for (const serial of [1, 59, 61, 36526, 46333, 2958465]) expect(toSerial(fromSerial(serial)!)).toBe(serial);
  });

  it('adds and subtracts days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(diffDays('2026-01-01', '2026-12-31')).toBe(364);
    expect(diffDays('2026-12-31', '2026-01-01')).toBe(-364);
    expect(minDate('2026-05-01', null, '2026-01-01', undefined)).toBe('2026-01-01');
    expect(maxDate('2026-05-01', null, '2026-01-01')).toBe('2026-05-01');
    expect(minDate(null, undefined)).toBeNull();
  });

  it('reads today from an injected clock', () => {
    expect(today(() => '2026-11-07T23:59:59Z')).toBe('2026-11-07');
    expect(dateOfTimestamp('2026-11-07T10:00:00Z')).toBe('2026-11-07');
    expect(dateOfTimestamp('nonsense')).toBeNull();
    expect(() => today(() => 'nope')).toThrow();
  });
});

describe('weeks — R-SCH-23', () => {
  it('starts weeks on Monday', () => {
    expect(weekday('2026-11-02')).toBe(1); // Monday
    expect(weekday('2026-11-07')).toBe(6); // Saturday
    expect(weekday('2026-11-08')).toBe(7); // Sunday
    expect(weekday('1970-01-01')).toBe(4); // Thursday
    expect(weekday('1900-01-01')).toBe(1); // Monday
    expect(weekStart('2026-11-08')).toBe('2026-11-02');
    expect(weekStart('2026-11-02')).toBe('2026-11-02');
    expect(weekEnd('2026-11-04')).toBe('2026-11-08');
    expect(isSameWeek('2026-11-02', '2026-11-08')).toBe(true);
    expect(isSameWeek('2026-11-08', '2026-11-09')).toBe(false);
  });

  it('numbers weeks as ISO 8601: week 1 holds the first Thursday', () => {
    expect(isoWeek('2026-01-01')).toBe(1); // a Thursday
    expect(isoWeek('2024-12-30')).toBe(1);
    expect(isoWeekYear('2024-12-30')).toBe(2025);
    expect(weekLabel('2024-12-30')).toBe('2025-W01');
    expect(isoWeek('2021-01-03')).toBe(53); // Sunday of 2020-W53
    expect(isoWeekYear('2021-01-03')).toBe(2020);
    expect(weekLabel('2021-01-04')).toBe('2021-W01');
    expect(isoWeek('2026-12-31')).toBe(53);
    expect(weekLabel('2026-02-01')).toBe('2026-W05');
  });
});

describe('months — R-SCH-23', () => {
  it('finds the bounds of a month and of a year', () => {
    expect(monthStart('2026-02-17')).toBe('2026-02-01');
    expect(monthEnd('2026-02-17')).toBe('2026-02-28');
    expect(monthEnd('2024-02-01')).toBe('2024-02-29');
    expect(monthEnd('2026-12-05')).toBe('2026-12-31');
    expect(yearStart('2026-07-04')).toBe('2026-01-01');
  });

  it('adds months clamped to the last day of the month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(addMonths('2026-05-31', 0)).toBe('2026-05-31');
    expect(addMonths('2026-08-31', 13)).toBe('2027-09-30');
  });

  it('counts months and writes month keys', () => {
    expect(monthsBetween('2026-01-31', '2026-02-01')).toBe(1);
    expect(monthsBetween('2026-11-15', '2026-01-15')).toBe(-10);
    expect(monthsBetween('2025-12-01', '2027-01-01')).toBe(13);
    expect(monthKey('2026-11-07')).toBe('2026-11');
    expect(addMonthsToKey('2026-11', 3)).toBe('2027-02');
    expect(monthKeysBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthKeysBetween('2027-02', '2026-11')).toEqual([]);
  });
});

describe('working days — R-SCH-23', () => {
  it('knows the weekend', () => {
    expect(isWeekend('2026-11-07')).toBe(true);
    expect(isWeekend('2026-11-08')).toBe(true);
    expect(isWeekend('2026-11-06')).toBe(false);
  });

  it('adds working days as WORKDAY: the start day does not count', () => {
    expect(addWorkdays('2026-11-06', 1)).toBe('2026-11-09'); // Friday + 1 = Monday
    expect(addWorkdays('2026-11-02', 5)).toBe('2026-11-09');
    expect(addWorkdays('2026-11-02', 4)).toBe('2026-11-06');
    expect(addWorkdays('2026-11-02', 0)).toBe('2026-11-02');
    expect(addWorkdays('2026-11-09', -1)).toBe('2026-11-06');
    expect(addWorkdays('2026-11-09', -5)).toBe('2026-11-02');
    expect(addWorkdays('2026-11-04', 12)).toBe('2026-11-20');
    expect(addWorkdays('2026-11-04', -12)).toBe('2026-10-19');
  });

  it('counts a weekend start as the Friday before (forward) or the Monday after (backward)', () => {
    expect(addWorkdays('2026-11-07', 1)).toBe('2026-11-09'); // Saturday + 1 = Monday
    expect(addWorkdays('2026-11-08', 1)).toBe('2026-11-09');
    expect(addWorkdays('2026-11-07', -1)).toBe('2026-11-06'); // Saturday - 1 = Friday
    expect(addWorkdays('2026-11-08', -1)).toBe('2026-11-06');
    expect(addWorkdays('2026-11-07', 5)).toBe('2026-11-13');
    expect(addWorkdays('2026-11-07', 0)).toBe('2026-11-07');
  });

  it('counts working days between two dates as NETWORKDAYS, both included', () => {
    expect(workdaysBetween('2026-11-02', '2026-11-06')).toBe(5);
    expect(workdaysBetween('2026-11-02', '2026-11-08')).toBe(5);
    expect(workdaysBetween('2026-11-02', '2026-11-09')).toBe(6);
    expect(workdaysBetween('2026-11-07', '2026-11-08')).toBe(0);
    expect(workdaysBetween('2026-11-06', '2026-11-06')).toBe(1);
    expect(workdaysBetween('2026-11-09', '2026-11-02')).toBe(-6);
    expect(workdaysBetween('2026-01-01', '2026-12-31')).toBe(261);
  });

  it('is consistent: n working days after a weekday are n+1 working days apart, bounds included', () => {
    let day = '2026-01-05' as ReturnType<typeof addDays>;
    for (let n = 1; n <= 40; n++) {
      expect(workdaysBetween(day, addWorkdays(day, n))).toBe(n + 1);
      expect(workdaysBetween(day, addWorkdays(day, -n))).toBe(-(n + 1));
    }
    day = addDays(day, 1);
    expect(isWeekend(addWorkdays(day, 17))).toBe(false);
  });
});
