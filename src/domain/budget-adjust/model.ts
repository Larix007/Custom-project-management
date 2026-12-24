// The adjustments of totals (Tracker Dom_BudgetAdjust, Dom_GroupAdjust): what
// the three tiers share. An adjustment is a row of the ledger whose source
// carries the role 'adjustment'; it holds the difference between a total typed
// and what its lines add up to.
//   tier 1 (R-BUD-47): the total of the computed scenario, under every value
//     of the type dimension or one of them ('total');
//   tier 2 (R-BUD-53): a subtotal of the actual or the computed scenario: a
//     line, a type, a category ('group');
//   tier 3 (R-BUD-62): a total of the project, which belongs to no line: it is
//     read on the reserved key TOTAL_LINE, never stored (C-BUD-40).
// Nothing here names a value of a pack: the rules receive the vocabulary.
import { TOTAL_LINE, type ScenarioNature } from '../budget/options';
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { clean } from '../util/text';

/** C-BUD-40: the key of "no line at all" an adjustment of a total of the project is read on; never stored. */
export { TOTAL_LINE };

export type AdjustKind = 'total' | 'group';

/** An entry as the rules of the adjustments read it. */
export interface AdjEntry {
  id?: string;
  nature: ScenarioNature;
  type: string;
  category: string;
  /** The line it sits on: '' for the level of the project, TOTAL_LINE for a total of the project. */
  line: string;
  item: string;
  month: MonthKey | null;
  amount: Cents;
  /** Set on an adjustment: of the computed total, or of a subtotal / a total of the project. */
  adjustment?: AdjustKind;
}

/** The vocabulary of a workspace: the values the rules compare with. */
export interface AdjustRules {
  /** The values of the type dimension an adjustment is chosen among, in the order of their list (Tracker: MANAGED, CAPITAL). */
  types: readonly string[];
  /** The reserved type of what no cell tells ('' when the pack has none). */
  unknown: string;
  /** The reserved category of an adjustment that belongs to no category ('' when the pack has no category dimension). */
  adjustment: string;
  /** C-BUD-39: the scopes stored with an adjustment. */
  scopes: { all: string; group: string; total: string };
  /** The keys of the journal of corrections (C-BUD-40). */
  journal: { group: string; total: string };
  /** The values of the category dimension ('' is never one). */
  categories: readonly string[];
}

export const same = (a: unknown, b: unknown): boolean => clean(a).toUpperCase() === clean(b).toUpperCase();
const upper = (value: unknown): string => clean(value).toUpperCase();

/** A type an adjustment is chosen among ('' when it is not one). */
export function resolveType(rules: AdjustRules, value: unknown): string {
  return rules.types.find((type) => same(type, value)) ?? '';
}

/** R-BUD-53: the type a stored adjustment may carry: one of the vocabulary, or the reserved unknown. */
export function storedType(rules: AdjustRules, value: unknown): string {
  const known = resolveType(rules, value);
  if (known !== '') return known;
  return rules.unknown !== '' && same(rules.unknown, value) ? rules.unknown : '';
}

export const isAllScope = (rules: AdjustRules, scope: unknown): boolean => clean(scope) === '' || same(scope, rules.scopes.all);
export const isTotalScope = (rules: AdjustRules, scope: unknown): boolean => same(scope, rules.scopes.total);
export const isAdjustmentCategory = (rules: AdjustRules, category: unknown): boolean => rules.adjustment !== '' && same(category, rules.adjustment);
export const isAdjustable = (nature: ScenarioNature): boolean => nature === 'actual' || nature === 'computed';

/**
 * R-BUD-53: a stored adjustment row is one of a subtotal (or of a total of the
 * project) rather than the one of the computed total: always in the actual;
 * in the computed scenario when its scope says so, when it sits on a line, or
 * when it carries a real category. Never a snapshot.
 */
export function isGroupRow(rules: AdjustRules, nature: ScenarioNature, category: unknown, line: unknown, scope: unknown): boolean {
  if (nature === 'actual') return true;
  if (nature !== 'computed') return false;
  if (same(scope, rules.scopes.group) || same(scope, rules.scopes.total)) return true;
  return clean(line) !== '' || !isAdjustmentCategory(rules, category);
}

/** The line an adjustment is read on: TOTAL_LINE for the scope of a total of the project. */
export function entryLine(rules: AdjustRules, line: unknown, isAdjustment: boolean, scope: unknown): string {
  return isAdjustment && isTotalScope(rules, scope) ? TOTAL_LINE : clean(line);
}

export const rowLine = (rules: AdjustRules, line: unknown, scope: unknown): string => (isTotalScope(rules, scope) ? TOTAL_LINE : clean(line));
export const isTotalLine = (line: unknown): boolean => upper(line) === TOTAL_LINE;
/** C-BUD-39: the scope stored with the adjustment of a line. */
export const scopeOfLine = (rules: AdjustRules, line: unknown): string => (isTotalLine(line) ? rules.scopes.total : rules.scopes.group);
/** R-BUD-58: the key of its line in the journal of corrections, never the one of the amounts of a category. */
export const journalKeyOf = (rules: AdjustRules, line: unknown): string => (isTotalLine(line) ? rules.journal.total : rules.journal.group);
export const journalLineOf = (line: unknown): string => (isTotalLine(line) ? '' : clean(line));

export const isGroupEntry = (entry: AdjEntry): boolean => entry.adjustment === 'group';
export const isTotalAdjustment = (entry: AdjEntry): boolean => entry.adjustment === 'total';

/** R-BUD-47: one adjustment of the computed total per project, type and month. */
export function totalKey(project: string, type: string, month: MonthKey | null): string {
  return [upper(project), upper(type), month ?? ''].join('|');
}

/** R-BUD-53: one adjustment per project, scenario, type, category, line and month. */
export function groupKey(project: string, scenario: string, type: string, category: string, line: string, month: MonthKey | null): string {
  return [upper(project), upper(scenario), upper(type), upper(category), upper(line), month ?? ''].join('|');
}

/** The sum of amounts, in cents. */
export const sumOf = (entries: Iterable<AdjEntry>): Cents => {
  let total = 0;
  for (const entry of entries) total += entry.amount;
  return total;
};
