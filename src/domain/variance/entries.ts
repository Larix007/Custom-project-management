// What the variance report reads (R-VAR-01..07): the amounts of a project in
// three slots — the budget of reference (BAC), the estimate at completion
// (EAC) and the actual (AC) — the version of reference, and the actuals of
// cancelled work items, which stay in the estimate (R-VAR-05).
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';

export type Slot = 'baseline' | 'forecast' | 'actual';
/** R-VAR-08: the union of the lines is read in this order. */
export const SLOTS: readonly Slot[] = ['baseline', 'forecast', 'actual'];

export interface VarEntry {
  slot: Slot;
  /** The values of the dimensions of the ledger, by key. */
  dims: Record<string, string>;
  /** The line of the hierarchy the entry sits on: its own, else the one of its work item; '' for none. */
  line: string;
  /** The work item the entry is tied to; '' for none. */
  item: string;
  /** The entry sits on its work item itself, not on a line above it (R-VAR-08). */
  onItem: boolean;
  month: MonthKey | null;
  amount: Cents;
  /** The number of the purchase order an actual cites, in its comparison form; '' for none. */
  order: string;
}

export interface SlotTotals {
  baseline: Cents;
  forecast: Cents;
  actual: Cents;
}

export const noTotals = (): SlotTotals => ({ baseline: 0, forecast: 0, actual: 0 });

/** R-VAR-07: the totals of the project come from the entries themselves, drawn or not. */
export function totalsOf(entries: readonly VarEntry[]): SlotTotals {
  const totals = noTotals();
  for (const entry of entries) totals[entry.slot] += entry.amount;
  return totals;
}

export type VersionState = 'draft' | 'current' | 'superseded';
export interface VersionInfo {
  number: number;
  state: VersionState;
}

/** R-VAR-02: the draft first, else the version in force, else 0. */
export function activeVersion(versions: readonly VersionInfo[]): number {
  return versions.find((version) => version.state === 'draft')?.number ?? versions.find((version) => version.state === 'current')?.number ?? 0;
}

export interface Reference {
  version: number;
  /** The version asked for is unknown: the number that was asked, to be said (R-VAR-02). */
  unknown?: number;
}

/**
 * R-VAR-02: the version the report compares with: the one chosen when the
 * project has it; else the version in force; else the draft of a first
 * baseline; 0 when the project has none.
 */
export function referenceVersion(chosen: number, versions: readonly VersionInfo[]): Reference {
  const fallback = versions.find((version) => version.state === 'current')?.number ?? activeVersion(versions);
  if (chosen > 0) return versions.some((version) => version.number === chosen) ? { version: chosen } : { version: fallback, unknown: chosen };
  return { version: fallback };
}

/** The highest version number that reads (Dom_BudgetFilters.VERSION_PROBLEM: "from 1 to 9999"). */
export const VERSION_MAX = 9999;

/** R-VAR-01: a version number typed or stored: a whole number from 1 to 9999, else 0 (the active one). */
export function chosenVersion(value: unknown): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' && /^\s*\d+\s*$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(number) && number >= 1 && number <= VERSION_MAX ? number : 0;
}

/**
 * R-VAR-05: an actual of a cancelled work item stays in the estimate at
 * completion: a copy of it in the forecast slot, on the same line of the
 * tree, without its order nor its month. Returns the entries with the copies
 * and their sum; the entries given are left as they are.
 */
export function withCancelledActuals(entries: readonly VarEntry[], isCancelled: ((item: string) => boolean) | null): { entries: readonly VarEntry[]; added: Cents } {
  if (!isCancelled) return { entries, added: 0 };
  const copies: VarEntry[] = [];
  let added = 0;
  for (const entry of entries) {
    if (!isCancelledActual(entry, isCancelled)) continue;
    copies.push({ ...entry, slot: 'forecast', month: null, order: '' });
    added += entry.amount;
  }
  return copies.length === 0 ? { entries, added: 0 } : { entries: [...entries, ...copies], added };
}

/** R-VAR-05: an actual tied to a work item that is cancelled. */
export const isCancelledActual = (entry: VarEntry, isCancelled: ((item: string) => boolean) | null): boolean =>
  entry.slot === 'actual' && entry.onItem && entry.item !== '' && !!isCancelled && isCancelled(entry.item);

/** R-VAR-19: the total of the budget of reference among entries. */
export const baselineTotal = (entries: readonly VarEntry[]): Cents => entries.reduce((total, entry) => (entry.slot === 'baseline' ? total + entry.amount : total), 0);
