// Exact fractions (R-VAR-28, R-VAR-31, R-VAR-32): a share of time is a number of days over a
// number of days, an earned amount is cents times that share. They are added
// as fractions and rounded ONCE, to the cent, half away from zero (Tracker
// Dom_Forecast.RoundCents) — no float enters the calculation of an amount.
import { roundDiv } from '../util/decimal';
import type { Cents } from '../util/money';

/** numerator / denominator; the denominator is always above zero. */
export interface Frac {
  n: bigint;
  d: bigint;
}

export const ZERO: Frac = { n: 0n, d: 1n };
export const ONE: Frac = { n: 1n, d: 1n };

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x === 0n ? 1n : x;
}

/** A fraction in lowest terms; a denominator of zero or below gives null (R-VAR-14, R-VAR-35: nothing is divided by 0 or less). */
export function frac(n: number | bigint, d: number | bigint = 1): Frac | null {
  const num = BigInt(n);
  const den = BigInt(d);
  if (den <= 0n) return null;
  const g = gcd(num, den);
  return { n: num / g, d: den / g };
}

export function addFrac(a: Frac, b: Frac): Frac {
  const n = a.n * b.d + b.n * a.d;
  const d = a.d * b.d;
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

/** An amount in cents times a share. */
export function scale(cents: Cents, share: Frac): Frac {
  const n = BigInt(cents) * share.n;
  const g = gcd(n, share.d);
  return { n: n / g, d: share.d / g };
}

/** To the cent, half away from zero. */
export const roundFrac = (value: Frac): Cents => { const cents = Number(roundDiv(value.n, value.d)); return cents === 0 ? 0 : cents; };

/** -1, 0 or 1: how a / b compares with c / d. */
export function compareFrac(a: Frac, b: Frac): number {
  const left = a.n * b.d;
  const right = b.n * a.d;
  return left < right ? -1 : left > right ? 1 : 0;
}

export const isOne = (value: Frac): boolean => value.n === value.d;
export const isZero = (value: Frac): boolean => value.n === 0n;

/** The value as a number: for a display, a sort or an export only. */
export const fracNumber = (value: Frac): number => Number(value.n) / Number(value.d);

/** The fraction rounded to `decimals` places as a scaled integer, half away from zero (0.6917 → 69 with 2). */
export const fracScaled = (value: Frac, decimals: number): bigint => roundDiv(value.n * 10n ** BigInt(decimals), value.d);
