// The sort of the rows of a grid (architecture § 8 bis B): one or several
// columns, type-aware (numbers by value, dates in time order, texts in
// natural order, case and accents aside), stable, the empty cells last.
import type { CellAccess } from './filter';

export interface GridSort {
  columnId: string;
  dir: 'asc' | 'desc';
}

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Texts in natural order: "Lot 2" before "Lot 10", "étude" next to "Etude". */
export function compareTexts(a: string, b: string): number {
  return COLLATOR.compare(a, b);
}

export function isEmptyCell(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/** Numbers by value, booleans false first, anything else by its shown text in natural order. */
export function compareCells(aValue: unknown, bValue: unknown, aText: string, bText: string): number {
  if (typeof aValue === 'number' && typeof bValue === 'number') return aValue - bValue;
  if (typeof aValue === 'boolean' && typeof bValue === 'boolean') return Number(aValue) - Number(bValue);
  return compareTexts(aText, bText);
}

/** Stable sort on one or several columns; empty cells come last whatever the direction. */
export function sortRows<R>(rows: readonly R[], sort: readonly GridSort[], access: CellAccess<R>): R[] {
  if (sort.length === 0) return rows.slice();
  // Each cell is read once, not at every comparison.
  const keyed = rows.map((row, index) => ({
    row, index,
    keys: sort.map((spec) => {
      const value = access.value(row, spec.columnId);
      const empty = isEmptyCell(value);
      const plain = typeof value === 'number' || typeof value === 'boolean';
      return { value, empty, text: empty || plain ? '' : access.text(row, spec.columnId) };
    }),
  }));
  keyed.sort((a, b) => {
    for (let level = 0; level < sort.length; level++) {
      const x = a.keys[level]!;
      const y = b.keys[level]!;
      if (x.empty || y.empty) {
        if (x.empty && y.empty) continue;
        return x.empty ? 1 : -1;
      }
      const order = compareCells(x.value, y.value, x.text, y.text);
      if (order !== 0) return sort[level]!.dir === 'asc' ? order : -order;
    }
    return a.index - b.index;
  });
  return keyed.map((item) => item.row);
}

/** A click on a header: ascending, then descending, then no sort; with Shift the column joins the others. */
export function toggleSort(sort: readonly GridSort[], columnId: string, additive: boolean): GridSort[] {
  const current = sort.find((spec) => spec.columnId === columnId);
  const next: GridSort | null = !current ? { columnId, dir: 'asc' } : current.dir === 'asc' ? { columnId, dir: 'desc' } : null;
  if (!additive) return next ? [next] : [];
  const others = sort.filter((spec) => spec.columnId !== columnId);
  if (!next) return others;
  return current ? sort.map((spec) => (spec.columnId === columnId ? next : spec)) : [...others, next];
}

/** The sort with one column set to a direction (the menu of a header), or taken out of it. */
export function withSort(sort: readonly GridSort[], columnId: string, dir: 'asc' | 'desc' | null, additive = false): GridSort[] {
  const others = sort.filter((spec) => spec.columnId !== columnId);
  if (dir === null) return others;
  if (!additive) return [{ columnId, dir }];
  return sort.some((spec) => spec.columnId === columnId)
    ? sort.map((spec) => (spec.columnId === columnId ? { columnId, dir } : spec))
    : [...others, { columnId, dir }];
}
