// Numbers and composed keys (port of Dom_Rules.SameNumber and of the key recipes).
import { normalizeCode } from '../util/text';

/** A number that lost its leading zeros in a spreadsheet: "332417130" for "0332417130". */
function lostLeadingZero(stored: string, typed: string): boolean {
  if (stored === '' || !typed.startsWith('0') || !/^\d+$/.test(stored)) return false;
  return stored === typed.replace(/^0+/, '');
}

/** R-SCH-10: two numbers name the same thing whatever the case and the spaces, and when a leading zero was lost. */
export function sameNumber(a: unknown, b: unknown): boolean {
  const left = normalizeCode(a);
  const right = normalizeCode(b);
  if (left === '' || right === '') return false;
  return left === right || lostLeadingZero(left, right) || lostLeadingZero(right, left);
}

/** R-SCH-10: the composed key of an item, "ROOT|LINE||TYPE" (the line part empty on the root line). */
export function itemKey(root: unknown, line: unknown, type: unknown): string {
  return `${normalizeCode(root)}|${normalizeCode(line)}||${normalizeCode(type)}`;
}

/** R-SCH-10: the composed key of a line under its root, "ROOT|LINE". */
export const lineKeyOf = (root: unknown, line: unknown): string => `${normalizeCode(root)}|${normalizeCode(line)}`;
