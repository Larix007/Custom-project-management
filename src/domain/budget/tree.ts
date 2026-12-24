// The rows of a budget grid or of a variance report (Tracker Dom_BudgetRows,
// R-BUD-67, R-BUD-68): the entries grouped by the levels the pack declares.
// A leaf is a DIRECT row (what is typed); a node with children is a ROLLUP
// (what adds up) and, when it holds entries of its own level, gets a DIRECT
// child "not broken down". With several scenarios side by side, a node is a
// STRUCTURE label and carries one row per scenario.
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';

export type RowRole = 'total' | 'structure' | 'direct' | 'rollup';

export interface TreeEntry {
  scenario: string;
  /** The value of each level, outermost first; '' when the entry does not hold it. */
  path: readonly string[];
  month: MonthKey | null;
  amount: Cents;
  id?: string;
}

export interface TreeRow<E extends TreeEntry = TreeEntry> {
  key: string;
  role: RowRole;
  /** 0 for a total; 1 for the outermost level. */
  depth: number;
  /** The values of the levels down to this row. */
  path: string[];
  /** Null on a STRUCTURE label. */
  scenario: string | null;
  /** True on the child that carries what its parent holds at its own level. */
  notBrokenDown: boolean;
  /** The entries the row adds up. */
  entries: E[];
}

export interface TreeInput<E extends TreeEntry> {
  entries: readonly E[];
  /** How many levels the rows go down (the number of levels by default). */
  depth?: number;
  /** One scenario: plain rows. Several: STRUCTURE labels with one row per scenario. */
  scenarios: readonly string[];
  /** A total row per scenario at the head. */
  total?: boolean;
  /** The order of the values of a level (binary comparison by default). */
  compare?: (level: number, a: string, b: string) => number;
  /** Nodes to show even without an entry (a line to type on): their paths. */
  empty?: readonly (readonly string[])[];
}

interface Node<E> {
  path: string[];
  own: E[];
  children: Map<string, Node<E>>;
}

const heldDepth = (path: readonly string[], max: number): number => {
  let depth = 1;
  for (let i = 0; i < Math.min(path.length, max); i++) if (path[i] !== '') depth = i + 1;
  return depth;
};

function nodeAt<E>(root: Node<E>, path: readonly string[], depth: number): Node<E> {
  let node = root;
  for (let i = 0; i < depth; i++) {
    const value = path[i] ?? '';
    let child = node.children.get(value);
    if (!child) node.children.set(value, (child = { path: [...node.path, value], own: [], children: new Map() }));
    node = child;
  }
  return node;
}

function below<E>(node: Node<E>, into: E[] = []): E[] {
  into.push(...node.own);
  for (const child of node.children.values()) below(child, into);
  return into;
}

/** R-BUD-67, R-BUD-68: the rows, in order: the totals, then the tree, each node before its children. */
export function buildRows<E extends TreeEntry>(input: TreeInput<E>): TreeRow<E>[] {
  const levels = Math.max(1, input.entries.reduce((max, entry) => Math.max(max, entry.path.length), input.empty?.reduce((max, path) => Math.max(max, path.length), 1) ?? 1));
  const cut = Math.min(levels, Math.max(1, input.depth ?? levels));
  const root: Node<E> = { path: [], own: [], children: new Map() };
  // Cut at the depth asked: what sits deeper adds up in its ancestor at that depth.
  for (const entry of input.entries) nodeAt(root, entry.path, Math.min(cut, heldDepth(entry.path, levels))).own.push(entry);
  for (const path of input.empty ?? []) nodeAt(root, path, Math.min(cut, heldDepth(path, levels)));
  const several = input.scenarios.length > 1;
  const rows: TreeRow<E>[] = [];
  const of = (entries: E[], scenario: string): E[] => entries.filter((entry) => entry.scenario === scenario);
  const deeper = (node: Node<E>): boolean => node.own.some((entry) => heldDepth(entry.path, levels) > node.path.length);
  const push = (role: RowRole, node: Node<E>, depth: number, scenario: string | null, entries: E[], notBrokenDown = false): void => {
    rows.push({ key: `${role}|${node.path.join('|')}|${notBrokenDown ? '~' : ''}|${scenario ?? ''}`, role, depth, path: node.path, scenario, notBrokenDown, entries });
  };
  if (input.total) for (const scenario of input.scenarios) push('total', root, 0, scenario, of(below(root), scenario));
  const visit = (node: Node<E>): void => {
    const depth = node.path.length;
    const leaf = node.children.size === 0;
    // A leaf that adds up what the cut hides below it is no place to type: it is a rollup.
    const leafRole: RowRole = deeper(node) ? 'rollup' : 'direct';
    if (several) {
      push('structure', node, depth, null, []);
      if (leaf) {
        for (const scenario of input.scenarios) push(leafRole, node, depth, scenario, of(node.own, scenario));
        return;
      }
      for (const scenario of input.scenarios) push('rollup', node, depth, scenario, of(below(node), scenario));
      if (node.own.length > 0) {
        push('structure', node, depth + 1, null, [], true);
        for (const scenario of input.scenarios) push('direct', node, depth + 1, scenario, of(node.own, scenario), true);
      }
    } else {
      const scenario = input.scenarios[0] ?? '';
      if (leaf) push(leafRole, node, depth, scenario, of(node.own, scenario));
      else {
        push('rollup', node, depth, scenario, of(below(node), scenario));
        if (of(node.own, scenario).length > 0) push('direct', node, depth + 1, scenario, of(node.own, scenario), true);
      }
    }
    const order = [...node.children.keys()].sort((a, b) => (input.compare ? input.compare(depth, a, b) : a < b ? -1 : a > b ? 1 : 0));
    for (const value of order) visit(node.children.get(value)!);
  };
  const top = [...root.children.keys()].sort((a, b) => (input.compare ? input.compare(0, a, b) : a < b ? -1 : a > b ? 1 : 0));
  for (const value of top) visit(root.children.get(value)!);
  return rows;
}

/** The total of the entries of a row for each scenario: null when it holds none (empty is not zero). */
export function scenarioTotals(entries: readonly TreeEntry[], scenarios: readonly string[]): Record<string, Cents | null> {
  const totals: Record<string, Cents | null> = {};
  for (const scenario of scenarios) totals[scenario] = null;
  for (const entry of entries) if (entry.scenario in totals) totals[entry.scenario] = (totals[entry.scenario] ?? 0) + entry.amount;
  return totals;
}
