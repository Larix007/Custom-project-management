// Restore Deleted: the labels of what can come back (R-APP-53) and the
// sentence that says what came back (R-APP-56). The rules of the restoration
// itself (candidates, refusals, cascade) are the store's (R-DAT-39..41).
import type { RestoreCandidate } from '../model/records';
import type { EntityDef } from '../model/schema';
import { recordTitle } from './policy';

export interface RestoreChoice {
  candidate: RestoreCandidate;
  /** "Project P1 - Name (deleted 2026-11-23 by J. Smith)", unique in the list. */
  label: string;
}

/** The label of one candidate, before it is made unique. */
export function restoreLabel(def: EntityDef | undefined, candidate: RestoreCandidate): string {
  const entityLabel = def?.label ?? candidate.entity;
  const title = def ? recordTitle(def, candidate.rec) : candidate.id;
  const day = candidate.deletedOn.slice(0, 10);
  const by = candidate.deletedBy.length > 0 ? ` by ${candidate.deletedBy}` : '';
  return `${entityLabel} ${title} (deleted ${day}${by})`;
}

/**
 * Dom_Deleted.UniqueLabel: the first label stays as it is, a second one that
 * reads the same (case aside) takes " #2", the third " #3"… `taken` remembers
 * the labels given, in lower case.
 */
export function uniqueLabel(label: string, taken: Set<string>): string {
  let candidate = label;
  for (let n = 2; taken.has(candidate.toLowerCase()); n += 1) candidate = `${label} #${n}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

/**
 * One choice per candidate, in the order given (the newest deletion first);
 * two labels that coincide are told apart by a number (R-APP-53).
 */
export function restoreChoices(
  candidates: readonly RestoreCandidate[], defOf: (entity: string) => EntityDef | undefined,
  labelOf: (def: EntityDef | undefined, candidate: RestoreCandidate) => string = restoreLabel,
): RestoreChoice[] {
  const taken = new Set<string>();
  return candidates.map((candidate) => ({ candidate, label: uniqueLabel(labelOf(defOf(candidate.entity), candidate), taken) }));
}

/** Number of rows that came back WITH the element (itself aside). */
export function restoredWith(restored: number): number {
  return Math.max(0, restored - 1);
}
