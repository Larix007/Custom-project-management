// The cost measures of the report (R-VAR-14, R-VAR-18..20): the indicators by
// level, what is still available once the open commitments are counted, the
// original budget and the changes approved since. A share whose denominator
// is zero or negative stays EMPTY: nothing is divided by zero, and a share of
// a negative amount would read with the wrong sign.
import type { Cents } from '../util/money';
import { noTotals, type SlotTotals, type VarEntry, type VersionInfo } from './entries';
import { frac, type Frac } from './frac';

/** One level of the indicators and of the earned value: the project ('' key), then the values of the level dimension. */
export interface IndicatorLevel extends SlotTotals {
  /** '' for the project. */
  key: string;
}

/** R-VAR-14: the project (every entry), then each level value that carries at least one entry. */
export function indicators(entries: readonly VarEntry[], dimension: string | undefined, values: readonly string[]): IndicatorLevel[] {
  const sums = new Map<string, SlotTotals>([['', noTotals()]]);
  for (const entry of entries) {
    sums.get('')![entry.slot] += entry.amount;
    const key = dimension ? (entry.dims[dimension] ?? '').trim().toUpperCase() : '';
    if (key === '') continue;
    let sum = sums.get(key);
    if (!sum) sums.set(key, (sum = noTotals()));
    sum[entry.slot] += entry.amount;
  }
  const levels: IndicatorLevel[] = [{ key: '', ...sums.get('')! }];
  for (const value of values) {
    const sum = sums.get(value.trim().toUpperCase());
    if (sum) levels.push({ key: value, ...sum });
  }
  return levels;
}

/** R-VAR-14: numerator / denominator; EMPTY (null) when the denominator is zero or negative. */
export const shareOf = (numerator: Cents, denominator: Cents): Frac | null => frac(numerator, denominator);
export const spentShare = (level: SlotTotals): Frac | null => shareOf(level.actual, level.baseline);
export const eacSpentShare = (level: SlotTotals): Frac | null => shareOf(level.actual, level.forecast);
export const vacShare = (level: SlotTotals): Frac | null => shareOf(level.baseline - level.forecast, level.baseline);

/** R-VAR-18: Available = BAC - AC - open commitments; Left to commit = EAC - AC - open commitments. */
export const availableBudget = (bac: Cents, ac: Cents, open: Cents): Cents => bac - ac - open;
export const leftToCommit = (eac: Cents, ac: Cents, open: Cents): Cents => eac - ac - open;

const isApplied = (version: VersionInfo): boolean => version.state === 'current' || version.state === 'superseded';

/** R-VAR-19: the lowest number from 1 that was applied (in force or superseded); 0 when none: a draft never was. */
export function originalVersion(versions: readonly VersionInfo[]): number {
  return versions.reduce((lowest, version) => (isApplied(version) && version.number >= 1 && (lowest === 0 || version.number < lowest) ? version.number : lowest), 0);
}

export const isAppliedVersion = (versions: readonly VersionInfo[], number: number): boolean => versions.some((version) => version.number === number && isApplied(version));

/** R-VAR-20: the versions applied after the original one, up to the version of reference. */
export function revisionCount(versions: readonly VersionInfo[], original: number, reference: number): number {
  if (original <= 0) return 0;
  return versions.filter((version) => isApplied(version) && version.number > original && version.number <= reference).length;
}

export interface BudgetChanges {
  /** 0: no version was ever applied. */
  originalVersion: number;
  originalBudget: Cents | null;
  referenceVersion: number;
  referenceApplied: boolean;
  revisions: number;
}

export const noBudgetChanges = (): BudgetChanges => ({ originalVersion: 0, originalBudget: null, referenceVersion: 0, referenceApplied: false, revisions: 0 });

/** R-VAR-19, R-VAR-20: the original budget and how many revisions lead to the version of reference. */
export function budgetChanges(versions: readonly VersionInfo[], reference: number, originalBac: Cents): BudgetChanges {
  const original = originalVersion(versions);
  return {
    originalVersion: original, originalBudget: original > 0 ? originalBac : null, referenceVersion: reference,
    referenceApplied: isAppliedVersion(versions, reference), revisions: revisionCount(versions, original, reference),
  };
}

/** R-VAR-20: BAC of the version of reference - original budget; EMPTY without an original version or when the reference is older. */
export function approvedChanges(changes: BudgetChanges, referenceBac: Cents): Cents | null {
  if (changes.originalBudget === null || changes.referenceVersion < changes.originalVersion) return null;
  return referenceBac - changes.originalBudget;
}

/** R-VAR-20: how the approved changes are explained. */
export type ChangesWording = 'none' | 'applied' | 'draft';
export const changesWording = (changes: BudgetChanges): ChangesWording => (changes.originalBudget === null || changes.referenceVersion < changes.originalVersion ? 'none' : changes.referenceApplied ? 'applied' : 'draft');
