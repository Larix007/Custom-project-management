// Numbers and composed keys (port of Dom_Rules.SameNumber and of the key recipes).
import { normalizeCode } from '../util/text';

export { sameNumber } from '../util/text';

/** R-SCH-10: the composed key of an item, "ROOT|LINE||TYPE" (the line part empty on the root line). */
export function itemKey(root: unknown, line: unknown, type: unknown): string {
  return `${normalizeCode(root)}|${normalizeCode(line)}||${normalizeCode(type)}`;
}

/** R-SCH-10: the composed key of a line under its root, "ROOT|LINE". */
export const lineKeyOf = (root: unknown, line: unknown): string => `${normalizeCode(root)}|${normalizeCode(line)}`;
