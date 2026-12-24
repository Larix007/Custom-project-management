// The figures of the status bar (sum, average, count, min, max of the
// selected cells). A small selection is totalled at once; a huge one (whole
// columns of a 50,000-row table) is totalled in slices so that moving the
// selection never freezes the grid.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { FieldKind } from '../../../domain/model/schema';
import { isNumericKind } from '../../../domain/records/entry';
import { createAccumulator, type Aggregates } from './aggregate';
import { clampedRanges, rangesAreDisjoint, selectedCells, type Bounds, type Range, type Selection } from './selection';

export interface SelectionTotals {
  cells: number;
  /** The kind the numbers share (amounts with amounts); null when the selection mixes kinds: a sum would mean nothing. */
  kind: FieldKind | null;
  aggregates: Aggregates;
}

export interface TotalsSource {
  valueAt(row: number, col: number): unknown;
  kindAt(col: number): FieldKind;
}

const SYNC_LIMIT = 20000;
const SLICE = 25000;

function kindOf(ranges: readonly Range[], source: TotalsSource): FieldKind | null {
  const kinds = new Set<FieldKind>();
  for (const range of ranges) {
    for (let col = range.left; col <= range.right; col++) {
      const kind = source.kindAt(col);
      if (isNumericKind(kind)) kinds.add(kind);
    }
  }
  return kinds.size === 1 ? Array.from(kinds)[0]! : null;
}

/** The totals of a selection, computed in one go. Exported for the tests. */
export function totalsOfSelection(selection: Selection, bounds: Bounds, source: TotalsSource): SelectionTotals {
  const ranges = clampedRanges(selection, bounds);
  const cells = rangesAreDisjoint(ranges) ? null : selectedCells(selection, bounds);
  const accumulator = createAccumulator();
  let count = 0;
  const add = (row: number, col: number): void => {
    count += 1;
    const value = source.valueAt(row, col);
    // A number only counts as one in a column of numbers (a year typed in a text is a text).
    accumulator.add(typeof value === 'number' && !isNumericKind(source.kindAt(col)) ? String(value) : value);
  };
  if (cells) for (const cell of cells) add(cell.row, cell.col);
  else for (const range of ranges) for (let row = range.top; row <= range.bottom; row++) for (let col = range.left; col <= range.right; col++) add(row, col);
  return { cells: count, kind: kindOf(ranges, source), aggregates: accumulator.result() };
}

/**
 * The totals of the selection; `pending` while a huge selection is still
 * being totalled. `stamp` changes when the data does.
 */
export function useSelectionTotals(selection: Selection, bounds: Bounds, source: TotalsSource, stamp: unknown): { totals: SelectionTotals | null; pending: boolean } {
  const ranges = useMemo(() => clampedRanges(selection, bounds), [selection, bounds.rows, bounds.cols]);
  const size = useMemo(() => ranges.reduce((sum, range) => sum + (range.bottom - range.top + 1) * (range.right - range.left + 1), 0), [ranges]);
  const small = size <= SYNC_LIMIT;
  const direct = useMemo(() => (small && size > 1 ? totalsOfSelection(selection, bounds, source) : null), [small, size, selection, stamp]);
  const [slow, setSlow] = useState<{ key: unknown; totals: SelectionTotals } | null>(null);
  const key = useMemo(() => ({}), [selection, stamp, bounds.rows, bounds.cols]);

  useEffect(() => {
    if (small) return;
    // Whole rows or columns picked twice are rare: overlapping ranges are simply totalled range by range.
    const accumulator = createAccumulator();
    let cells = 0;
    let rangeIndex = 0;
    let row = ranges[0]?.top ?? 0;
    let timer = 0;
    const step = (): void => {
      let budget = SLICE;
      while (budget > 0 && rangeIndex < ranges.length) {
        const range = ranges[rangeIndex]!;
        for (let col = range.left; col <= range.right; col++) {
          const value = source.valueAt(row, col);
          accumulator.add(typeof value === 'number' && !isNumericKind(source.kindAt(col)) ? String(value) : value);
        }
        const width = range.right - range.left + 1;
        cells += width;
        budget -= width;
        row += 1;
        if (row > range.bottom) {
          rangeIndex += 1;
          row = ranges[rangeIndex]?.top ?? 0;
        }
      }
      if (rangeIndex < ranges.length) timer = window.setTimeout(step, 0);
      else setSlow({ key, totals: { cells, kind: kindOf(ranges, source), aggregates: accumulator.result() } });
    };
    timer = window.setTimeout(step, 60);
    return () => window.clearTimeout(timer);
  }, [key, small]);

  if (small) return { totals: direct, pending: false };
  return slow && slow.key === key ? { totals: slow.totals, pending: false } : { totals: null, pending: true };
}
