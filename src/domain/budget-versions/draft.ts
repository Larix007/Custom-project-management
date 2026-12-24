// The draft of a baseline typed by hand (Tracker Dom_BaselineEdit, V-272,
// R-PLN-38, R-BUD-82): only the open revision takes amounts, on its lines,
// one month at a time, one level per month; an approved version and a chosen
// version on display are read-only. What replacing or discarding a draft
// loses is counted and said before (R-PLN-39).
import type { Cents } from '../util/money';
import { clean } from '../util/text';
import type { SayVersion, VersionCode } from './messages';

/** C-BUD-34: the highest number of a version one may ask to see. */
export const MAX_VERSION = 9999;

/** C-BUD-34: the version asked for by its number: a whole number from 1 to the maximum, '' or 0 for the active one. */
export function versionChoice(typed: unknown, max = MAX_VERSION): { version: number } | { problem: 'VER_VERSION_RANGE' } {
  const text = clean(typed);
  if (text === '' || text === '0') return { version: 0 };
  return /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= max ? { version: Number(text) } : { problem: 'VER_VERSION_RANGE' };
}

/** A cell of a row of the snapshot scenario, as the draft rules read it. */
export interface DraftCell {
  /** A line that holds entries (false: a subtotal, a total). */
  entryRow: boolean;
  /** The line of the adjustments of the baseline: taken from the forecast, never typed. */
  adjustmentLine: boolean;
  monthColumn: boolean;
  /** False when another level already holds the month (one level per month). */
  editable: boolean;
  typed: unknown;
}

const isNumberTyped = (typed: unknown): boolean => {
  if (typeof typed === 'number') return Number.isFinite(typed);
  const text = clean(typed).replace(/,/g, '');
  return text !== '' && Number.isFinite(Number(text));
};

/** R-BUD-82: why a value typed in a cell of the draft cannot be written, in the order of the Tracker. */
export function cellProblem(cell: DraftCell): VersionCode | null {
  if (!cell.entryRow) return 'VER_SUBTOTAL';
  if (cell.adjustmentLine) return 'VER_ADJUSTMENT_LINE';
  if (!cell.monthColumn) return 'VER_MONTHLY';
  if (!cell.editable) return 'VER_HELD';
  if (typeof cell.typed === 'object' && cell.typed !== null) return 'VER_NUMERIC';
  return clean(cell.typed) !== '' && !isNumberTyped(cell.typed) ? 'VER_NUMERIC' : null;
}

/**
 * R-BUD-82: why the baseline of the project takes nothing now: a chosen
 * version on display, no draft (an approved version, or none). '' when the
 * draft takes amounts. `chosenText` is the refusal of a chosen version as the
 * revisions word it.
 */
export function draftProblem(say: SayVersion, draft: number, current: number, chosen: number, chosenText: string): string {
  if (chosen > 0) return `${chosenText}\n\n${draft > 0 ? say('VER_CHOSEN_DRAFT', { version: draft }) : say('VER_START_HINT')}`;
  if (draft > 0) return '';
  return `${current > 0 ? say('VER_APPROVED_READ_ONLY', { version: current }) : say('VER_NO_REVISION')}\n\n${say('VER_START_HINT')}`;
}

/**
 * R-BUD-82: what a paste on the draft says before anything is written ('' =
 * written): a cell of another row changes too, or a cell is refused (named by
 * the caller).
 */
export function pasteProblem(say: SayVersion, changed: number, otherChanged: boolean, firstRefusal: string): string {
  if (changed <= 0) return '';
  const reason = otherChanged ? say('VER_MIXED') : firstRefusal;
  return reason === '' ? '' : say('VER_NOTHING_WRITTEN', { reason });
}

/** F-BUD-33: a double click on a cell of the baseline: how to type it on the open draft, else that it is frozen. */
export function doubleClickText(say: SayVersion, draft: number, draftShown: boolean, isDraftLine: boolean): string {
  if (!draftShown || draft <= 0) return say('VER_FROZEN');
  return say(isDraftLine ? 'VER_DRAFT_LINE' : 'VER_DRAFT_NOT_TYPED', { version: draft });
}

/** C-PLN-26: where a draft starts from. */
export type Origin = 'forecast' | 'blank';
export const ORIGINS: readonly Origin[] = ['forecast', 'blank'];

/** A line of a draft, as counted: its amount and whether it was typed by hand (C-PLN-27). */
export interface DraftLine { amount: Cents; typed: boolean }

/** R-PLN-39: the lines of a draft, those typed by hand and their total. */
export function countDraft(lines: Iterable<DraftLine>): { lines: number; typed: number; typedTotal: Cents } {
  const count = { lines: 0, typed: 0, typedTotal: 0 };
  for (const line of lines) {
    count.lines += 1;
    if (line.typed) { count.typed += 1; count.typedTotal += line.amount; }
  }
  return count;
}

/** R-PLN-39: the confirmation of Update Draft: what it loses when known (lines >= 0), the amounts typed by hand first. */
export function updateQuestion(say: SayVersion, money: (cents: Cents) => string, version: number, lines = -1, typed = 0, typedTotal: Cents = 0): string {
  return say('VER_UPDATE_Q', { version }) + (lines >= 0 ? say('VER_UPDATE_LINES', { lines }) : '')
    + (typed > 0 ? say('VER_UPDATE_LOST', { count: typed, total: money(typedTotal) }) : '') + say('VER_UPDATE_END');
}

/** R-PLN-39: the question of Discard Revision: the lines of the draft, and its amounts typed by hand lost. */
export function discardQuestion(say: SayVersion, money: (cents: Cents) => string, version: number, lines: number, typed: number, typedTotal: Cents): string {
  return say('VER_DISCARD_Q', { version, lines }) + (typed > 0 ? say('VER_DISCARD_LOST', { count: typed, total: money(typedTotal) }) : '');
}

/** A stored row of a draft on one line and month. */
export interface TwinRow { id: string; key: string; item: string }

/**
 * R-BUD-82: the rows of the draft of one line and month (two items of one
 * line each hold a row): the cell shows their sum, so an amount typed keeps
 * the first row and deletes the others. The row kept loses its item when they
 * held two different ones.
 */
export function twinRows(rows: readonly TwinRow[], key: string): { keep?: string; remove: string[]; itemsDiffer: boolean } {
  const twins = rows.filter((row) => row.key === key);
  const items = new Set(twins.map((row) => clean(row.item).toLowerCase()).filter((item) => item !== ''));
  return { keep: twins[0]?.id, remove: twins.slice(1).map((row) => row.id), itemsDiffer: items.size > 1 };
}

/**
 * R-PLN-38 (V-273, Dom_BaselineEdit.LevelLines): the lines of the levels above
 * the items a draft is typed on, for each place the entries already use: the
 * line with every value (a category of a line, or of the project), and, for
 * an entry of no line, each shorter run of its values (a type of the project,
 * "not broken down"). `values` are the value dimensions of an entry in the
 * order of the tree; an entry with a blank among them gives no full line.
 */
export function levelLines(entries: Iterable<{ line: string; values: readonly string[] }>): { line: string; values: string[] }[] {
  const seen = new Set<string>();
  const result: { line: string; values: string[] }[] = [];
  const add = (line: string, values: string[]): void => {
    const key = [line, ...values].map((part) => part.toUpperCase()).join('\u0001');
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ line, values });
  };
  for (const entry of entries) {
    const values = entry.values.map((value) => value.trim());
    if (values.length === 0 || values[0] === '') continue;
    if (entry.line === '') for (let length = 1; length < values.length; length += 1) if (values.slice(0, length).every((value) => value !== '')) add('', [...values.slice(0, length), ...values.slice(length).map(() => '')]);
    if (values.every((value) => value !== '')) add(entry.line, values);
  }
  return result;
}
