// The entries of the ledger: what makes one valid, the level it sits at, and
// the rule that a scenario holds ONE level of detail per top value and month
// (Tracker Dom_BudgetTree: EntryProblem, Granularity, OverlapProblem,
// ConflictProblem; R-BUD-05..07, R-DAT-95). The dimensions come from the pack.
import type { ListLookup } from '../model/reading';
import type { Refusal } from '../model/records';
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { clean } from '../util/text';
import { budgetRefusal } from './messages';
import type { BudgetOptions, LedgerDimension } from './options';

/** An entry as the rules read it: every dimension by its key ('' when not held). */
export interface LedgerEntry {
  id?: string;
  scenario: string;
  dims: Record<string, string>;
  /** Null: the part without a date of a computed or snapshot scenario. */
  month: MonthKey | null;
  amount: Cents;
  version?: string;
  order?: string;
  /** The entry of a deleted item or line: neither shown nor summed, still in the way (R-BUD-15). */
  hidden?: boolean;
  /** Set on an adjustment row: the one of the total of the computed scenario, or of a subtotal (R-BUD-47, R-BUD-53). */
  adjustment?: 'total' | 'group';
}

const held = (entry: Pick<LedgerEntry, 'dims'>, dimension: LedgerDimension): string => clean(entry.dims[dimension.key]);

/** R-BUD-07 / R-DAT-95: the level of an entry: its deepest dimension held (an item wins over a line). */
export function granularity(options: BudgetOptions, entry: Pick<LedgerEntry, 'dims'>): number {
  const dimensions = options.ledger.dimensions;
  for (let i = dimensions.length - 1; i > 0; i--) if (held(entry, dimensions[i]!) !== '') return i;
  return 0;
}

export const granularityKey = (options: BudgetOptions, entry: Pick<LedgerEntry, 'dims'>): string => options.ledger.dimensions[granularity(options, entry)]!.key;

/**
 * R-BUD-06: what is wrong with an entry, in the order of the original: the
 * scenario, the top dimension (required), the values of the lists, an item AND
 * a line, a dimension without the values above it, the month.
 */
export function entryProblem(options: BudgetOptions, lists: ListLookup, entry: Pick<LedgerEntry, 'scenario' | 'dims' | 'month'>, scenarioLabel: string): Refusal | null {
  const { scenarios, ledger } = options;
  if (lists.resolve(scenarios.list, entry.scenario) === undefined) {
    return budgetRefusal('BUD_SCENARIO_INVALID', { label: scenarioLabel, value: entry.scenario }, { field: ledger.fields.scenario });
  }
  const values = ledger.dimensions.filter((dimension) => dimension.kind === 'value');
  for (const [i, dimension] of values.entries()) {
    const value = held(entry, dimension);
    if (value === '') {
      if (i === 0) return budgetRefusal('BUD_DIM_REQUIRED', { label: dimension.label, variant: dimension.key }, { field: dimension.field });
      continue;
    }
    const known = dimension.list ? lists.resolve(dimension.list, value) : value;
    const reserved = dimension.list && known !== undefined && lists.hasRole(dimension.list, known, 'reserved');
    if (known === undefined || reserved) return budgetRefusal('BUD_DIM_INVALID', { label: dimension.label, value, variant: dimension.key }, { field: dimension.field });
  }
  const scopes = ledger.dimensions.filter((dimension) => dimension.kind !== 'value' && held(entry, dimension) !== '');
  if (scopes.length > 1) {
    const item = scopes.find((dimension) => dimension.kind === 'item') ?? scopes[1]!;
    const line = scopes.find((dimension) => dimension !== item)!;
    return budgetRefusal('BUD_SCOPE_BOTH', { item: item.label, line: line.label });
  }
  for (const scope of scopes) {
    const missing = values.find((dimension) => held(entry, dimension) === '');
    if (missing) return budgetRefusal('BUD_DIM_NEEDS', { label: missing.label, lower: scope.label, variant: scope.key }, { field: missing.field });
  }
  if (!entry.month) return budgetRefusal('BUD_MONTH_REQUIRED', {}, { field: ledger.fields.month });
  return null;
}

const upper = (text: string | undefined): string => clean(text).toUpperCase();

/** R-BUD-05: the line of an entry: its scenario and every dimension. */
export function structureKey(options: BudgetOptions, entry: Pick<LedgerEntry, 'scenario' | 'dims'>): string {
  return [upper(entry.scenario), ...options.ledger.dimensions.map((dimension) => upper(entry.dims[dimension.key]))].join('|');
}

/** The line without its scenario (the same line of another scenario). */
export function lineKeyOf(options: BudgetOptions, dims: Record<string, string>): string {
  return options.ledger.dimensions.map((dimension) => upper(dims[dimension.key])).join('|');
}

/** R-BUD-05: the cell of an entry: its line, its month and its version. */
export function businessKey(options: BudgetOptions, entry: LedgerEntry): string {
  return `${structureKey(options, entry)}|${entry.month ?? ''}|v${clean(entry.version)}`;
}

/** The same scenario, top value, version and month: where one level only may hold amounts. */
export function sameSlot(options: BudgetOptions, a: LedgerEntry, b: LedgerEntry): boolean {
  const top = options.ledger.dimensions[0]!;
  return upper(a.scenario) === upper(b.scenario) && upper(a.dims[top.key]) === upper(b.dims[top.key])
    && clean(a.version) === clean(b.version) && (a.month ?? '') === (b.month ?? '');
}

/**
 * R-BUD-07: why two entries of the same slot cannot coexist: one sits at the
 * top level; or they share every value both hold below it and sit at two
 * different levels. Null when they can.
 */
export function overlapProblem(options: BudgetOptions, candidate: LedgerEntry, existing: LedgerEntry): Refusal | null {
  const dimensions = options.ledger.dimensions;
  const top = dimensions[0]!;
  const a = granularity(options, candidate);
  const b = granularity(options, existing);
  if (a === 0 || b === 0) return a === b ? null : budgetRefusal('BUD_OVERLAP_TOP', { top: top.label });
  if (a === b) return null;
  const shared = dimensions.filter((dimension, i) => i > 0 && dimension.kind === 'value');
  for (const dimension of shared) {
    const mine = upper(candidate.dims[dimension.key]);
    const theirs = upper(existing.dims[dimension.key]);
    if (mine !== '' && theirs !== '' && mine !== theirs) return null;
  }
  const first = dimensions[Math.min(a, b)]!;
  const second = dimensions[Math.max(a, b)]!;
  const named = shared[0];
  return budgetRefusal('BUD_OVERLAP', {
    upper: first.label, lower: second.label, top: top.label, shared: named?.label ?? '', value: named ? clean(candidate.dims[named.key]) : '',
    variant: `${first.key}_${second.key}`,
  });
}

export interface Conflict {
  refusal: Refusal;
  /** The entry in the way; hidden when it belongs to a deleted record (R-BUD-15). */
  with: LedgerEntry;
}

/** R-BUD-07, R-BUD-15: the first entry of the slot that cannot coexist with the candidate, hidden ones included. */
export function conflictProblem(options: BudgetOptions, candidate: LedgerEntry, entries: Iterable<LedgerEntry>): Conflict | null {
  const own = structureKey(options, candidate);
  for (const entry of entries) {
    if (candidate.id !== undefined && entry.id === candidate.id) continue;
    if (!sameSlot(options, candidate, entry) || structureKey(options, entry) === own) continue;
    const problem = overlapProblem(options, candidate, entry);
    if (problem) return { refusal: problem, with: entry };
  }
  return null;
}

/** The entries of a cell: the same line and month (a one-month scenario may hold several, R-BUD-16). */
export function heldEntries(options: BudgetOptions, entries: Iterable<LedgerEntry>, probe: Pick<LedgerEntry, 'scenario' | 'dims' | 'month'>): LedgerEntry[] {
  const wanted = structureKey(options, probe);
  const found: LedgerEntry[] = [];
  for (const entry of entries) if (!entry.hidden && structureKey(options, entry) === wanted && (entry.month ?? '') === (probe.month ?? '')) found.push(entry);
  return found;
}

export const totalOf = (entries: Iterable<Pick<LedgerEntry, 'amount'>>): Cents => {
  let total = 0;
  for (const entry of entries) total += entry.amount;
  return total;
};

/** R-BUD-10: the top value an entry takes when none is given: the one its line already carries in any month. */
export function inferTopValue(options: BudgetOptions, entries: Iterable<LedgerEntry>, dims: Record<string, string>): string | undefined {
  const [top, ...rest] = options.ledger.dimensions;
  for (const entry of entries) {
    if (rest.every((dimension) => upper(entry.dims[dimension.key]) === upper(dims[dimension.key])) && clean(entry.dims[top!.key]) !== '') return entry.dims[top!.key];
  }
  return undefined;
}

/**
 * R-BUD-04: the value of a list a label suggests: upper case, spaces and
 * hyphens as "_"; the same name; else a name included one way or the other
 * (4 characters at least, the singular of the value too), in the order of the
 * list. '' when nothing fits.
 */
export function suggestValue(label: unknown, candidates: readonly string[]): string {
  const name = clean(label).toUpperCase().replace(/[\s-]+/g, '_');
  if (name === '') return '';
  const exact = candidates.find((candidate) => candidate.toUpperCase() === name);
  if (exact) return exact;
  const overlap = (a: string, b: string): boolean => a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a));
  for (const candidate of candidates) {
    const value = candidate.toUpperCase();
    const singular = value.length > 4 && value.endsWith('S') ? value.slice(0, -1) : value;
    if (overlap(name, value) || overlap(name, singular)) return candidate;
  }
  return '';
}
