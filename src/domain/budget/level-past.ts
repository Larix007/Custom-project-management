// R-SCH-57, R-SCH-58: in a change of level of a type, the PAST stays on the
// old item, the present and the future go to the new one; the baseline is
// never touched. Port of Dom_LevelPast.bas (pure; oracles Tst_LevelConvert).
//   - The past: the months before the current month. An item is CUT, never its
//     months: `cutCost` gives what its past months carry (kept on it) and the
//     rest (converted). The old one keeps that past as its cost, its window
//     ending at the end of last month (`boundWindow`); the new one takes the
//     rest from the current month on (`leadFromMonth`). Both spread their whole
//     cost, so their totals add up to the cent.
//   - An old item with a past (a typed entry, a correction of a closed month, a
//     forecast in a past month) is kept and closed, never deleted nor cancelled:
//     `keptNote` heads its comments, `isKept` knows it again.
//   - A new item that already has a forecast in the past months, or one kept
//     cancelled, cannot take a part (`targetRefusal`); a window whose own lead
//     time is a text cannot be cut (`textLeadBlocks`, `textLeadRefusal`).
// Amounts are in cents; the sentences are written in the comments of the
// items, in the words of the pack (`PastWords`).
import type { StatusContext } from '../work/status';
import { isCancelled, isClosed, isDone } from '../work/status';
import { effectiveLead, hasTextLead } from '../work/dates';
import { addDays, diffDays, monthKey, monthStart, parseDate, type IsoDate, type MonthKey } from '../util/dates';
import { formatCents, type Cents } from '../util/money';
import { clean, textOf } from '../util/text';
import { itemAmounts, monthsTotal, windowOf, type MonthAmount } from './forecast';
import type { SpreadKind } from './spread';

/** The head of the notes the cut writes. */
export const PAST_HEAD = 'Change of level';
const keptHead = (head: string): string => `${head}: closed`;

/**
 * What the sentences name: the head of the notes, the words of the two closed states, and the nouns of the workspace
 * (an item, several, the list of its types) - the engine says "item"; a workspace says "activity", "Activity Types".
 */
export interface PastWords { head?: string; completed?: string; cancelled?: string; item?: string; items?: string; types?: string }
const headOf = (words?: PastWords): string => words?.head ?? PAST_HEAD;
const itemOf = (words?: PastWords): string => words?.item ?? 'item';

/** An amount as "1,234.50". */
export const amountText = (amount: Cents): string => formatCents(amount, { group: ',', decimal: '.' });

/** The current month, its first day. */
export const thisMonth = (today: IsoDate): IsoDate => monthStart(today);

/** The last day of the month before `currentMonth`: where the past ends. */
export const pastEnd = (currentMonth: IsoDate): IsoDate => addDays(monthStart(currentMonth), -1);

/** What a forecast puts in the months before `currentMonth`; the not dated is never past. */
export function pastAmount(months: readonly MonthAmount[], currentMonth: IsoDate): Cents {
  const first: MonthKey = monthKey(monthStart(currentMonth));
  return months.reduce((sum, item) => (item.month < first ? sum + item.amount : sum), 0);
}

export interface CutInput {
  /** False for a cancelled item: it has no forecast. */
  counts: boolean;
  cost: Cents | null | undefined;
  kind: SpreadKind;
  end: unknown;
  lead: unknown;
  defaultLead: unknown;
  countsRemainingDays?: boolean;
}
export interface Cut { total: Cents; past: Cents; converted: Cents }

const windowDays = (input: Pick<CutInput, 'end' | 'lead' | 'defaultLead'>) => windowOf(input.end, effectiveLead(input.lead, input.defaultLead));

/**
 * The cut of one item, by its forecast as the budget computes it (no manual line: a manual spread
 * is refused before): total, what it counts in all; past, what its months before `currentMonth`
 * carry; converted = total - past. All 0 for a cancelled one or without a cost.
 */
export function cutCost(input: CutInput, currentMonth: IsoDate): Cut {
  const spread = itemAmounts({
    counts: input.counts, cost: input.cost, kind: input.kind, end: input.end, leadDays: effectiveLead(input.lead, input.defaultLead), countsRemainingDays: input.countsRemainingDays,
  });
  const total = monthsTotal(spread.months) + spread.notDated;
  const past = pastAmount(spread.months, currentMonth);
  return { total, past, converted: total - past };
}

export interface BoundWindow { end: IsoDate; lead: number; start: IsoDate }

/**
 * The window of an old item kept, ended at the end of last month: when its end is in `currentMonth`
 * or later, the last day of the month before and the lead time that keeps the start of its window
 * (0 when that start is later). Null without an end, with an own lead time that is a text (left as
 * it is), or a window that already ends before `currentMonth`.
 */
export function boundWindow(end: unknown, lead: unknown, defaultLead: unknown, currentMonth: IsoDate): BoundWindow | null {
  if (hasTextLead(lead)) return null;
  const span = windowDays({ end, lead, defaultLead });
  if (!span || span.end < monthStart(currentMonth)) return null;
  const newEnd = pastEnd(currentMonth);
  const start = span.start > newEnd ? newEnd : span.start;
  return { end: newEnd, start, lead: diffDays(start, newEnd) };
}

/**
 * The lead time that starts the window of a new item at `currentMonth`, its end kept: when its
 * window starts before `currentMonth` and ends in it or later. Null otherwise, or with an own lead
 * time that is a text.
 */
export function leadFromMonth(end: unknown, lead: unknown, defaultLead: unknown, currentMonth: IsoDate): number | null {
  if (hasTextLead(lead)) return null;
  const span = windowDays({ end, lead, defaultLead });
  const month = monthStart(currentMonth);
  if (!span || span.start >= month || span.end < month) return null;
  return diffDays(month, span.end);
}

/**
 * The end a new item whose window is all past takes so that its part falls from `currentMonth` on:
 * `later` (the end of the source) when that is a date in `currentMonth` or later. Null otherwise.
 */
export function laterEnd(end: unknown, lead: unknown, defaultLead: unknown, later: unknown, currentMonth: IsoDate): IsoDate | null {
  const span = windowDays({ end, lead, defaultLead });
  if (!span || span.end >= monthStart(currentMonth)) return null;
  const date = parseDate(later);
  return date && date >= monthStart(currentMonth) ? date : null;
}

/**
 * True when the own lead time of an item is a text while its window (read with the default lead
 * time) starts before `currentMonth`: neither `boundWindow` nor `leadFromMonth` can move it.
 */
export function textLeadBlocks(end: unknown, lead: unknown, defaultLead: unknown, currentMonth: IsoDate): boolean {
  if (!hasTextLead(lead)) return false;
  const span = windowDays({ end, lead, defaultLead });
  return span !== null && span.start < monthStart(currentMonth);
}

/** True when an old item has a past that a deletion would take out of the totals. */
export const hasPast = (lineCount: number, hasCorrection: boolean, pastForecast: Cents): boolean => lineCount > 0 || hasCorrection || pastForecast !== 0;

/** The note that heads the comments of an old item kept. `targets`: "the project activity", "the PN Level activities". */
export function keptNote(
  status: StatusContext, targets: string, statusBefore: unknown, amounts: { actual: Cents; baseline: Cents; past: Cents }, currentMonth: IsoDate, words?: PastWords,
): string {
  let note = keptHead(headOf(words));
  if (isCancelled(status, statusBefore)) note += ` (already ${words?.cancelled ?? 'Cancelled'})`;
  else if (isDone(status, statusBefore)) note += ` (already ${words?.completed ?? 'Completed'})`;
  return `${note}, converted to ${targets}; it keeps, in the totals, its forecast of the months before ${monthKey(currentMonth)} (${amountText(amounts.past)}), its actual (`
    + `${amountText(amounts.actual)}) and its baseline shown (${amountText(amounts.baseline)}); a baseline revision brings ${targets} into the baseline.`;
}

/** The line that heads the comments of an item kept by an earlier change of level once it takes a part again. */
export function reopenedLine(statusText: string, words?: PastWords): string {
  return `${headOf(words)}: reopened (closed by an earlier change of level)${statusText.length > 0 ? `, ${statusText}` : ''}.`;
}

/** Why a project is not converted: the item of the type already on `place` cannot take a part. */
export function targetRefusal(place: string, keptCancelled: boolean, pastForecast: Cents, currentMonth: IsoDate, words?: PastWords): string {
  const cancelled = words?.cancelled ?? 'Cancelled';
  if (keptCancelled) {
    return `the ${itemOf(words)} of this type on ${place} was kept ${cancelled} by an earlier change of level, with its actual and baseline: a ${cancelled} ${itemOf(words)} takes no forecast`;
  }
  return `the ${itemOf(words)} of this type on ${place} already has a forecast of ${amountText(pastForecast)} in the months before ${monthKey(currentMonth)}: a part added to it would be spread over its window `
    + 'and change those months, while the past must stay as it is';
}

/** Why a project is not converted: the item of the type at `place` has a lead time that is a text. */
export function textLeadRefusal(place: string, lead: unknown, currentMonth: IsoDate, words?: PastWords): string {
  return `the ${itemOf(words)} of this type on ${place} has a lead time that is a text (${clean(lead)}): its window cannot be cut at ${monthKey(currentMonth)}, while the past must stay as it is. `
    + `Type its lead time in days in its ${itemOf(words)} form, then open the type again in ${words?.types ?? 'the list of the types'} and Save: the conversion is offered again for what is left on the other level`;
}

/** True for an old item a change of level kept (the note heads its comments) while it stays closed. */
export function isKept(status: StatusContext, statusValue: unknown, comments: unknown, words?: PastWords): boolean {
  if (!isClosed(status, statusValue)) return false;
  return textOf(comments).trim().startsWith(keptHead(headOf(words)));
}

/** The note of a new item: it takes the forecast from `currentMonth` of `sources`; their past stays on them. */
export function targetNote(currentMonth: IsoDate, sources: string, sourceCount: number, amounts: { actual: Cents; baseline: Cents }, words?: PastWords): string {
  const [owner, pronoun] = sourceCount > 1 ? ['their', 'them'] : ['its', 'it'];
  return `${headOf(words)}: takes the forecast from ${monthKey(currentMonth)} of ${sources}; ${owner} past (actual ${amountText(amounts.actual)}, baseline ${amountText(amounts.baseline)}) stays on ${pronoun}.`;
}

/** The comments of an item once `line` is added, first or last, kept below `max`: what does not fit of the comments is cut, never the line. */
export function commentsWithLine(current: unknown, line: string, atHead: boolean, max: number): string {
  let text = textOf(current);
  if (text.trim().length === 0) return line.slice(0, max);
  const room = Math.max(0, max - line.length - 1);
  if (text.length > room) text = text.slice(0, room);
  return atHead ? `${line}\n${text}` : `${text}\n${line}`;
}

/** What goes to the new item: "forecast 800.00 from 2026-12". */
export const takenText = (converted: Cents, currentMonth: IsoDate): string => `forecast ${amountText(converted)} from ${monthKey(currentMonth)}`;

/** What stays on the old level, for the question and the report; '' when no old item is kept. */
export function pastText(keptCount: number, merging: boolean, amounts: { actual: Cents; baseline: Cents; past: Cents }, places: { lower: string; upper: string }, words?: PastWords): string {
  if (keptCount <= 0) return '';
  const head = merging ? `${keptCount} of them keep(s) the past, closed on the ${places.lower}` : `it keeps its past, closed on the ${places.upper}`;
  return `${head} (${words?.completed ?? 'Completed'} at the end of last month unless already closed): actual ${amountText(amounts.actual)}, baseline shown ${amountText(amounts.baseline)}, `
    + `forecast of the past months ${amountText(amounts.past)}`;
}

/** How the old items of a project end: "2 deleted the same day, 1 closed with the past". */
export function fateText(deletedCount: number, keptCount: number): string {
  return [deletedCount > 0 ? `${deletedCount} deleted the same day` : '', keptCount > 0 ? `${keptCount} closed with the past` : ''].filter((part) => part !== '').join(', ');
}

/** The sentence of the question and of the report on the baseline. */
export const baselineSentence = (words?: PastWords): string => `The baseline is not changed: take a baseline revision to bring the new ${words?.items ?? 'items'} in.`;
