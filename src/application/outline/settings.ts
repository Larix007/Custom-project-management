// The options of the breakdown are configuration the user edits in the
// application: the scheme of the WBS codes (styles by level, separator,
// prefix, digits, first number), what a parent rolls up, which tiers are
// shown. One change = one gesture of the history, kept with the workspace
// over what the pack delivers.
import { ok, refused, type Result } from '../../domain/model/records';
import { OUTLINE_FEATURE, type OutlineOptions, type RollUpOptions, type WbsScheme } from '../../domain/outline/options';
import { outlineRefusal } from '../../domain/outline/messages';
import { schemeProblem } from '../../domain/outline/wbs';
import { outlineOptions, type OutlineServices } from './context';

export const OPTIONS_COMMAND = 'outline.options';

export interface OutlinePatch {
  wbs?: Partial<WbsScheme>;
  rollUp?: Partial<RollUpOptions>;
  /** The lines of the lower levels are nodes of the tree. */
  lines?: boolean;
  /** The groups of the project are shown even without an item. */
  showEmptyGroups?: boolean;
  /** The groups and the lines take a number in the codes. */
  numberTiers?: boolean;
}

/** Changes the options of the breakdown; refused whole when a value cannot be used. Every screen reads the new ones at once. */
export function updateOutlineOptions(services: OutlineServices, patch: OutlinePatch, label = 'Breakdown options'): Result<OutlineOptions> {
  const current = outlineOptions(services);
  if (!current) return refused(outlineRefusal('OUTLINE_NONE'));
  // An override replaces a whole option (one level deep): each one is written complete.
  const change: Record<string, unknown> = {};
  if (patch.wbs) {
    const wbs: WbsScheme = { ...current.wbs, ...patch.wbs };
    const problem = schemeProblem(wbs);
    if (problem) return refused(problem);
    change.wbs = wbs;
  }
  if (patch.rollUp) change.rollUp = { ...current.rollUp, ...patch.rollUp };
  if (patch.lines !== undefined) change.lines = patch.lines;
  if (patch.numberTiers !== undefined) change.numberTiers = patch.numberTiers;
  if (patch.showEmptyGroups !== undefined && current.group) change.group = { ...current.group, showEmpty: patch.showEmptyGroups };
  if (Object.keys(change).length === 0) return ok(current);
  const saved = services.config.updateOverrides((draft) => {
    const features = (draft.features ?? {}) as Record<string, Record<string, unknown>>;
    draft.features = { ...features, [OUTLINE_FEATURE]: { ...features[OUTLINE_FEATURE], ...change } };
  }, { label, command: OPTIONS_COMMAND });
  return saved.ok ? ok(outlineOptions(services)!) : saved;
}
