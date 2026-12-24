// The suppliers of a line by sourcing role (port of Dom_Sourcing): one or
// several suppliers per role, shares that make 100, what becomes of the
// existing lines when a role is rewritten, the state of the lines of a form.
import type { Refusal } from '../model/records';
import { parseNumber } from '../util/numbers';
import { clean } from '../util/text';
import { sameNumber } from './keys';
import { workRefusal } from './messages';

const SUM_TOLERANCE = 0.001;
export type Share = number | null;

/** R-SCH-43: a share with at most four decimals, always with a dot; a whole share without decimals. */
export function shareText(share: unknown): string {
  if (share === null || share === undefined || share === '') return '';
  if (typeof share !== 'number') return String(share).trim();
  if (Number.isInteger(share)) return String(share);
  const text = share.toFixed(4).replace(/0+$/, '');
  return text.endsWith('.') ? `${text}0` : text;
}

/** R-SCH-43: a typed share; a final % is accepted, a blank is no share. */
export function readShare(typed: string, supplier: string): { share: Share; problem?: Refusal } {
  let text = typed.trim();
  if (text.endsWith('%')) text = text.slice(0, -1).trim();
  if (text === '') return { share: null };
  const parsed = parseNumber(text);
  if (parsed !== null) return { share: parsed };
  return { share: null, problem: workRefusal('WORK_SHARE_NOT_NUMBER', { supplier, value: typed.trim() }) };
}

/** R-SCH-43: the suppliers of one role: each once; several have each a share from 0 to 100 that add up to 100. */
export function roleProblem(role: string, numbers: readonly string[], shares: readonly Share[]): Refusal | null {
  for (let i = 0; i < numbers.length; i++) {
    for (let j = i + 1; j < numbers.length; j++) {
      if (numbers[i]!.trim().toLowerCase() === numbers[j]!.trim().toLowerCase()) return workRefusal('WORK_SUPPLIER_TWICE', { role, supplier: numbers[i]!.trim() });
    }
  }
  if (numbers.length < 2) return null;
  let total = 0;
  for (let i = 0; i < numbers.length; i++) {
    const share = shares[i] ?? null;
    const supplier = numbers[i]!.trim();
    if (share === null) return workRefusal('WORK_SHARE_MISSING', { role, supplier });
    if (share < 0 || share > 100) return workRefusal('WORK_SHARE_OF_RANGE', { supplier, value: shareText(share) });
    total += share;
  }
  return Math.abs(total - 100) > SUM_TOLERANCE ? workRefusal('WORK_SHARE_TOTAL', { role, total: shareText(total) }) : null;
}

/** R-SCH-43: the shares kept for a role: none for a sole supplier (a typed one is ignored). */
export const roleShares = (numbers: readonly string[], shares: readonly Share[]): Share[] => numbers.map((_, i) => (numbers.length < 2 ? null : shares[i] ?? null));

/** R-SCH-43: "A 60%, B 40%". */
export function mixText(labels: readonly string[], shares: readonly Share[]): string {
  return labels.map((label, i) => { const share = shareText(shares[i]); return share === '' ? label.trim() : `${label.trim()} ${share}%`; }).join(', ');
}

/** The key of a mix: what tells that a role shown then read back did not change. */
export const mixKey = (numbers: readonly string[], shares: readonly Share[]): string => numbers.map((number, i) => `${number.trim().toUpperCase()}=${shareText(shares[i])}|`).join('');

function supplierLines(lineNumbers: readonly string[], lineShares: readonly Share[], number: string): { count: number; total: number; allShared: boolean } {
  let count = 0;
  let total = 0;
  let allShared = true;
  lineNumbers.forEach((other, i) => {
    if (!sameNumber(other, number)) return;
    count++;
    const share = lineShares[i] ?? null;
    if (share === null) allShared = false; else total += share;
  });
  return { count, total, allShared };
}

/** What becomes of one existing line: kept as it is, erased, or its share written (null clears it). */
export type LinePlan = 'keep' | 'erase' | { share: Share };

/**
 * R-SCH-44: the existing lines of a role when its suppliers are rewritten: a supplier that stays
 * keeps all its lines, a line whose supplier leaves is erased, a line without supplier stays.
 */
export function planRoleShares(
  lineNumbers: readonly string[], lineShares: readonly Share[], numbers: readonly string[], shares: readonly Share[], role: string,
): { plan: LinePlan[]; problem?: Refusal } {
  const plan: LinePlan[] = [];
  const sole = numbers.length === 1;
  const named = lineNumbers.filter((number) => number.trim() !== '');
  const wasAlone = sole && named.length > 0 && named.every((number) => sameNumber(number, numbers[0]));
  for (const number of lineNumbers) {
    if (number.trim() === '') { plan.push('keep'); continue; }
    const k = numbers.findIndex((wanted) => sameNumber(wanted, number));
    if (k < 0) { plan.push('erase'); continue; }
    if (sole) { plan.push(wasAlone ? 'keep' : { share: null }); continue; }
    const lines = supplierLines(lineNumbers, lineShares, number);
    const wanted = shares[k] ?? null;
    if (lines.count === 1) plan.push({ share: wanted });
    else if (lines.allShared && wanted !== null && Math.abs(lines.total - wanted) <= SUM_TOLERANCE) plan.push('keep');
    else {
      const made = lines.allShared ? ` (${shareText(lines.total)}%)` : '';
      return { plan, problem: workRefusal('WORK_SHARE_SPLIT', { count: lines.count, role, supplier: number.trim(), made }) };
    }
  }
  return { plan };
}

export const erasedCount = (plan: readonly LinePlan[]): number => plan.filter((step) => step === 'erase').length;

/** R-SCH-44: each supplier of a role once, its share the sum of its lines' (none when a line has none). */
export function distinctRole(lineNumbers: readonly string[], lineShares: readonly Share[]): { numbers: string[]; shares: Share[] } {
  const numbers: string[] = [];
  const shares: Share[] = [];
  for (const number of lineNumbers) {
    if (number.trim() === '' || numbers.some((known) => sameNumber(known, number))) continue;
    const lines = supplierLines(lineNumbers, lineShares, number);
    numbers.push(number.trim());
    shares.push(lines.allShared ? lines.total : null);
  }
  return { numbers, shares };
}

/** A cell read as a share: a number, else none. */
export function shareValue(value: unknown): Share {
  if (value === null || value === undefined || typeof value === 'object' || String(value).trim() === '') return null;
  return parseNumber(value);
}

/** R-SCH-45: the state of the lines of a form, to tell whether one was added, changed or removed. */
export function linesState(lines: readonly Record<string, unknown>[], texts: readonly string[], upper: readonly string[], numbers: readonly string[]): string {
  return lines.map((line) => {
    const cells = texts.map((key) => { const text = clean(line[key]).replace(/\r/g, ''); return upper.includes(key) ? text.toUpperCase() : text; });
    for (const key of numbers) { const number = parseNumber(line[key]); cells.push(number === null ? clean(line[key]) : String(number)); }
    return `\u001e${cells.map((cell) => `\u001f${cell}`).join('')}`;
  }).join('');
}

/** R-SCH-120: the state of a quote on a day: no expiry, expired the day after its expiry, else valid. */
export function quoteState(expiresOn: string | null | undefined, today: string): 'noExpiry' | 'expired' | 'valid' {
  if (!expiresOn) return 'noExpiry';
  return today.slice(0, 10) > expiresOn.slice(0, 10) ? 'expired' : 'valid';
}

const AMOUNT_TOLERANCE = 0.005;

/** R-SCH-120: the amounts of a line that differ from its quote (only those the quote carries), then its currency. */
export function quoteDifferences(
  line: Record<string, unknown>, quote: Record<string, unknown>, compare: readonly { line: string; quote: string }[], currency?: { line: string; quote: string; base: string },
): string[] {
  const out: string[] = [];
  let quotesAmount = false;
  for (const pair of compare) {
    const quoted = parseNumber(quote[pair.quote]);
    if (quoted === null) continue;
    quotesAmount = true;
    const typed = parseNumber(line[pair.line]);
    if (typed === null || Math.abs(quoted - typed) >= AMOUNT_TOLERANCE) out.push(pair.line);
  }
  if (quotesAmount && currency) {
    const read = (value: unknown): string => (clean(value) === '' ? currency.base : clean(value)).toUpperCase();
    if (read(line[currency.line]) !== read(quote[currency.quote])) out.push(currency.line);
  }
  return out;
}

export type QuoteStatus = '' | 'missing' | 'noExpiry' | 'expired' | 'valid' | 'changed' | 'expiredChanged';

/** R-SCH-120: what the Quote column says of a line. */
export function designationStatus(hasQuote: boolean, quoteExists: boolean, state: 'noExpiry' | 'expired' | 'valid', differs: boolean): QuoteStatus {
  if (!hasQuote) return '';
  if (!quoteExists) return 'missing';
  if (!differs) return state;
  return state === 'expired' ? 'expiredChanged' : 'changed';
}
