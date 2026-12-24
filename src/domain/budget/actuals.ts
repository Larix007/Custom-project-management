// The scenario typed one month at a time (the actuals): what counts as a
// change of amount, when a reason is due, the cells that hold several entries
// and the refusals of a write that would touch several months (Tracker
// Dom_BudgetActual, Dom_BudgetCell, Dom_ActualCorrection; R-BUD-09, 16..19, 22, 24, 25).
import type { Refusal } from '../model/records';
import type { MonthKey } from '../util/dates';
import { formatCents, type Cents } from '../util/money';
import { clean, truncate } from '../util/text';
import { structureKey, totalOf, type LedgerEntry } from './entries';
import { budgetRefusal } from './messages';
import type { BudgetOptions } from './options';
import { monthLabel, monthState, type PeriodRules } from './periods';

/** R-BUD-09: an amount typed, read: null for a blank (which deletes), cents otherwise. */
export type TypedAmount = Cents | null;

/** R-BUD-25: true when the amount really changes: blank against a number, or two amounts a cent apart. */
export const isAmountChange = (stored: TypedAmount | undefined, typed: TypedAmount | undefined): boolean => (stored ?? null) !== (typed ?? null);

export interface PeriodContext {
  /** The stored "closed through". */
  stored: unknown;
  current: MonthKey;
  rules?: PeriodRules;
}

/** R-BUD-25: a reason is due when an amount of a CLOSED month really changes. */
export function needsReason(oneMonth: boolean, month: MonthKey | null, stored: TypedAmount | undefined, typed: TypedAmount | undefined, period: PeriodContext): boolean {
  if (!oneMonth || !month) return false;
  return monthState(month, period.stored, period.current, period.rules) === 'closed' && isAmountChange(stored, typed);
}

/** R-BUD-22: a month to come takes no new amount; what it already holds can still be deleted. */
export function futureRefusal(scenario: string, oneMonth: boolean, month: MonthKey | null, deletion: boolean, period: PeriodContext, names?: readonly string[]): Refusal | null {
  if (!oneMonth || !month || deletion) return null;
  if (monthState(month, period.stored, period.current, period.rules) !== 'future') return null;
  return budgetRefusal('BUD_FUTURE_MONTH', { scenario, month: monthLabel(month, names), current: monthLabel(period.current, names) });
}

export interface FormWrite {
  scenario: string;
  oneMonth: boolean;
  month: MonthKey | null;
  amount: TypedAmount;
  /** The line the form writes to. */
  key: string;
  /** The entry the form was opened on, with its line. */
  old?: { key: string; month: MonthKey | null; amount: Cents };
  yearly?: boolean;
  spreads?: boolean;
}

/** R-BUD-19: the form writes one month of a one-month scenario: no yearly allocation, no spread, no change of month. */
export function oneMonthRefusal(write: FormWrite): Refusal | null {
  if (!write.oneMonth) return null;
  if (write.yearly) return budgetRefusal('BUD_ONE_MONTH_YEARLY', { scenario: write.scenario });
  if (write.spreads) return budgetRefusal('BUD_ONE_MONTH_SPREAD', { scenario: write.scenario });
  if (write.old?.month && write.month !== write.old.month) return budgetRefusal('BUD_KEEPS_MONTH', { scenario: write.scenario });
  return null;
}

/**
 * R-BUD-24: the periods against a write of the form: an entry that keeps its
 * line, month and amount is never refused; in a closed month an entry keeps
 * its line; a month to come takes nothing new.
 */
export function formPeriodRefusal(write: FormWrite, period: PeriodContext, names?: readonly string[]): Refusal | null {
  if (write.old) {
    if (write.old.key === write.key) {
      if (write.month === write.old.month && !isAmountChange(write.old.amount, write.amount)) return null;
    } else if (write.oneMonth && write.old.month && monthState(write.old.month, period.stored, period.current, period.rules) === 'closed') {
      return budgetRefusal('BUD_CLOSED_KEEPS_LINE', { scenario: write.scenario });
    }
  }
  return futureRefusal(write.scenario, write.oneMonth, write.month, false, period, names);
}

/** R-BUD-19: a column that adds up several months takes no amount of a one-month scenario. */
export function columnRefusal(scenario: string, oneMonth: boolean, monthColumn: boolean): Refusal | null {
  return oneMonth && !monthColumn ? budgetRefusal('BUD_ONE_MONTH_COLUMN', { scenario }) : null;
}

/** R-BUD-19: a paste (or a clearing) changes the amounts of one month, on one line or several. */
export function pasteRefusal(scenario: string, monthsChanged: number): Refusal | null {
  return monthsChanged > 1 ? budgetRefusal('BUD_ONE_MONTH_PASTE', { scenario }) : null;
}

/** R-BUD-17: the cells that hold more than one entry (line and month → count). */
export function entryCounts(options: BudgetOptions, entries: Iterable<LedgerEntry>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.hidden) continue;
    const key = `${structureKey(options, entry)}|${entry.month ?? ''}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** R-BUD-17: typing or pasting on a cell that holds several entries is refused: the form chooses the entry. */
export function splitRefusal(scenario: string, cell = ''): Refusal {
  return budgetRefusal('BUD_SPLIT_CELL', { scenario, cell: clean(cell) === '' ? 'This cell' : `Cell ${clean(cell)}`, variant: clean(cell) === '' ? 'cell' : 'paste' });
}

/** "1,250.00", or "(none)" for no amount. */
export const amountText = (amount: TypedAmount | undefined, none = '(none)'): string => (amount === null || amount === undefined ? none : formatCents(amount, { group: ',' }));

/** "1,250.00 (PO Number 4500012)" / "1,250.00 (no PO Number)". */
export function entryText(amount: TypedAmount | undefined, order: string | undefined, words: { order: string; noOrder: string }): string {
  const number = clean(order);
  return `${amountText(amount)} (${number !== '' ? `${words.order} ${number}` : words.noOrder})`;
}

/** R-BUD-16: what a cell already holds when an amount arrives on it, and what can be done. */
export interface HeldSituation {
  count: number;
  total: Cents;
  month: MonthKey | null;
  /** 'add' keeps what the cell holds beside the new entry; 'replace' is offered for a single entry only, never to an entry that moves. */
  choices: ('add' | 'replace' | 'cancel')[];
  first?: LedgerEntry;
}

export function heldSituation(held: readonly LedgerEntry[], moving: boolean): HeldSituation | null {
  if (held.length === 0) return null;
  return {
    count: held.length, total: totalOf(held), month: held[0]!.month,
    choices: held.length === 1 && !moving ? ['add', 'replace', 'cancel'] : ['add', 'cancel'],
    first: held[0],
  };
}

/** R-BUD-16: the entries of a cell as the picker lists them: "#1: 1,250.00 (PO Number X) - comment". */
export function entryChoices(held: readonly LedgerEntry[], comments: readonly string[], words: { order: string; noOrder: string }, maxComment = 50): string[] {
  return held.map((entry, i) => {
    let comment = clean((comments[i] ?? '').replace(/[\r\n]/g, ' '));
    if (comment.length > maxComment) comment = `${truncate(comment, maxComment).trim()}...`;
    return `#${i + 1}: ${entryText(entry.amount, entry.order, words)}${comment !== '' ? ` - ${comment}` : ''}`;
  });
}

/** R-BUD-18: the entry leaves the scope it was on (item or line) for a level above: asked before it moves. */
export function leavesScope(options: BudgetOptions, old: Pick<LedgerEntry, 'dims'>, next: Pick<LedgerEntry, 'dims'>): { from: string; to: string } | null {
  const scopes = options.ledger.dimensions.filter((dimension) => dimension.kind !== 'value');
  if (scopes.some((dimension) => clean(next.dims[dimension.key]) !== '')) return null;
  const from = [...scopes].reverse().find((dimension) => clean(old.dims[dimension.key]) !== '');
  if (!from) return null;
  const values = options.ledger.dimensions.filter((dimension) => dimension.kind === 'value');
  const to = [...values].reverse().find((dimension) => clean(next.dims[dimension.key]) !== '') ?? values[0]!;
  return { from: from.key, to: to.key };
}
