import { describe, expect, it } from 'vitest';
import { findInRows, findMatcher, matchIndex, nextMatch } from '../../../../src/ui/kit/grid/find';
import {
  columnAt, columnOffsets, columnWidth, titleWidth, columnWindow, frozenOffsets, headerBands, MIN_COLUMN_WIDTH, rightOffsets, rowWindow, scrollToColumn, scrollToRow,
} from '../../../../src/ui/kit/grid/layout';

describe('the window of rows drawn', () => {
  it('draws the rows in view and a few around them, whatever the number of rows', () => {
    const win = rowWindow(34_000, 600, 34, 50_000, 8);
    expect(win.start).toBe(992);
    expect(win.end).toBe(1027);
    expect(win.before).toBe(992 * 34);
    expect(win.after).toBe((50_000 - 1027) * 34);
    expect(win.before + (win.end - win.start) * 34 + win.after).toBe(50_000 * 34);
  });

  it('stays inside the table at both ends', () => {
    expect(rowWindow(0, 600, 34, 5, 8)).toEqual({ start: 0, end: 5, before: 0, after: 0 });
    expect(rowWindow(1e9, 600, 34, 100, 8)).toEqual({ start: 100, end: 100, before: 3400, after: 0 });
    expect(rowWindow(0, 600, 34, 0)).toEqual({ start: 0, end: 0, before: 0, after: 0 });
  });

  it('moves by steps so that a small scroll draws nothing new', () => {
    const a = rowWindow(34 * 100, 600, 34, 50_000, 8, 4);
    const b = rowWindow(34 * 101 + 5, 600, 34, 50_000, 8, 4);
    expect(a).toEqual(b);
    expect(a.start % 4).toBe(0);
    expect(a.end % 4).toBe(0);
    // The rows in view are always inside the window.
    expect(a.start).toBeLessThanOrEqual(100);
    expect(a.end).toBeGreaterThanOrEqual(101 + Math.ceil(600 / 34));
  });
});

describe('the window of columns drawn', () => {
  const offsets = columnOffsets(new Array<number>(200).fill(100));

  it('knows the left edge of each column and which column holds a position', () => {
    expect(columnOffsets([50, 70, 30])).toEqual([0, 50, 120, 150]);
    expect(columnAt([0, 50, 120, 150], 0)).toBe(0);
    expect(columnAt([0, 50, 120, 150], 49)).toBe(0);
    expect(columnAt([0, 50, 120, 150], 50)).toBe(1);
    expect(columnAt([0, 50, 120, 150], 149)).toBe(2);
    expect(columnAt([0, 50, 120, 150], 9999)).toBe(2);
  });

  it('draws the columns in view and a few around them out of two hundred', () => {
    const win = columnWindow(offsets, 5_030, 1_000, 2);
    expect(win).toEqual({ start: 48, end: 63, before: 4_800, after: 20_000 - 6_300 });
  });

  it('moves by steps so that a small scroll sideways draws nothing new', () => {
    const a = columnWindow(offsets, 5_030, 1_000, 2, 3);
    expect(columnWindow(offsets, 5_090, 1_000, 2, 3)).toEqual(a);
    expect(a.start % 3).toBe(0);
    expect(a.end % 3).toBe(0);
    // The columns in view are always inside the window.
    expect(a.start).toBeLessThanOrEqual(50);
    expect(a.end).toBeGreaterThanOrEqual(61);
    expect(a.before).toBe(a.start * 100);
    expect(a.after).toBe(20_000 - a.end * 100);
  });

  it('stays inside the table at both ends and draws nothing for no column', () => {
    expect(columnWindow(offsets, 0, 1_000, 2)).toMatchObject({ start: 0, before: 0 });
    expect(columnWindow(offsets, 1e9, 1_000, 2)).toMatchObject({ end: 200, after: 0 });
    expect(columnWindow([0], 0, 500)).toEqual({ start: 0, end: 0, before: 0, after: 0 });
  });

  it('scrolls a column or a row into view only when it is not', () => {
    expect(scrollToColumn(300, 100, 0, 1_000)).toBeNull();
    expect(scrollToColumn(300, 100, 350, 1_000)).toBe(300);
    expect(scrollToColumn(1_500, 100, 0, 1_000)).toBe(600);
    expect(scrollToRow(3, 0, 400, 34, 32)).toBeNull();
    expect(scrollToRow(2, 340, 400, 34, 32)).toBe(68);
    expect(scrollToRow(20, 0, 400, 34, 32)).toBe(21 * 34 - 368);
  });

  it('places the columns frozen on each side and keeps a minimum width', () => {
    expect(frozenOffsets([40, 60, 80], 2, 36)).toEqual([36, 76]);
    expect(rightOffsets([40, 60, 80], 112)).toEqual([252, 192, 112]);
    expect(columnWidth({ kind: 'text', width: 10 })).toBe(MIN_COLUMN_WIDTH);
    expect(columnWidth({ kind: 'text', width: 200 }, 320)).toBe(320);
  });

  it('gives a column without a width the default of its kind, widened to show its title whole', () => {
    // Given a check-box column (80 px by default) titled "Is Active"
    expect(columnWidth({ kind: 'bool' })).toBe(80);
    expect(columnWidth({ kind: 'bool', title: 'Ok' })).toBe(80);
    expect(columnWidth({ kind: 'bool', title: 'Is Active' })).toBe(titleWidth('Is Active'));
    expect(titleWidth('Is Active')).toBeGreaterThan(80);
    // A very long title stops widening the column; a width that was declared or dragged is kept as it is
    expect(titleWidth('x'.repeat(200))).toBe(240);
    expect(columnWidth({ kind: 'bool', title: 'Parallel With Previous', width: 60 })).toBe(60);
    expect(columnWidth({ kind: 'bool', title: 'Parallel With Previous' }, 70)).toBe(70);
  });

  it('merges the neighbouring columns of one band', () => {
    const bands = headerBands([{}, { band: 'A' }, { band: 'A' }, { band: 'B' }, {}, { band: 'A' }]);
    expect(bands.map((band) => [band.label, band.span, band.start])).toEqual([['', 1, 0], ['A', 2, 1], ['B', 1, 3], ['', 1, 4], ['A', 1, 5]]);
    expect(headerBands([{}, {}])).toEqual([]);
  });
});

describe('find', () => {
  const grid = [['Étude', 'Lot 1'], ['Chantier', 'étude de sol'], ['lot 12', '']];
  const textAt = (row: number, col: number): string => grid[row]![col]!;

  it('looks for a text case and accents aside, unless asked otherwise', () => {
    const loose = findMatcher({ query: 'etude' })!;
    expect(findInRows(textAt, 2, 0, 3, loose)).toEqual([{ row: 0, col: 0 }, { row: 1, col: 1 }]);
    const strict = findMatcher({ query: 'étude', matchCase: true })!;
    expect(findInRows(textAt, 2, 0, 3, strict)).toEqual([{ row: 1, col: 1 }]);
    const whole = findMatcher({ query: 'lot 1', wholeCell: true })!;
    expect(findInRows(textAt, 2, 0, 3, whole)).toEqual([{ row: 0, col: 1 }]);
    expect(findMatcher({ query: '' })).toBeNull();
  });

  it('searches a slice of rows at a time', () => {
    const loose = findMatcher({ query: 'lot' })!;
    expect(findInRows(textAt, 2, 0, 1, loose)).toEqual([{ row: 0, col: 1 }]);
    expect(findInRows(textAt, 2, 1, 3, loose)).toEqual([{ row: 2, col: 0 }]);
  });

  it('goes to the next match after a cell, or the one before, around the ends', () => {
    const matches = [{ row: 0, col: 1 }, { row: 2, col: 0 }, { row: 2, col: 3 }];
    expect(nextMatch(matches, null)).toBe(0);
    expect(nextMatch(matches, { row: 0, col: 1 })).toBe(1);
    expect(nextMatch(matches, { row: 2, col: 1 })).toBe(2);
    expect(nextMatch(matches, { row: 2, col: 3 })).toBe(0);
    expect(nextMatch(matches, { row: 2, col: 0 }, true)).toBe(0);
    expect(nextMatch(matches, { row: 0, col: 0 }, true)).toBe(2);
    expect(nextMatch([], { row: 0, col: 0 })).toBe(-1);
    expect(matchIndex(matches, { row: 2, col: 0 })).toBe(1);
    expect(matchIndex(matches, { row: 1, col: 0 })).toBe(-1);
    expect(matchIndex(matches, null)).toBe(-1);
  });
});
