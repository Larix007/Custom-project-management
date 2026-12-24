// Rows grouped by the value of one or several columns (architecture
// § 8 bis B): each group has a header row that folds it and carries its
// subtotals. The rows of the grid become a flat list of "display rows":
// group headers and the data rows of the groups that are open.
import { aggregatesOf, pickAggregate, type AggregateKind } from './aggregate';
import type { CellAccess } from './filter';
import { compareTexts, type GridSort } from './sort';

export interface GroupRow {
  kind: 'group';
  /** The path of the group: the texts of its ancestors and its own, joined. Stable across renders. */
  key: string;
  /** 0 for the first grouping column. */
  depth: number;
  columnId: string;
  /** The shown text the rows of the group share; "" for the empty cells. */
  text: string;
  /** Number of data rows in the group, sub-groups included. */
  count: number;
  collapsed: boolean;
  /** The subtotal of each column that has one. */
  totals: Record<string, number | null>;
}

export interface DataRow<R> {
  kind: 'data';
  row: R;
}

export type DisplayRow<R> = DataRow<R> | GroupRow;

export interface Subtotal {
  columnId: string;
  aggregate: AggregateKind;
}

export const GROUP_KEY_SEPARATOR = '\u0001';

interface Bucket<R> {
  text: string;
  rows: R[];
}

function bucketsOf<R>(rows: readonly R[], columnId: string, access: CellAccess<R>, dir: 'asc' | 'desc'): Bucket<R>[] {
  const byText = new Map<string, Bucket<R>>();
  for (const row of rows) {
    const text = access.text(row, columnId).trim();
    const bucket = byText.get(text);
    if (bucket) bucket.rows.push(row);
    else byText.set(text, { text, rows: [row] });
  }
  // Groups in natural order of their text (the direction of the sort of that column), the empty one last.
  return Array.from(byText.values()).sort((a, b) => {
    if (a.text === '' || b.text === '') return a.text === '' ? (b.text === '' ? 0 : 1) : -1;
    return dir === 'asc' ? compareTexts(a.text, b.text) : compareTexts(b.text, a.text);
  });
}

/**
 * The display rows of a grouped grid. The data rows keep the order they come
 * in (the sort of the grid) inside their group; a folded group shows its
 * header only.
 */
export function groupRows<R>(
  rows: readonly R[], groupBy: readonly string[], collapsed: ReadonlySet<string>, access: CellAccess<R>,
  subtotals: readonly Subtotal[] = [], sort: readonly GridSort[] = [],
): DisplayRow<R>[] {
  if (groupBy.length === 0) return rows.map((row) => ({ kind: 'data', row }));
  const out: DisplayRow<R>[] = [];
  const walk = (members: readonly R[], depth: number, path: string): void => {
    const columnId = groupBy[depth]!;
    const dir = sort.find((spec) => spec.columnId === columnId)?.dir ?? 'asc';
    for (const bucket of bucketsOf(members, columnId, access, dir)) {
      const key = depth === 0 ? bucket.text : `${path}${GROUP_KEY_SEPARATOR}${bucket.text}`;
      const folded = collapsed.has(key);
      const totals: Record<string, number | null> = {};
      for (const subtotal of subtotals) {
        totals[subtotal.columnId] = pickAggregate(aggregatesOf(bucket.rows.map((row) => access.value(row, subtotal.columnId))), subtotal.aggregate);
      }
      out.push({ kind: 'group', key, depth, columnId, text: bucket.text, count: bucket.rows.length, collapsed: folded, totals });
      if (folded) continue;
      if (depth + 1 < groupBy.length) walk(bucket.rows, depth + 1, key);
      else for (const row of bucket.rows) out.push({ kind: 'data', row });
    }
  };
  walk(rows, 0, '');
  return out;
}

/** The keys of every group, to fold them all at once. */
export function allGroupKeys<R>(rows: readonly R[], groupBy: readonly string[], access: CellAccess<R>): string[] {
  return groupRows(rows, groupBy, new Set(), access).filter((row): row is GroupRow => row.kind === 'group').map((row) => row.key);
}
