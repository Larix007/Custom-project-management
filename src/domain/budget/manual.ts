// The manual spread of a work item (Tracker Dom_ManualSpread, R-BUD-35,
// R-BUD-40..42, R-DAT-76..78): one value per month, all amounts or all
// percentages. One invariant, shown as it is: Total = the months + what is
// not allocated, never below 0. A percentage is an exact decimal of 10
// places; an amount is whole cents.
import type { Refusal } from '../model/records';
import type { MonthKey } from '../util/dates';
import { formatCents, roundPartsHalfAway, type Cents } from '../util/money';
import { numberToParts, parseDecimalParts, type DecimalParts } from '../util/numbers';
import { clean } from '../util/text';
import { monthsTotal, spreadAmounts, type ManualLine } from './forecast';
import { budgetRefusal } from './messages';
import { monthLabel } from './periods';
import { balancedParts, shares, windowMonths, type SpreadKind, type SpreadWindow } from './spread';

/** A percentage scaled by 10^10 (33.3333333333 % = 333333333333n). */
export type Percent = bigint;
const PLACES = 10;
const UNIT = 10n ** BigInt(PLACES);
const HUNDRED = 100n * UNIT;
/** 10^12 units: no sum of amounts leaves the exact integers. */
const MAX_CENTS = 100_000_000_000_000;

const roundDiv = (num: bigint, den: bigint): bigint => (num >= 0n ? (num * 2n + den) / (den * 2n) : -((-num * 2n + den) / (den * 2n)));

function partsOf(value: unknown): DecimalParts | null {
  if (typeof value === 'bigint') return { negative: value < 0n, digits: (value < 0n ? -value : value).toString(), scale: PLACES };
  if (typeof value === 'number') return Number.isFinite(value) ? numberToParts(value) : null;
  const text = clean(value).replace(/[\s\u00a0\u202f]/g, '');
  return text === '' ? null : parseDecimalParts(text);
}

/** The percentage of a line, to 10 decimals; null when it does not read. */
export function percentOf(value: unknown): Percent | null {
  const parts = partsOf(value);
  return parts ? roundPartsHalfAway(parts, PLACES) : null;
}

/** "33.33", "12.5" as stored: a point, no exponent, no trailing zero. */
export function percentValue(percent: Percent): string {
  const digits = (percent < 0n ? -percent : percent).toString().padStart(PLACES + 1, '0');
  const fraction = digits.slice(-PLACES).replace(/0+$/, '');
  return `${percent < 0n ? '-' : ''}${digits.slice(0, -PLACES)}${fraction === '' ? '' : `.${fraction}`}`;
}

/** "33.33", "100.00", "33.3333333333": two decimals at least (Format "0.00########"). */
export function percentText(percent: Percent): string {
  const [whole, fraction = ''] = percentValue(percent).split('.');
  return `${whole}.${fraction.padEnd(2, '0')}`;
}

/** "1,234.50 CAD". */
export const amountWithCode = (amount: Cents, code = ''): string => `${formatCents(amount, { group: ',' })}${clean(code) === '' ? '' : ` ${clean(code)}`}`;

export type TypedEntry = { blank: true } | { blank: false; cents: Cents } | { blank: false; percent: Percent } | { blank: false; refusal: Refusal };

/**
 * R-BUD-40: a value typed for a month: blank = no line; an amount to the
 * cent, 0 or more, below 10^12; a percentage from 0 to 100 ("%" allowed), to
 * 10 decimals. A negative value is refused before any rounding.
 */
export function typedEntry(typed: unknown, percent: boolean): TypedEntry {
  const shown = typeof typed === 'number' ? String(typed) : clean(typed);
  let text = shown;
  if (text === '') return { blank: true };
  if (percent && text.endsWith('%')) text = text.slice(0, -1).trim();
  const parts = partsOf(typeof typed === 'number' ? typed : text);
  if (!parts) {
    const ambiguous = /^[+-]?[1-9]\d{0,2},\d{3}$/.test(text.replace(/\s/g, ''));
    return { blank: false, refusal: budgetRefusal(ambiguous ? 'BUD_SPREAD_AMBIGUOUS' : 'BUD_SPREAD_NOT_NUMBER', { value: shown }) };
  }
  const negative = parts.negative && BigInt(parts.digits) !== 0n;
  if (percent) {
    if (negative) return { blank: false, refusal: budgetRefusal('BUD_SPREAD_PERCENT_NEGATIVE') };
    const value = roundPartsHalfAway(parts, PLACES);
    if (roundPartsHalfAway(parts, 20) > HUNDRED * UNIT) return { blank: false, refusal: budgetRefusal('BUD_SPREAD_ABOVE_100', { value: shown }) };
    return { blank: false, percent: value };
  }
  if (negative) return { blank: false, refusal: budgetRefusal('BUD_SPREAD_AMOUNT_NEGATIVE') };
  const cents = roundPartsHalfAway(parts, 2);
  if (cents >= BigInt(MAX_CENTS)) return { blank: false, refusal: budgetRefusal('BUD_SPREAD_TOO_LARGE', { value: shown }) };
  return { blank: false, cents: Number(cents) };
}

/** The lines of what a window holds, a blank giving none; the first value refused names its month ("Mar 2027: ...", in the language of `names`). */
export function linesOfEntries(entries: readonly { month: MonthKey; text: unknown }[], percent: boolean, names?: readonly string[]): { lines: ManualLine[]; refusal: Refusal | null } {
  const lines: ManualLine[] = [];
  let refusal: Refusal | null = null;
  for (const entry of entries) {
    const typed = typedEntry(entry.text, percent);
    if (typed.blank) continue;
    if ('refusal' in typed) {
      refusal ??= budgetRefusal('BUD_SPREAD_MONTH', { month: monthLabel(entry.month, names), reason: typed.refusal.message, cause: typed.refusal.code });
      continue;
    }
    lines.push('cents' in typed ? { month: entry.month, value: typed.cents, percent: false } : { month: entry.month, value: percentValue(typed.percent), percent: true });
  }
  return { lines, refusal };
}

/** A line that counts: a month and a value that reads. */
const readable = (line: ManualLine): boolean => !!line.month && (line.percent ? percentOf(line.value) !== null : typeof line.value === 'number' && Number.isFinite(line.value));

/** True when the lines that read are percentages (a spread is all amounts or all percentages; none = amounts). */
export function isPercentLines(lines: readonly ManualLine[]): boolean {
  const read = lines.filter(readable);
  return read.length > 0 && read.every((line) => line.percent);
}

export const hasPercentLine = (lines: readonly ManualLine[]): boolean => lines.some((line) => readable(line) && line.percent);

/** A negative line (typed in the data): it counts 0 and blocks OK until corrected. */
export const hasNegativeLine = (lines: readonly ManualLine[]): boolean =>
  lines.some((line) => readable(line) && (line.percent ? percentOf(line.value)! < 0n : (line.value as number) < 0));

/** The percentages added up, a negative one counting 0. */
export function percentTotal(lines: readonly ManualLine[]): Percent {
  let total = 0n;
  for (const line of lines) {
    if (!readable(line) || !line.percent) continue;
    const value = percentOf(line.value)!;
    if (value > 0n) total += value;
  }
  return total;
}

/**
 * R-DAT-69 (Dom_ManualSpread.PercentsOver, V-227): the lines are percentages that add up to more than 100.
 * Only data written outside the window can hold them (the window refuses it).
 */
export const percentsOver = (lines: readonly ManualLine[]): boolean => isPercentLines(lines) && percentTotal(lines) > HUNDRED;

/** R-DAT-69 (Dat_Forecast.ReviewIds): a manual spread to review: percentages beyond 100 (V-227) or a negative line (V-231). */
export const needsReview = (lines: readonly ManualLine[]): boolean => lines.length > 0 && (percentsOver(lines) || hasNegativeLine(lines));

/** R-BUD-41: the months a window shows: those of the item's window, plus those of the lines outside it, ascending, each once. */
export function entryMonths(span: SpreadWindow | null, lines: readonly ManualLine[]): MonthKey[] {
  const months = new Set<MonthKey>(span ? windowMonths(span) : []);
  for (const line of lines) if (readable(line)) months.add(line.month!);
  return [...months].sort();
}

export const isOutsideWindow = (month: MonthKey, span: SpreadWindow | null): boolean => !span || !windowMonths(span).includes(month);

export interface SpreadTotals {
  /** What the months add up to, as the budget counts them. */
  spread: Cents;
  /** What they leave of the target: never below 0. */
  unallocated: Cents;
  /** The total the budget counts: the target, raised to the months when they go beyond it. */
  total: Cents;
  spreadPercent: Percent;
  unallocatedPercent: Percent;
}

/** R-BUD-41: ONE truth for the figures: what the window shows is what the budget counts for the same lines. */
export function spreadTotals(lines: readonly ManualLine[], target: Cents): SpreadTotals {
  const counted = spreadAmounts({ target, kind: 'manual', span: null, lines });
  const spread = monthsTotal(counted.months);
  let spreadPercent = 0n;
  if (isPercentLines(lines)) spreadPercent = percentTotal(lines);
  else if (counted.target !== 0) spreadPercent = roundDiv(BigInt(spread) * HUNDRED, BigInt(counted.target));
  const known = isPercentLines(lines) || counted.target !== 0;
  return { spread, unallocated: counted.notDated, total: spread + counted.notDated, spreadPercent, unallocatedPercent: known ? HUNDRED - spreadPercent : 0n };
}

/** R-BUD-42: percentages may not add up to more than 100; amounts are never asked about. */
export function saveRefusal(lines: readonly ManualLine[], percent: boolean): Refusal | null {
  if (!percent || lines.length === 0) return null;
  const total = percentTotal(lines);
  return total > HUNDRED ? budgetRefusal('BUD_SPREAD_OVER_100', { total: percentText(total) }) : null;
}

/** The months of an amount spread beyond the cost: the save of the item's form refuses them, the window raises the total. */
export function monthsProblem(lines: readonly ManualLine[], target: Cents, subject: string, code = ''): Refusal | null {
  const total = spreadTotals(lines, Math.max(0, target)).spread;
  if (target <= 0 || total <= target) return null;
  const said = subject.charAt(0).toUpperCase() + subject.slice(1);
  return budgetRefusal('BUD_COST_BELOW_MONTHS', { subject: said, amount: amountWithCode(target, code), total: amountWithCode(total, code), variant: isPercentLines(lines) ? 'percent' : 'amount' });
}

function balance(values: bigint[], converted: boolean[], months: (MonthKey | null)[], expected: bigint): void {
  // The rounding goes to the latest month converted, as the budget puts it; a later line of the same month after.
  const order = values.map((_, i) => i).filter((i) => converted[i]).sort((a, b) => ((months[a] ?? '') < (months[b] ?? '') ? -1 : (months[a] ?? '') > (months[b] ?? '') ? 1 : a - b));
  if (order.length === 0) return;
  const balanced = balancedParts(order.map((i) => Number(values[i])), Number(expected));
  order.forEach((i, k) => { values[i] = BigInt(balanced[k]!); });
}

/**
 * R-BUD-42: a change of mode converts against the target: amount = target ×
 * % / 100 to the cent, % = amount / target × 100 to 10 decimals; amounts
 * converted there and back come back unchanged. Nothing converts against 0.
 */
export function convertedLines(lines: readonly ManualLine[], toPercent: boolean, target: Cents): ManualLine[] {
  const read = lines.filter(readable);
  const values: bigint[] = [];
  const converted: boolean[] = [];
  let source = 0n;
  let given = 0n;
  for (const line of read) {
    const own = line.percent ? percentOf(line.value)! : BigInt(line.value as number);
    if (line.percent === toPercent) { values.push(own); converted.push(false); continue; }
    if (target === 0) return [];
    const value = toPercent ? roundDiv(own * HUNDRED, BigInt(target)) : roundDiv(BigInt(target) * own, HUNDRED);
    values.push(value);
    converted.push(true);
    source += own;
    given += value;
  }
  if (converted.some(Boolean)) {
    const expected = toPercent ? roundDiv(source * HUNDRED, BigInt(target)) : roundDiv(BigInt(target) * source, HUNDRED);
    if (expected !== given) balance(values, converted, read.map((line) => line.month), expected);
  }
  return read.map((line, i) => ({ month: line.month, value: toPercent ? percentValue(values[i]!) : Number(values[i]), percent: toPercent }));
}

/** R-BUD-41: Spread evenly: the target (or 100 %) in equal parts, the remainder on the last month; the budget counts the same amounts in both modes. */
export function evenLines(months: readonly MonthKey[], percent: boolean, target: Cents): ManualLine[] {
  if (months.length === 0) return [];
  const amounts = shares(Math.max(0, target), months.length);
  if (!percent) return months.map((month, i) => ({ month, value: amounts[i]!, percent: false }));
  let given = 0n;
  return months.map((month, i) => {
    let share: bigint;
    if (i === months.length - 1) share = HUNDRED - given;
    else share = target > 0 ? roundDiv(BigInt(amounts[i]!) * HUNDRED, BigInt(target)) : HUNDRED / BigInt(months.length);
    given += share;
    return { month, value: percentValue(share), percent: true };
  });
}

/** R-BUD-41 (V-227): the months a spread starts from when the item comes to manual from another mode: what that mode spread, as amounts. */
export function prefillLines(previous: SpreadKind, target: Cents, span: SpreadWindow | null, countsRemainingDays = true): ManualLine[] {
  if (previous === 'manual' || target <= 0 || !span) return [];
  return spreadAmounts({ target, kind: previous, span, countsRemainingDays }).months.map((month) => ({ month: month.month, value: month.amount, percent: false }));
}

/**
 * R-BUD-44: the lines of a manual spread in amounts once a value is typed in
 * a month: one line per other month (the lines of a month added up), then the
 * month typed — none for a blank, a month of 0 for 0. The other months are kept.
 */
export function monthWrite(lines: readonly ManualLine[], month: MonthKey, typed: unknown, names?: readonly string[]): { lines: ManualLine[] } | { refusal: Refusal } {
  const entry = typedEntry(typed, false);
  if (!entry.blank && 'refusal' in entry) return { refusal: budgetRefusal('BUD_SPREAD_MONTH', { month: monthLabel(month, names), reason: entry.refusal.message, cause: entry.refusal.code }) };
  const sums = new Map<MonthKey, Cents>();
  for (const line of lines) {
    if (!readable(line) || line.percent || line.month === month) continue;
    sums.set(line.month!, (sums.get(line.month!) ?? 0) + (line.value as number));
  }
  const result: ManualLine[] = [...sums].map(([key, value]) => ({ month: key, value, percent: false }));
  if (!entry.blank && 'cents' in entry) result.push({ month, value: entry.cents, percent: false });
  return { lines: result };
}

/** R-BUD-44: the cost that follows the months: what was not dated is kept — max(0, cost − the months before) — plus the months after. */
export function newForecastCost(oldCost: Cents | null, before: readonly ManualLine[], after: readonly ManualLine[]): Cents {
  const sum = (lines: readonly ManualLine[]): Cents => spreadTotals(lines, 0).spread;
  return Math.max(0, Math.max(0, oldCost ?? 0) - sum(before)) + sum(after);
}
