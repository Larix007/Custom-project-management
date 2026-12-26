// The rows of a matrix and the item of each cell (R-SMX-02..05). Pure: the
// records are given, already without the deleted ones (R-SMX-04).
import type { Rec } from '../model/records';
import { clean } from '../util/text';

const fold = (value: unknown): string => clean(value).toLowerCase();

export interface LevelRowOptions {
  /** Fields a line needs to be a row. */
  requires?: readonly string[];
  /** Fields that make a row unique: the first line met wins. */
  uniqueBy?: readonly string[];
  /** The field that points to the parent line: rows are grouped by parent, in the order parents are first met. */
  parentField?: string;
}

/**
 * R-SMX-02: the rows of a sheet whose lines hang under a parent. Lines
 * without one of the required values are left out, a twin of a line already
 * listed too; the rows of one parent stay together, parents in the order met.
 */
export function levelRows(lines: readonly Rec[], options: LevelRowOptions = {}): Rec[] {
  const seen = new Set<string>();
  const groups = new Map<string, Rec[]>();
  for (const line of lines) {
    if ((options.requires ?? []).some((field) => clean(line[field]) === '')) continue;
    if (options.uniqueBy && options.uniqueBy.length > 0) {
      const key = options.uniqueBy.map((field) => fold(line[field])).join('|');
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const parent = options.parentField ? clean(line[options.parentField]) : '';
    const group = groups.get(parent);
    if (group) group.push(line);
    else groups.set(parent, [line]);
  }
  return Array.from(groups.values()).flat();
}

/**
 * R-SMX-03: the rows of a sheet of root records. Those that have a line under
 * them come first, in the order their lines are met; then the open ones
 * without any line; a closed root without line is not listed.
 */
export function rootRows(roots: readonly Rec[], childParents: readonly string[], isClosed: (root: Rec) => boolean): Rec[] {
  const byId = new Map(roots.map((root) => [root.id, root]));
  const out: Rec[] = [];
  const placed = new Set<string>();
  for (const id of childParents) {
    const root = byId.get(id);
    if (!root || placed.has(id)) continue;
    placed.add(id);
    out.push(root);
  }
  for (const root of roots) if (!placed.has(root.id) && !isClosed(root)) out.push(root);
  return out;
}

export interface Placement<T> {
  /** The item of each cell: `${rowId}|${typeId}`. */
  byCell: Map<string, T>;
  /** Items whose line is not a row (R-SMX-05): counted, never shown. */
  orphans: number;
}

export const cellKey = (rowId: string, typeId: string): string => `${rowId}|${typeId}`;

/**
 * R-SMX-05: one item per row and type: the first met wins; an item whose line is not a row is an orphan.
 * `sheetRows` are the rows of the whole sheet when `rows` is only a part of it (one project): an item whose
 * line is a row of the sheet, only not of the part shown, is simply elsewhere - it is not an orphan.
 */
export function placeItems<T>(items: readonly T[], rowOf: (item: T) => string, typeOf: (item: T) => string, rows: ReadonlySet<string>, sheetRows: ReadonlySet<string> = rows): Placement<T> {
  const byCell = new Map<string, T>();
  let orphans = 0;
  for (const item of items) {
    const row = rowOf(item);
    if (!rows.has(row)) {
      if (!sheetRows.has(row)) orphans += 1;
      continue;
    }
    const key = cellKey(row, typeOf(item));
    if (!byCell.has(key)) byCell.set(key, item);
  }
  return { byCell, orphans };
}
