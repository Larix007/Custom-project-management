// Pure text helpers: comparison keys, codes formed from names, capped lists.
// Port of the Tracker's Dom_Text and Dom_Rules (R-DAT-07, R-DAT-08, R-SCH-01,
// R-SCH-04, R-DAT-99).
import type { Normalize } from '../model/schema';
import { numberText } from './numbers';

/** The text of any stored value, the same on every machine; "" for an absent one. */
export function textOf(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return numberText(v);
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'bigint') return v.toString();
  return '';
}

/** textOf, trimmed. */
export function clean(v: unknown): string {
  return textOf(v).trim();
}

/** A text of several lines as it is kept: line ends made alike, trimmed at both ends. */
export const cleanBlock = (v: unknown): string => textOf(v).replace(/\r\n?/g, '\n').trim();

/** True for an absent value, a blank text or an empty array. */
export function isBlank(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** Upper case, every whitespace removed: codes ("ab 12" = "AB12"; 3017812 = "3017812"). R-DAT-08 */
export function normalizeCode(v: unknown): string {
  return textOf(v).replace(/[\s\u00a0\u202f]+/g, '').toUpperCase();
}

/** As normalizeCode, hyphens and underscores ignored too: list values (MDCRAM = MD-CRAM). R-SCH-01 */
export function listKey(v: unknown): string {
  return normalizeCode(v).replace(/[-_]/g, '');
}

/** Upper case and trimmed, inner spaces kept: headers, field keys. */
export function normalizeKey(v: unknown): string {
  return clean(v).toUpperCase();
}

/** A number that lost its leading zeros in a spreadsheet: "332417130" for "0332417130". Only digits lose zeros. */
function lostLeadingZero(stored: string, typed: string): boolean {
  if (stored === '' || !typed.startsWith('0') || !/^\d+$/.test(stored)) return false;
  return stored === typed.replace(/^0+/, '');
}

/**
 * Two numbers (part, project, supplier, employee) name the same thing whatever the case and the spaces,
 * and when a leading zero was lost: "7" is "0007" (Tracker Dom_Rules.SameNumber - R-SCH-10, R-CFG-03).
 */
export function sameNumber(a: unknown, b: unknown): boolean {
  const left = normalizeCode(a);
  const right = normalizeCode(b);
  if (left === '' || right === '') return false;
  return left === right || lostLeadingZero(left, right) || lostLeadingZero(right, left);
}

/** The key under which the numbers that may be the same meet (digits without their leading zeros): `sameNumber` then decides. */
export function numberKey(v: unknown): string {
  const code = normalizeCode(v);
  return /^\d+$/.test(code) ? code.replace(/^0+(?=\d)/, '') : code;
}

/** The comparison form of a value under a normalisation. */
export function normalizeWith(v: unknown, mode: Normalize): string {
  switch (mode) {
    case 'code': return normalizeCode(v);
    case 'number': return numberKey(v);
    case 'listKey': return listKey(v);
    case 'text': return clean(v).toLowerCase();
    case 'none': return textOf(v);
  }
}

/** Case-insensitive, trimmed comparison. */
export function sameText(a: unknown, b: unknown): boolean {
  return clean(a).toLowerCase() === clean(b).toLowerCase();
}

/** A natural key from its segments, each normalised as a code: "PROJECT|PART" (R-DAT-07). */
export function naturalKey(...segments: unknown[]): string {
  return segments.map(normalizeCode).join('|');
}

const LIGATURES: Record<string, string> = {
  Æ: 'AE', æ: 'ae', Œ: 'OE', œ: 'oe', ß: 'ss', Þ: 'TH', þ: 'th', Ð: 'D', ð: 'd', Ø: 'O', ø: 'o', Ł: 'L', ł: 'l',
};

/** Accents removed: "Événement" → "Evenement", "Æ" → "AE". */
export function stripAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ÆæŒœßÞþÐðØøŁł]/g, (ch) => LIGATURES[ch] ?? ch);
}

/**
 * Reads TRUE/FALSE, 1/0, Yes/No (and Vrai/Faux, Oui/Non, x). Anything else,
 * a blank included, gives `defaultValue` (R-DAT-88).
 */
export function parseBool(v: unknown, defaultValue = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v !== 0 : defaultValue;
  if (typeof v !== 'string') return defaultValue;
  switch (v.trim().toLowerCase()) {
    case 'true': case 'yes': case 'y': case '1': case 'vrai': case 'oui': case 'x': return true;
    case 'false': case 'no': case 'n': case '0': case 'faux': case 'non': return false;
    default: return defaultValue;
  }
}

// --------------------------------------------------------------------------
// Codes formed from names (R-SCH-04, R-DAT-99)
// --------------------------------------------------------------------------

export const TYPE_CODE_MAX_LENGTH = 30;
const CODE_SEPARATOR = '_';
const EMPTY_NAME_CODE = 'TYPE';
const RESERVED_PREFIX = 'CUSTOM_';
const RESERVED_PREFIX_GUARD = 'TYPE_';
/** Plain letters of the Latin-1 letters 192..255; "-" marks × and ÷, which are separators. */
const LATIN1_PLAIN_LETTERS = (
  'A A A A A A AE C E E E E I I I I D N O O O O O - O U U U U Y TH SS ' +
  'A A A A A A AE C E E E E I I I I D N O O O O O - O U U U U Y TH Y'
).split(' ');

function plainLettersOf(ch: string): string {
  const code = ch.charCodeAt(0);
  if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90)) return ch;
  if (code >= 192 && code <= 255) {
    const letters = LATIN1_PLAIN_LETTERS[code - 192] ?? '';
    return letters === '-' ? '' : letters;
  }
  if (code === 338 || code === 339) return 'OE';
  if (code === 352 || code === 353) return 'S';
  if (code === 376) return 'Y';
  if (code === 381 || code === 382) return 'Z';
  return '';
}

/** `base` cut so that base + suffix fits `maxLength`, never ending on "_". */
function fitCode(base: string, suffix: string, maxLength: number): string {
  let kept = base.slice(0, Math.max(0, maxLength - suffix.length));
  while (kept.endsWith(CODE_SEPARATOR)) kept = kept.slice(0, -1);
  return kept + suffix;
}

/**
 * The code a name forms: upper case, accents dropped, only 0-9 and A-Z kept,
 * every other run of characters one "_", none at either end; at most 30
 * characters. A name without any useful character forms TYPE; a name that
 * would form CUSTOM_… gets TYPE_ in front (reserved prefix).
 */
export function typeCodeFromName(name: string, maxLength: number = TYPE_CODE_MAX_LENGTH): string {
  // Lower-case sharp s upper-cases to "SS"; the other letters map one to one.
  const source = name.trim().toUpperCase();
  let result = '';
  let pendingSeparator = false;
  for (const ch of source) {
    const letters = ch.length === 1 ? plainLettersOf(ch) : '';
    if (letters.length === 0) {
      pendingSeparator = true;
    } else {
      if (pendingSeparator && result.length > 0) result += CODE_SEPARATOR;
      result += letters;
      pendingSeparator = false;
    }
  }
  if (result.length === 0) result = EMPTY_NAME_CODE;
  if (result.startsWith(RESERVED_PREFIX)) result = RESERVED_PREFIX_GUARD + result;
  return fitCode(result, '', maxLength);
}

/**
 * `base` when free, else base_2, base_3… (the base is cut again to fit).
 * `taken` is compared without case; the result is NOT added to it.
 */
export function makeUniqueCode(
  base: string, taken: Iterable<string>, maxLength: number = TYPE_CODE_MAX_LENGTH,
): string {
  const used = new Set<string>();
  for (const code of taken) used.add(code.trim().toUpperCase());
  const wanted = base.trim().toUpperCase();
  let candidate = fitCode(wanted, '', maxLength);
  for (let suffix = 2; used.has(candidate); suffix++) {
    candidate = fitCode(wanted, CODE_SEPARATOR + String(suffix), maxLength);
  }
  return candidate;
}

/** Two type names are the same "case and spaces aside" (R-SCH-04). */
export function sameName(a: unknown, b: unknown): boolean {
  return normalizeCode(a) === normalizeCode(b);
}

// --------------------------------------------------------------------------
// Messages
// --------------------------------------------------------------------------

export interface CappedListOptions {
  separator?: string;
  /** Text added when items are left out; `{n}` is their number. */
  more?: string;
}

/**
 * The first `max` items joined, then "... and N other(s)" (C-DAT-73, C-DAT-74):
 * `cappedList(['a','b','c'], 2)` gives "a, b ... and 1 other(s)".
 */
export function cappedList(items: readonly string[], max: number, opts: CappedListOptions = {}): string {
  const separator = opts.separator ?? ', ';
  const shown = items.slice(0, Math.max(0, max)).join(separator);
  const left = items.length - Math.max(0, max);
  if (left <= 0) return shown;
  return shown + (opts.more ?? ' ... and {n} other(s)').replace('{n}', String(left));
}

/** A text cut to `max` characters (gesture labels: 60, R-APP-22). */
export function truncate(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max);
}

/** Fills `{name}` placeholders; an unknown placeholder is left as written. */
export function fillTemplate(template: string, params: Record<string, unknown> = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? textOf(params[name]) || String(params[name] ?? '') : whole);
}
