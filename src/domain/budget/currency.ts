// The currencies of the budget (Tracker Dom_Currency; R-DAT-51..57,
// R-VAR-48..62): a valid code, the currency an amount is held in, what a form
// writes, how a rate reads. The rates themselves are exact decimals
// (domain/util/decimal): a missing rate is never assumed to be 1.
import type { Refusal } from '../model/records';
import { formatDecimal, parseRate, type Rate } from '../util/decimal';
import { clean, isBlank } from '../util/text';
import { budgetRefusal } from './messages';

export const normalizedCode = (v: unknown): string => clean(v).toUpperCase();

/** R-DAT-53: a currency code has three letters A to Z and is not in the list yet. */
export function codeProblem(code: unknown, existing: readonly string[]): Refusal | null {
  const wanted = normalizedCode(code);
  if (wanted === '') return budgetRefusal('BUD_CUR_CODE_EMPTY');
  if (wanted.length !== 3) return budgetRefusal('BUD_CUR_CODE_LENGTH', { code: wanted });
  if (!/^[A-Z]{3}$/.test(wanted)) return budgetRefusal('BUD_CUR_CODE_LETTERS', { code: wanted });
  if (existing.some((held) => normalizedCode(held) === wanted)) return budgetRefusal('BUD_CUR_EXISTS', { code: wanted });
  return null;
}

/** R-DAT-54: a rate typed: blank is no rate; anything but a number above zero is refused. */
export function typedRate(typed: unknown): { rate: Rate | null; refusal: Refusal | null } {
  if (isBlank(typed)) return { rate: null, refusal: null };
  const rate = parseRate(typed);
  return rate === null ? { rate: null, refusal: budgetRefusal('BUD_CUR_RATE', { value: clean(typed) }) } : { rate, refusal: null };
}

/** R-DAT-56: the currency of an amount: its own, else the one of its project, else the default one. */
export function retainedCurrency(own: unknown, project: unknown, defaultCode: unknown, fallback = ''): string {
  return normalizedCode(own) || normalizedCode(project) || normalizedCode(defaultCode) || normalizedCode(fallback);
}

/**
 * R-DAT-56: what a form writes in the currency of an item: a stored one
 * follows the choice; a blank one stays blank while the choice is the one
 * retained and the item holds no amount (it keeps following its project); it
 * is written with the first amount. Undefined: nothing to write.
 */
export function currencyToWrite(stored: unknown, chosen: unknown, retained: string, hasAmount: boolean): string | undefined {
  const held = normalizedCode(stored);
  const kept = normalizedCode(retained);
  const wanted = normalizedCode(chosen) || held || kept;
  if (held !== '') return wanted;
  if (wanted !== kept || hasAmount) return wanted === '' ? undefined : wanted;
  return undefined;
}

/** R-VAR-50: how a rate reads in the list: "1 (default)", "1 CAD = 0.74 USD", "(no rate)". */
export function rateText(code: unknown, rate: unknown, defaultCode: unknown, words: { isDefault: string; noRate: string } = { isDefault: '1 (default)', noRate: '(no rate)' }): string {
  if (normalizedCode(code) === normalizedCode(defaultCode)) return words.isDefault;
  const parsed = parseRate(rate);
  return parsed === null ? words.noRate : `1 ${normalizedCode(code)} = ${formatDecimal(parsed)} ${normalizedCode(defaultCode)}`;
}

/** R-DAT-55: the codes without a rate, named: one "has", several "have" (the variant of the message). */
export function missingRateRefusal(codes: readonly string[]): Refusal {
  return budgetRefusal('BUD_CUR_MISSING_RATE', { codes: codes.join(' and '), variant: codes.length > 1 ? 'many' : 'one' });
}

/** R-VAR-55: the currency amounts are shown in for a project, kept per project in one setting ("P-1=CAD;P-2=USD"). */
export function displayChoiceOf(choices: unknown, project: string): string {
  for (const part of clean(choices).split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim().toUpperCase() === project.trim().toUpperCase()) return normalizedCode(part.slice(at + 1));
  }
  return '';
}

export function withDisplayChoice(choices: unknown, project: string, code: string): string {
  const kept = clean(choices).split(';').map((part) => part.trim()).filter((part) => {
    const at = part.indexOf('=');
    return at > 0 && part.slice(0, at).trim().toUpperCase() !== project.trim().toUpperCase();
  });
  if (normalizedCode(code) !== '') kept.push(`${project.trim()}=${normalizedCode(code)}`);
  return kept.join(';');
}
