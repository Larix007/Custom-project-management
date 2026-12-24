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

export type Jump = 'rowStart' | 'rowEnd' | 'first' | 'last' | 'pageUp' | 'pageDown' | 'top' | 'bottom' | 'pageLeft' | 'pageRight';

/** Home, End, Ctrl+Home, Ctrl+End, Page Up and Down, Alt+Page Up and Down (a page sideways). */
export function jumpTo(selection: Selection, jump: Jump, bounds: Bounds, extend: boolean, pageRows = 10, pageCols = 5): Selection {
  const from = extend ? selection.focus : selection.anchor;
  const lastRow = Math.max(0, bounds.rows - 1);
  const lastCol = Math.max(0, bounds.cols - 1);
  const target: Cell = jump === 'rowStart' ? { row: from.row, col: 0 }
    : jump === 'rowEnd' ? { row: from.row, col: lastCol }
      : jump === 'first' ? { row: 0, col: 0 }
        : jump === 'last' ? { row: lastRow, col: lastCol }
          : jump === 'top' ? { row: 0, col: from.col }
            : jump === 'bottom' ? { row: lastRow, col: from.col }
              : jump === 'pageLeft' || jump === 'pageRight' ? { row: from.row, col: from.col + (jump === 'pageLeft' ? -pageCols : pageCols) }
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

function colRange(from: number, to: number, bounds: Bounds): Range {
  return { left: Math.min(from, to), right: Math.max(from, to), top: 0, bottom: Math.max(0, bounds.rows - 1) };
}

export function isFullColumn(range: Range, bounds: Bounds): boolean {
  return range.top === 0 && range.bottom >= bounds.rows - 1;
}

/** Whole columns (Ctrl+Space, the header menu): same modes as `selectRows`. */
export function selectColumns(selection: Selection, col: number, bounds: Bounds, mode: 'replace' | 'extend' | 'add', activeRow = 0): Selection {
  if (mode === 'extend') {
    const range = colRange(selection.anchor.col, col, bounds);
    return { anchor: selection.anchor, focus: { row: range.bottom, col }, ranges: [...selection.ranges.slice(0, -1), range] };
  }
  const range = colRange(col, col, bounds);
  const anchor = clampCell({ row: activeRow, col }, bounds);
  return { anchor, focus: { row: range.bottom, col }, ranges: [...(mode === 'add' ? selection.ranges : []), range] };
}

/** True when the column is covered over its whole height. */
export function isColumnSelected(selection: Selection, col: number, bounds: Bounds): boolean {
  return selection.ranges.some((range) => isFullColumn(range, bounds) && col >= range.left && col <= range.right);
}

export function rangeSize(range: Range): number {
  return Math.max(0, range.bottom - range.top + 1) * Math.max(0, range.right - range.left + 1);
}

function overlaps(a: Range, b: Range): boolean {
  return a.top <= b.bottom && b.top <= a.bottom && a.left <= b.right && b.left <= a.right;
}

/** True when no cell belongs to two ranges: the cells can be walked without remembering them. */
export function rangesAreDisjoint(ranges: readonly Range[]): boolean {
  for (let i = 0; i < ranges.length; i++) {
    for (let j = i + 1; j < ranges.length; j++) if (overlaps(ranges[i]!, ranges[j]!)) return false;
  }
  return true;
}

/** The ranges cut to the table; empty ones dropped. */
export function clampedRanges(selection: Selection, bounds: Bounds): Range[] {
  return selection.ranges
    .filter((range) => range.top < bounds.rows && range.left < bounds.cols)
    .map((range) => ({ ...range, bottom: Math.min(range.bottom, bounds.rows - 1), right: Math.min(range.right, bounds.cols - 1) }));
}

/** Number of distinct selected cells, without listing them when the ranges do not overlap. */
export function selectedCellCount(selection: Selection, bounds: Bounds): number {
  const ranges = clampedRanges(selection, bounds);
  if (rangesAreDisjoint(ranges)) return ranges.reduce((sum, range) => sum + rangeSize(range), 0);
  return selectedCells(selection, bounds).length;
}

/** The columns touched by the selection, in order, once each. */
export function selectedColumns(selection: Selection): number[] {
  const cols = new Set<number>();
  for (const range of selection.ranges) for (let col = range.left; col <= range.right; col++) cols.add(col);
  return Array.from(cols).sort((a, b) => a - b);
}

/** Which sides of a selected cell are an outer edge of one of the ranges (the border drawn around a range). */
export function rangeEdges(selection: Selection, row: number, col: number): { top: boolean; bottom: boolean; left: boolean; right: boolean } {
  const edges = { top: false, bottom: false, left: false, right: false };
  for (const range of selection.ranges) {
    if (row < range.top || row > range.bottom || col < range.left || col > range.right) continue;
    if (row === range.top) edges.top = true;
    if (row === range.bottom) edges.bottom = true;
    if (col === range.left) edges.left = true;
    if (col === range.right) edges.right = true;
  }
  return edges;
}

export type Step = 'down' | 'up' | 'right' | 'left';

/**
 * Enter and Tab as in a spreadsheet. With one cell selected the active cell
 * moves (it stays at an end). With a block selected the active cell walks the
 * block and wraps around, the block staying selected: Enter by columns
 * (down, then the top of the next column), Tab by rows.
 */
export function stepWithin(selection: Selection, step: Step, bounds: Bounds): Selection {
  const ranges = clampedRanges(selection, bounds);
  const single = ranges.length === 0 || (ranges.length === 1 && rangeSize(ranges[0]!) === 1);
  if (single) {
    const delta: Record<Step, [number, number]> = { down: [1, 0], up: [-1, 0], right: [0, 1], left: [0, -1] };
    return selectCell(clampCell({ row: selection.anchor.row + delta[step][0], col: selection.anchor.col + delta[step][1] }, bounds));
  }
  // The walk order of every cell of every range, in the direction asked.
  const byRows = step === 'right' || step === 'left';
  const cells: Cell[] = [];
  for (const range of ranges) {
    if (byRows) for (let row = range.top; row <= range.bottom; row++) for (let col = range.left; col <= range.right; col++) cells.push({ row, col });
    else for (let col = range.left; col <= range.right; col++) for (let row = range.top; row <= range.bottom; row++) cells.push({ row, col });
  }
  const at = cells.findIndex((cell) => cell.row === selection.anchor.row && cell.col === selection.anchor.col);
  const forward = step === 'down' || step === 'right';
  const next = cells[(Math.max(0, at) + (forward ? 1 : cells.length - 1)) % cells.length]!;
  return { anchor: next, focus: selection.focus, ranges: selection.ranges };
}

/**
 * Ctrl+arrow as in a spreadsheet: from a filled cell, the last filled cell
 * before a blank; from a blank cell or the end of a block, the next filled
 * cell; the edge of the table when nothing is found.
 */
export function dataEdge(from: Cell, dRow: number, dCol: number, bounds: Bounds, isBlank: (row: number, col: number) => boolean): Cell {
  const inside = (cell: Cell): boolean => cell.row >= 0 && cell.col >= 0 && cell.row < bounds.rows && cell.col < bounds.cols;
  const next = (cell: Cell): Cell => ({ row: cell.row + dRow, col: cell.col + dCol });
  let current = clampCell(from, bounds);
  if (bounds.rows === 0 || bounds.cols === 0 || (dRow === 0 && dCol === 0)) return current;
  let ahead = next(current);
  if (!inside(ahead)) return current;
  if (!isBlank(current.row, current.col) && !isBlank(ahead.row, ahead.col)) {
    // Inside a block: run to its last filled cell.
    while (inside(ahead) && !isBlank(ahead.row, ahead.col)) {
      current = ahead;
      ahead = next(current);
    }
    return current;
  }
  // From a blank or from the end of a block: the next filled cell, else the edge.
  while (inside(ahead)) {
    current = ahead;
    if (!isBlank(current.row, current.col)) return current;
    ahead = next(current);
  }
  return current;
}

/** "B3" or "B3:D9": how a range is named to a screen reader, rows and columns counted from 1. */
export function rangeName(range: Range, columnTitle: (col: number) => string): string {
  const first = `${columnTitle(range.left)} ${range.top + 1}`;
  if (range.top === range.bottom && range.left === range.right) return first;
  return `${first} : ${columnTitle(range.right)} ${range.bottom + 1}`;
}
