// The WBS codes: the rank of a node among its siblings at each depth, written
// in the scheme of the workspace ("1.2.3", "A.1.a", "ATLAS-01-02"). Pure:
// the codes are computed from the tree, never stored, so that they follow
// every move at once.
import { clean } from '../util/text';
import { MAX_PAD, MAX_PREFIX, MAX_SEPARATOR, NUMBER_STYLES, type NumberStyle, type WbsScheme } from './options';
import { outlineRefusal, type OutlineRefusal } from './messages';

const ROMAN: readonly (readonly [number, string])[] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

/** 1 → I, 4 → IV, 1990 → MCMXC; a number roman numerals do not write (0, above 3999) stays decimal. */
export function toRoman(value: number): string {
  if (!Number.isInteger(value) || value < 1 || value > 3999) return String(value);
  let rest = value;
  let out = '';
  for (const [amount, sign] of ROMAN) while (rest >= amount) { out += sign; rest -= amount; }
  return out;
}

/** 1 → A, 26 → Z, 27 → AA (the columns of a spreadsheet); 0 stays "0". */
export function toAlpha(value: number): string {
  if (!Number.isInteger(value) || value < 1) return String(value);
  let rest = value;
  let out = '';
  while (rest > 0) {
    const digit = (rest - 1) % 26;
    out = String.fromCharCode(65 + digit) + out;
    rest = Math.floor((rest - 1) / 26);
  }
  return out;
}

/** The rank of one node, in the style of its depth. */
export function rankText(rank: number, style: NumberStyle, pad = 1): string {
  switch (style) {
    case 'upperAlpha': return toAlpha(rank);
    case 'lowerAlpha': return toAlpha(rank).toLowerCase();
    case 'upperRoman': return toRoman(rank);
    case 'lowerRoman': return toRoman(rank).toLowerCase();
    default: return String(rank).padStart(pad, '0');
  }
}

/** The style of a depth: the last one of the scheme repeats below it. */
export const styleAt = (scheme: WbsScheme, depth: number): NumberStyle => scheme.styles[Math.min(depth, scheme.styles.length - 1)] ?? 'decimal';

/**
 * The code of a node from the positions of its ancestors and its own among their siblings
 * (0-based): [0, 1, 2] reads "1.2.3" in the default scheme.
 */
export function wbsCode(path: readonly number[], scheme: WbsScheme, projectKey = ''): string {
  const body = path.map((position, depth) => rankText(position + scheme.start, styleAt(scheme, depth), scheme.pad)).join(scheme.separator);
  return `${scheme.prefix.replace('{project}', projectKey)}${body}`;
}

/** Two codes typed by a user are the same when they differ by case and blanks only. */
export const codeKey = (code: unknown): string => clean(code).replace(/\s+/g, '').toUpperCase();

/** The codes typed in a cell: separated by semicolons, commas or blanks; doubles removed, order kept. */
export function splitCodes(typed: unknown): string[] {
  const out: string[] = [];
  for (const part of clean(typed).split(/[;,\s]+/)) {
    if (part !== '' && !out.some((other) => codeKey(other) === codeKey(part))) out.push(part);
  }
  return out;
}

/**
 * What makes a scheme unusable: no style, an unknown one, a separator made of what a rank is
 * written with (two codes would read the same), a text too long.
 */
export function schemeProblem(scheme: WbsScheme): OutlineRefusal | null {
  if (scheme.styles.length === 0 || scheme.styles.some((style) => !NUMBER_STYLES.includes(style))) return outlineRefusal('OUTLINE_SCHEME_STYLE');
  if (scheme.separator.length > MAX_SEPARATOR || /[0-9a-z;,\s]/i.test(scheme.separator)) return outlineRefusal('OUTLINE_SCHEME_SEPARATOR', { max: MAX_SEPARATOR });
  // Without a separator "11" would be the eleventh node and the first child of the first.
  if (scheme.separator === '') return outlineRefusal('OUTLINE_SCHEME_SEPARATOR', { max: MAX_SEPARATOR });
  if (scheme.prefix.length > MAX_PREFIX || /[;,\s]/.test(scheme.prefix)) return outlineRefusal('OUTLINE_SCHEME_PREFIX', { max: MAX_PREFIX });
  if (!Number.isInteger(scheme.pad) || scheme.pad < 1 || scheme.pad > MAX_PAD) return outlineRefusal('OUTLINE_SCHEME_PAD', { max: MAX_PAD });
  if (scheme.start !== 0 && scheme.start !== 1) return outlineRefusal('OUTLINE_SCHEME_START');
  return null;
}
