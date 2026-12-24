import { describe, expect, it } from 'vitest';
import {
  isAmbiguousNumber, numberProblem, numberText, numberToParts, parseDecimalParts, parseNumber, parseNumberInput,
} from '../../../src/domain/util/numbers';

describe('parseNumber — R-SCH-85 (Dom_Text.TryParseNumber)', () => {
  it('reads a point or a comma as the decimal separator', () => {
    expect(parseNumber('4500.1')).toBe(4500.1);
    expect(parseNumber('4500,1')).toBe(4500.1);
    expect(parseNumber('0,5')).toBe(0.5);
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber('5.')).toBe(5);
    expect(parseNumber('-12,75')).toBe(-12.75);
    expect(parseNumber('+3')).toBe(3);
    expect(parseNumber(' 42 ')).toBe(42);
  });

  it('reads the same separator twice as thousands groups', () => {
    expect(parseNumber('1,000,000')).toBe(1000000);
    expect(parseNumber('1.000.000')).toBe(1000000);
    expect(parseNumber('12,345,678')).toBe(12345678);
    expect(parseNumber('1,00,000')).toBeNull();
    expect(parseNumber('1234,567,890')).toBeNull();
  });

  it('reads both separators: the last one is the decimal separator', () => {
    expect(parseNumber('12,000.50')).toBe(12000.5);
    expect(parseNumber('12.000,50')).toBe(12000.5);
    expect(parseNumber('1,234,567.89')).toBe(1234567.89);
    expect(parseNumber('1.234.567,89')).toBe(1234567.89);
    expect(parseNumber('1,234.56,7')).toBeNull();
    expect(parseNumber('12,00.50')).toBeNull();
  });

  it('refuses the ambiguous "1,250" and never misreads it', () => {
    expect(parseNumber('12,000')).toBeNull();
    expect(parseNumber('1,250')).toBeNull();
    expect(parseNumber('-999,999')).toBeNull();
    // Not ambiguous: a leading zero, a point, 2 or 4 decimals, 4 digits before.
    expect(parseNumber('0,250')).toBe(0.25);
    expect(parseNumber('1.250')).toBe(1.25);
    expect(parseNumber('1,25')).toBe(1.25);
    expect(parseNumber('1,2500')).toBe(1.25);
    expect(parseNumber('1234,250')).toBe(1234.25);
  });

  it('refuses spaces, letters, exponents and too many digits', () => {
    for (const text of ['', ' ', '1 000', '12a', '1e5', '$5', '--5', '-', ',', '.', '1234567890123456']) {
      expect(parseNumber(text)).toBeNull();
    }
    expect(parseNumber('123456789012345')).toBe(123456789012345);
  });

  it('takes a numeric value as it is and refuses the rest', () => {
    expect(parseNumber(12.5)).toBe(12.5);
    expect(parseNumber(0)).toBe(0);
    expect(parseNumber(Number.NaN)).toBeNull();
    expect(parseNumber(Number.POSITIVE_INFINITY)).toBeNull();
    for (const v of [null, undefined, true, {}, []]) expect(parseNumber(v)).toBeNull();
  });

  it('keeps the exact digits', () => {
    expect(parseDecimalParts('-12,345.670')).toEqual({ negative: true, digits: '12345670', scale: 3 });
    expect(parseDecimalParts('0.1')).toEqual({ negative: false, digits: '01', scale: 1 });
  });
});

describe('isAmbiguousNumber', () => {
  it('spots 1 to 3 digits not starting with 0, one comma, exactly 3 digits', () => {
    for (const text of ['1,250', '12,000', '999,999', '-1,250', '+12,345', ' 1,250 ']) {
      expect(isAmbiguousNumber(text)).toBe(true);
    }
    for (const text of ['0,250', '1,25', '1250', '1.250', '1234,250', '1,2500', '', 'a,bcd']) {
      expect(isAmbiguousNumber(text)).toBe(false);
    }
    expect(isAmbiguousNumber(1250)).toBe(false);
  });
});

describe('parseNumberInput — R-SCH-85 (Dom_Text.TryParseInput)', () => {
  const value = (typed: unknown): number | string => {
    const read = parseNumberInput(typed);
    return read.ok ? read.value : read.reason;
  };

  it('drops a $ sign and the spaces that group thousands', () => {
    expect(value('1 500,00')).toBe(1500);
    expect(value('1 500.00')).toBe(1500);
    expect(value('$1,200.00')).toBe(1200);
    expect(value('-$75')).toBe(-75);
    expect(value('$-75')).toBe(-75);
    expect(value('1 250 $')).toBe(1250);
    expect(value('1 234 567,50')).toBe(1234567.5);
    expect(value('  42  ')).toBe(42);
  });

  it('reads no-break and narrow no-break spaces as plain spaces', () => {
    expect(value('1\u00a0500,00')).toBe(1500);
    expect(value('1\u202f500')).toBe(1500);
    expect(value('12\u00a0345\u00a0678')).toBe(12345678);
  });

  it('accepts a space only between thousands groups', () => {
    expect(value('1 5')).toBe('unreadable');
    expect(value('12 34')).toBe('unreadable');
    expect(value('1 2345')).toBe('unreadable');
    expect(value('1234 567')).toBe('unreadable');
    expect(value('1 234 56')).toBe('unreadable');
  });

  it('tells an empty entry from an unreadable one and from an ambiguous one', () => {
    expect(value('')).toBe('empty');
    expect(value('   ')).toBe('empty');
    expect(value(null)).toBe('empty');
    expect(value(undefined)).toBe('empty');
    expect(value('abc')).toBe('unreadable');
    expect(value('$')).toBe('unreadable');
    expect(value('2,500')).toBe('ambiguous');
    expect(value('$2,500')).toBe('ambiguous');
    expect(value(true)).toBe('unreadable');
  });

  it('takes numbers as they are', () => {
    expect(value(1250)).toBe(1250);
    expect(value(-0.5)).toBe(-0.5);
    expect(value(Number.NaN)).toBe('unreadable');
  });

  it('words the refusals as the Tracker does', () => {
    expect(numberProblem('Lead Time', '12')).toBe('');
    expect(numberProblem('Lead Time', '')).toBe('');
    expect(numberProblem('Lead Time', 'soon')).toBe("'Lead Time' must be a number.");
    expect(numberProblem('Forecasted Cost', '1,250')).toBe(
      "'Forecasted Cost' 1,250 is ambiguous: type 1250 for one thousand two hundred fifty, or 1.25 for the decimal.",
    );
  });
});

describe('numberText', () => {
  it('writes a number with a point, without exponent nor float noise', () => {
    expect(numberText(0)).toBe('0');
    expect(numberText(4500.1)).toBe('4500.1');
    expect(numberText(0.1 + 0.2)).toBe('0.3');
    expect(numberText(-12.5)).toBe('-12.5');
    expect(numberText(1e21)).toBe('1000000000000000000000');
    expect(numberText(0.000001)).toBe('0.000001');
    expect(numberText(1e-7)).toBe('0.0000001');
    expect(numberText(123456789012345)).toBe('123456789012345');
    expect(numberText(1.005)).toBe('1.005');
    expect(numberText(Number.NaN)).toBe('');
  });

  it('gives the exact decimal of a number', () => {
    expect(numberToParts(1.005)).toEqual({ negative: false, digits: '1005', scale: 3 });
    expect(numberToParts(-0.57)).toEqual({ negative: true, digits: '057', scale: 2 });
    expect(numberToParts(Number.POSITIVE_INFINITY)).toBeNull();
  });
});
