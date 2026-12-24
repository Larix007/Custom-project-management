import { describe, expect, it } from 'vitest';
import {
  addCell, clampedRanges, dataEdge, extendTo, isColumnSelected, jumpTo, rangeEdges, rangeName, rangeSize, rangesAreDisjoint, selectCell,
  selectColumns, selectedCellCount, selectedColumns, stepWithin, type Selection,
} from '../../../../src/ui/kit/grid/selection';

const bounds = { rows: 6, cols: 5 };

describe('several ranges', () => {
  const two: Selection = extendTo(addCell(extendTo(selectCell({ row: 0, col: 0 }), { row: 1, col: 1 }), { row: 3, col: 2 }), { row: 4, col: 4 });

  it('keeps each range and counts the cells without listing them when they do not overlap', () => {
    expect(two.ranges).toEqual([{ top: 0, bottom: 1, left: 0, right: 1 }, { top: 3, bottom: 4, left: 2, right: 4 }]);
    expect(rangesAreDisjoint(two.ranges)).toBe(true);
    expect(selectedCellCount(two, bounds)).toBe(10);
    expect(selectedColumns(two)).toEqual([0, 1, 2, 3, 4]);
    expect(rangeSize({ top: 2, bottom: 4, left: 1, right: 2 })).toBe(6);
  });

  it('counts a cell once when two ranges cover it', () => {
    const overlap = extendTo(addCell(extendTo(selectCell({ row: 0, col: 0 }), { row: 1, col: 1 }), { row: 1, col: 1 }), { row: 2, col: 2 });
    expect(rangesAreDisjoint(overlap.ranges)).toBe(false);
    expect(selectedCellCount(overlap, bounds)).toBe(7);
  });

  it('cuts the ranges to the table', () => {
    const wide: Selection = { anchor: { row: 0, col: 0 }, focus: { row: 9, col: 9 }, ranges: [{ top: 4, bottom: 9, left: 3, right: 9 }, { top: 8, bottom: 9, left: 0, right: 0 }] };
    expect(clampedRanges(wide, bounds)).toEqual([{ top: 4, bottom: 5, left: 3, right: 4 }]);
  });

  it('tells which sides of a cell are an edge of its range, for the border drawn around it', () => {
    expect(rangeEdges(two, 0, 0)).toEqual({ top: true, bottom: false, left: true, right: false });
    expect(rangeEdges(two, 4, 4)).toEqual({ top: false, bottom: true, left: false, right: true });
    expect(rangeEdges(two, 3, 3)).toEqual({ top: true, bottom: false, left: false, right: false });
    expect(rangeEdges(two, 2, 2)).toEqual({ top: false, bottom: false, left: false, right: false });
  });

  it('names a range for a screen reader', () => {
    const title = (col: number): string => ['Name', 'Due', 'Hours'][col] ?? '?';
    expect(rangeName({ top: 2, bottom: 2, left: 1, right: 1 }, title)).toBe('Due 3');
    expect(rangeName({ top: 0, bottom: 4, left: 0, right: 2 }, title)).toBe('Name 1 : Hours 5');
  });
});

describe('whole columns', () => {
  it('selects a column over its whole height, extends to another, adds a third', () => {
    const one = selectColumns(selectCell({ row: 2, col: 1 }), 1, bounds, 'replace', 2);
    expect(one.ranges).toEqual([{ top: 0, bottom: 5, left: 1, right: 1 }]);
    expect(one.anchor).toEqual({ row: 2, col: 1 });
    expect(isColumnSelected(one, 1, bounds)).toBe(true);
    expect(isColumnSelected(one, 2, bounds)).toBe(false);
    const wide = selectColumns(one, 3, bounds, 'extend');
    expect(wide.ranges).toEqual([{ top: 0, bottom: 5, left: 1, right: 3 }]);
    const more = selectColumns(wide, 0, bounds, 'add');
    expect(more.ranges).toHaveLength(2);
    expect(isColumnSelected(more, 0, bounds)).toBe(true);
    expect(isColumnSelected(extendTo(selectCell({ row: 0, col: 0 }), { row: 3, col: 0 }), 0, bounds)).toBe(false);
  });

  it('pages sideways with Alt+PageDown and Alt+PageUp', () => {
    expect(jumpTo(selectCell({ row: 1, col: 0 }), 'pageRight', bounds, false, 10, 3).anchor).toEqual({ row: 1, col: 3 });
    expect(jumpTo(selectCell({ row: 1, col: 3 }), 'pageRight', bounds, false, 10, 3).anchor).toEqual({ row: 1, col: 4 });
    expect(jumpTo(selectCell({ row: 1, col: 1 }), 'pageLeft', bounds, false, 10, 3).anchor).toEqual({ row: 1, col: 0 });
  });
});

describe('Enter and Tab as in a spreadsheet', () => {
  it('moves the single cell and stops at the ends', () => {
    expect(stepWithin(selectCell({ row: 1, col: 1 }), 'down', bounds).anchor).toEqual({ row: 2, col: 1 });
    expect(stepWithin(selectCell({ row: 5, col: 1 }), 'down', bounds).anchor).toEqual({ row: 5, col: 1 });
    expect(stepWithin(selectCell({ row: 0, col: 0 }), 'left', bounds).anchor).toEqual({ row: 0, col: 0 });
    expect(stepWithin(selectCell({ row: 0, col: 0 }), 'right', bounds).ranges).toEqual([{ top: 0, bottom: 0, left: 1, right: 1 }]);
  });

  it('walks a selected block and wraps around, the block staying selected', () => {
    const block = extendTo(selectCell({ row: 1, col: 1 }), { row: 2, col: 2 });
    const walk = (step: 'down' | 'up' | 'right' | 'left', times: number): string[] => {
      const seen: string[] = [];
      let current = block;
      for (let index = 0; index < times; index++) {
        current = stepWithin(current, step, bounds);
        seen.push(`${current.anchor.row}:${current.anchor.col}`);
      }
      expect(current.ranges).toEqual(block.ranges);
      return seen;
    };
    // Enter goes down the column then to the top of the next one; Tab goes along the row.
    expect(walk('down', 4)).toEqual(['2:1', '1:2', '2:2', '1:1']);
    expect(walk('right', 4)).toEqual(['1:2', '2:1', '2:2', '1:1']);
    expect(walk('up', 1)).toEqual(['2:2']);
    expect(walk('left', 1)).toEqual(['2:2']);
  });
});

describe('Ctrl+arrow', () => {
  // Filled cells: x. Row 0: x x . x x ; column 0: x x x . . x
  const filled = new Set(['0:0', '0:1', '0:3', '0:4', '1:0', '2:0', '5:0']);
  const isBlank = (row: number, col: number): boolean => !filled.has(`${row}:${col}`);

  it('runs to the last filled cell of the block', () => {
    expect(dataEdge({ row: 0, col: 0 }, 0, 1, bounds, isBlank)).toEqual({ row: 0, col: 1 });
    expect(dataEdge({ row: 0, col: 0 }, 1, 0, bounds, isBlank)).toEqual({ row: 2, col: 0 });
  });

  it('jumps over the blanks to the next filled cell', () => {
    expect(dataEdge({ row: 0, col: 1 }, 0, 1, bounds, isBlank)).toEqual({ row: 0, col: 3 });
    expect(dataEdge({ row: 2, col: 0 }, 1, 0, bounds, isBlank)).toEqual({ row: 5, col: 0 });
    expect(dataEdge({ row: 0, col: 2 }, 0, -1, bounds, isBlank)).toEqual({ row: 0, col: 1 });
  });

  it('goes to the edge of the table when nothing else is filled, and stays there', () => {
    expect(dataEdge({ row: 3, col: 2 }, 1, 0, bounds, isBlank)).toEqual({ row: 5, col: 2 });
    expect(dataEdge({ row: 0, col: 4 }, 0, 1, bounds, isBlank)).toEqual({ row: 0, col: 4 });
    expect(dataEdge({ row: 0, col: 0 }, -1, 0, bounds, isBlank)).toEqual({ row: 0, col: 0 });
    expect(dataEdge({ row: 0, col: 0 }, 1, 0, { rows: 0, cols: 0 }, isBlank)).toEqual({ row: 0, col: 0 });
  });
});
