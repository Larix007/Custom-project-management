import { describe, expect, it } from 'vitest';
import {
  conversionFactor, convertCents, decimalToNumber, divRate, factorText, formatDecimal, formatRate, missingRates,
  mulRate, parseDecimal, parseRate, rateProblem, RATE_DECIMALS, rebaseRate, roundDiv, UNIT_FACTOR,
} from '../../../src/domain/util/decimal';

const rate = (text: string) => parseRate(text)!;

describe('exact decimals on 10 places', () => {
  it('reads numbers and texts exactly', () => {
    expect(RATE_DECIMALS).toBe(10);
    expect(parseDecimal('0.74')).toBe(7400000000n);
    expect(parseDecimal(0.74)).toBe(7400000000n);
    expect(parseDecimal('1,35')).toBe(13500000000n);
    expect(parseDecimal('-2')).toBe(-20000000000n);
    expect(parseDecimal(0.1 + 0.2)).toBe(3000000000n);
    expect(parseDecimal('0.00000000015')).toBe(2n); // the 11th decimal rounds half away
    expect(parseDecimal('0.00000000014')).toBe(1n);
    expect(parseDecimal(3n)).toBe(30000000000n);
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal(null)).toBeNull();
    expect(parseDecimal('')).toBeNull();
  });

  it('writes them with a point, no trailing zero, no exponent', () => {
    expect(formatDecimal(7400000000n)).toBe('0.74');
    expect(formatDecimal(10000000000n)).toBe('1');
    expect(formatDecimal(1n)).toBe('0.0000000001');
    expect(formatDecimal(-13513513514n)).toBe('-1.3513513514');
    expect(formatDecimal(13513513514n, 4)).toBe('1.3514');
    expect(formatDecimal(19999999999n, 2)).toBe('2');
    expect(formatDecimal(0n)).toBe('0');
    expect(decimalToNumber(13500000000n)).toBe(1.35);
  });

  it('round-trips through text: a rate is stored as text', () => {
    for (const text of ['0.74', '1.08', '1.3513513514', '120', '0.0000000001']) {
      expect(formatRate(rate(text))).toBe(text);
    }
  });
});

describe('roundDiv', () => {
  it('rounds half away from zero or half to even', () => {
    expect(roundDiv(5n, 2n)).toBe(3n);
    expect(roundDiv(-5n, 2n)).toBe(-3n);
    expect(roundDiv(5n, -2n)).toBe(-3n);
    expect(roundDiv(5n, 2n, 'half-even')).toBe(2n);
    expect(roundDiv(7n, 2n, 'half-even')).toBe(4n);
    expect(roundDiv(-7n, 2n, 'half-even')).toBe(-4n);
    expect(roundDiv(-5n, 2n, 'half-even')).toBe(-2n);
    expect(roundDiv(7n, 3n)).toBe(2n);
    expect(roundDiv(8n, 3n)).toBe(3n);
    expect(roundDiv(0n, 3n)).toBe(0n);
    expect(() => roundDiv(1n, 0n)).toThrow(RangeError);
  });
});

describe('rates — R-DAT-54', () => {
  it('reads a number strictly above zero; anything else is no rate', () => {
    expect(parseRate('1.35')).toBe(13500000000n);
    expect(parseRate(' 0,74 ')).toBe(7400000000n);
    expect(parseRate(1)).toBe(10000000000n);
    for (const v of ['', '  ', 'abc', 0, '0', -1, '-0.5', null, undefined, true]) expect(parseRate(v)).toBeNull();
  });

  it('never assumes 1 for a missing rate', () => {
    expect(parseRate('')).not.toBe(parseRate('1'));
  });

  it('checks a typed rate (Tst_Currency)', () => {
    expect(rateProblem('1.35')).toEqual({ rate: 13500000000n, problem: '' });
    expect(rateProblem('')).toEqual({ rate: null, problem: '' });
    expect(rateProblem('   ')).toEqual({ rate: null, problem: '' });
    expect(rateProblem(null)).toEqual({ rate: null, problem: '' });
    expect(rateProblem('abc').problem).toBe(
      "The rate must be a number above zero (1.35, 0.74...), or blank for no rate: 'abc' is not one.",
    );
    expect(rateProblem('0').problem).toContain("'0' is not one.");
    expect(rateProblem('-2').rate).toBeNull();
    expect(rateProblem('-2').problem.length).toBeGreaterThan(0);
  });
});

describe('conversion — R-DAT-55, R-VAR-57..60', () => {
  it('needs no rate between a currency and itself', () => {
    expect(conversionFactor('USD', null, 'usd', null)).toBe(UNIT_FACTOR);
    expect(conversionFactor(' cad ', null, 'CAD', rate('0.74'))).toBe(UNIT_FACTOR);
  });

  it('gives no factor when either rate is missing', () => {
    expect(conversionFactor('CAD', null, 'USD', rate('1'))).toBeNull();
    expect(conversionFactor('USD', rate('1'), 'CAD', null)).toBeNull();
    expect(conversionFactor('CAD', null, 'EUR', null)).toBeNull();
  });

  it('converts through the default currency: Rate(from) / Rate(to) (Tst_Currency)', () => {
    // 1 CAD = 0.74 USD (default USD = 1): 100 CAD = 74 USD; 74 USD = 100 CAD.
    expect(convertCents(10000, conversionFactor('CAD', rate('0.74'), 'USD', rate('1'))!)).toBe(7400);
    expect(convertCents(7400, conversionFactor('USD', rate('1'), 'CAD', rate('0.74'))!)).toBe(10000);
    // 1 EUR = 1.08 USD, 1 CAD = 0.74 USD: 74 EUR = 108 CAD.
    expect(convertCents(7400, conversionFactor('EUR', rate('1.08'), 'CAD', rate('0.74'))!)).toBe(10800);
  });

  it('rounds budget amounts half away from zero, exactly', () => {
    const half = { num: 1n, den: 2n };
    expect(convertCents(1, half)).toBe(1);
    expect(convertCents(-1, half)).toBe(-1);
    expect(convertCents(3, half)).toBe(2);
    expect(convertCents(1, half, 'half-even')).toBe(0);
    expect(convertCents(3, half, 'half-even')).toBe(2);
    expect(convertCents(0, half)).toBe(0);
    // 0.615 × 100 is 61.5 exactly: no float drift to 61.
    expect(mulRate(100, rate('0.615'))).toBe(62);
    expect(mulRate(1000, rate('1.35'))).toBe(1350);
    expect(divRate(1350, rate('1.35'))).toBe(1000);
    expect(divRate(100, rate('3'))).toBe(33);
    expect(() => divRate(100, 0n)).toThrow(RangeError);
    expect(() => convertCents(1.5, half)).toThrow(RangeError);
  });

  it('writes the factor on 4 decimals for the banners', () => {
    expect(factorText(conversionFactor('USD', rate('1'), 'CAD', rate('0.74'))!)).toBe('1.3514');
    expect(factorText(UNIT_FACTOR)).toBe('1');
    expect(factorText({ num: 2n, den: 3n }, 2)).toBe('0.67');
  });

  it('names the currencies without a rate', () => {
    expect(missingRates('CAD', null, 'USD', rate('1'))).toBe('CAD');
    expect(missingRates('cad', null, 'eur', null)).toBe('CAD and EUR');
    expect(missingRates('USD', rate('1'), 'CAD', rate('0.74'))).toBe('');
    expect(missingRates('USD', null, 'usd', null)).toBe('');
  });
});

describe('rebaseRate — R-DAT-57 (Tst_Currency.TestRebase)', () => {
  it('divides every rate by the rate of the new default, to 10 decimals', () => {
    // USD default; 1 CAD = 0.74 USD, 1 EUR = 1.08 USD; CAD becomes the default.
    expect(formatRate(rebaseRate(rate('0.74'), rate('0.74'))!)).toBe('1');
    expect(formatRate(rebaseRate(rate('1'), rate('0.74'))!)).toBe('1.3513513514');
    expect(formatRate(rebaseRate(rate('1.08'), rate('0.74'))!)).toBe('1.4594594595');
  });

  it('keeps "no rate" and rebases nothing on a default without rate', () => {
    expect(rebaseRate(null, rate('0.74'))).toBeNull();
    expect(rebaseRate(rate('1.08'), null)).toBeNull();
    expect(rebaseRate(rate('1.08'), 0n)).toBeNull();
  });

  it('keeps conversions between two currencies unchanged by a rebase', () => {
    const cad = rate('0.74');
    const eur = rate('1.08');
    const before = convertCents(1234567, conversionFactor('EUR', eur, 'CAD', cad)!);
    const after = convertCents(1234567, conversionFactor('EUR', rebaseRate(eur, cad), 'CAD', rebaseRate(cad, cad))!);
    expect(after).toBe(before);
  });
});
