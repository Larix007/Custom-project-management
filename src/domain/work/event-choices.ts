// R-SCH-76: the choices of the form of a project event (port of
// Dom_ProjectEvent: MonthChoices, FilterMonthChoices, TryParseMonth,
// TryChoiceMonth, PartChoices, ChoicePart, CategoryChoices, ChoiceCategory,
// IsCategoryChoice, IsNoneChoice). Each list opens on an item that means
// "no value"; its words are given by the caller (pack labels).
import { parseDate } from '../util/dates';
import { clean } from '../util/text';

/** A month as the kernel stores it: `yyyy-mm`. */
export type MonthKey = string;

export const EVENT_MONTHS_BEFORE = 36;
export const EVENT_MONTHS_AFTER = 24;

/** The first item of each list. The Tracker words them "(no budget month)", "(every budget month)", "(project level)", "(no category)". */
export interface EventChoiceWords { noMonth: string; everyMonth: string; rootLevel: string; noCategory: string }
export const EVENT_CHOICE_WORDS: EventChoiceWords = { noMonth: '(no month)', everyMonth: '(every month)', rootLevel: '(top level)', noCategory: '(no category)' };

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const index = (month: MonthKey): number => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const keyOf = (i: number): MonthKey => `${String(Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`;
const isMonth = (value: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** "Nov 2026"; '' for no month. */
export function monthCaption(month: MonthKey | null | undefined): string {
  const key = clean(month).slice(0, 7);
  return isMonth(key) ? `${NAMES[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}` : '';
}

/** "Nov 2026" (any case, any spaces), "2026-11" or a date: its month; null when the text does not read. */
export function parseEventMonth(text: unknown): MonthKey | null {
  const cleaned = clean(text);
  if (cleaned === '') return null;
  const parts = cleaned.split(/\s+/);
  if (parts.length === 2) {
    const [name, year] = parts as [string, string];
    if (name.length !== 3 || !/^\d{4}$/.test(year)) return null;
    const at = NAMES.findIndex((candidate) => candidate.toLowerCase() === name.toLowerCase());
    return at >= 0 && Number(year) >= 1900 ? `${year}-${String(at + 1).padStart(2, '0')}` : null;
  }
  if (cleaned.length === 7 && cleaned[4] === '-') return isMonth(cleaned) ? cleaned : null;
  const date = parseDate(cleaned);
  return date ? date.slice(0, 7) : null;
}

function monthList(first: string, today: string, kept: MonthKey | null | undefined, before: number, after: number): { value: MonthKey | ''; label: string }[] {
  const now = index(today.slice(0, 7));
  const months: number[] = [];
  for (let i = now - before; i <= now + after; i += 1) months.push(i);
  const keptKey = clean(kept).slice(0, 7);
  if (isMonth(keptKey)) {
    const at = index(keptKey);
    // The month of the event, out of the range: added in its place.
    if (at < months[0]!) months.unshift(at);
    else if (at > months[months.length - 1]!) months.push(at);
  }
  return [{ value: '', label: first }, ...months.map((i) => ({ value: keyOf(i), label: monthCaption(keyOf(i)) }))];
}

/** The months of the form: "no month", then from 36 months before today to 24 after, oldest first; the month of the event is kept in its place. */
export function eventMonthChoices(today: string, kept?: MonthKey | null, words: EventChoiceWords = EVENT_CHOICE_WORDS, before = EVENT_MONTHS_BEFORE, after = EVENT_MONTHS_AFTER): { value: MonthKey | ''; label: string }[] {
  return monthList(words.noMonth, today, kept, before, after);
}

/** The months of the filter: "every month" first, then as the form. */
export function eventFilterMonthChoices(today: string, kept?: MonthKey | null, words: EventChoiceWords = EVENT_CHOICE_WORDS, before = EVENT_MONTHS_BEFORE, after = EVENT_MONTHS_AFTER): { value: MonthKey | ''; label: string }[] {
  return monthList(words.everyMonth, today, kept, before, after);
}

export const monthChoiceText = (month: MonthKey | null | undefined, words: EventChoiceWords = EVENT_CHOICE_WORDS): string => monthCaption(month) || words.noMonth;
export const filterMonthText = (month: MonthKey | null | undefined, words: EventChoiceWords = EVENT_CHOICE_WORDS): string => monthCaption(month) || words.everyMonth;

/** True for the first item of a list: no value. */
export function isNoneChoice(text: unknown, words: EventChoiceWords = EVENT_CHOICE_WORDS): boolean {
  const lower = clean(text).toLowerCase();
  return lower !== '' && [words.noMonth, words.everyMonth, words.rootLevel, words.noCategory].some((word) => word.toLowerCase() === lower);
}

/** An item of the month lists read back: `month` '' for the first item or a blank; `ok` false when the text does not read. */
export function choiceMonth(text: unknown, words: EventChoiceWords = EVENT_CHOICE_WORDS): { ok: boolean; month: MonthKey | '' } {
  if (clean(text) === '' || isNoneChoice(text, words)) return { ok: true, month: '' };
  const month = parseEventMonth(text);
  return { ok: month !== null, month: month ?? '' };
}

/** "the top level", then the lines given (the living ones of the project), then the line of the event when it is not one of them (deleted since). */
export function eventLineChoices(lines: readonly unknown[], kept: unknown = '', words: EventChoiceWords = EVENT_CHOICE_WORDS): string[] {
  const out = [words.rootLevel];
  const keptText = clean(kept);
  let found = false;
  for (const line of lines) {
    const text = clean(line);
    if (text === '') continue;
    out.push(text);
    if (text.toLowerCase() === keptText.toLowerCase()) found = true;
  }
  if (keptText !== '' && !found) out.push(keptText);
  return out;
}

export const lineChoiceText = (line: unknown, words: EventChoiceWords = EVENT_CHOICE_WORDS): string => clean(line) || words.rootLevel;
/** The line of an item of `eventLineChoices` ('' for the top level). */
export const choiceLine = (text: unknown, words: EventChoiceWords = EVENT_CHOICE_WORDS): string => (isNoneChoice(text, words) ? '' : clean(text));

/** "no category", then the categories of the list. */
export const eventCategoryChoices = (categories: readonly string[], words: EventChoiceWords = EVENT_CHOICE_WORDS): string[] => [words.noCategory, ...categories];
export const categoryChoiceText = (category: unknown, words: EventChoiceWords = EVENT_CHOICE_WORDS): string => clean(category).toUpperCase() || words.noCategory;
/** The category of an item of `eventCategoryChoices` ('' for none), in upper case as it is stored. */
export const choiceCategory = (text: unknown, words: EventChoiceWords = EVENT_CHOICE_WORDS): string => (isNoneChoice(text, words) ? '' : clean(text).toUpperCase());

/** True for a blank, "no category" or one of the categories (any case). */
export function isCategoryChoice(text: unknown, categories: readonly string[], words: EventChoiceWords = EVENT_CHOICE_WORDS): boolean {
  const cleaned = clean(text);
  if (cleaned === '' || isNoneChoice(cleaned, words)) return true;
  return categories.some((category) => category.toLowerCase() === cleaned.toLowerCase());
}
