// The time axis of the Gantt chart: the oracles of Tst_GanttBar (TestPeriods,
// TestQuartersAndYears, TestTimeColumn, TestBands) and the continuous zoom of
// the web chart.
import { describe, expect, it } from 'vitest';
import {
  axisFirstDay, bandLabel, bandStartsAt, buildPeriods, clampZoom, fitZoom, headerLabel, inBar, MAX_TIME_COLUMNS, MAX_ZOOM, MIN_ZOOM, nextPeriodStart, periodStart,
  SCALE_ZOOM, scaleOfZoom, SCALES, ticksOf, timeColumnOf,
} from '../../../src/domain/gantt/axis';
import { toSerial } from '../../../src/domain/util/dates';

const d = toSerial;

describe('periods of the axis (Tst_GanttBar.TestPeriods)', () => {
  it('R-PLN-46 starts a week on Monday and a month on its first day', () => {
    expect(periodStart(d('2026-11-07'), 'week')).toBe(d('2026-11-02'));
    expect(periodStart(d('2026-11-07'), 'month')).toBe(d('2026-11-01'));
    expect(nextPeriodStart(d('2026-11-02'), 'week')).toBe(d('2026-11-09'));
    expect(nextPeriodStart(d('2026-12-01'), 'month')).toBe(d('2027-01-01'));
  });

  it('R-PLN-46 builds the columns that cover a span, one more start closing the last one', () => {
    const weeks = buildPeriods(d('2026-11-02'), d('2026-11-30'), 'week', 520);
    expect(weeks.count).toBe(5);
    expect(weeks.starts[5]).toBe(d('2026-12-07'));
    expect(weeks.cut).toBe(false);
  });

  it('C-PLN-41 cuts the axis at the ceiling of columns and says so', () => {
    const months = buildPeriods(d('2026-01-01'), d('2026-12-31'), 'month', 3);
    expect(months.count).toBe(3);
    expect(months.cut).toBe(true);
    expect(MAX_TIME_COLUMNS).toBe(520);
  });
});

describe('quarters and years (Tst_GanttBar.TestQuartersAndYears)', () => {
  it('R-PLN-46 starts a quarter and a year on their first day', () => {
    expect(periodStart(d('2026-05-17'), 'quarter')).toBe(d('2026-04-01'));
    expect(periodStart(d('2026-12-31'), 'quarter')).toBe(d('2026-10-01'));
    expect(periodStart(d('2026-03-31'), 'quarter')).toBe(d('2026-01-01'));
    expect(periodStart(d('2026-08-09'), 'year')).toBe(d('2026-01-01'));
    expect(nextPeriodStart(d('2026-10-01'), 'quarter')).toBe(d('2027-01-01'));
  });

  it('R-PLN-46 covers a span with quarters and with years', () => {
    const quarters = buildPeriods(d('2026-02-10'), d('2027-01-05'), 'quarter');
    expect(quarters.count).toBe(5);
    expect(quarters.starts[0]).toBe(d('2026-01-01'));
    expect(quarters.starts[5]).toBe(d('2027-04-01'));
    const years = buildPeriods(d('2025-06-01'), d('2028-02-01'), 'year');
    expect(years.count).toBe(4);
    expect(years.starts[4]).toBe(d('2029-01-01'));
  });

  it('R-PLN-46, C-PLN-41 shows a cut axis around today, never before its first period', () => {
    expect(axisFirstDay(d('2025-01-01'), d('2027-12-31'), d('2027-01-10'), 'quarter', 8)).toBe(d('2026-01-01'));
    expect(axisFirstDay(d('2025-01-01'), d('2027-12-31'), d('2027-01-10'), 'quarter', 12)).toBe(d('2025-01-01'));
    expect(axisFirstDay(d('2020-01-01'), d('2030-12-31'), d('2026-06-01'), 'year', 4)).toBe(d('2024-01-01'));
  });

  it('R-PLN-46 bands the quarters by year and leaves the years without a band', () => {
    const quarters = buildPeriods(d('2026-07-01'), d('2027-04-01'), 'quarter');
    expect(bandStartsAt(quarters.starts, 1, 'quarter')).toBe(true);
    expect(bandStartsAt(quarters.starts, 2, 'quarter')).toBe(false);
    expect(bandStartsAt(quarters.starts, 3, 'quarter')).toBe(true);
    expect(bandLabel(quarters.starts[2]!, 'quarter')).toBe('2027');
    const years = buildPeriods(d('2025-06-01'), d('2028-02-01'), 'year');
    expect(bandStartsAt(years.starts, 1, 'year')).toBe(false);
    expect(bandLabel(years.starts[0]!, 'year')).toBe('');
  });

  it('R-PLN-46 heads a quarter Q1..Q4, a year by its number, a month by its name and a week by its day', () => {
    expect(headerLabel(d('2026-01-01'), 'quarter')).toBe('Q1');
    expect(headerLabel(d('2026-10-01'), 'quarter')).toBe('Q4');
    expect(headerLabel(d('2027-01-01'), 'year')).toBe('2027');
    expect(headerLabel(d('2026-11-01'), 'month')).toBe('Nov');
    expect(headerLabel(d('2026-11-02'), 'week')).toBe('02');
  });
});

describe('columns and bands (Tst_GanttBar.TestTimeColumn, TestBands)', () => {
  const weeks = buildPeriods(d('2026-11-02'), d('2026-11-30'), 'week');

  it('R-PLN-47 finds the column of a day and 0 off the axis', () => {
    expect(timeColumnOf(weeks, d('2026-11-08'))).toBe(1);
    expect(timeColumnOf(weeks, d('2026-11-09'))).toBe(2);
    expect(timeColumnOf(weeks, d('2026-12-06'))).toBe(5);
    expect(timeColumnOf(weeks, d('2026-12-07'))).toBe(0);
    expect(timeColumnOf(weeks, d('2026-11-01'))).toBe(0);
  });

  it('R-PLN-47 fills a column a bar overlaps, bounds included', () => {
    expect(inBar(d('2026-11-08'), d('2026-11-08'), weeks.starts[0]!, weeks.starts[1]!)).toBe(true);
    expect(inBar(d('2026-11-09'), d('2026-11-20'), weeks.starts[0]!, weeks.starts[1]!)).toBe(false);
    expect(inBar(d('2026-10-01'), d('2026-11-02'), weeks.starts[0]!, weeks.starts[1]!)).toBe(true);
  });

  it('R-PLN-46 starts a band at a new month over weeks, at a new year over months', () => {
    const span = buildPeriods(d('2026-11-23'), d('2026-12-14'), 'week');
    expect(bandStartsAt(span.starts, 1, 'week')).toBe(true);
    expect(bandStartsAt(span.starts, 2, 'week')).toBe(false);
    expect(bandStartsAt(span.starts, 3, 'week')).toBe(true);
    expect(bandLabel(d('2026-11-23'), 'week')).toBe('Nov 2026');
    expect(bandLabel(d('2026-11-01'), 'month')).toBe('2026');
  });
});

describe('continuous zoom of the web chart', () => {
  it('F-PLN-33 names the unit of the headers from the pixels of a day, each scale reading back itself', () => {
    for (const scale of SCALES) expect(scaleOfZoom(SCALE_ZOOM[scale])).toBe(scale);
    expect(scaleOfZoom(MAX_ZOOM)).toBe('day');
    expect(scaleOfZoom(MIN_ZOOM)).toBe('year');
  });

  it('F-PLN-33 keeps the zoom within its bounds and fits a span in a width', () => {
    expect(clampZoom(1000)).toBe(MAX_ZOOM);
    expect(clampZoom(0.0001)).toBe(MIN_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(SCALE_ZOOM.week);
    expect(fitZoom(100, 199, 800)).toBeCloseTo(8, 5);
    expect(fitZoom(100, 100, 100000)).toBe(MAX_ZOOM);
  });

  it('F-PLN-33 draws only the ticks of the window (virtualised axis)', () => {
    const ticks = ticksOf('week', d('2026-11-04'), d('2026-11-20'));
    expect(ticks.map((tick) => tick.start)).toEqual([d('2026-11-02'), d('2026-11-09'), d('2026-11-16')]);
    expect(ticks[0]!.band).toBe('Nov 2026');
    expect(ticks[1]!.band).toBeNull();
    // Ten years of days are never all computed: the limit holds.
    expect(ticksOf('day', d('2020-01-01'), d('2030-01-01'), undefined, 500)).toHaveLength(500);
  });
});
