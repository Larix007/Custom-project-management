// Tiers 2 and 3 (Tracker Dom_GroupAdjust, V-271, V-276): a subtotal of the
// actual or the computed scenario typed for a month (a line, a type, a
// category), or a total of the project. Its lines add up to the base, the
// difference goes to its Adjustment line. Nothing is deduced: a cell that
// does not tell the type adjusts the reserved unknown type; a total of the
// project belongs to no line (TOTAL_LINE). Amounts are integer cents.
import type { ScenarioNature } from '../budget/options';
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { clean } from '../util/text';
import {
  isAdjustable, isAdjustmentCategory, isGroupEntry, isTotalAdjustment, isTotalLine, resolveType, same, storedType, TOTAL_LINE, type AdjEntry, type AdjustRules,
} from './model';

export type NodeRole = 'total' | 'rollup' | 'direct' | 'structure' | 'grouped' | 'adjust';

/** A row of the grid as the rules of the adjustments read it. */
export interface AdjNode {
  nature: ScenarioNature;
  role: NodeRole;
  /** The line of the row: '' for the level of the project, TOTAL_LINE inside the group of the totals. */
  line: string;
  /** '' when the row tells none. */
  type: string;
  category: string;
  /** On a 'grouped' row (a total by type and category of the whole project): true at the depth of a type. */
  typeDepth?: boolean;
}

/** R-BUD-62: a row of the group of the adjustments of the totals of the project. */
export const isTotalGroupRow = (node: AdjNode): boolean => isTotalLine(node.line);
export const isLineRow = (node: AdjNode): boolean => node.role === 'adjust';
/** R-BUD-54: a subtotal that takes a total typed. */
export const isTypedRollup = (node: AdjNode): boolean => node.role === 'rollup' && !isTotalGroupRow(node) && isAdjustable(node.nature);

/** R-BUD-54: a total of the project that takes a total typed: the total of the actual; a total by a known type, or by a known category of one. */
export function isTypedTotal(rules: AdjustRules, node: AdjNode): boolean {
  if (node.role === 'total') return node.nature === 'actual';
  if (node.role !== 'grouped' || !isAdjustable(node.nature) || resolveType(rules, node.type) === '') return false;
  return node.typeDepth === true || rules.categories.some((category) => same(category, node.category) && !isAdjustmentCategory(rules, category));
}

/** R-BUD-54: a total by type of the computed scenario is its total under that type (tier 1). */
export const isComputedTypeTotal = (rules: AdjustRules, node: AdjNode): boolean =>
  node.role === 'grouped' && node.nature === 'computed' && node.typeDepth === true && isTypedTotal(rules, node);

/** A row whose cells answer a typing with a rule of the adjustments rather than a locked cell. */
export function takesTyping(rules: AdjustRules, node: AdjNode): boolean {
  if (isTypedRollup(node) || isLineRow(node) || isTypedTotal(rules, node) || isTotalGroupRow(node)) return true;
  return node.role === 'grouped' && isAdjustable(node.nature);
}

/** The line a total typed in the row adjusts: none (TOTAL_LINE) for a total of the project. */
export const nodeLine = (node: AdjNode): string => (node.role === 'total' || node.role === 'grouped' ? TOTAL_LINE : node.line);
/** The category of its adjustment: its own, else the reserved one. */
export const nodeCategory = (rules: AdjustRules, node: AdjNode): string => (clean(node.category) === '' ? rules.adjustment : clean(node.category).toUpperCase());
/** The type the row counts: its own, else the filter on display, else every type (''). */
export const countedType = (rules: AdjustRules, node: AdjNode, filter: unknown): string => storedType(rules, node.type) || resolveType(rules, filter);

const ANY_TYPE = '*';

/** An entry of the scenario counts in a subtotal: never the adjustment of the computed total, never a type outside the vocabulary. */
function kindHolds(rules: AdjustRules, entry: AdjEntry, nature: ScenarioNature, type: string, category: string): boolean {
  if (entry.nature !== nature || isTotalAdjustment(entry)) return false;
  if (type === ANY_TYPE) { /* every type */ } else if (clean(type) !== '') {
    if (!same(entry.type, type)) return false;
  } else if (rules.types.length > 0 && storedType(rules, entry.type) === '') return false;
  return clean(category) === '' || same(entry.category, category);
}

export const nodeHolds = (rules: AdjustRules, entry: AdjEntry, nature: ScenarioNature, line: string, type: string, category: string): boolean =>
  kindHolds(rules, entry, nature, type, category) && same(entry.line, line);

/** R-BUD-57: what the cell of a node shows for a month: every entry it holds, its adjustments included. */
export function nodeTotal(rules: AdjustRules, entries: Iterable<AdjEntry>, nature: ScenarioNature, line: string, type: string, category: string, month: MonthKey): Cents {
  const everyLine = isTotalLine(line);
  let sum = 0;
  for (const entry of entries) {
    if (entry.month === null || entry.month !== month) continue;
    if (everyLine && clean(type) === '' && clean(category) === '') {
      if (kindHolds(rules, entry, nature, ANY_TYPE, '')) sum += entry.amount;
    } else if (everyLine) {
      if (kindHolds(rules, entry, nature, type, category)) sum += entry.amount;
    } else if (nodeHolds(rules, entry, nature, line, type, category)) sum += entry.amount;
  }
  return sum;
}

/** R-BUD-57: the adjustment the node already holds that month (rows typed twice add up). */
export function adjustmentAmount(rules: AdjustRules, entries: Iterable<AdjEntry>, nature: ScenarioNature, line: string, type: string, category: string, month: MonthKey): { amount: Cents; found: boolean; ids: string[] } {
  const held = { amount: 0, found: false, ids: [] as string[] };
  for (const entry of entries) {
    if (!isGroupEntry(entry) || entry.month !== month || !nodeHolds(rules, entry, nature, line, type, category)) continue;
    held.amount += entry.amount;
    held.found = true;
    if (entry.id) held.ids.push(entry.id);
  }
  return held;
}

export type Decision = 'write' | 'remove' | 'nothingToRemove' | 'notNeeded';

/** R-BUD-57: a blank, or the base itself, removes the adjustment; without one there is nothing to do. */
export function decision(blank: boolean, typed: Cents, base: Cents, exists: boolean): Decision {
  if (!blank && typed !== base) return 'write';
  return exists ? 'remove' : blank ? 'nothingToRemove' : 'notNeeded';
}

/**
 * R-BUD-56: the type a total typed adjusts: the one of the row (the unknown
 * included); else the filter on display; a total of the project then adjusts
 * the unknown type; a line adjusts the one type its entries hold in any
 * month, the unknown type when they hold several. A line that holds nothing
 * of the scenario is refused ('GRP_NO_TYPE').
 */
export function adjustedType(rules: AdjustRules, node: AdjNode, filter: unknown, entries: Iterable<AdjEntry>): { type: string; problem?: 'GRP_NO_TYPE' } {
  if (rules.types.length === 0) return { type: '' };
  const own = storedType(rules, node.type) || resolveType(rules, filter);
  if (own !== '') return { type: own };
  if (isTotalLine(nodeLine(node))) return { type: rules.unknown };
  let found = '';
  let several = false;
  for (const entry of entries) {
    if (!nodeHolds(rules, entry, node.nature, node.line, '', '')) continue;
    const type = storedType(rules, entry.type);
    if (same(type, rules.unknown)) several = true;
    else if (found === '') found = type;
    else if (!same(found, type)) several = true;
  }
  if (several) found = rules.unknown;
  return found === '' ? { type: '', problem: 'GRP_NO_TYPE' } : { type: found };
}

/**
 * R-BUD-56: a line whose type the cell does not tell (resolved unknown): its
 * unknown adjustment of that month is its own; without one, the adjustment
 * of one known type already there is the one changed, its type kept; two
 * known types are refused, their names given.
 */
export function settledType(rules: AdjustRules, node: AdjNode, filter: unknown, resolved: string, entries: Iterable<AdjEntry>, category: string, month: MonthKey): { type: string; kept: boolean; several?: string[] } {
  const line = nodeLine(node);
  if (rules.unknown === '' || !same(resolved, rules.unknown) || isTotalLine(line) || storedType(rules, node.type) !== '' || resolveType(rules, filter) !== '') return { type: resolved, kept: false };
  const listed: string[] = [];
  for (const entry of entries) {
    if (!isGroupEntry(entry) || entry.month !== month || !nodeHolds(rules, entry, node.nature, line, '', category)) continue;
    const type = storedType(rules, entry.type);
    if (same(type, rules.unknown)) return { type: resolved, kept: false };
    if (!listed.some((known) => same(known, type))) listed.push(type);
  }
  if (listed.length === 0) return { type: resolved, kept: false };
  return listed.length > 1 ? { type: '', kept: false, several: listed } : { type: listed[0]!, kept: true };
}

export type GroupProblem = 'GRP_NOT_ADJUSTABLE' | 'GRP_NEEDS_TYPE' | 'GRP_BAD_CATEGORY' | 'ADJ_NEEDS_MONTH' | 'ADJ_REASON_REQUIRED';

/** R-BUD-53: why an adjustment of a subtotal cannot be written, in the order of the Tracker. */
export function writeProblem(rules: AdjustRules, nature: ScenarioNature, type: unknown, category: unknown, month: MonthKey | null, reason: unknown, removing: boolean): GroupProblem | null {
  if (!isAdjustable(nature)) return 'GRP_NOT_ADJUSTABLE';
  if (rules.types.length > 0 && storedType(rules, type) === '') return 'GRP_NEEDS_TYPE';
  if (!isAdjustmentCategory(rules, category) && clean(category) !== '' && !rules.categories.some((known) => same(known, category))) return 'GRP_BAD_CATEGORY';
  if (!isAdjustmentCategory(rules, category) && clean(category) === '' && rules.adjustment !== '') return 'GRP_BAD_CATEGORY';
  if (month === null) return 'ADJ_NEEDS_MONTH';
  return !removing && clean(reason) === '' ? 'ADJ_REASON_REQUIRED' : null;
}

/** The total typed of a stored adjustment of a subtotal. */
export interface GroupTarget {
  nature: ScenarioNature;
  line: string;
  type: string;
  category: string;
  month: MonthKey;
  target: Cents;
}

/** An adjustment off target, as judged: what its place adds up to now. */
export interface OffTarget extends GroupTarget {
  total: Cents;
  /** Set when the adjustment may be that of the whole line: what the line adds up to, when it differs. */
  lineTotal: Cents | null;
  /** True when the total typed may be that of every type of its line (or of the project). */
  whole: boolean;
}

/**
 * R-BUD-61: is the total typed still what its place adds up to? An adjustment
 * without a category on a line may be the one of its type or of the whole
 * line (the cell did not always tell): it is on target when either adds up
 * to the total typed; the notice then names both.
 */
export function judge(rules: AdjustRules, target: GroupTarget, entries: readonly AdjEntry[]): OffTarget | null {
  const category = isAdjustmentCategory(rules, target.category) ? '' : clean(target.category);
  const unknown = rules.unknown !== '' && same(target.type, rules.unknown);
  const judged: OffTarget = { ...target, total: 0, lineTotal: null, whole: false };
  let off: boolean;
  if (isTotalLine(target.line)) {
    let type = target.type;
    if (unknown && category === '') { type = ''; judged.whole = true; }
    judged.total = nodeTotal(rules, entries, target.nature, target.line, type, category, target.month);
    off = judged.total !== target.target;
  } else {
    judged.total = nodeTotal(rules, entries, target.nature, target.line, target.type, category, target.month);
    off = judged.total !== target.target;
    if (category === '') {
      const lineSum = nodeTotal(rules, entries, target.nature, target.line, '', '', target.month);
      if (lineSum === target.target) off = false;
      if (unknown) judged.total = lineSum;
      judged.whole = true;
      if (lineSum !== judged.total) judged.lineTotal = lineSum;
    }
  }
  // C-BUD-32: beyond what cents count exactly, nothing is judged.
  if (![target.target, judged.total, judged.lineTotal ?? 0].every((value) => Number.isSafeInteger(value))) return null;
  return off ? judged : null;
}

/** R-BUD-61: the adjustments off target, by month (stable). */
export function offTargets(rules: AdjustRules, targets: readonly GroupTarget[], entries: readonly AdjEntry[]): OffTarget[] {
  const found: { judged: OffTarget; index: number }[] = [];
  targets.forEach((target, index) => {
    const judged = judge(rules, target, entries);
    if (judged) found.push({ judged, index });
  });
  return found.sort((a, b) => (a.judged.month < b.judged.month ? -1 : a.judged.month > b.judged.month ? 1 : a.index - b.index)).map((held) => held.judged);
}

/** F-BUD-31: a row shows the mark of an adjustment off target: its Adjustment line, its subtotal, its total. */
export function showsTarget(rules: AdjustRules, node: AdjNode, off: OffTarget, filter: unknown): boolean {
  if (node.nature !== off.nature || !(isLineRow(node) || isTypedRollup(node) || isTypedTotal(rules, node))) return false;
  if (!same(nodeLine(node), off.line) || !same(nodeCategory(rules, node), off.category === '' ? rules.adjustment : off.category)) return false;
  const counted = countedType(rules, node, filter);
  return counted === '' ? off.whole : same(counted, off.type);
}

/** The Adjustment line of a node holds this adjustment (R-BUD-53, the list of a cell). */
export function lineHolds(rules: AdjustRules, node: AdjNode, entry: AdjEntry, filter: unknown): boolean {
  if (!isLineRow(node) || !isGroupEntry(entry)) return false;
  if (resolveType(rules, filter) !== '' && !same(entry.type, filter)) return false;
  return nodeHolds(rules, entry, node.nature, node.line, node.type, node.category);
}

/** R-BUD-60: a paste that puts a value into a row of the adjustments changes its cell: the gesture is refused whole. */
export function isPastedTotal(rules: AdjustRules, node: AdjNode, shown: Cents | null, pasted: Cents | null | 'text'): boolean {
  if (!takesTyping(rules, node) || pasted === null) return false;
  return pasted === 'text' || pasted !== (shown ?? null);
}
