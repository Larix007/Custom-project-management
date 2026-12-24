// The revisions of an approved baseline (port of the version rules of
// Dom_Baseline): a version is a draft, in force, or superseded; per project
// at most one draft and one in force. Pure: the versions are given as their
// number and their state, read from the roles of the status list of the pack.
import { msg, type PlanMessage } from './messages';

export type VersionState = 'draft' | 'current' | 'superseded';
export interface Version { number: number; state: VersionState }

/** R-PLN-34: the highest number ever given + 1 (drafts and superseded included, never given again). */
export const nextNumber = (versions: readonly Version[]): number => versions.reduce((highest, version) => Math.max(highest, version.number), 0) + 1;

const numberOf = (versions: readonly Version[], state: VersionState): number => versions.find((version) => version.state === state)?.number ?? 0;
export const draftNumber = (versions: readonly Version[]): number => numberOf(versions, 'draft');
export const currentNumber = (versions: readonly Version[]): number => numberOf(versions, 'current');
/** R-PLN-34: the draft, else the version in force, else 0. */
export const activeNumber = (versions: readonly Version[]): number => draftNumber(versions) || currentNumber(versions);

/** R-PLN-40: the two most recent numbers; null when there are fewer than two versions. */
export function latestPair(versions: readonly Version[]): { previous: number; current: number } | null {
  const numbers = [...new Set(versions.map((version) => version.number))].sort((a, b) => b - a);
  return numbers.length >= 2 ? { previous: numbers[1]!, current: numbers[0]! } : null;
}

/** R-PLN-35: Start Revision is refused while a draft is open. */
export const startProblem = (versions: readonly Version[]): PlanMessage | null => (draftNumber(versions) > 0 ? msg('RV_ALREADY_OPEN') : null);

/** R-PLN-35: what the window of Start Revision says. */
export function startQuestion(versions: readonly Version[]): PlanMessage {
  const active = activeNumber(versions);
  return active === 0 ? msg('RV_START_FIRST', { next: nextNumber(versions) }) : msg('RV_START_NEXT', { active, next: nextNumber(versions) });
}

/** R-PLN-35: Update Draft from Forecast needs an open revision. */
export const updateProblem = (versions: readonly Version[]): PlanMessage | null => (draftNumber(versions) === 0 ? msg('RV_NONE_OPEN_START') : null);

/** R-PLN-35: Apply Revision needs a draft. */
export function applyProblem(versions: readonly Version[]): PlanMessage | null {
  if (activeNumber(versions) === 0) return msg('RV_NONE_OPEN');
  return draftNumber(versions) === 0 ? msg('RV_ALREADY_APPROVED') : null;
}

/** R-PLN-35: the approver is required. */
export const approverProblem = (approvedBy: unknown): PlanMessage | null => (String(approvedBy ?? '').trim() === '' ? msg('RV_APPROVER') : null);

export const discardProblem = (versions: readonly Version[]): PlanMessage | null => (draftNumber(versions) === 0 ? msg('RV_NONE_OPEN') : null);

/**
 * R-PLN-36: where a write of the baseline goes: the draft; refused when a version is in force
 * without a draft; with no version at all the write opens the first draft itself.
 */
export function writeVersion(versions: readonly Version[]): { version: number; needsDraft: boolean; problem: PlanMessage | null } {
  const draft = draftNumber(versions);
  if (draft > 0) return { version: draft, needsDraft: false, problem: null };
  const current = currentNumber(versions);
  if (current > 0) return { version: 0, needsDraft: false, problem: msg('RV_APPROVED_LOCKED', { version: current }) };
  return { version: nextNumber(versions), needsDraft: true, problem: null };
}

/** R-PLN-35: a version chosen for display is read-only for the baseline and for the gestures of a revision. */
export const chosenVersionProblem = (chosenVersion: number, writesBaseline = true): PlanMessage | null => (chosenVersion > 0 && writesBaseline ? msg('RV_CHOSEN') : null);

/** R-PLN-40: why there is nothing to compare (fewer than two versions). */
export const nothingToCompare = (onlyNumber: number): PlanMessage => (onlyNumber === 0 ? msg('RV_NOTHING_NONE') : msg('RV_NOTHING_ONE', { version: onlyNumber }));
