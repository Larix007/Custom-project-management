// The rules of a quote (R-IMP-64, R-IMP-65, R-IMP-68), ported from the
// Tracker's Doc_Rules: what a quote must hold, its state on a day, its label,
// and what a line that designates it still shares with it.
import { parseDate, type IsoDate } from '../util/dates';
import { numberText, parseNumberInput } from '../util/numbers';
import { clean, isBlank, sameText } from '../util/text';
import type { Problem } from './references';

/** R-IMP-65: computed on the day it is read, never stored. */
export type QuoteState = 'valid' | 'expired' | 'noExpiry';

/** The words of the Tracker (Doc_Rules.DOC_QUOTE_*), the default of the engine in English. */
export const QUOTE_STATE_LABEL: Record<QuoteState, string> = { valid: 'Valid', expired: 'Expired', noExpiry: 'No expiry' };

/** R-IMP-65: valid on its expiry day, expired the day after; an unreadable date is no expiry. */
export function quoteStateOf(expiresOn: unknown, today: IsoDate): QuoteState {
  const expiry = parseDate(expiresOn);
  if (!expiry) return 'noExpiry';
  return today > expiry ? 'expired' : 'valid';
}

/** How a quote is named: its number, else its supplier and receipt day, else its creation day; never empty. */
export function quoteLabelOf(number: unknown, supplierNumber: unknown, receivedOn: unknown, createdOn: unknown, word = 'Quote'): string {
  if (clean(number).length > 0) return clean(number);
  const received = parseDate(receivedOn) ?? '';
  if (clean(supplierNumber).length > 0 || received.length > 0) return `${clean(supplierNumber)} ${received}`.trim();
  const created = parseDate(typeof createdOn === 'string' ? createdOn.slice(0, 10) : createdOn);
  return created ? `${word} ${created}` : word;
}

/** An amount typed: empty is no amount; an ambiguous, unreadable or negative one is refused (Doc_Rules.AmountProblem). */
export function amountProblem(typed: unknown, field: string): { problem?: Problem; amount?: number } {
  if (isBlank(typed)) return {};
  const read = parseNumberInput(typed);
  if (!read.ok) {
    return read.reason === 'ambiguous'
      ? { problem: { code: 'QUOTE_AMOUNT_AMBIGUOUS', params: { field, typed: String(typed).trim() } } }
      : { problem: { code: 'QUOTE_AMOUNT_NOT_NUMBER', params: { field } } };
  }
  if (read.value < 0) return { problem: { code: 'QUOTE_AMOUNT_NEGATIVE', params: { field, amount: numberText(read.value) } } };
  return { amount: read.value };
}

export interface QuoteInput {
  supplier?: unknown;
  number?: unknown;
  receivedOn?: unknown;
  expiresOn?: unknown;
  unit?: unknown;
  nre?: unknown;
  currency?: unknown;
  comments?: unknown;
}

export interface QuoteCheck {
  problems: Problem[];
  unit?: number;
  nre?: number;
}

/** A currency typed: empty stands for the default one; an unknown code is refused (Doc_Rules.TryResolveCurrency). */
export function resolveCurrency(raw: unknown, currencies: readonly string[], fallback = 'USD'): { ok: boolean; code: string } {
  const wanted = clean(raw).toUpperCase();
  if (wanted.length === 0) return { ok: true, code: fallback };
  return { ok: currencies.includes(wanted), code: wanted };
}

/**
 * R-IMP-64: every reason a quote is refused, in the order of its form. An entirely empty quote is
 * refused; the dates read; the expiry never before the receipt; the amounts numbers, not negative;
 * the currency one of the workspace.
 */
export function quoteProblems(input: QuoteInput, currencies: readonly string[], labels: { unit: string; nre: string } = { unit: 'Unit Price', nre: 'NRE' }, fallback = 'USD'): QuoteCheck {
  const problems: Problem[] = [];
  const all = [input.supplier, input.number, input.receivedOn, input.expiresOn, input.unit, input.nre, input.comments];
  if (all.every((value) => isBlank(value))) problems.push({ code: 'QUOTE_EMPTY' });
  const received = isBlank(input.receivedOn) ? null : parseDate(input.receivedOn);
  if (!isBlank(input.receivedOn) && !received) problems.push({ code: 'QUOTE_RECEIVED_NOT_DATE', params: { typed: clean(input.receivedOn) } });
  const expiry = isBlank(input.expiresOn) ? null : parseDate(input.expiresOn);
  if (!isBlank(input.expiresOn) && !expiry) problems.push({ code: 'QUOTE_EXPIRES_NOT_DATE', params: { typed: clean(input.expiresOn) } });
  if (received && expiry && expiry < received) problems.push({ code: 'QUOTE_EXPIRES_BEFORE', params: { expires: expiry, received } });
  const unit = amountProblem(input.unit, labels.unit);
  if (unit.problem) problems.push(unit.problem);
  const nre = amountProblem(input.nre, labels.nre);
  if (nre.problem) problems.push(nre.problem);
  const currency = resolveCurrency(input.currency, currencies, fallback);
  if (!currency.ok) problems.push({ code: 'QUOTE_CURRENCY_UNKNOWN', params: { code: currency.code, accepted: currencies.join(', ') } });
  return { problems, unit: unit.amount, nre: nre.amount };
}

export type DesignationField = 'unit' | 'nre' | 'currency';

const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * R-IMP-68: what a line no longer shares with the quote it designates, in the order of the form.
 * Only what the quote states is compared: a quote without amount compares nothing, not even the currency.
 */
export function designationDifferences(
  quote: { unit: unknown; nre: unknown; currency: unknown }, line: { unit: unknown; nre: unknown; currency: unknown },
  tolerance = 0.005, fallback = 'USD',
): DesignationField[] {
  const differs = (a: number, b: unknown): boolean => !isAmount(b) || Math.abs(a - b) >= tolerance;
  const result: DesignationField[] = [];
  if (isAmount(quote.unit) && differs(quote.unit, line.unit)) result.push('unit');
  if (isAmount(quote.nre) && differs(quote.nre, line.nre)) result.push('nre');
  if ((isAmount(quote.unit) || isAmount(quote.nre)) && !sameText(clean(quote.currency) || fallback, clean(line.currency) || fallback)) result.push('currency');
  return result;
}

/** R-IMP-68: "", missing, the state of the quote, changed, or expired and changed. */
export type DesignationStatus = '' | 'missing' | 'changed' | 'expiredChanged' | QuoteState;

export const DESIGNATION_LABEL: Record<Exclude<DesignationStatus, ''>, string> = {
  ...QUOTE_STATE_LABEL, missing: 'Missing', changed: 'Changed', expiredChanged: 'Expired, changed',
};

export function designationStatus(quoteId: unknown, quoteFound: boolean, state: QuoteState, differences: readonly unknown[]): DesignationStatus {
  if (isBlank(quoteId)) return '';
  if (!quoteFound) return 'missing';
  if (differences.length === 0) return state;
  return state === 'expired' ? 'expiredChanged' : 'changed';
}

/** The texts of the detail; a pack or another language gives its own. */
export interface DetailTexts {
  missing: string;
  valid: string;
  expired: string;
  noExpiry: string;
  differs: string;
  differ: string;
}

export const DETAIL_TEXTS: DetailTexts = {
  missing: 'The designated quote no longer exists: choose another one.',
  valid: 'Valid until {date}', expired: 'Expired on {date}', noExpiry: 'No expiry date',
  differs: '{fields} differs from the quote', differ: '{fields} differ from the quote',
};

/** R-IMP-68: the sentence under the designated quote: until when it holds, and what differs. */
export function designationDetail(
  quoteId: unknown, quoteFound: boolean, state: QuoteState, expiresOn: unknown, differences: readonly string[], texts: DetailTexts = DETAIL_TEXTS,
): string {
  if (isBlank(quoteId)) return '';
  if (!quoteFound) return texts.missing;
  const date = parseDate(expiresOn) ?? '';
  let detail = texts[state].replace('{date}', date);
  if (differences.length > 0) {
    detail += ' - ' + (differences.length === 1 ? texts.differs : texts.differ).replace('{fields}', differences.join(', '));
  }
  return detail;
}

/** A quote is offered to a line of the same supplier; a line without supplier is offered none. */
export function isQuoteForSupplier(quoteSupplier: unknown, lineSupplier: unknown): boolean {
  return !isBlank(lineSupplier) && sameText(quoteSupplier, lineSupplier);
}

/**
 * R-IMP-65: the order of a list of quotes — by date of receipt, the undated ones last, each group in
 * the order it was in (Doc_Quotes.SortedByReceipt). Meant for a stable sort.
 */
export function compareReceipt(a: unknown, b: unknown): number {
  const first = typeof a === 'string' && a.length > 0 ? a : null;
  const second = typeof b === 'string' && b.length > 0 ? b : null;
  if (first === null || second === null) return first === second ? 0 : first === null ? 1 : -1;
  return first < second ? -1 : first > second ? 1 : 0;
}
