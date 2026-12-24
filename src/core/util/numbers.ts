// Tolerant reading of numbers, whatever the regional settings. Port of the
// Tracker's Dom_Text.TryParseNumber / TryParseInput (R-SCH-85).

/** An exact decimal: value = (negative ? -1 : 1) × digits / 10^scale. */
export interface DecimalParts {
  negative: boolean;
  /** Digits without separator, at least one. */
  digits: string;
  /** Number of digits after the decimal separator. */
  scale: number;
}

const MAX_DIGITS = 15;

function isDigits(text: string): boolean {
  return /^\d+$/.test(text);
}

/** "1,234,567" with separator "," gives "1234567": first group 1 to 3 digits, the others exactly 3. */
function ungroup(text: string, separator: string): string | null {
  if (text.length === 0) return null;
  const groups = text.split(separator);
  let digits = '';
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i]!;
    if (i === 0 ? group.length < 1 || group.length > 3 : group.length !== 3) return null;
    if (!isDigits(group)) return null;
    digits += group;
  }
  return digits;
}

/**
 * Reads a text of digits with an optional sign, an optional decimal separator
 * (point or comma) and optional thousands groups. No space, no exponent.
 *   "4500.1", "4500,1"          decimal separator alone;
 *   "1,000,000", "1.000.000"    the same separator twice: thousands groups;
 *   "12,000.50", "12.000,50"    both: the last one is the decimal separator;
 *   "12,000"                    AMBIGUOUS: refused, never misread.
 */
export function parseDecimalParts(raw: string): DecimalParts | null {
  let text = raw.trim();
  let negative = false;
  if (text.startsWith('-') || text.startsWith('+')) {
    negative = text.startsWith('-');
    text = text.slice(1);
  }
  if (text.length === 0 || !/^[\d.,]+$/.test(text)) return null;
  const commaCount = text.split(',').length - 1;
  const pointCount = text.split('.').length - 1;
  let intPart: string | null;
  let fracPart = '';

  if (commaCount > 0 && pointCount > 0) {
    const decimalPos = Math.max(text.lastIndexOf(','), text.lastIndexOf('.'));
    const separator = text[decimalPos]!;
    if (text.indexOf(separator) !== decimalPos) return null;
    fracPart = text.slice(decimalPos + 1);
    intPart = ungroup(text.slice(0, decimalPos), separator === ',' ? '.' : ',');
  } else if (commaCount > 1) {
    intPart = ungroup(text, ',');
  } else if (pointCount > 1) {
    intPart = ungroup(text, '.');
  } else if (commaCount === 1 || pointCount === 1) {
    const decimalPos = commaCount === 1 ? text.indexOf(',') : text.indexOf('.');
    intPart = text.slice(0, decimalPos);
    fracPart = text.slice(decimalPos + 1);
    if (commaCount === 1 && fracPart.length === 3 && intPart.length >= 1 && intPart.length <= 3) {
      if (!intPart.startsWith('0')) return null; // "1,250": thousand or decimal?
    }
  } else {
    intPart = text;
  }
  if (intPart === null) return null;
  const digits = intPart + fracPart;
  if (digits.length === 0 || digits.length > MAX_DIGITS) return null;
  return { negative, digits, scale: fracPart.length };
}

export function partsToNumber(parts: DecimalParts): number {
  const value = Number(parts.digits) / 10 ** parts.scale;
  return parts.negative ? -value : value;
}

/** A numeric value as is, or a text read by parseDecimalParts; null otherwise. */
export function parseNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v !== 'string') return null;
  const parts = parseDecimalParts(v);
  return parts ? partsToNumber(parts) : null;
}

/**
 * True for the text refused as ambiguous: an optional sign, 1 to 3 digits not
 * starting with 0, one comma, exactly 3 digits ("1,250").
 */
export function isAmbiguousNumber(typed: unknown): boolean {
  if (typeof typed !== 'string') return false;
  return /^[+-]?[1-9]\d{0,2},\d{3}$/.test(typed.trim());
}

/** "1 234 567,50" → "1234567,50": a space is accepted only between thousands groups. */
function joinSpaceGroups(text: string): string | null {
  const groups = text.split(' ');
  if (groups.length < 2) return null;
  const first = groups[0]!;
  if (first.length < 1 || first.length > 3 || !isDigits(first)) return null;
  for (let i = 1; i < groups.length - 1; i++) {
    if (groups[i]!.length !== 3 || !isDigits(groups[i]!)) return null;
  }
  const last = groups[groups.length - 1]!;
  if (last.length < 3 || !isDigits(last.slice(0, 3))) return null;
  if (last.length > 3 && last[3] !== ',' && last[3] !== '.') return null;
  return groups.join('');
}

/** Strips what a typed number may carry: a "$", the spaces that group thousands. */
function cleanTyped(typed: string): string | null {
  let text = typed.replace(/[\u00a0\u202f\t]/g, ' ').trim();
  let sign = '';
  const takeSign = (): void => {
    if (text.startsWith('-') || text.startsWith('+')) {
      sign = text[0]!;
      text = text.slice(1).trim();
    }
  };
  takeSign();
  if (text.startsWith('$')) text = text.slice(1).trim();
  else if (text.endsWith('$')) text = text.slice(0, -1).trim();
  if (!sign) takeSign();
  if (text.includes(' ')) {
    const joined = joinSpaceGroups(text);
    if (joined === null) return null;
    text = joined;
  }
  return text.length === 0 ? null : sign + text;
}

export type NumberInput =
  | { ok: true; value: number; parts: DecimalParts }
  /** `empty`: no value typed; `ambiguous`: "1,250"; `unreadable`: anything else. */
  | { ok: false; reason: 'empty' | 'ambiguous' | 'unreadable' };

/**
 * A number TYPED in a form or a cell: accepts point or comma, thousands
 * grouped by spaces (plain or no-break), a "$" sign (R-SCH-85).
 *   "1 500,00", "1 500.00", "$1,200.00", "-$75", "1 250 $"
 */
export function parseNumberInput(typed: unknown): NumberInput {
  if (typed === null || typed === undefined) return { ok: false, reason: 'empty' };
  if (typeof typed === 'number') {
    if (!Number.isFinite(typed)) return { ok: false, reason: 'unreadable' };
    const parts = numberToParts(typed);
    return parts ? { ok: true, value: typed, parts } : { ok: false, reason: 'unreadable' };
  }
  if (typeof typed !== 'string') return { ok: false, reason: 'unreadable' };
  if (typed.replace(/[\u00a0\u202f\s]/g, '').length === 0) return { ok: false, reason: 'empty' };
  const cleaned = cleanTyped(typed);
  if (cleaned === null) return { ok: false, reason: 'unreadable' };
  const parts = parseDecimalParts(cleaned);
  if (parts) return { ok: true, value: partsToNumber(parts), parts };
  return { ok: false, reason: isAmbiguousNumber(cleaned) ? 'ambiguous' : 'unreadable' };
}

/** The Tracker's wording of a refused number (R-SCH-85); "" when the entry reads or is empty. */
export function numberProblem(fieldLabel: string, typed: unknown): string {
  const read = parseNumberInput(typed);
  if (read.ok || read.reason === 'empty') return '';
  if (read.reason === 'ambiguous') {
    return `'${fieldLabel}' ${String(typed).trim()} is ambiguous: type 1250 for one thousand two hundred fifty, ` +
      'or 1.25 for the decimal.';
  }
  return `'${fieldLabel}' must be a number.`;
}

/**
 * A number written with a point and no exponent, on 15 significant digits at
 * most (what a spreadsheet cell holds): 0.1 + 0.2 writes "0.3".
 */
export function numberText(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const [mantissa, exponentText] = value.toExponential(14).split('e') as [string, string];
  const exponent = Number(exponentText);
  const negative = mantissa.startsWith('-');
  const digits = mantissa.replace('-', '').replace('.', ''); // 15 digits, first one before the point
  const pointAt = exponent + 1;
  let whole: string;
  let fraction: string;
  if (pointAt <= 0) {
    whole = '0';
    fraction = '0'.repeat(-pointAt) + digits;
  } else if (pointAt >= digits.length) {
    whole = digits + '0'.repeat(pointAt - digits.length);
    fraction = '';
  } else {
    whole = digits.slice(0, pointAt);
    fraction = digits.slice(pointAt);
  }
  fraction = fraction.replace(/0+$/, '');
  return (negative ? '-' : '') + whole + (fraction ? `.${fraction}` : '');
}

/** The exact decimal a number stands for, read on 15 significant digits. */
export function numberToParts(value: number): DecimalParts | null {
  if (!Number.isFinite(value)) return null;
  const text = numberText(value);
  const negative = text.startsWith('-');
  const [whole, fraction = ''] = text.replace('-', '').split('.') as [string, string?];
  return { negative, digits: whole + fraction, scale: fraction.length };
}
