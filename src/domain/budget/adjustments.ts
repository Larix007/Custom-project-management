// The adjustment rows of the ledger, as every reader of the budget sees them
// (Tracker Dom_BudgetAdjust.IsAdjustmentEntry, Dom_GroupAdjust.IsGroupRow):
// which kind a stored row is, and where it sits in the rows of a grid. The
// rules of the gestures live in domain/budget-adjust.
import { ADJUSTMENT_LEAF, ADJUSTMENTS_LINE, TOTAL_LINE, type AdjustmentOptions, type BudgetOptions, type ScenarioNature } from './options';

const same = (a: unknown, b: unknown): boolean => String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();

/**
 * R-BUD-47, R-BUD-53: the adjustment of the total of the computed scenario
 * ('total'), or of a subtotal / a total of the project ('group'): always in
 * the actual; in the computed scenario when its scope says so, when it sits
 * on a line or when it carries a real category. Never a snapshot (null).
 */
export function adjustmentKind(adjustments: AdjustmentOptions, nature: ScenarioNature, reservedCategory: boolean, line: string, scope: unknown): 'total' | 'group' | null {
  if (nature === 'actual') return 'group';
  if (nature !== 'computed') return null;
  if (same(scope, adjustments.scopes.group) || same(scope, adjustments.scopes.total)) return 'group';
  return line !== '' || !reservedCategory ? 'group' : 'total';
}

/**
 * Where an adjustment sits in the rows: the one of a subtotal is a leaf of
 * its own after the items of its level (ADJUSTMENT_LEAF); the one of a total
 * of the project belongs to no line (TOTAL_LINE, C-BUD-40: never stored); the
 * one of the computed total sits beside the lines, last (ADJUSTMENTS_LINE).
 */
export function placedDims(options: BudgetOptions, kind: 'total' | 'group', dims: Record<string, string>, scope: unknown): Record<string, string> {
  const placed = { ...dims };
  if (!options.adjustments) return placed;
  const item = options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  const line = options.ledger.dimensions.find((dimension) => dimension.kind === 'line');
  // The adjustment of the computed total belongs to no line, the level of the project included: no subtotal counts it but the total.
  if (kind === 'total') { if (line) placed[line.key] = ADJUSTMENTS_LINE; return placed; }
  if (item) placed[item.key] = ADJUSTMENT_LEAF;
  if (line && same(scope, options.adjustments.scopes.total)) placed[line.key] = TOTAL_LINE;
  return placed;
}

/**
 * The copy of an adjustment of the computed total kept in a snapshot (its
 * reserved category, no line, no item) sits where the adjustment itself does:
 * beside the lines, so the level of the project does not count it either.
 */
export function placedSnapshot(options: BudgetOptions, reservedCategory: boolean, dims: Record<string, string>): Record<string, string> {
  const item = options.ledger.dimensions.find((dimension) => dimension.kind === 'item');
  const line = options.ledger.dimensions.find((dimension) => dimension.kind === 'line');
  if (!options.adjustments || !reservedCategory || !line || (dims[line.key] ?? '') !== '' || (item && (dims[item.key] ?? '') !== '')) return dims;
  return { ...dims, [line.key]: ADJUSTMENTS_LINE };
}
