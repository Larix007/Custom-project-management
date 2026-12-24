// Per-column filters of a grid: a check-list of the values shown, a range of
// dates, a text (architecture § 8 bis B), and the sort of the rows.
import { foldText } from '../../../core/records/listing';

export type ColumnFilter =
  /** Keeps the rows whose shown text is one of these; "" stands for an empty cell. */
  | { kind: 'values'; values: string[] }
  /** Keeps the dates in the range, bounds included; `blanks` keeps the empty cells too. */
  | { kind: 'date'; from?: string; to?: string; blanks?: boolean }
  | { kind: 'text'; contains: string };

export type Filters = Record<string, ColumnFilter>;

export interface CellAccess<R> {
  /** The text shown in the cell. */
  text(row: R, columnId: string): string;
  /** The stored value (dates as yyyy-mm-dd, numbers as numbers). */
  value(row: R, columnId: string): unknown;
}

export function isFilterActive(filter: ColumnFilter | undefined): boolean {
  if (!filter) return false;
  if (filter.kind === 'values') return true;
  if (filter.kind === 'date') return Boolean(filter.from) || Boolean(filter.to) || filter.blanks === false;
  return filter.contains.trim().length > 0;
}

export function passesFilter(filter: ColumnFilter, text: string, value: unknown): boolean {
  switch (filter.kind) {
    case 'values':
      return filter.values.includes(text.trim());
    case 'text':
      return foldText(text).includes(foldText(filter.contains));
    case 'date': {
      if (value === null || value === undefined || value === '') return filter.blanks !== false && !filter.from && !filter.to;
      const date = String(value).slice(0, 10);
      if (filter.from && date < filter.from) return false;
      if (filter.to && date > filter.to) return false;
      return true;
    }
  }
}

/** The rows that pass every active filter. */
export function applyFilters<R>(rows: readonly R[], filters: Filters, access: CellAccess<R>): R[] {
  const active = Object.entries(filters).filter(([, filter]) => isFilterActive(filter));
  if (active.length === 0) return rows.slice();
  return rows.filter((row) => active.every(([columnId, filter]) =>
    passesFilter(filter, access.text(row, columnId), access.value(row, columnId))));
}

export interface DistinctValue {
  text: string;
  count: number;
}

/** The distinct texts of a column with the number of rows of each, the empty one first, then in natural order. */
export function distinctValues<R>(rows: readonly R[], columnId: string, access: CellAccess<R>): DistinctValue[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const text = access.text(row, columnId).trim();
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return Array.from(counts, ([text, count]) => ({ text, count })).sort((a, b) => {
    if (a.text === '' || b.text === '') return a.text === '' ? (b.text === '' ? 0 : -1) : 1;
    return a.text.localeCompare(b.text, undefined, { numeric: true, sensitivity: 'base' });
  });
}

export interface GridSort {
  columnId: string;
  dir: 'asc' | 'desc';
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/** Numbers by value, booleans false first, anything else by its shown text in natural order. */
export function compareCells(aValue: unknown, bValue: unknown, aText: string, bText: string): number {
  if (typeof aValue === 'number' && typeof bValue === 'number') return aValue - bValue;
  if (typeof aValue === 'boolean' && typeof bValue === 'boolean') return Number(aValue) - Number(bValue);
  return aText.localeCompare(bText, undefined, { numeric: true, sensitivity: 'base' });
}

/** Stable sort on one or several columns; empty cells come last whatever the direction. */
export function sortRows<R>(rows: readonly R[], sort: readonly GridSort[], access: CellAccess<R>): R[] {
  if (sort.length === 0) return rows.slice();
  return rows.map((row, index) => ({ row, index })).sort((a, b) => {
    for (const spec of sort) {
      const aValue = access.value(a.row, spec.columnId);
      const bValue = access.value(b.row, spec.columnId);
      const aEmpty = isEmpty(aValue);
      const bEmpty = isEmpty(bValue);
      if (aEmpty || bEmpty) {
        if (aEmpty && bEmpty) continue;
        return aEmpty ? 1 : -1;
      }
      const order = compareCells(aValue, bValue, access.text(a.row, spec.columnId), access.text(b.row, spec.columnId));
      if (order !== 0) return spec.dir === 'asc' ? order : -order;
    }
    return a.index - b.index;
  }).map((item) => item.row);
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

/** The filters with one column's filter set, or removed when none is given. */
export function withFilter(filters: Filters, columnId: string, filter: ColumnFilter | undefined): Filters {
  const next = { ...filters };
  if (filter) next[columnId] = filter;
  else delete next[columnId];
  return next;
}
