// The selection of a grid, as in a spreadsheet: an anchor cell (where typing
// goes), a focus cell (the moving end of the current range) and one or
// several rectangular ranges. Pure: no DOM (architecture § 8 bis B).

export interface Cell {
  row: number;
  col: number;
}

/** A rectangle of cells, bounds included. */
export interface Range {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export interface Bounds {
  rows: number;
  cols: number;
}

export interface Selection {
  /** The active cell: where typing and editing go. */
  anchor: Cell;
  /** The other end of the current range (the last one). */
  focus: Cell;
  ranges: Range[];
}

export function rangeOf(a: Cell, b: Cell): Range {
  return {
    top: Math.min(a.row, b.row), left: Math.min(a.col, b.col),
    bottom: Math.max(a.row, b.row), right: Math.max(a.col, b.col),
  };
}

export function clampCell(cell: Cell, bounds: Bounds): Cell {
  return {
    row: Math.max(0, Math.min(cell.row, Math.max(0, bounds.rows - 1))),
    col: Math.max(0, Math.min(cell.col, Math.max(0, bounds.cols - 1))),
  };
}

/** One cell selected. */
export function selectCell(cell: Cell): Selection {
  return { anchor: cell, focus: cell, ranges: [rangeOf(cell, cell)] };
}

/** Shift+click, Shift+arrows: the current range goes from the anchor to this cell. */
export function extendTo(selection: Selection, cell: Cell): Selection {
  return { anchor: selection.anchor, focus: cell, ranges: [...selection.ranges.slice(0, -1), rangeOf(selection.anchor, cell)] };
}

/** Ctrl+click: one more range, starting at this cell. */
export function addCell(selection: Selection, cell: Cell): Selection {
  return { anchor: cell, focus: cell, ranges: [...selection.ranges, rangeOf(cell, cell)] };
}

function rowRange(from: number, to: number, bounds: Bounds): Range {
  return { top: Math.min(from, to), bottom: Math.max(from, to), left: 0, right: Math.max(0, bounds.cols - 1) };
}

export function isFullRow(range: Range, bounds: Bounds): boolean {
  return range.left === 0 && range.right >= bounds.cols - 1;
}

/**
 * Whole rows: `replace` selects this row only, `extend` the rows from the
 * anchor to this one, `add` one more range (several ranges of rows).
 */
export function selectRows(selection: Selection, row: number, bounds: Bounds, mode: 'replace' | 'extend' | 'add'): Selection {
  if (mode === 'extend') {
    const range = rowRange(selection.anchor.row, row, bounds);
    return { anchor: selection.anchor, focus: { row, col: range.right }, ranges: [...selection.ranges.slice(0, -1), range] };
  }
  const anchor = { row, col: 0 };
  const range = rowRange(row, row, bounds);
  const kept = mode === 'add' ? selection.ranges : [];
  return { anchor, focus: { row, col: range.right }, ranges: [...kept, range] };
}

/** Takes a row out of the selection: the ranges that cover it are cut in two. */
export function unselectRow(selection: Selection, row: number): Selection {
  const ranges: Range[] = [];
  for (const range of selection.ranges) {
    if (row < range.top || row > range.bottom) {
      ranges.push(range);
      continue;
    }
    if (range.top < row) ranges.push({ ...range, bottom: row - 1 });
    if (range.bottom > row) ranges.push({ ...range, top: row + 1 });
  }
  if (ranges.length === 0) return { anchor: selection.anchor, focus: selection.anchor, ranges: [] };
  const last = ranges[ranges.length - 1]!;
  const anchor = { row: last.top, col: last.left };
  return { anchor, focus: { row: last.bottom, col: last.right }, ranges };
}

export function selectAll(bounds: Bounds): Selection {
  const last = { row: Math.max(0, bounds.rows - 1), col: Math.max(0, bounds.cols - 1) };
  return { anchor: { row: 0, col: 0 }, focus: last, ranges: [rangeOf({ row: 0, col: 0 }, last)] };
}

/** Arrow keys: the active cell moves, or with Shift the range grows from the anchor. */
export function moveBy(selection: Selection, dRow: number, dCol: number, bounds: Bounds, extend: boolean): Selection {
  const from = extend ? selection.focus : selection.anchor;
  const to = clampCell({ row: from.row + dRow, col: from.col + dCol }, bounds);
  return extend ? extendTo(selection, to) : selectCell(to);
}

export type Jump = 'rowStart' | 'rowEnd' | 'first' | 'last' | 'pageUp' | 'pageDown' | 'top' | 'bottom';

/** Home, End, Ctrl+Home, Ctrl+End, Page Up and Down, Ctrl+arrows. */
export function jumpTo(selection: Selection, jump: Jump, bounds: Bounds, extend: boolean, pageRows = 10): Selection {
  const from = extend ? selection.focus : selection.anchor;
  const lastRow = Math.max(0, bounds.rows - 1);
  const lastCol = Math.max(0, bounds.cols - 1);
  const target: Cell = jump === 'rowStart' ? { row: from.row, col: 0 }
    : jump === 'rowEnd' ? { row: from.row, col: lastCol }
      : jump === 'first' ? { row: 0, col: 0 }
        : jump === 'last' ? { row: lastRow, col: lastCol }
          : jump === 'top' ? { row: 0, col: from.col }
            : jump === 'bottom' ? { row: lastRow, col: from.col }
              : { row: from.row + (jump === 'pageUp' ? -pageRows : pageRows), col: from.col };
  const to = clampCell(target, bounds);
  return extend ? extendTo(selection, to) : selectCell(to);
}

/** Tab: the next cell to the right, then the first of the next row; Shift+Tab the other way. Null at the ends. */
export function tabFrom(cell: Cell, bounds: Bounds, backwards: boolean): Cell | null {
  if (bounds.rows === 0 || bounds.cols === 0) return null;
  if (!backwards) {
    if (cell.col < bounds.cols - 1) return { row: cell.row, col: cell.col + 1 };
    return cell.row < bounds.rows - 1 ? { row: cell.row + 1, col: 0 } : null;
  }
  if (cell.col > 0) return { row: cell.row, col: cell.col - 1 };
  return cell.row > 0 ? { row: cell.row - 1, col: bounds.cols - 1 } : null;
}

export function isSelected(selection: Selection, row: number, col: number): boolean {
  return selection.ranges.some((range) => row >= range.top && row <= range.bottom && col >= range.left && col <= range.right);
}

/** The rows touched by the selection, in order, once each. */
export function selectedRows(selection: Selection): number[] {
  const rows = new Set<number>();
  for (const range of selection.ranges) for (let row = range.top; row <= range.bottom; row++) rows.add(row);
  return Array.from(rows).sort((a, b) => a - b);
}

/** True when the row is covered over its whole width (the row itself is selected, not only some cells). */
export function isRowSelected(selection: Selection, row: number, bounds: Bounds): boolean {
  return selection.ranges.some((range) => isFullRow(range, bounds) && row >= range.top && row <= range.bottom);
}

/** Every selected cell, row by row, once each. */
export function selectedCells(selection: Selection, bounds: Bounds): Cell[] {
  const seen = new Set<number>();
  const cells: Cell[] = [];
  for (const range of selection.ranges) {
    for (let row = range.top; row <= Math.min(range.bottom, bounds.rows - 1); row++) {
      for (let col = range.left; col <= Math.min(range.right, bounds.cols - 1); col++) {
        const key = row * bounds.cols + col;
        if (seen.has(key)) continue;
        seen.add(key);
        cells.push({ row, col });
      }
    }
  }
  return cells.sort((a, b) => a.row - b.row || a.col - b.col);
}

/** The selection after the table changed size: ranges cut to the bounds, empty ones dropped. */
export function clampSelection(selection: Selection, bounds: Bounds): Selection {
  if (bounds.rows === 0 || bounds.cols === 0) return { anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 }, ranges: [] };
  const ranges = selection.ranges
    .filter((range) => range.top < bounds.rows && range.left < bounds.cols)
    .map((range) => ({ ...range, bottom: Math.min(range.bottom, bounds.rows - 1), right: Math.min(range.right, bounds.cols - 1) }));
  const anchor = clampCell(selection.anchor, bounds);
  if (ranges.length === 0) return selectCell(anchor);
  return { anchor, focus: clampCell(selection.focus, bounds), ranges };
}
