// A text that a spreadsheet would read as a formula, kept inert in a text file
// by an apostrophe in front of it, and read back as it was (R-GAP-09, R-IMP-24:
// what the application exports, it imports unchanged).

/** A number typed with its sign: grouped by three when it holds spaces ("+33 1 23 45" is a telephone number, not a number). */
const SIGNED_NUMBER = /^[+-]\s*(\d+|\d{1,3}([\s\u00a0\u202f]\d{3})+)([.,]\d+)?(e[+-]?\d+)?\s*%?$/i;

/**
 * True for a text a spreadsheet would read as a formula (R-GAP-09, Tracker
 * Dom_RowWrite.StartsLikeFormula): it starts with = or @, or with + or - and
 * is not a number.
 */
export function startsLikeFormula(text: string): boolean {
  if (text.length === 0) return false;
  const first = text[0]!;
  if (first === '=' || first === '@') return true;
  if (first === '+' || first === '-') return !SIGNED_NUMBER.test(text.trim());
  return false;
}

/** The text without the apostrophes in front of it. */
const bare = (text: string): string => text.replace(/^'+/, '');

/**
 * A text kept inert in the file: an apostrophe in front of what would be read as a formula (R-GAP-09); one more
 * in front of a text that itself starts with an apostrophe then a formula, so that reading takes back exactly one.
 */
export function inertText(text: string): string {
  return startsLikeFormula(bare(text)) ? `'${text}` : text;
}

/** The text an inert cell stands for: the apostrophe that kept it inert is not part of it. */
export function readInert(text: string): string {
  return text.startsWith("'") && startsLikeFormula(bare(text)) ? text.slice(1) : text;
}
