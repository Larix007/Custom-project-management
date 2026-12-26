// Rows that form an outline (a tree of tasks, a pivot with its sub-totals, a
// report with its levels and its grand total): the sort and the filters of
// the grid keep the outline. Siblings are sorted under their parent, a row
// that passes a filter is shown with the rows it sits under, and a pinned
// row (a grand total) keeps its place.
import type { GridColumn, RowOutline } from './types';

type Pass<R> = (rows: readonly R[]) => R[];

/**
 * The rows to show. `filter` gives the rows that pass the filters of the
 * columns, `sort` puts rows in the order asked; null when there is none.
 */
export function outlineRows<R>(rows: readonly R[], outline: RowOutline<R>, filter: Pass<R> | null, sort: Pass<R> | null): R[] {
  if (!filter && !sort) return rows as R[];
  const top: R[] = [];
  const bottom: R[] = [];
  const body: R[] = [];
  for (const row of rows) {
    const pinned = outline.pinned?.(row);
    (pinned === 'top' ? top : pinned === 'bottom' ? bottom : body).push(row);
  }
  // The row each one sits under: the nearest row above that is less deep.
  const parent: number[] = [];
  const path: number[] = [];
  body.forEach((row, index) => {
    const depth = outline.depth(row);
    while (path.length > 0 && outline.depth(body[path[path.length - 1]!]!) >= depth) path.pop();
    parent.push(path.length > 0 ? path[path.length - 1]! : -1);
    path.push(index);
  });
  let kept: boolean[] | null = null;
  if (filter) {
    const passed = new Set(filter(body));
    kept = body.map(() => false);
    body.forEach((row, index) => {
      if (!passed.has(row)) return;
      // A row that passes is shown with the rows it sits under: it keeps its place in the outline.
      for (let at = index; at >= 0 && !kept![at]; at = parent[at]!) kept![at] = true;
    });
  }
  const shown = (index: number): boolean => kept === null || kept[index] === true;
  if (!sort) return [...top, ...body.filter((_, index) => shown(index)), ...bottom];
  const children = new Map<number, R[]>();
  const indexOf = new Map<R, number>();
  body.forEach((row, index) => {
    if (!shown(index)) return;
    indexOf.set(row, index);
    const list = children.get(parent[index]!);
    if (list) list.push(row);
    else children.set(parent[index]!, [row]);
  });
  const ordered: R[] = [];
  const walk = (under: number): void => {
    for (const row of sort(children.get(under) ?? [])) {
      ordered.push(row);
      walk(indexOf.get(row)!);
    }
  };
  walk(-1);
  return [...top, ...ordered, ...bottom];
}

/** A column without its place in the tree, for rows shown as a flat list. */
export function flatColumn<R>(column: GridColumn<R>): GridColumn<R> {
  return column.indent ? { ...column, indent: undefined } : column;
}
