// Where a fill goes and what it writes (architecture § 8 bis B): the fill
// handle dragged from a block, its double click (down to the end of the
// neighbouring column), Ctrl+D and Ctrl+R. Each column of a block filled down
// (each row of a block filled sideways) continues its own series.
import type { PasteTarget } from './clipboard';
import { extendSeries } from './fill';
import type { Bounds, Cell, Range, Selection } from './selection';

export type FillDirection = 'down' | 'up' | 'right' | 'left';

export interface FillPlan {
  direction: FillDirection;
  /** The block the handle was dragged from. */
  source: Range;
  /** The cells to write: next to the source, never over it. */
  target: Range;
}

/**
 * The fill a drag of the handle means: the pointer leaves the source by one
 * side, the farther it is the more is filled; inside the source, nothing.
 */
export function fillFromDrag(source: Range, pointer: Cell, bounds: Bounds): FillPlan | null {
  const row = Math.max(0, Math.min(pointer.row, bounds.rows - 1));
  const col = Math.max(0, Math.min(pointer.col, bounds.cols - 1));
  const down = row - source.bottom;
  const up = source.top - row;
  const right = col - source.right;
  const left = source.left - col;
  const vertical = Math.max(down, up);
  const horizontal = Math.max(right, left);
  if (vertical <= 0 && horizontal <= 0) return null;
  if (vertical >= horizontal) {
    return down > 0
      ? { direction: 'down', source, target: { ...source, top: source.bottom + 1, bottom: row } }
      : { direction: 'up', source, target: { ...source, top: row, bottom: source.top - 1 } };
  }
  return right > 0
    ? { direction: 'right', source, target: { ...source, left: source.right + 1, right: col } }
    : { direction: 'left', source, target: { ...source, left: col, right: source.left - 1 } };
}

/**
 * The double click on the handle: the block is filled down as far as the
 * column beside it (the left one, else the right one) is filled. Null when
 * there is nothing beside it to follow.
 */
export function fillToNeighbour(source: Range, bounds: Bounds, isBlank: (row: number, col: number) => boolean): FillPlan | null {
  const extent = (col: number): number => {
    if (col < 0 || col >= bounds.cols) return source.bottom;
    let row = source.bottom;
    while (row + 1 < bounds.rows && !isBlank(row + 1, col)) row += 1;
    return row;
  };
  const left = extent(source.left - 1);
  const bottom = left > source.bottom ? left : extent(source.right + 1);
  if (bottom <= source.bottom) return null;
  return { direction: 'down', source, target: { ...source, top: source.bottom + 1, bottom } };
}

export interface FillAccess {
  /** The text of a source cell, as an editor would show it. */
  textAt(row: number, col: number): string;
  /** `false` for a column whose cells repeat instead of continuing a series (lists, references). */
  seriesAt?(col: number): boolean;
}

/** The text of every cell of the target of a fill. */
export function fillCells(plan: FillPlan, access: FillAccess): PasteTarget[] {
  const { source, target, direction } = plan;
  const targets: PasteTarget[] = [];
  const reverse = direction === 'up' || direction === 'left';
  if (direction === 'down' || direction === 'up') {
    const count = target.bottom - target.top + 1;
    for (let col = source.left; col <= source.right; col++) {
      const texts: string[] = [];
      for (let row = source.top; row <= source.bottom; row++) texts.push(access.textAt(row, col));
      const values = extendSeries(texts, count, { reverse, series: access.seriesAt?.(col) });
      values.forEach((text, index) => targets.push({ row: reverse ? target.bottom - index : target.top + index, col, text }));
    }
  } else {
    const count = target.right - target.left + 1;
    for (let row = source.top; row <= source.bottom; row++) {
      const texts: string[] = [];
      for (let col = source.left; col <= source.right; col++) texts.push(access.textAt(row, col));
      // Sideways the series crosses columns: it is continued only when every column allows it.
      let series = true;
      for (let col = target.left; col <= target.right; col++) series = series && access.seriesAt?.(col) !== false;
      const values = extendSeries(texts, count, { reverse, series });
      values.forEach((text, index) => targets.push({ row, col: reverse ? target.right - index : target.left + index, text }));
    }
  }
  return targets.sort((a, b) => a.row - b.row || a.col - b.col);
}

/**
 * Ctrl+D (down) and Ctrl+R (right): in each selected block the first row
 * (column) is copied into the others; a block of one row (column) takes the
 * cells just above it (on its left). Values are copied, no series.
 */
export function fillShortcut(selection: Selection, direction: 'down' | 'right', bounds: Bounds, textAt: (row: number, col: number) => string): PasteTarget[] {
  const targets = new Map<string, PasteTarget>();
  for (const range of selection.ranges) {
    const bottom = Math.min(range.bottom, bounds.rows - 1);
    const right = Math.min(range.right, bounds.cols - 1);
    if (direction === 'down') {
      const single = range.top === bottom;
      const from = single ? range.top - 1 : range.top;
      if (from < 0) continue;
      for (let row = single ? range.top : range.top + 1; row <= bottom; row++) {
        for (let col = range.left; col <= right; col++) targets.set(`${row}:${col}`, { row, col, text: textAt(from, col) });
      }
    } else {
      const single = range.left === right;
      const from = single ? range.left - 1 : range.left;
      if (from < 0) continue;
      for (let col = single ? range.left : range.left + 1; col <= right; col++) {
        for (let row = range.top; row <= bottom; row++) targets.set(`${row}:${col}`, { row, col, text: textAt(row, from) });
      }
    }
  }
  return Array.from(targets.values()).sort((a, b) => a.row - b.row || a.col - b.col);
}

/** The cells of a range, for the preview of a fill being dragged. */
export function inRange(range: Range | null | undefined, row: number, col: number): boolean {
  return range !== null && range !== undefined && row >= range.top && row <= range.bottom && col >= range.left && col <= range.right;
}
