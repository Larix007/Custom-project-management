// The block of totals of a pivot view (Tracker Dom_BudgetGroups V-262,
// R-BUD-70): for each scenario shown, one row per value of the first
// dimension the pack names and, under it, one per value of the next, summed
// over everything the view shows — so that the inner rows add up to their
// outer row and the outer rows to the total. A computed, read-only block
// placed right after the total rows; it enters no sum itself.
import type { Cents } from '../util/money';
import type { MonthKey } from '../util/dates';
import { rowAmounts, type PeriodColumn, type RowAmounts } from './columns';

export interface GroupEntry {
  scenario: string;
  /** The value of each dimension of the block, outermost first ('' when the entry does not hold it). */
  values: readonly string[];
  month: MonthKey | null;
  amount: Cents;
}

export interface GroupRow {
  key: string;
  scenario: string;
  /** 1 for a value of the first dimension, 2 under it… */
  depth: number;
  /** The values down to this row; a last '' is "what the outer value holds itself" (not broken down). */
  path: string[];
  amounts: RowAmounts;
}

export interface GroupInput<E extends GroupEntry> {
  entries: readonly E[];
  /** The scenarios shown, in the order of their total rows. */
  scenarios: readonly string[];
  columns: readonly PeriodColumn[];
  /** False for a value of the first dimension outside its vocabulary: it counts in the total only. */
  known?: (value: string) => boolean;
  /** The order of the values of a level (0 = the first dimension). By default the first level keeps the order met, the others go by name. */
  compare?: (level: number, a: string, b: string) => number;
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * R-BUD-70 (Dom_BudgetGroups.GroupRows): the rows of the block. The rows are
 * the UNION of the scenarios shown (a value only one scenario holds still gets
 * a blank row for the others); own amounts ('') come first under their value.
 */
export function groupRows<E extends GroupEntry>(input: GroupInput<E>): GroupRow[] {
  const depth = input.entries.reduce((max, entry) => Math.max(max, entry.values.length), 0);
  if (depth === 0) return [];
  const shown = new Set(input.scenarios);
  const kept = input.entries.filter((entry) => shown.has(entry.scenario) && (input.known ? input.known(entry.values[0] ?? '') : true));
  if (kept.length === 0) return [];
  interface Node { path: string[]; children: Map<string, Node> }
  const root: Node = { path: [], children: new Map() };
  for (const entry of kept) {
    let node = root;
    for (let level = 0; level < depth; level++) {
      const value = entry.values[level] ?? '';
      let child = node.children.get(value);
      if (!child) node.children.set(value, (child = { path: [...node.path, value], children: new Map() }));
      node = child;
    }
  }
  const rows: GroupRow[] = [];
  const under = (scenario: string, path: readonly string[]): E[] => kept.filter((entry) => entry.scenario === scenario && path.every((value, level) => (entry.values[level] ?? '') === value));
  const visit = (scenario: string, node: Node, level: number): void => {
    const order = [...node.children.keys()].sort((a, b) => {
      if (level > 0 && (a === '' || b === '')) return a === b ? 0 : a === '' ? -1 : 1;
      return input.compare ? input.compare(level, a, b) : level === 0 ? 0 : byName(a.toUpperCase(), b.toUpperCase());
    });
    for (const value of order) {
      const child = node.children.get(value)!;
      rows.push({ key: `grouped|${child.path.join('|')}|${scenario}`, scenario, depth: level + 1, path: child.path, amounts: rowAmounts(under(scenario, child.path), input.columns) });
      if (level + 1 < depth) visit(scenario, child, level + 1);
    }
  };
  for (const scenario of input.scenarios) visit(scenario, root, 0);
  return rows;
}

/**
 * R-BUD-70 (Dom_BudgetGroups.WithGroupTotals): the rows with the block right
 * after the total rows that lead them (none when the total is hidden: the
 * block leads); the same rows when the block is empty.
 */
export function withGroupTotals<R, G>(rows: readonly R[], groups: readonly G[], isTotal: (row: R) => boolean): (R | G)[] | readonly R[] {
  if (groups.length === 0) return rows;
  const out: (R | G)[] = [];
  let inserted = false;
  for (const row of rows) {
    if (!inserted && !isTotal(row)) {
      out.push(...groups);
      inserted = true;
    }
    out.push(row);
  }
  if (!inserted) out.push(...groups);
  return out;
}
