// Geometry of a grid: the window of rows and of columns drawn
// (virtualisation both ways), the bands of the header, the offsets of the
// frozen columns, the totals of a selection.
import type { FieldKind } from '../../../domain/model/schema';

export interface RowWindow {
  /** First row drawn and the one after the last. */
  start: number;
  end: number;
  /** Heights that stand for the rows not drawn, before and after. */
  before: number;
  after: number;
}

export const OVERSCAN_ROWS = 8;

/**
 * The rows to draw for a scroll position: those in view, plus a few on each
 * side. With a `step` the window moves by that many rows at a time, so that
 * a small scroll draws nothing new.
 */
export function rowWindow(
  scrollTop: number, viewportHeight: number, rowHeight: number, count: number, overscan = OVERSCAN_ROWS, step = 1,
): RowWindow {
  if (count <= 0 || rowHeight <= 0) return { start: 0, end: 0, before: 0, after: 0 };
  const first = Math.floor(Math.max(0, scrollTop) / rowHeight);
  const visible = Math.ceil(Math.max(0, viewportHeight) / rowHeight) + 1;
  const snap = (index: number, up: boolean): number => (step <= 1 ? index : (up ? Math.ceil(index / step) : Math.floor(index / step)) * step);
  const start = Math.max(0, Math.min(count, snap(first - overscan, false)));
  const end = Math.max(start, Math.min(count, snap(first + visible + overscan, true)));
  return { start, end, before: start * rowHeight, after: (count - end) * rowHeight };
}

export interface ColumnWindow {
  /** First column drawn and the one after the last, among the columns that scroll. */
  start: number;
  end: number;
  /** Widths that stand for the columns not drawn, before and after. */
  before: number;
  after: number;
}

export const OVERSCAN_COLUMNS = 2;

/** `offsets[i]` is the left edge of column i; one more entry holds the total width. */
export function columnOffsets(widths: readonly number[]): number[] {
  const offsets = [0];
  for (const width of widths) offsets.push(offsets[offsets.length - 1]! + width);
  return offsets;
}

/** The index of the column that holds a horizontal position. */
export function columnAt(offsets: readonly number[], x: number): number {
  let low = 0;
  let high = Math.max(0, offsets.length - 2);
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (offsets[middle]! <= x) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * The scrolling columns to draw: those between the frozen ones, plus a few
 * on each side. `scrollLeft` is the scroll position, `viewWidth` the width
 * left between the columns frozen on both sides. With a `step` the window
 * moves by that many columns at a time, as the window of rows does.
 */
export function columnWindow(offsets: readonly number[], scrollLeft: number, viewWidth: number, overscan = OVERSCAN_COLUMNS, step = 1): ColumnWindow {
  const count = offsets.length - 1;
  if (count <= 0) return { start: 0, end: 0, before: 0, after: 0 };
  const total = offsets[count]!;
  const left = Math.max(0, Math.min(scrollLeft, total));
  const snap = (index: number, up: boolean): number => (step <= 1 ? index : (up ? Math.ceil(index / step) : Math.floor(index / step)) * step);
  const start = Math.max(0, snap(columnAt(offsets, left) - overscan, false));
  const end = Math.min(count, snap(columnAt(offsets, Math.min(total, left + Math.max(0, viewWidth))) + 1 + overscan, true));
  return { start, end, before: offsets[start]!, after: total - offsets[end]! };
}

/**
 * The scroll position that brings a scrolling column into view between the
 * frozen ones, or null when it is in view already.
 */
export function scrollToColumn(left: number, width: number, scrollLeft: number, viewWidth: number): number | null {
  if (left < scrollLeft) return left;
  if (left + width > scrollLeft + viewWidth) return Math.max(0, Math.min(left, left + width - viewWidth));
  return null;
}

/**
 * The scroll position that brings a row into view, or null when it is in
 * view already. `headerHeight` and `footerHeight` are what the sticky header
 * and the add row cover.
 */
export function scrollToRow(
  row: number, scrollTop: number, viewportHeight: number, rowHeight: number, headerHeight: number, footerHeight = 0,
): number | null {
  const top = row * rowHeight;
  const bottom = top + rowHeight;
  const visibleHeight = viewportHeight - headerHeight - footerHeight;
  if (top < scrollTop) return top;
  if (bottom > scrollTop + visibleHeight) return Math.max(0, bottom - visibleHeight);
  return null;
}

export interface HeaderBand {
  label: string;
  span: number;
  color?: string;
  /** Index of the first column of the band. */
  start: number;
}

/** Consecutive columns of the same band share one header cell; none when no column has a band. */
export function headerBands(columns: readonly { band?: string; bandColor?: string }[]): HeaderBand[] {
  if (!columns.some((column) => column.band)) return [];
  const bands: HeaderBand[] = [];
  columns.forEach((column, index) => {
    const label = column.band ?? '';
    const last = bands[bands.length - 1];
    if (last && last.label === label) last.span += 1;
    else bands.push({ label, span: 1, color: column.bandColor, start: index });
  });
  return bands;
}

const DEFAULT_WIDTHS: Partial<Record<FieldKind, number>> = {
  text: 220, longtext: 280, code: 120, integer: 90, number: 100, money: 120, percent: 110, date: 120, month: 100,
  bool: 80, list: 150, multilist: 200, ref: 190, multiref: 220, color: 100, timestamp: 160, user: 140,
};
export const MIN_COLUMN_WIDTH = 48;
/** A title is written in 12 px semi-bold: about this many pixels a character, plus its padding and the room of the sort and filter marks. */
const TITLE_CHAR_WIDTH = 7.2;
const TITLE_CHROME = 36;
/** A long title does not widen its column beyond this: it is cut, and read in full in its tooltip. */
const TITLE_WIDTH_CAP = 240;

/** The room the title of a column needs to be read whole, as far as the cap. */
export function titleWidth(title: string): number {
  return Math.min(TITLE_WIDTH_CAP, Math.ceil(title.length * TITLE_CHAR_WIDTH) + TITLE_CHROME);
}

/**
 * The width a column is drawn with: the one the user gave it, else the one it
 * declares, else the default of its kind — widened to show its title whole.
 */
export function columnWidth(column: { width?: number; kind: FieldKind; title?: string }, resized?: number): number {
  const chosen = resized ?? column.width;
  if (chosen !== undefined) return Math.max(MIN_COLUMN_WIDTH, chosen);
  return Math.max(MIN_COLUMN_WIDTH, DEFAULT_WIDTHS[column.kind] ?? 140, column.title ? titleWidth(column.title) : 0);
}

/** The right offset of each column frozen on the right, the last one against the edge, after a tail of `tail` pixels. */
export function rightOffsets(widths: readonly number[], tail = 0): number[] {
  const offsets: number[] = new Array<number>(widths.length);
  let right = tail;
  for (let index = widths.length - 1; index >= 0; index--) {
    offsets[index] = right;
    right += widths[index]!;
  }
  return offsets;
}

/** The left offset of each frozen column (those before `frozenCount`), after a lead of `lead` pixels. */
export function frozenOffsets(widths: readonly number[], frozenCount: number, lead = 0): number[] {
  const offsets: number[] = [];
  let left = lead;
  for (let index = 0; index < Math.min(frozenCount, widths.length); index++) {
    offsets.push(left);
    left += widths[index]!;
  }
  return offsets;
}

export interface Totals {
  /** Cells that hold something. */
  count: number;
  /** Cells that hold a number. */
  numbers: number;
  sum: number;
}

/** Count and sum of the selected values (status bar). */
export function totalsOf(values: readonly unknown[]): Totals {
  let count = 0;
  let numbers = 0;
  let sum = 0;
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    count += 1;
    if (typeof value === 'number' && Number.isFinite(value)) {
      numbers += 1;
      sum += value;
    }
  }
  return { count, numbers, sum };
}
