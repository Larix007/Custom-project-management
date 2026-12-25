// F-SCH-40 (Sch_LevelTypes.SetLevelTypes): what is said once the subset value
// of several lines was set: "N PN Level(s) set to <type|no type>." and the
// lines left out because they were deleted meanwhile. A small file of its
// own: the rule itself (massSubset, R-SCH-137) lives with the mass gestures.
/** `kept`: the lines that still exist - they all hold the value now, changed or not (Sch_LevelTypes counts them all). */
export interface SubsetOutcome { kept: number; skipped: readonly string[] }

type Say = (key: string, params?: Record<string, unknown>) => string;

/** `gone`: the entries of `skipped` that are bare ids (the line no longer exists and has no label left). */
export function subsetOutcomeText(outcome: SubsetOutcome, valueLabel: string, say: Say, gone: readonly string[] = []): { note: string; skipped?: string } {
  const note = say('work.subset.done', { count: outcome.kept, value: valueLabel.trim() === '' ? say('work.subset.noValue') : valueLabel });
  if (outcome.skipped.length === 0) return { note };
  const lines = outcome.skipped.map((label) => `- ${gone.includes(label) ? say('work.subset.gone') : label}`).join('\n');
  return { note, skipped: say('work.subset.skipped', { lines }) };
}
