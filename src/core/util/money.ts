// Money is counted in whole cents (architecture § 4, principle 5): no float
// ever enters a calculation of amounts. An absent amount is `null`, which is
// not zero (principle 4).
import { numberToParts, parseNumberInput, type DecimalParts } from './numbers';

/** An amount in whole cents. */
export type Cents = number;

function assertCents(value: number, what: string): void {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${what} is not a whole number of cents: ${value}`);
}

/**
 * An exact decimal rounded to `decimals` places, half away from zero, as a
 * scaled integer (Tracker RoundCents: no banker's rounding).
 */
export function roundPartsHalfAway(parts: DecimalParts, decimals: number): bigint {
  const digits = BigInt(parts.digits);
  let scaled: bigint;
  if (parts.scale <= decimals) {
    scaled = digits * 10n ** BigInt(decimals - parts.scale);
  } else {
    const divisor = 10n ** BigInt(parts.scale - decimals);
    scaled = (digits * 2n + divisor) / (divisor * 2n);
  }
  return parts.negative ? -scaled : scaled;
}

/**
 * An amount to the cent, half away from zero: 1.005 → 101, -1.005 → -101.
 * A number is read on 15 significant digits, as a spreadsheet holds it.
 */
export function roundCents(amount: number | DecimalParts): Cents {
  const parts = typeof amount === 'number' ? numberToParts(amount) : amount;
  if (!parts) throw new RangeError(`Not an amount: ${String(amount)}`);
  const cents = Number(roundPartsHalfAway(parts, 2));
  assertCents(cents, 'The amount');
  return cents === 0 ? 0 : cents;
}

export const toCents = roundCents;

/** The amount as a number of units (display and export only). */
export function fromCents(cents: Cents): number {
  return cents / 100;
}

export type MoneyInput =
  | { ok: true; cents: Cents | null }
  | { ok: false; reason: 'ambiguous' | 'unreadable' };

/** An amount typed in a form: empty gives `null` (no amount), never 0. */
export function parseMoney(typed: unknown): MoneyInput {
  const read = parseNumberInput(typed);
  if (read.ok) return { ok: true, cents: roundCents(read.parts) };
  if (read.reason === 'empty') return { ok: true, cents: null };
  return { ok: false, reason: read.reason };
}

export interface FormatCentsOptions {
  /** Thousands separator; none by default. */
  group?: string;
  /** Decimal separator; a point by default. */
  decimal?: string;
  /** `false` drops ".00" on whole amounts. */
  alwaysDecimals?: boolean;
}

/** "1234.56"; `null` gives "". */
export function formatCents(cents: Cents | null | undefined, opts: FormatCentsOptions = {}): string {
  if (cents === null || cents === undefined) return '';
  assertCents(cents, 'The amount');
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  let whole = String(Math.floor(absolute / 100));
  const fraction = String(absolute % 100).padStart(2, '0');
  if (opts.group) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, opts.group);
  const text = opts.alwaysDecimals === false && fraction === '00' ? whole : `${whole}${opts.decimal ?? '.'}${fraction}`;
  return negative ? `-${text}` : text;
}

/**
 * `count` amounts that add up to `total` exactly: the even share truncated
 * toward zero, the remainder on the last one (Tracker Dom_Spread.Shares).
 */
export function splitCents(total: Cents, count: number): Cents[] {
  assertCents(total, 'The total');
  if (!Number.isInteger(count) || count <= 0) return [];
  const share = Math.trunc(total / count);
  const parts = new Array<Cents>(count).fill(share === 0 ? 0 : share);
  parts[count - 1] = total - share * (count - 1);
  return parts;
}

/**
 * Parts brought to add up to `total` exactly, none below 0: a positive gap
 * goes on the last part; a negative one is taken from the last part down to
 * 0, then from the one before, and so on (Tracker Dom_Spread.BalancedParts).
 */
export function balanceParts(parts: readonly Cents[], total: Cents): Cents[] {
  const result = parts.slice();
  if (result.length === 0) return result;
  let gap = total;
  for (const part of result) gap -= part;
  for (let i = result.length - 1; gap < 0 && i >= 0; i--) {
    const part = result[i]!;
    if (part > 0) {
      const taken = Math.min(part, -gap);
      result[i] = part - taken;
      gap += taken;
    }
  }
  if (gap !== 0) result[result.length - 1] = result[result.length - 1]! + gap;
  return result;
}

/**
 * `total` shared in proportion to whole weights: each part truncated toward
 * zero to the cent, the cents left put back by balanceParts (on the last
 * part). Equal weights give exactly splitCents.
 */
export function splitByWeights(total: Cents, weights: readonly (number | bigint)[]): Cents[] {
  assertCents(total, 'The total');
  if (weights.length === 0) return [];
  const big = weights.map((w) => {
    const weight = BigInt(w);
    if (weight < 0n) throw new RangeError('A weight cannot be negative.');
    return weight;
  });
  const sum = big.reduce((a, b) => a + b, 0n);
  if (sum === 0n) return balanceParts(new Array<Cents>(weights.length).fill(0), total);
  const totalBig = BigInt(total);
  // BigInt division truncates toward zero, as VBA's Fix.
  const parts = big.map((weight) => Number((totalBig * weight) / sum));
  return balanceParts(parts, total);
}

/** `percent` % of an amount, to the cent, half away from zero. */
export function percentOfCents(cents: Cents, percent: number | DecimalParts): Cents {
  const parts = typeof percent === 'number' ? numberToParts(percent) : percent;
  if (!parts) throw new RangeError(`Not a percentage: ${String(percent)}`);
  const product = BigInt(cents) * BigInt(parts.digits) * (parts.negative ? -1n : 1n);
  const divisor = 100n * 10n ** BigInt(parts.scale);
  const negative = product < 0n;
  const absolute = negative ? -product : product;
  const rounded = (absolute * 2n + divisor) / (divisor * 2n);
  const result = Number(negative ? -rounded : rounded);
  assertCents(result, 'The amount');
  return result === 0 ? 0 : result;
}

/** Sum of amounts where `null` means "no amount": null when every value is null (null is not 0). */
export function sumCents(values: Iterable<Cents | null | undefined>): Cents | null {
  let total: Cents | null = null;
  for (const value of values) {
    if (value === null || value === undefined) continue;
    total = (total ?? 0) + value;
  }
  return total;
}

/** a + b where `null` means "no amount". */
export function addCents(a: Cents | null | undefined, b: Cents | null | undefined): Cents | null {
  return sumCents([a, b]);
}

/** True for an absent amount; 0 is an amount. */
export function isNoAmount(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}
