// The block of totals of a pivot view: the oracles of the Tracker
// (Tst_BudgetGroups: TestSingleView, TestSumsMatchTheTotal,
// TestBudgetTypeFilter, TestAllView, TestOutsideColumns, TestUnknownType,
// TestPlaceOfTheBlock), amounts in cents.
import { describe, expect, it } from 'vitest';
import { buildColumns, outsideColumns, rowAmounts, type PeriodColumn } from '../../../src/domain/budget/columns';
import { groupRows, withGroupTotals, type GroupEntry, type GroupRow } from '../../../src/domain/budget/pivot-groups';
import type { MonthKey } from '../../../src/domain/util/dates';

const M = (year: number, month: number): MonthKey => `${year}-${String(month).padStart(2, '0')}` as MonthKey;
/** Nov 2026 .. Dec 2027 seen on 2026-11: Nov, Dec, Jan monthly, then "Remaining 2027" and "Total 2027". */
const standard = (): PeriodColumn[] => buildColumns({ from: M(2026, 11), to: M(2027, 12), detailed: 3, pastByYear: false, current: M(2026, 11) });
const E = (scenario: string, type: string, category: string, month: MonthKey, units: number): GroupEntry => ({ scenario, values: [type, category], month, amount: units * 100 });

/** Two PN Levels, the project level (an amount of the budget type), an adjustment, CAPITAL, and an ACTUAL. */
const sample = (): GroupEntry[] => [
  E('FORECAST', 'MANAGED', 'ENGINEERING', M(2026, 11), 100),
  E('FORECAST', 'MANAGED', 'ENGINEERING', M(2026, 11), 50),
  E('FORECAST', 'MANAGED', 'TOOLING', M(2026, 12), 30),
  E('FORECAST', 'MANAGED', '', M(2026, 11), 10),
  E('FORECAST', 'MANAGED', 'ADJUSTMENT', M(2026, 11), 5),
  E('FORECAST', 'CAPITAL', 'TOOLING', M(2026, 11), 20),
  E('ACTUAL', 'MANAGED', 'ENGINEERING', M(2026, 11), 7),
];
const TYPES = ['MANAGED', 'CAPITAL'];
/** The budget types in the order of their list; the categories by name, the adjustment last. */
const compare = (level: number, a: string, b: string): number => {
  if (level === 0) return TYPES.indexOf(a) - TYPES.indexOf(b);
  if (a === 'ADJUSTMENT' || b === 'ADJUSTMENT') return a === b ? 0 : a === 'ADJUSTMENT' ? 1 : -1;
  return a < b ? -1 : a > b ? 1 : 0;
};
const known = (value: string): boolean => TYPES.includes(value);
const block = (scenarios: string[], entries = sample(), columns = standard(), only?: string): GroupRow[] =>
  groupRows({ entries: only ? entries.filter((entry) => entry.values[0] === only) : entries, scenarios, columns, known, compare });
const rowOf = (rows: GroupRow[], scenario: string, path: string[]): GroupRow => rows.find((row) => row.scenario === scenario && row.path.join('|') === path.join('|'))!;

describe('the block of totals by value (Dom_BudgetGroups.GroupRows)', () => {
  it('R-BUD-70 one view: MANAGED and its four categories, CAPITAL and its one; own amounts first, the adjustment last (TestSingleView)', () => {
    const rows = block(['FORECAST']);
    expect(rows).toHaveLength(7);
    expect(rows.map((row) => row.path.join('/'))).toEqual(['MANAGED', 'MANAGED/', 'MANAGED/ENGINEERING', 'MANAGED/TOOLING', 'MANAGED/ADJUSTMENT', 'CAPITAL', 'CAPITAL/TOOLING']);
    expect(rows[0]!.depth).toBe(1);
    expect(rows[6]!.depth).toBe(2);
    expect(rows[0]!.amounts.cells[0]).toBe(16500);
    expect(rows[0]!.amounts.cells[1]).toBe(3000);
    expect(rows[0]!.amounts.cells[2]).toBeNull();
    expect(rows[0]!.amounts.total).toBe(19500);
    expect(rows[2]!.amounts.cells[0]).toBe(15000);
    expect(rows[1]!.amounts.total).toBe(1000);
    expect(rows[5]!.amounts.total).toBe(2000);
    expect(rows.every((row) => row.scenario === 'FORECAST')).toBe(true);
    expect(new Set(rows.map((row) => row.key)).size).toBe(7);
  });

  it('R-BUD-70 the values add up to the total of the project, the inner values to their outer value (TestSumsMatchTheTotal)', () => {
    const columns = standard();
    const rows = block(['FORECAST']);
    const total = rowAmounts(sample().filter((entry) => entry.scenario === 'FORECAST'), columns);
    columns.forEach((_column, index) => {
      const sum = (depth: number): number => rows.filter((row) => row.depth === depth).reduce((acc, row) => acc + (row.amounts.cells[index] ?? 0), 0);
      expect(sum(1)).toBe(total.cells[index] ?? 0);
      expect(sum(2)).toBe(sum(1));
    });
  });

  it('R-BUD-70 a filter on the first dimension: CAPITAL alone (TestBudgetTypeFilter)', () => {
    const rows = block(['FORECAST'], sample(), standard(), 'CAPITAL');
    expect(rows.map((row) => row.path.join('/'))).toEqual(['CAPITAL', 'CAPITAL/TOOLING']);
  });

  it('R-BUD-70 one block per scenario shown, the rows the union of the scenarios; blank, not zero, where a scenario lacks a value (TestAllView)', () => {
    const rows = block(['BASELINE', 'FORECAST', 'ACTUAL']);
    expect(rows).toHaveLength(21);
    expect(rows[0]!.scenario).toBe('BASELINE');
    expect(rows[7]!.scenario).toBe('FORECAST');
    expect(rows[14]!.scenario).toBe('ACTUAL');
    expect(rowOf(rows, 'ACTUAL', ['MANAGED', 'ENGINEERING']).amounts.cells[0]).toBe(700);
    expect(rowOf(rows, 'ACTUAL', ['CAPITAL', 'TOOLING']).amounts.cells[0]).toBeNull();
    expect(rowOf(rows, 'ACTUAL', ['CAPITAL', 'TOOLING']).amounts.total).toBeNull();
    expect(rowOf(rows, 'BASELINE', ['MANAGED']).amounts.total).toBeNull();
    const two = block(['FORECAST', 'ACTUAL']);
    expect(two).toHaveLength(14);
    expect(two[0]!.scenario).toBe('FORECAST');
  });

  it('R-BUD-70 R-BUD-66 what falls after the period is in the After column of the block and in its total (TestOutsideColumns)', () => {
    const entries = [...sample(), E('FORECAST', 'CAPITAL', 'TOOLING', M(2029, 1), 40)];
    const base = standard();
    const outside = outsideColumns([rowAmounts(entries.filter((entry) => entry.scenario === 'FORECAST'), base)]);
    expect(outside.map((column) => column.kind)).toEqual(['after']);
    // The amounts outside the months shown are held beside the cells of the period (RowAmounts.after).
    const capital = rowOf(block(['FORECAST'], entries, base), 'FORECAST', ['CAPITAL']);
    expect(capital.amounts.after).toBe(4000);
    expect(capital.amounts.total).toBe(6000);
  });

  it('R-BUD-70 a value outside the vocabulary of the first dimension gets no row; no entry: no row (TestUnknownType)', () => {
    expect(block(['FORECAST'], [E('FORECAST', 'OTHER_TYPE', 'TOOLING', M(2026, 11), 1000)])).toEqual([]);
    expect(block(['FORECAST'], [])).toEqual([]);
  });
});

describe('the place of the block in the rows (Dom_BudgetGroups.WithGroupTotals)', () => {
  const rows = [{ role: 'total', key: 't' }, { role: 'rollup', key: 'pn1' }, { role: 'direct', key: 'a' }];
  const groups = [{ role: 'grouped', key: 'g1' }, { role: 'grouped', key: 'g2' }];
  const isTotal = (row: { role: string }): boolean => row.role === 'total';

  it('R-BUD-70 no block: the rows as they are; else right after the total rows (TestPlaceOfTheBlock)', () => {
    expect(withGroupTotals(rows, [], isTotal)).toBe(rows);
    expect(withGroupTotals(rows, groups, isTotal).map((row) => row.key)).toEqual(['t', 'g1', 'g2', 'pn1', 'a']);
  });

  it('R-BUD-70 the total hidden: the block leads; no other row: the block alone (TestPlaceOfTheBlock)', () => {
    expect(withGroupTotals(rows.slice(1), groups, isTotal).map((row) => row.key)).toEqual(['g1', 'g2', 'pn1', 'a']);
    expect(withGroupTotals([], groups, isTotal)).toHaveLength(2);
    expect(withGroupTotals(rows.slice(0, 1), groups, isTotal).map((row) => row.key)).toEqual(['t', 'g1', 'g2']);
  });
});
