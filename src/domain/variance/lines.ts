// The tree of the variance table (R-VAR-08..11): the union of the three
// slots, each line adding up what sits under it, along the levels the pack
// names (Tracker: line of the hierarchy > type > category > work item). An
// amount typed above the last level beside children of that level is its own
// child ("not broken down"); the adjustments make their own lines, last.
import type { Cents } from '../util/money';
import { noTotals, SLOTS, type SlotTotals, type VarEntry } from './entries';

/** The two levels that are not a dimension of the ledger. */
export const LINE_LEVEL = 'line';
export const ITEM_LEVEL = 'item';

export interface TreeConfig {
  /** Outermost first: `line`, `item`, or the key of a dimension of the ledger. */
  levels: readonly string[];
  /** R-VAR-07: only the entries whose value of this dimension is known are drawn. */
  gate?: { dimension: string; known: readonly string[] };
  /** R-VAR-04, R-VAR-08: the entries of these values of a dimension make one line per value of `by`, after the tree. */
  adjustment?: { dimension: string; values: readonly string[]; by?: string };
  /** R-VAR-10: the values of a level in the order they are drawn; unknown values keep their place after the known ones. */
  order?(level: string, values: string[]): string[];
}

/** `rest`: what holds no value of the outermost level (it belongs to no line of the tree). */
export type LineKind = 'group' | 'leaf' | 'own' | 'rest' | 'adjustment';

export interface VarLine extends SlotTotals {
  /** Unique: the path of the line. */
  key: string;
  kind: LineKind;
  depth: number;
  /** The level of the line; '' for an adjustment line. */
  level: string;
  /** The values from the outermost level down to this line. */
  path: string[];
}

interface Node {
  value: string;
  totals: SlotTotals;
  own: SlotTotals | null;
  children: Map<string, Node>;
}

const fold = (value: string): string => value.trim().toUpperCase();
const node = (value: string): Node => ({ value, totals: noTotals(), own: null, children: new Map() });

/** R-VAR-10: upper case compared code unit by code unit, whatever the regional settings; stable. */
export function sortedValues(values: readonly string[]): string[] {
  return values.map((value, index) => ({ value, index, key: fold(value) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.index - b.index)).map((item) => item.value);
}

/** The known values first, in their order, then the others sorted (R-VAR-10). */
export function knownFirst(values: readonly string[], known: readonly string[]): string[] {
  const rank = new Map(known.map((value, index) => [fold(value), index]));
  const first = values.filter((value) => rank.has(fold(value))).sort((a, b) => rank.get(fold(a))! - rank.get(fold(b))!);
  return [...first, ...sortedValues(values.filter((value) => !rank.has(fold(value))))];
}

function valueOf(entry: VarEntry, level: string): string {
  if (level === LINE_LEVEL) return entry.line;
  if (level === ITEM_LEVEL) return entry.onItem ? entry.item : '';
  return (entry.dims[level] ?? '').trim();
}

/**
 * R-VAR-09: the path of an entry. The line of the hierarchy is always a level
 * of its own ('' = none), kept only when every dimension between it and the
 * work item is filled; below it the path stops at the first level left empty.
 */
export function pathOf(config: TreeConfig, entry: VarEntry): string[] {
  const dimensions = config.levels.filter((level) => level !== LINE_LEVEL && level !== ITEM_LEVEL);
  const complete = dimensions.every((level) => valueOf(entry, level) !== '');
  const path: string[] = [];
  for (const level of config.levels) {
    const value = valueOf(entry, level);
    if (level === LINE_LEVEL) path.push(complete ? value : '');
    else if (value === '') break;
    else path.push(value);
  }
  return path;
}

const isIn = (values: readonly string[], value: string): boolean => values.some((candidate) => fold(candidate) === fold(value));

/** R-VAR-08..11: the lines of the table, in the order they are drawn. */
export function buildLines(entries: readonly VarEntry[], config: TreeConfig): VarLine[] {
  const root = node('');
  const adjustments = new Map<string, Node>();
  let rest: SlotTotals | null = null;
  const last = config.levels.length - 1;
  for (const slot of SLOTS) {
    for (const entry of entries) {
      if (entry.slot !== slot) continue;
      if (config.gate && !isIn(config.gate.known, entry.dims[config.gate.dimension] ?? '')) continue;
      if (config.adjustment && isIn(config.adjustment.values, entry.dims[config.adjustment.dimension] ?? '')) {
        const by = config.adjustment.by ? (entry.dims[config.adjustment.by] ?? '').trim() : '';
        let line = adjustments.get(fold(by));
        if (!line) adjustments.set(fold(by), (line = node(by)));
        line.totals[slot] += entry.amount;
        continue;
      }
      const path = pathOf(config, entry);
      if (path.length === 0) { (rest ??= noTotals())[slot] += entry.amount; continue; }
      let at = root;
      for (const value of path) {
        let child = at.children.get(fold(value));
        // The first spelling met names the line (R-VAR-12).
        if (!child) at.children.set(fold(value), (child = node(value)));
        child.totals[slot] += entry.amount;
        at = child;
      }
      // R-VAR-11: an amount that stops just above the last level is the own amount of its line.
      if (path.length === last && last > 0) (at.own ??= noTotals())[slot] += entry.amount;
    }
  }
  const lines: VarLine[] = [];
  const walk = (parent: Node, path: string[]): void => {
    const depth = path.length;
    const level = config.levels[depth];
    if (level === undefined) return;
    const values = [...parent.children.values()].map((child) => child.value);
    const ordered = config.order ? config.order(level, values) : sortedValues(values);
    if (depth === last && parent.own && values.length > 0) {
      lines.push({ key: [...path, '#own'].join('\u001f'), kind: 'own', depth, level, path: [...path], ...parent.own });
    }
    for (const value of ordered) {
      const child = parent.children.get(fold(value));
      if (!child) continue;
      const childPath = [...path, child.value];
      lines.push({ key: childPath.join('\u001f'), kind: depth < last ? 'group' : 'leaf', depth, level, path: childPath, ...child.totals });
      walk(child, childPath);
    }
  };
  walk(root, []);
  if (rest) lines.push({ key: '#rest', kind: 'rest', depth: 0, level: '', path: [], ...(rest as SlotTotals) });
  if (config.adjustment) {
    const values = [...adjustments.values()].map((line) => line.value);
    const ordered = config.adjustment.by && config.order ? config.order(config.adjustment.by, values) : sortedValues(values);
    for (const value of ordered) {
      const line = adjustments.get(fold(value));
      if (line) lines.push({ key: `#adjustment\u001f${line.value}`, kind: 'adjustment', depth: 0, level: '', path: [line.value], ...line.totals });
    }
  }
  return lines;
}

/** R-VAR-06: VAC = BAC - EAC (an overrun is negative); ETC = EAC - AC (negative: the actuals are above the estimate). */
export const varianceAtCompletion = (bac: Cents, eac: Cents): Cents => bac - eac;
export const estimateToComplete = (eac: Cents, ac: Cents): Cents => eac - ac;
