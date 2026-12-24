// Exact decimals on BigInt with 10 decimal places, for exchange rates and
// percentages (architecture § 4, principle 5; R-DAT-51..57, R-VAR-57..60).
// A rate is stored as its canonical text ("0.74"): BigInt is not JSON.
import { roundPartsHalfAway, type Cents } from './money';
import { numberToParts, parseDecimalParts, type DecimalParts } from './numbers';

export const RATE_DECIMALS = 10;
const SCALE = 10n ** BigInt(RATE_DECIMALS);

/** A decimal scaled by 10^10: 0.74 is 7400000000n. */
export type Decimal10 = bigint;
/** Units of the default currency for ONE unit of the currency (R-DAT-54); always above zero. */
export type Rate = Decimal10;

export type RoundingMode =
  /** Half away from zero: the Tracker's RoundCents (budget amounts). */
  | 'half-away'
  /** Half to even: VBA's Round (display conversion R-VAR-59, rebased rates R-DAT-57). */
  | 'half-even';

function abs(n: bigint): bigint {
  return n < 0n ? -n : n;
}

/** numerator / denominator rounded to an integer. */
export function roundDiv(numerator: bigint, denominator: bigint, mode: RoundingMode = 'half-away'): bigint {
  if (denominator === 0n) throw new RangeError('Division by zero.');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const n = abs(numerator);
  const d = abs(denominator);
  let quotient = n / d;
  const twice = (n % d) * 2n;
  if (twice > d || (twice === d && (mode === 'half-away' || quotient % 2n === 1n))) quotient += 1n;
  return negative ? -quotient : quotient;
}

function toParts(v: unknown): DecimalParts | null {
  if (typeof v === 'number') return numberToParts(v);
  if (typeof v === 'string') return parseDecimalParts(v);
  return null;
}

/** Reads a number or a text as an exact decimal on 10 places (further digits rounded half away). */
export function parseDecimal(v: unknown): Decimal10 | null {
  if (typeof v === 'bigint') return v * SCALE;
  const parts = toParts(v);
  return parts ? roundPartsHalfAway(parts, RATE_DECIMALS) : null;
}

/** "0.74": a point, no trailing zero, no exponent. */
export function formatDecimal(value: Decimal10, maxDecimals: number = RATE_DECIMALS): string {
  let scaled = value;
  if (maxDecimals < RATE_DECIMALS) {
    const cut = 10n ** BigInt(RATE_DECIMALS - maxDecimals);
    scaled = roundDiv(value, cut, 'half-away') * cut;
  }
  const negative = scaled < 0n;
  const digits = abs(scaled).toString().padStart(RATE_DECIMALS + 1, '0');
  const whole = digits.slice(0, digits.length - RATE_DECIMALS);
  const fraction = digits.slice(digits.length - RATE_DECIMALS).replace(/0+$/, '');
  return (negative ? '-' : '') + whole + (fraction ? `.${fraction}` : '');
}

export function decimalToNumber(value: Decimal10): number {
  return Number(formatDecimal(value));
}

// --------------------------------------------------------------------------
// Rates
// --------------------------------------------------------------------------

/**
 * A stored rate: a number strictly above zero. Blank, text, zero or a
 * negative number mean "no rate" (R-DAT-54): never an assumed 1.
 */
export function parseRate(v: unknown): Rate | null {
  const value = typeof v === 'bigint' ? v : parseDecimal(typeof v === 'string' ? v.trim() : v);
  return value !== null && value > 0n ? value : null;
}

export const formatRate = formatDecimal;

/** A typed rate: blank is "no rate"; anything but a number above zero is refused (R-DAT-54). */
export function rateProblem(typed: unknown): { rate: Rate | null; problem: string } {
  if (typed === null || typed === undefined || (typeof typed === 'string' && typed.trim() === '')) {
    return { rate: null, problem: '' };
  }
  const rate = parseRate(typed);
  if (rate !== null) return { rate, problem: '' };
  return {
    rate: null,
    problem: 'The rate must be a number above zero (1.35, 0.74...), or blank for no rate: ' +
      `'${String(typed).trim()}' is not one.`,
  };
}

/**
 * The rate of a currency once `newDefaultRate` (the former rate of the new
 * default currency) becomes 1, rounded to 10 decimals; no rate stays no rate
 * (R-DAT-57).
 */
export function rebaseRate(oldRate: Rate | null, newDefaultRate: Rate | null): Rate | null {
  if (oldRate === null || newDefaultRate === null || newDefaultRate <= 0n || oldRate <= 0n) return null;
  return roundDiv(oldRate * SCALE, newDefaultRate, 'half-even');
}

/** A conversion factor kept as an exact fraction. */
export interface Factor {
  num: bigint;
  den: bigint;
}

export const UNIT_FACTOR: Factor = { num: 1n, den: 1n };

function sameCode(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

/**
 * The factor that turns an amount in `fromCode` into `toCode`: 1 for the same
 * code (no rate needed); else Rate(from) / Rate(to); null when either has no
 * rate — a missing rate is never assumed to be 1 (R-DAT-55).
 */
export function conversionFactor(
  fromCode: string, fromRate: Rate | null, toCode: string, toRate: Rate | null,
): Factor | null {
  if (sameCode(fromCode, toCode)) return UNIT_FACTOR;
  if (fromRate === null || toRate === null || fromRate <= 0n || toRate <= 0n) return null;
  return { num: fromRate, den: toRate };
}

/** cents × factor, rounded to the cent. Budget amounts round half away from zero. */
export function convertCents(cents: Cents, factor: Factor, mode: RoundingMode = 'half-away'): Cents {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`Not a whole number of cents: ${cents}`);
  const result = Number(roundDiv(BigInt(cents) * factor.num, factor.den, mode));
  if (!Number.isSafeInteger(result)) throw new RangeError('The converted amount is out of range.');
  return result === 0 ? 0 : result;
}

/** cents × rate, to the cent. */
export function mulRate(cents: Cents, rate: Rate, mode: RoundingMode = 'half-away'): Cents {
  return convertCents(cents, { num: rate, den: SCALE }, mode);
}

/** cents ÷ rate, to the cent. */
export function divRate(cents: Cents, rate: Rate, mode: RoundingMode = 'half-away'): Cents {
  if (rate <= 0n) throw new RangeError('A rate is above zero.');
  return convertCents(cents, { num: SCALE, den: rate }, mode);
}

/** The factor as a text rounded to `decimals` places ("1.3514"), for banners. */
export function factorText(factor: Factor, decimals = 4): string {
  return formatDecimal(roundDiv(factor.num * SCALE, factor.den, 'half-away'), decimals);
}

/** The codes without a rate among the two of a conversion, joined by " and " (R-DAT-55). */
export function missingRates(
  fromCode: string, fromRate: Rate | null, toCode: string, toRate: Rate | null,
): string {
  if (sameCode(fromCode, toCode)) return '';
  const missing: string[] = [];
  if (fromRate === null) missing.push(fromCode.trim().toUpperCase());
  if (toRate === null) missing.push(toCode.trim().toUpperCase());
  return missing.join(' and ');
}
