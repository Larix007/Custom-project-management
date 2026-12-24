import { describe, expect, it } from 'vitest';
import { extendSeries, seriesKind } from '../../../../src/ui/kit/grid/fill';
import { fillCells, fillFromDrag, fillShortcut, fillToNeighbour, inRange, type FillPlan } from '../../../../src/ui/kit/grid/fill-plan';
import { extendTo, selectCell, type Range } from '../../../../src/ui/kit/grid/selection';

describe('the series a fill handle continues', () => {
  it('continues numbers by their step; one number alone repeats, as in a spreadsheet', () => {
    expect(extendSeries(['1', '2'], 3)).toEqual(['3', '4', '5']);
    expect(extendSeries(['10', '20'], 4)).toEqual(['30', '40', '50', '60']);
    expect(extendSeries(['5', '3'], 3)).toEqual(['1', '-1', '-3']);
    expect(extendSeries(['7'], 3)).toEqual(['7', '7', '7']);
    expect(seriesKind(['1', '2'])).toBe('number');
  });

  it('keeps the decimals and the decimal mark of what was typed', () => {
    expect(extendSeries(['0.5', '1.0'], 2)).toEqual(['1.5', '2.0']);
    expect(extendSeries(['1,5', '2,5'], 2)).toEqual(['3,5', '4,5']);
    expect(extendSeries(['0.1', '0.2'], 2)).toEqual(['0.3', '0.4']);
  });

  it('repeats numbers that have no constant step', () => {
    expect(extendSeries(['1', '2', '4'], 4)).toEqual(['1', '2', '4', '1']);
    expect(seriesKind(['1', '2', '4'])).toBe('repeat');
  });

  it('continues dates: one date goes day by day, two give the step, whole months stay on their day', () => {
    expect(extendSeries(['2026-01-30'], 3)).toEqual(['2026-01-31', '2026-02-01', '2026-02-02']);
    expect(extendSeries(['2026-01-05', '2026-01-12'], 2)).toEqual(['2026-01-19', '2026-01-26']);
    expect(extendSeries(['2026-01-15', '2026-02-15'], 2)).toEqual(['2026-03-15', '2026-04-15']);
    expect(seriesKind(['2026-01-30'])).toBe('date');
  });

  it('continues months written as keys across the years', () => {
    expect(extendSeries(['2026-11'], 3)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(extendSeries(['2026-01', '2026-04'], 2)).toEqual(['2026-07', '2026-10']);
    expect(seriesKind(['2026-11'])).toBe('month');
  });

  it('continues the names of days and months, in English and in French, keeping their case', () => {
    expect(extendSeries(['Monday'], 3)).toEqual(['Tuesday', 'Wednesday', 'Thursday']);
    expect(extendSeries(['sat'], 2)).toEqual(['sun', 'mon']);
    expect(extendSeries(['LUNDI', 'MERCREDI'], 2)).toEqual(['VENDREDI', 'DIMANCHE']);
    expect(extendSeries(['novembre'], 3)).toEqual(['décembre', 'janvier', 'février']);
    expect(extendSeries(['Jan'], 2)).toEqual(['Feb', 'Mar']);
    expect(seriesKind(['Monday'])).toBe('cycle');
  });

  it('continues a text that ends with a number, keeping its padding', () => {
    expect(extendSeries(['Task 1'], 2)).toEqual(['Task 2', 'Task 3']);
    expect(extendSeries(['WP-008', 'WP-010'], 2)).toEqual(['WP-012', 'WP-014']);
    expect(extendSeries(['Lot 09'], 2)).toEqual(['Lot 10', 'Lot 11']);
    expect(seriesKind(['Task 1'])).toBe('textNumber');
  });

  it('repeats anything else as a pattern, and everything when the column asks for no series', () => {
    expect(extendSeries(['a', 'b'], 5)).toEqual(['a', 'b', 'a', 'b', 'a']);
    expect(extendSeries(['1', ''], 3)).toEqual(['1', '', '1']);
    expect(extendSeries(['1', '2'], 3, { series: false })).toEqual(['1', '2', '1']);
    expect(seriesKind(['a', 'b'])).toBe('repeat');
  });

  it('runs backwards for the cells before the source, the nearest first', () => {
    expect(extendSeries(['3', '4'], 3, { reverse: true })).toEqual(['2', '1', '0']);
    expect(extendSeries(['2026-01-02'], 2, { reverse: true })).toEqual(['2026-01-01', '2025-12-31']);
    expect(extendSeries(['a', 'b', 'c'], 4, { reverse: true })).toEqual(['c', 'b', 'a', 'c']);
    expect(extendSeries(['Tuesday'], 2, { reverse: true })).toEqual(['Monday', 'Sunday']);
  });

  it('gives nothing for nothing', () => {
    expect(extendSeries([], 3)).toEqual([]);
    expect(extendSeries(['1'], 0)).toEqual([]);
  });
});

describe('where a fill goes', () => {
  const bounds = { rows: 10, cols: 6 };
  const source: Range = { top: 2, bottom: 3, left: 1, right: 2 };
  const grid = [
    ['a', '1', 'Mon', 'x'],
    ['b', '2', 'Tue', 'y'],
    ['c', '', '', ''],
    ['d', '', '', ''],
    ['', '', '', ''],
  ];
  const textAt = (row: number, col: number): string => grid[row]?.[col] ?? '';

  it('follows the side by which the pointer left the block, the farther the more', () => {
    expect(fillFromDrag(source, { row: 6, col: 2 }, bounds)).toEqual({ direction: 'down', source, target: { top: 4, bottom: 6, left: 1, right: 2 } });
    expect(fillFromDrag(source, { row: 0, col: 1 }, bounds)).toEqual({ direction: 'up', source, target: { top: 0, bottom: 1, left: 1, right: 2 } });
    expect(fillFromDrag(source, { row: 3, col: 5 }, bounds)).toEqual({ direction: 'right', source, target: { top: 2, bottom: 3, left: 3, right: 5 } });
    expect(fillFromDrag(source, { row: 2, col: 0 }, bounds)).toEqual({ direction: 'left', source, target: { top: 2, bottom: 3, left: 0, right: 0 } });
    expect(fillFromDrag(source, { row: 3, col: 1 }, bounds)).toBeNull();
    // Beyond the table the fill stops at its edge.
    expect(fillFromDrag(source, { row: 99, col: 2 }, bounds)?.target.bottom).toBe(9);
  });

  it('continues each column on its own when filling down', () => {
    const plan: FillPlan = { direction: 'down', source: { top: 0, bottom: 1, left: 1, right: 2 }, target: { top: 2, bottom: 3, left: 1, right: 2 } };
    expect(fillCells(plan, { textAt })).toEqual([
      { row: 2, col: 1, text: '3' }, { row: 2, col: 2, text: 'Wed' }, { row: 3, col: 1, text: '4' }, { row: 3, col: 2, text: 'Thu' },
    ]);
  });

  it('repeats the columns that do not continue a series, and fills upwards in reverse', () => {
    const down: FillPlan = { direction: 'down', source: { top: 0, bottom: 1, left: 1, right: 1 }, target: { top: 2, bottom: 4, left: 1, right: 1 } };
    expect(fillCells(down, { textAt, seriesAt: () => false }).map((cell) => cell.text)).toEqual(['1', '2', '1']);
    const up: FillPlan = { direction: 'up', source: { top: 3, bottom: 4, left: 0, right: 0 }, target: { top: 1, bottom: 2, left: 0, right: 0 } };
    const numbers = (row: number): string => String(row * 10);
    expect(fillCells(up, { textAt: numbers })).toEqual([{ row: 1, col: 0, text: '10' }, { row: 2, col: 0, text: '20' }]);
  });

  it('continues each row on its own when filling sideways', () => {
    const plan: FillPlan = { direction: 'right', source: { top: 0, bottom: 1, left: 1, right: 1 }, target: { top: 0, bottom: 1, left: 2, right: 3 } };
    const one = fillCells(plan, { textAt: (row) => (row === 0 ? 'Q1' : 'north') });
    expect(one).toEqual([
      { row: 0, col: 2, text: 'Q2' }, { row: 0, col: 3, text: 'Q3' }, { row: 1, col: 2, text: 'north' }, { row: 1, col: 3, text: 'north' },
    ]);
  });

  it('fills down to the end of the neighbouring column on a double click', () => {
    const isBlank = (row: number, col: number): boolean => textAt(row, col) === '';
    expect(fillToNeighbour({ top: 0, bottom: 1, left: 1, right: 1 }, bounds, isBlank)?.target).toEqual({ top: 2, bottom: 3, left: 1, right: 1 });
    // No column on the left: the one on the right is followed.
    expect(fillToNeighbour({ top: 0, bottom: 0, left: 0, right: 0 }, bounds, isBlank)?.target).toEqual({ top: 1, bottom: 1, left: 0, right: 0 });
    expect(fillToNeighbour({ top: 3, bottom: 3, left: 1, right: 1 }, bounds, isBlank)).toBeNull();
  });

  it('copies the first row down with Ctrl+D and the first column right with Ctrl+R, without a series', () => {
    const block = extendTo(selectCell({ row: 0, col: 1 }), { row: 2, col: 2 });
    expect(fillShortcut(block, 'down', bounds, textAt).map((cell) => `${cell.row}:${cell.col}=${cell.text}`)).toEqual(['1:1=1', '1:2=Mon', '2:1=1', '2:2=Mon']);
    expect(fillShortcut(block, 'right', bounds, textAt).map((cell) => `${cell.row}:${cell.col}=${cell.text}`)).toEqual(['0:2=1', '1:2=2', '2:2=']);
  });

  it('takes the cell above (on the left) for a single row (column), and does nothing at the edge', () => {
    expect(fillShortcut(selectCell({ row: 1, col: 0 }), 'down', bounds, textAt)).toEqual([{ row: 1, col: 0, text: 'a' }]);
    expect(fillShortcut(selectCell({ row: 1, col: 1 }), 'right', bounds, textAt)).toEqual([{ row: 1, col: 1, text: 'b' }]);
    expect(fillShortcut(selectCell({ row: 0, col: 0 }), 'down', bounds, textAt)).toEqual([]);
    expect(fillShortcut(selectCell({ row: 0, col: 0 }), 'right', bounds, textAt)).toEqual([]);
  });

  it('tells the cells of the preview', () => {
    expect(inRange(source, 2, 1)).toBe(true);
    expect(inRange(source, 4, 1)).toBe(false);
    expect(inRange(null, 0, 0)).toBe(false);
  });
});
