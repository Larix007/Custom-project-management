import { describe, expect, it } from 'vitest';
import {
  addCell, clampSelection, extendTo, isRowSelected, isSelected, jumpTo, moveBy, selectAll, selectCell, selectedCells,
  selectedRows, selectRows, tabFrom, unselectRow,
} from '../../../../src/ui/kit/grid/selection';

const bounds = { rows: 10, cols: 4 };

describe('grid selection', () => {
  it('moves the active cell with the arrows and stops at the edges', () => {
    let selection = selectCell({ row: 0, col: 0 });
    selection = moveBy(selection, 1, 0, bounds, false);
    selection = moveBy(selection, 0, 1, bounds, false);
    expect(selection.anchor).toEqual({ row: 1, col: 1 });
    expect(selection.ranges).toEqual([{ top: 1, left: 1, bottom: 1, right: 1 }]);
    selection = moveBy(selectCell({ row: 9, col: 3 }), 1, 1, bounds, false);
    expect(selection.anchor).toEqual({ row: 9, col: 3 });
    expect(moveBy(selectCell({ row: 0, col: 0 }), -1, -1, bounds, false).anchor).toEqual({ row: 0, col: 0 });
  });

  it('extends a range from the anchor with Shift, and shrinks it back', () => {
    let selection = selectCell({ row: 2, col: 1 });
    selection = moveBy(selection, 1, 0, bounds, true);
    selection = moveBy(selection, 1, 0, bounds, true);
    selection = moveBy(selection, 0, 1, bounds, true);
    expect(selection.anchor).toEqual({ row: 2, col: 1 });
    expect(selection.ranges).toEqual([{ top: 2, left: 1, bottom: 4, right: 2 }]);
    selection = moveBy(selection, -1, 0, bounds, true);
    expect(selection.ranges).toEqual([{ top: 2, left: 1, bottom: 3, right: 2 }]);
    // Extending above the anchor turns the range around it.
    selection = extendTo(selection, { row: 0, col: 0 });
    expect(selection.ranges).toEqual([{ top: 0, left: 0, bottom: 2, right: 1 }]);
  });

  it('keeps several ranges with Ctrl+click and reports the rows touched once each', () => {
    let selection = selectCell({ row: 1, col: 0 });
    selection = extendTo(selection, { row: 2, col: 1 });
    selection = addCell(selection, { row: 6, col: 2 });
    selection = extendTo(selection, { row: 7, col: 2 });
    selection = addCell(selection, { row: 2, col: 3 });
    expect(selection.ranges).toHaveLength(3);
    expect(selectedRows(selection)).toEqual([1, 2, 6, 7]);
    expect(isSelected(selection, 6, 2)).toBe(true);
    expect(isSelected(selection, 6, 1)).toBe(false);
    expect(selectedCells(selection, bounds)).toHaveLength(4 + 2 + 1);
  });

  it('selects whole rows: one, a range with Shift, several ranges with Ctrl', () => {
    let selection = selectRows(selectCell({ row: 0, col: 0 }), 2, bounds, 'replace');
    expect(selection.ranges).toEqual([{ top: 2, left: 0, bottom: 2, right: 3 }]);
    selection = selectRows(selection, 4, bounds, 'extend');
    expect(selectedRows(selection)).toEqual([2, 3, 4]);
    selection = selectRows(selection, 8, bounds, 'add');
    expect(selectedRows(selection)).toEqual([2, 3, 4, 8]);
    expect(isRowSelected(selection, 3, bounds)).toBe(true);
    expect(isRowSelected(selectCell({ row: 3, col: 1 }), 3, bounds)).toBe(false);
  });

  it('takes a row out of a range by cutting the range in two', () => {
    const selection = selectRows(selectRows(selectCell({ row: 0, col: 0 }), 2, bounds, 'replace'), 5, bounds, 'extend');
    expect(selectedRows(unselectRow(selection, 3))).toEqual([2, 4, 5]);
    expect(unselectRow(selectRows(selection, 1, bounds, 'replace'), 1).ranges).toEqual([]);
  });

  it('jumps with Home, End, Ctrl+Home, Ctrl+End and the page keys', () => {
    const from = selectCell({ row: 4, col: 2 });
    expect(jumpTo(from, 'rowStart', bounds, false).anchor).toEqual({ row: 4, col: 0 });
    expect(jumpTo(from, 'rowEnd', bounds, false).anchor).toEqual({ row: 4, col: 3 });
    expect(jumpTo(from, 'first', bounds, false).anchor).toEqual({ row: 0, col: 0 });
    expect(jumpTo(from, 'last', bounds, false).anchor).toEqual({ row: 9, col: 3 });
    expect(jumpTo(from, 'pageDown', bounds, false, 3).anchor).toEqual({ row: 7, col: 2 });
    expect(jumpTo(from, 'pageUp', bounds, false, 20).anchor).toEqual({ row: 0, col: 2 });
    expect(jumpTo(from, 'bottom', bounds, true).ranges).toEqual([{ top: 4, left: 2, bottom: 9, right: 2 }]);
  });

  it('Tab goes right then to the next row, Shift+Tab the other way, and stops at the ends', () => {
    expect(tabFrom({ row: 0, col: 2 }, bounds, false)).toEqual({ row: 0, col: 3 });
    expect(tabFrom({ row: 0, col: 3 }, bounds, false)).toEqual({ row: 1, col: 0 });
    expect(tabFrom({ row: 9, col: 3 }, bounds, false)).toBeNull();
    expect(tabFrom({ row: 1, col: 0 }, bounds, true)).toEqual({ row: 0, col: 3 });
    expect(tabFrom({ row: 0, col: 0 }, bounds, true)).toBeNull();
  });

  it('selects everything, and follows a table that shrinks', () => {
    expect(selectAll(bounds).ranges).toEqual([{ top: 0, left: 0, bottom: 9, right: 3 }]);
    const clamped = clampSelection(selectAll(bounds), { rows: 3, cols: 2 });
    expect(clamped.ranges).toEqual([{ top: 0, left: 0, bottom: 2, right: 1 }]);
    expect(clampSelection(selectCell({ row: 8, col: 3 }), { rows: 3, cols: 2 }).anchor).toEqual({ row: 2, col: 1 });
    expect(clampSelection(selectAll(bounds), { rows: 0, cols: 4 }).ranges).toEqual([]);
  });
});
