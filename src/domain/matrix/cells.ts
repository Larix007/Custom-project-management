// What a cell of the matrix shows for a work item or a sub-item in each mode,
// and how what is typed in it is read (R-SMX-17..21, R-SMX-25, R-SMX-43,
// R-SMX-63, R-SMX-64). Pure: the caller gives the family of the status, the
// words and the values; nothing here knows an entity or a status.
import { parseDateEntry, type IsoDate } from '../util/dates';
import { clean, isBlank } from '../util/text';
import type { MatrixWords, StateKey } from './options';

/** R-SMX-17: the family of a status, by its semantic roles. */
export type Closed = 'done' | 'cancelled' | null;

/** What a cell shows: a date, a number, a text or nothing, with the state that colours it. */
export interface Shown {
  /** The value the grid sorts and compares: an ISO date, a number, a text; null for an empty cell. */
  value: string | number | null;
  /** What paints the cell (R-SMX-35), when it is not a plain value. */
  state?: StateKey;
  /** True when the cell shows a date: Delete clears the date, anything else removes the record (R-SMX-63). */
  date?: boolean;
  /** A note under the value (R-SMX-23: "(CAD)", "(Completed)"); the value stays what it is. */
  note?: string;
}

export const EMPTY: Shown = { value: null };

export function closedWord(closed: Closed, words: MatrixWords): string {
  return closed === 'cancelled' ? words.cancelled : closed === 'done' ? words.done : '';
}

const day = (value: unknown): IsoDate | null => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? (value.slice(0, 10) as IsoDate) : null);

/** R-SMX-18, R-SMX-25: a closed record shows its state, an open one its date, else "Missing". */
export function dateCell(closed: Closed, end: unknown, words: MatrixWords): Shown {
  if (closed) return { value: closedWord(closed, words), state: closed };
  const date = day(end);
  return date ? { value: date, date: true } : { value: words.missing, state: 'missing' };
}

/** R-SMX-19: the earlier of the item's own date and the nearest date of its open sub-items. */
export function combineDeadline(subItemDate: IsoDate | null, itemDate: IsoDate | null): IsoDate | null {
  if (!subItemDate) return itemDate;
  if (!itemDate) return subItemDate;
  return subItemDate < itemDate ? subItemDate : itemDate;
}

/** R-SMX-19: the sub-item owns the date shown when it is STRICTLY earlier, or when the item has none. */
export function subItemOwnsDate(subItemDate: IsoDate | null, itemDate: IsoDate | null): boolean {
  return subItemDate !== null && (itemDate === null || subItemDate < itemDate);
}

/** R-SMX-19: the cell of the deadline mode. */
export function deadlineCell(closed: Closed, itemDate: unknown, subItemDate: IsoDate | null, words: MatrixWords): Shown {
  if (closed) return { value: closedWord(closed, words), state: closed };
  const date = combineDeadline(subItemDate, day(itemDate));
  return date ? { value: date, date: true } : { value: words.missing, state: 'missing' };
}

/** R-SMX-20: the text of the record, or the marker of an empty one; a closed record keeps its colours. */
export function textCell(closed: Closed, text: unknown, words: MatrixWords): Shown {
  const value = clean(text);
  if (value === '') return { value: words.noText, state: closed ?? 'noText' };
  return closed ? { value, state: closed } : { value };
}

/** R-SMX-20: the marker typed back is an empty text; a text is trimmed. */
export function textFromCell(typed: unknown, words: Pick<MatrixWords, 'noText'>): string {
  const text = clean(typed);
  return text.toLowerCase() === words.noText.toLowerCase() ? '' : text;
}

/**
 * R-SMX-21: the item's own lead time when it reads; an own value that does
 * not read is shown as it is; none: the default of the type, told apart.
 */
export function leadCell(closed: Closed, own: unknown, ownRead: number | null, defaultRead: number | null): Shown {
  if (!isBlank(own)) return { value: ownRead ?? clean(own), ...(closed ? { state: closed } : {}) };
  if (defaultRead === null) return closed ? { value: null, state: closed } : EMPTY;
  return { value: defaultRead, state: closed ?? 'default' };
}

/** An amount of the item, in cents; none shows nothing. */
export function amountCell(closed: Closed, amount: unknown): Shown {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : null;
  return closed ? { value, state: closed } : { value };
}

export type Entry =
  | { kind: 'blank' }
  | { kind: 'status'; status: string }
  | { kind: 'date'; date: IsoDate }
  | { kind: 'invalid' };

/**
 * R-SMX-43: what was typed in a date cell. Blank first, then a status of the
 * list whatever its case (BEFORE a date), then a date no earlier than the
 * floor of entries; anything else is invalid.
 */
export function classifyEntry(typed: unknown, resolveStatus: (text: string) => string | undefined, monthFirst = false): Entry {
  const text = clean(typed);
  if (text === '') return { kind: 'blank' };
  const status = resolveStatus(text);
  if (status !== undefined) return { kind: 'status', status };
  const date = parseDateEntry(text, { monthFirst });
  return date ? { kind: 'date', date } : { kind: 'invalid' };
}

export type Cleared = 'none' | 'date' | 'state' | 'field';

/**
 * R-SMX-63: what Delete does is decided by what the cell SHOWED. No record:
 * nothing. A mode that shows a field: the field is emptied. A date: the date
 * is cleared. A state ("Completed", "Missing"…): the record itself is removed.
 */
export function clearedKind(hasRecord: boolean, fieldMode: boolean, shown: Shown): Cleared {
  if (!hasRecord) return 'none';
  if (fieldMode) return 'field';
  return shown.date ? 'date' : 'state';
}

/** R-SMX-64: a blank PASTED over a closed state changes nothing (only the Delete key removes a record). */
export function blankKeepsRecord(byDeleteKey: boolean, shown: Shown): boolean {
  return !byDeleteKey && (shown.state === 'done' || shown.state === 'cancelled');
}
