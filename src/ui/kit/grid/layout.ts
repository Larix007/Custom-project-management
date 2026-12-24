// Geometry of a grid: the window of rows drawn (virtualisation), the bands of
// the header, the offsets of the frozen columns, the totals of a selection.
import type { FieldKind } from '../../../core/model/schema';

export interface RowWindow {
  /** First row drawn and the one after the last. */
  start: number;
  end: number;
  /** Heights that stand for the rows not drawn, before and after. */
  before: number;
  after: number;
}

export const OVERSCAN_ROWS = 8;

/** The rows to draw for a scroll position: those in view, plus a few on each side. */
export function rowWindow(scrollTop: number, viewportHeight: number, rowHeight: number, count: number, overscan = OVERSCAN_ROWS): RowWindow {
  if (count <= 0 || rowHeight <= 0) return { start: 0, end: 0, before: 0, after: 0 };
  const first = Math.floor(Math.max(0, scrollTop) / rowHeight);
  const visible = Math.ceil(Math.max(0, viewportHeight) / rowHeight) + 1;
  const start = Math.max(0, Math.min(count, first - overscan));
  const end = Math.max(start, Math.min(count, first + visible + overscan));
  return { start, end, before: start * rowHeight, after: (count - end) * rowHeight };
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

export function columnWidth(column: { width?: number; kind: FieldKind }, resized?: number): number {
  return Math.max(MIN_COLUMN_WIDTH, resized ?? column.width ?? DEFAULT_WIDTHS[column.kind] ?? 140);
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
