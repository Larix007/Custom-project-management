// The columns and the rows of the budget grid: the oracles of the Tracker
// (Tst_BudgetGrid: TestHeaders, TestSlidingWindow, TestPartialAndPast,
// TestWindowEdges, TestSingleView, TestLevels, TestSingleRollup, TestAllView,
// TestNotBrokenDown), amounts in cents.
import { describe, expect, it } from 'vitest';
import { buildColumns, columnHeader, outsideColumns, rowAmounts, tooManyColumns, windowOfColumns, type PeriodColumn } from '../../../src/domain/budget/columns';
import { buildRows, scenarioTotals, type TreeEntry, type TreeRow } from '../../../src/domain/budget/tree';
import { monthKeysBetween, type MonthKey } from '../../../src/domain/util/dates';

const M = (year: number, month: number): MonthKey => `${year}-${String(month).padStart(2, '0')}` as MonthKey;
const header = (column: PeriodColumn): string => columnHeader(column, (month) => month);
const columns = (from: MonthKey, to: MonthKey, detailed: number, pastByYear: boolean, current: MonthKey): PeriodColumn[] => buildColumns({ from, to, detailed, pastByYear, current });
/** Nov 2026 .. Dec 2027 seen on 2026-11: Nov, Dec, Jan 2027, Remaining 2027 (Feb-Dec), Total 2027. */
const standard = (): PeriodColumn[] => columns(M(2026, 11), M(2027, 12), 3, false, M(2026, 11));

// The tree of the Tracker: PN Level, budget type, category, activity. Budget types in the order of their list.
const TYPES = ['MANAGED', 'CAPITAL', 'UNKNOWN'];
const compare = (level: number, a: string, b: string): number => (level === 1 ? TYPES.indexOf(a) - TYPES.indexOf(b) : a < b ? -1 : a > b ? 1 : 0);
const E = (scenario: string, type: string, category: string, activity: string, line: string, month: MonthKey, units: number): TreeEntry => ({
  scenario, path: [activity !== '' ? 'PN1' : line, type, category, activity], month, amount: units * 100,
});
const forecastEntries = (): TreeEntry[] => [
  E('FORECAST', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 100),
  E('FORECAST', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 12), 50),
  E('FORECAST', 'MANAGED', 'TOOLING', '', 'PN1', M(2026, 11), 200),
  E('FORECAST', 'CAPITAL', '', '', '', M(2026, 11), 300),
  E('BASELINE', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 80),
];
const single = (entries: TreeEntry[], depth?: number): TreeRow[] => buildRows({ entries: entries.filter((entry) => entry.scenario === 'FORECAST'), scenarios: ['FORECAST'], total: true, depth, compare });
const cell = (row: TreeRow, index: number, cols = standard()): number | null => rowAmounts(row.entries, cols).cells[index]!;
const total = (row: TreeRow): number | null => rowAmounts(row.entries, standard()).total;

describe('the columns of the period (Dom_BudgetGrid.BuildColumns)', () => {
  it('R-BUD-63 the headers: Remaining 2026, 2028 (partial), 2027, Total 2026, Past 2025 (partial) (TestHeaders)', () => {
    expect(header({ kind: 'annual', year: 2026, start: M(2026, 3), end: M(2026, 12), remaining: true })).toBe('Remaining 2026');
    expect(header({ kind: 'annual', year: 2028, start: M(2028, 1), end: M(2028, 6), partial: true })).toBe('2028 (partial)');
    expect(header({ kind: 'annual', year: 2027, start: M(2027, 1), end: M(2027, 12) })).toBe('2027');
    expect(header({ kind: 'yearTotal', year: 2026, start: M(2026, 1), end: M(2026, 12) })).toBe('Total 2026');
    expect(header({ kind: 'past', year: 2025, start: M(2025, 3), end: M(2025, 12), partial: true })).toBe('Past 2025 (partial)');
  });

  it('R-BUD-63 Jan 2026 .. Dec 2028 on 2026-11 with 3 detailed months: 13 months, Remaining 2027, Total 2027, 2028 (TestSlidingWindow)', () => {
    const cols = columns(M(2026, 1), M(2028, 12), 3, false, M(2026, 11));
    expect(cols).toHaveLength(16);
    expect(cols[0]).toMatchObject({ kind: 'month', start: M(2026, 1) });
    expect(cols[12]).toMatchObject({ kind: 'month', start: M(2027, 1) });
    expect(header(cols[13]!)).toBe('Remaining 2027');
    expect(cols[13]).toMatchObject({ start: M(2027, 2), end: M(2027, 12) });
    expect(cols[14]).toMatchObject({ kind: 'yearTotal', start: M(2027, 1), end: M(2027, 12) });
    expect(header(cols[15]!)).toBe('2028');
    expect(monthKeysBetween(cols[13]!.start!, cols[13]!.end!)).toHaveLength(11);
    const span = windowOfColumns(cols)!;
    expect(span.start).toBe(M(2026, 1));
    expect(monthKeysBetween(span.start, span.end)).toHaveLength(36);
  });

  it('R-BUD-63 a year cut by To is partial; the past by year stops before the current month (TestPartialAndPast)', () => {
    let cols = columns(M(2026, 11), M(2028, 6), 3, false, M(2026, 11));
    const last = cols[cols.length - 1]!;
    expect(header(last)).toBe('2028 (partial)');
    expect(monthKeysBetween(last.start!, last.end!)).toHaveLength(6);
    cols = columns(M(2025, 1), M(2027, 12), 3, true, M(2026, 11));
    expect(cols.map(header)).toEqual(['Past 2025', 'Past 2026', '2026-11', '2026-12', '2027-01', 'Remaining 2027', 'Total 2027']);
    expect(cols[1]).toMatchObject({ kind: 'past', end: M(2026, 10) });
    expect(header(columns(M(2025, 3), M(2027, 12), 3, true, M(2026, 11))[0]!)).toBe('Past 2025 (partial)');
  });

  it('R-BUD-63 no total when the detailed months end in December; a future From keeps its detailed months; To before From: no column (TestWindowEdges)', () => {
    let cols = columns(M(2026, 10), M(2027, 12), 3, false, M(2026, 10));
    expect(cols.some((column) => column.kind === 'yearTotal')).toBe(false);
    expect(header(cols[3]!)).toBe('2027');
    cols = columns(M(2028, 3), M(2028, 12), 3, false, M(2026, 11));
    expect(cols[2]).toMatchObject({ kind: 'month', start: M(2028, 5) });
    expect(columns(M(2027, 1), M(2026, 1), 3, false, M(2026, 11))).toHaveLength(0);
  });

  it('R-BUD-64 a period that gives more columns than the grid may show is refused before it is drawn', () => {
    expect(tooManyColumns(columns(M(2020, 1), M(2026, 12), 99, false, M(2020, 1)), 53)).toBe(true);
    expect(tooManyColumns(standard(), 53)).toBe(false);
    expect(tooManyColumns(standard(), undefined)).toBe(false);
  });

  it('R-BUD-65, R-BUD-66 what falls outside the columns counts before, after or not dated; the total of a row holds every entry once', () => {
    const amounts = rowAmounts([
      { month: M(2026, 10), amount: 1000 }, { month: M(2026, 11), amount: 2000 }, { month: M(2027, 1), amount: 300 },
      { month: M(2027, 6), amount: 40 }, { month: M(2028, 1), amount: 5 }, { month: null, amount: 7 },
    ], standard());
    // Nov, Dec, Jan 2027, Remaining 2027, Total 2027 (the year total counts January again, the row total does not).
    expect(amounts.cells).toEqual([2000, null, 300, 40, 340]);
    expect(amounts).toMatchObject({ before: 1000, after: 5, notDated: 7, total: 3352 });
    expect(outsideColumns([amounts]).map((column) => column.kind)).toEqual(['before', 'after', 'notDated']);
    // Empty is not zero: nothing outside, no outside column.
    expect(outsideColumns([rowAmounts([{ month: M(2026, 11), amount: 1 }], standard())])).toEqual([]);
    expect(rowAmounts([], standard())).toMatchObject({ cells: [null, null, null, null, null], total: null });
  });
});

describe('the rows of the budget (Dom_BudgetTree, Dom_BudgetGrid.BuildGrid)', () => {
  it('R-BUD-67 one scenario: the total, then PN Level > budget type > category > activity, parents as subtotals (TestSingleView)', () => {
    expect(standard()).toHaveLength(5);
    const rows = single(forecastEntries());
    // V-236: total, Project level, CAPITAL, P/N PN1, MANAGED, ENGINEERING, activity, TOOLING.
    expect(rows.map((row) => [row.role, row.path.join('/')])).toEqual([
      ['total', ''], ['rollup', ''], ['direct', '/CAPITAL'], ['rollup', 'PN1'], ['rollup', 'PN1/MANAGED'],
      ['rollup', 'PN1/MANAGED/ENGINEERING'], ['direct', 'PN1/MANAGED/ENGINEERING/ACT1'], ['direct', 'PN1/MANAGED/TOOLING'],
    ]);
    expect(cell(rows[0]!, 0)).toBe(60000);
    expect(cell(rows[0]!, 2)).toBeNull();
    expect(total(rows[0]!)).toBe(65000);
    expect(rows[1]!.depth).toBe(1);
    expect(cell(rows[2]!, 0)).toBe(30000);
    expect(cell(rows[3]!, 0)).toBe(30000);
    expect(rows[4]!.depth).toBe(2);
    expect(cell(rows[4]!, 0)).toBe(30000);
    expect(cell(rows[5]!, 0)).toBe(10000);
    expect([cell(rows[6]!, 0), cell(rows[6]!, 1), cell(rows[6]!, 2), total(rows[6]!)]).toEqual([10000, 5000, null, 15000]);
    expect(cell(rows[7]!, 0)).toBe(20000);
    // The budget type filter: total, Project level, CAPITAL.
    const capital = single(forecastEntries().filter((entry) => entry.path[1] === 'CAPITAL'));
    expect(capital).toHaveLength(3);
    expect([cell(capital[0]!, 0), cell(capital[1]!, 0)]).toEqual([30000, 30000]);
  });

  it('R-BUD-67 a level cut adds up what sits below: the cut row turns ROLLUP, a leaf stays DIRECT, nothing disappears (TestLevels)', () => {
    let rows = single(forecastEntries(), 3);
    expect(rows).toHaveLength(7);
    expect([rows[5]!.role, cell(rows[5]!, 0)]).toEqual(['rollup', 10000]);
    expect([rows[6]!.role, cell(rows[6]!, 0)]).toEqual(['direct', 20000]);
    rows = single(forecastEntries(), 2);
    expect(rows).toHaveLength(5);
    expect(cell(rows[4]!, 0)).toBe(30000);
    expect(rows[2]!.role).toBe('direct');
    rows = single(forecastEntries(), 1);
    expect(rows).toHaveLength(3);
    expect(cell(rows[1]!, 0)).toBe(30000);
    expect(total(rows[2]!)).toBe(35000);
  });

  it('R-BUD-68 a parent that holds amounts of its own gets a "Not broken down" child one depth below (TestSingleRollup)', () => {
    const entries = [
      E('FORECAST', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 100),
      E('FORECAST', 'MANAGED', 'ENGINEERING', '', '', M(2027, 1), 40),
      E('FORECAST', 'MANAGED', '', '', '', M(2026, 12), 30),
      E('FORECAST', 'CAPITAL', '', '', '', M(2026, 11), 300),
    ];
    const rows = single(entries);
    // total, Project level, MANAGED, not broken down, ENGINEERING, CAPITAL, PN1, MANAGED, ENGINEERING, activity.
    expect(rows.map((row) => `${row.role}:${row.path.join('/')}${row.notBrokenDown ? '~' : ''}`)).toEqual([
      'total:', 'rollup:', 'rollup:/MANAGED', 'direct:/MANAGED~', 'direct:/MANAGED/ENGINEERING', 'direct:/CAPITAL',
      'rollup:PN1', 'rollup:PN1/MANAGED', 'rollup:PN1/MANAGED/ENGINEERING', 'direct:PN1/MANAGED/ENGINEERING/ACT1',
    ]);
    expect(total(rows[1]!)).toBe(37000);
    expect([cell(rows[2]!, 1), cell(rows[2]!, 2), total(rows[2]!)]).toEqual([3000, 4000, 7000]);
    expect(rows[3]!.depth).toBe(3);
    expect([cell(rows[3]!, 1), cell(rows[3]!, 0)]).toEqual([3000, null]);
    expect(rows[3]!.key).not.toBe(rows[2]!.key);
    expect(cell(rows[4]!, 2)).toBe(4000);
    expect(total(rows[8]!)).toBe(10000);
    // A level cut: the cut parent sums everything, no child.
    const cut = single(entries, 2);
    expect(cut).toHaveLength(6);
    expect(total(cut[2]!)).toBe(7000);
  });

  it('R-BUD-67 several scenarios: a total each, then a label per node with one row per scenario, empty rows included (TestAllView)', () => {
    const entries = [
      E('FORECAST', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 100), E('FORECAST', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 12), 50),
      E('BASELINE', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 80), E('ACTUAL', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 90),
    ];
    const rows = buildRows({ entries, scenarios: ['BASELINE', 'FORECAST', 'ACTUAL'], total: true, compare });
    // 3 totals + 4 nodes x (label + 3 typed rows).
    expect(rows).toHaveLength(19);
    expect([rows[0]!.scenario, cell(rows[0]!, 0), cell(rows[2]!, 0)]).toEqual(['BASELINE', 8000, 9000]);
    expect(rows[3]).toMatchObject({ role: 'structure', depth: 1, scenario: null, entries: [] });
    expect(rows[4]!.role).toBe('rollup');
    expect(cell(rows[5]!, 0)).toBe(10000);
    expect(rows[16]).toMatchObject({ role: 'direct', scenario: 'BASELINE' });
    expect(cell(rows[16]!, 0)).toBe(8000);
    expect(total(rows[17]!)).toBe(15000);
    expect(cell(rows[18]!, 1)).toBeNull();
    expect(scenarioTotals(entries, ['BASELINE', 'FORECAST', 'ACTUAL', 'OTHER'])).toEqual({ BASELINE: 8000, FORECAST: 15000, ACTUAL: 9000, OTHER: null });
  });

  it('R-BUD-68 (V-236) the amount of a PN Level on a category that has activities sits on a "Not broken down" child (TestNotBrokenDown)', () => {
    const entries = [E('FORECAST', 'MANAGED', 'ENGINEERING', 'ACT1', '', M(2026, 11), 100), E('FORECAST', 'MANAGED', 'ENGINEERING', '', 'PN1', M(2027, 1), 40)];
    const rows = buildRows({ entries, scenarios: ['BASELINE', 'FORECAST', 'ACTUAL'], total: true, compare });
    // 3 totals, PN1 (4), MANAGED (4), ENGINEERING (4), not broken down (4), activity (4).
    expect(rows).toHaveLength(23);
    expect(rows[15]).toMatchObject({ role: 'structure', depth: 4, notBrokenDown: true, path: ['PN1', 'MANAGED', 'ENGINEERING'] });
    expect(cell(rows[17]!, 2)).toBe(4000);
    expect(rows[19]).toMatchObject({ role: 'structure', path: ['PN1', 'MANAGED', 'ENGINEERING', 'ACT1'] });
  });
});
