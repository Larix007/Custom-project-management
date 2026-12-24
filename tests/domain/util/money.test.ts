import { describe, expect, it } from 'vitest';
import {
  addCents, balanceParts, formatCents, fromCents, isNoAmount, parseMoney, percentOfCents, roundCents, splitByWeights,
  splitCents, sumCents,
} from '../../../src/domain/util/money';

describe('roundCents — Tracker Dom_Forecast.RoundCents', () => {
  it('rounds half away from zero, never to the even cent', () => {
    // The cases of Tst_Forecast.
    expect(roundCents(2.345)).toBe(235);
    expect(roundCents(0.125)).toBe(13);
    expect(roundCents(1234.564951)).toBe(123456);
    expect(roundCents(-0.125)).toBe(-13);
    expect(roundCents(1.004)).toBe(100);
    expect(roundCents(1234.5678)).toBe(123457);
  });

  it('is not fooled by binary floats', () => {
    expect(roundCents(1.005)).toBe(101); // 1.005 is 1.00499999999999989… in binary
    expect(roundCents(-1.005)).toBe(-101);
    expect(roundCents(0.285)).toBe(29);
    expect(roundCents(8.345)).toBe(835);
    expect(roundCents(0.1 + 0.2)).toBe(30);
    expect(roundCents(1.115)).toBe(112);
    expect(roundCents(4.35 * 100) / 100).toBe(435);
  });

  it('keeps whole amounts and zero', () => {
    expect(roundCents(0)).toBe(0);
    expect(Object.is(roundCents(-0.001), 0)).toBe(true); // never -0
    expect(roundCents(12)).toBe(1200);
    expect(roundCents(-12.5)).toBe(-1250);
    expect(roundCents(0.004)).toBe(0);
    expect(roundCents(0.005)).toBe(1);
    expect(roundCents(999999999.99)).toBe(99999999999);
  });

  it('rounds exact decimals read from a text', () => {
    expect(roundCents({ negative: false, digits: '1005', scale: 3 })).toBe(101);
    expect(roundCents({ negative: true, digits: '2345', scale: 3 })).toBe(-235);
    expect(roundCents({ negative: false, digits: '7', scale: 0 })).toBe(700);
  });

  it('refuses what is not an amount', () => {
    expect(() => roundCents(Number.NaN)).toThrow(RangeError);
    expect(() => roundCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('converts back for display', () => {
    expect(fromCents(123456)).toBe(1234.56);
    expect(fromCents(-5)).toBe(-0.05);
  });
});

describe('parseMoney — null is not zero', () => {
  it('reads an empty entry as no amount and 0 as an amount', () => {
    expect(parseMoney('')).toEqual({ ok: true, cents: null });
    expect(parseMoney('   ')).toEqual({ ok: true, cents: null });
    expect(parseMoney(null)).toEqual({ ok: true, cents: null });
    expect(parseMoney('0')).toEqual({ ok: true, cents: 0 });
    expect(parseMoney(0)).toEqual({ ok: true, cents: 0 });
  });

  it('reads typed amounts in the accepted forms', () => {
    expect(parseMoney('1 500,00')).toEqual({ ok: true, cents: 150000 });
    expect(parseMoney('$1,200.50')).toEqual({ ok: true, cents: 120050 });
    expect(parseMoney('12.345')).toEqual({ ok: true, cents: 1235 });
    expect(parseMoney('-0.005')).toEqual({ ok: true, cents: -1 });
    expect(parseMoney(19.99)).toEqual({ ok: true, cents: 1999 });
  });

  it('refuses the ambiguous and the unreadable', () => {
    expect(parseMoney('1,250')).toEqual({ ok: false, reason: 'ambiguous' });
    expect(parseMoney('twelve')).toEqual({ ok: false, reason: 'unreadable' });
  });
});

describe('formatCents', () => {
  it('writes amounts with two decimals', () => {
    expect(formatCents(123456)).toBe('1234.56');
    expect(formatCents(-5)).toBe('-0.05');
    expect(formatCents(0)).toBe('0.00');
    expect(formatCents(null)).toBe('');
    expect(formatCents(undefined)).toBe('');
    expect(formatCents(123456789, { group: ' ', decimal: ',' })).toBe('1 234 567,89');
    expect(formatCents(-100000, { group: ',' })).toBe('-1,000.00');
    expect(formatCents(1200, { alwaysDecimals: false })).toBe('12');
    expect(formatCents(1250, { alwaysDecimals: false })).toBe('12.50');
  });
});

describe('splitCents — Tracker Dom_Spread.Shares', () => {
  it('truncates the even share toward zero and puts the remainder on the last', () => {
    expect(splitCents(10000, 3)).toEqual([3333, 3333, 3334]);
    expect(splitCents(-10000, 3)).toEqual([-3333, -3333, -3334]);
    expect(splitCents(100, 1)).toEqual([100]);
    expect(splitCents(2, 3)).toEqual([0, 0, 2]);
    expect(splitCents(-2, 3)).toEqual([0, 0, -2]);
    expect(splitCents(0, 4)).toEqual([0, 0, 0, 0]);
    expect(splitCents(120000, 12)).toEqual(new Array(12).fill(10000));
  });

  it('gives no share for no month', () => {
    expect(splitCents(10000, 0)).toEqual([]);
    expect(splitCents(10000, -2)).toEqual([]);
    expect(splitCents(10000, 1.5)).toEqual([]);
  });

  it('always adds up to the total', () => {
    for (const total of [1, 7, 99, 100, 101, 12345, -12345, 999999]) {
      for (let count = 1; count <= 13; count++) {
        const parts = splitCents(total, count);
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        expect(parts).toHaveLength(count);
      }
    }
  });
});

describe('balanceParts — Tracker Dom_Spread.BalancedParts (Tst_ExactCents)', () => {
  it('leaves parts that already add up', () => {
    expect(balanceParts([1000, 2000, 3000], 6000)).toEqual([1000, 2000, 3000]);
  });

  it('puts a positive gap on the last part', () => {
    expect(balanceParts([1000, 2000, 3000], 6100)).toEqual([1000, 2000, 3100]);
    expect(balanceParts([1], 2)).toEqual([2]);
  });

  it('takes a negative gap from the last part, then from the ones before, never below 0', () => {
    expect(balanceParts([1000, 2000, 3000], 5900)).toEqual([1000, 2000, 2900]);
    expect(balanceParts([1, 1, 1], 1)).toEqual([1, 0, 0]);
    expect(balanceParts([5, 0, 1], 3)).toEqual([3, 0, 0]);
    expect(balanceParts([1, 1, 1], 0)).toEqual([0, 0, 0]);
  });

  it('handles the empty list and does not change its input', () => {
    expect(balanceParts([], 100)).toEqual([]);
    const parts = [1, 2, 3];
    balanceParts(parts, 10);
    expect(parts).toEqual([1, 2, 3]);
  });
});

describe('splitByWeights', () => {
  it('shares in proportion, truncated, the cents left on the last part', () => {
    // 100.00 over weights 17/31/31/8: 1954.02, 3563.21, 3563.21, 919.54 truncated, 1 cent left for the last.
    expect(splitByWeights(10000, [17, 31, 31, 8])).toEqual([1954, 3563, 3563, 920]);
    expect(splitByWeights(10000, [1, 1, 1])).toEqual(splitCents(10000, 3));
    expect(splitByWeights(1, [17, 28, 31, 8])).toEqual([0, 0, 0, 1]);
    expect(splitByWeights(0, [1, 2])).toEqual([0, 0]);
    expect(splitByWeights(100, [])).toEqual([]);
    expect(splitByWeights(100, [0, 0])).toEqual([0, 100]);
    expect(splitByWeights(10001, [11])).toEqual([10001]);
  });

  it('always adds up to the total and refuses a negative weight', () => {
    for (const total of [1, 99, 100000, 33333, -500]) {
      const parts = splitByWeights(total, [3, 0, 7, 11, 2]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
    expect(() => splitByWeights(100, [1, -1])).toThrow(RangeError);
  });
});

describe('percentOfCents', () => {
  it('takes a percentage to the cent, half away from zero', () => {
    expect(percentOfCents(10000, 15)).toBe(1500);
    expect(percentOfCents(999, 50)).toBe(500); // 4.995 → 5.00
    expect(percentOfCents(-999, 50)).toBe(-500);
    expect(percentOfCents(1, 49)).toBe(0);
    expect(percentOfCents(10000, 33.3333333333)).toBe(3333);
    expect(percentOfCents(10000, -10)).toBe(-1000);
    expect(percentOfCents(12345, 0)).toBe(0);
  });
});

describe('absent amounts', () => {
  it('adds amounts where null means no amount', () => {
    expect(sumCents([null, undefined])).toBeNull();
    expect(sumCents([])).toBeNull();
    expect(sumCents([null, 0])).toBe(0);
    expect(sumCents([100, null, 250])).toBe(350);
    expect(addCents(null, null)).toBeNull();
    expect(addCents(null, 5)).toBe(5);
    expect(addCents(2, 3)).toBe(5);
    expect(isNoAmount(null)).toBe(true);
    expect(isNoAmount(undefined)).toBe(true);
    expect(isNoAmount(0)).toBe(false);
  });
});
