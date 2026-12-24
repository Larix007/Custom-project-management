// Find in a grid (Ctrl+F, architecture § 8 bis B): which cells hold the text
// looked for, and which one comes next. Case and accents aside unless asked.
import { foldText } from '../../../domain/records/listing';
import type { Cell } from './selection';

export interface FindOptions {
  query: string;
  matchCase?: boolean;
  /** The whole content of the cell must be the text looked for. */
  wholeCell?: boolean;
}

/** The test of a cell text; null when there is nothing to look for. */
export function findMatcher(options: FindOptions): ((text: string) => boolean) | null {
  if (options.query.length === 0) return null;
  const fold = (text: string): string => (options.matchCase ? text : foldText(text));
  const wanted = fold(options.query);
  if (options.wholeCell) return (text) => fold(text).trim() === wanted.trim();
  return (text) => fold(text).includes(wanted);
}

/** The cells of the rows [fromRow, toRow) that match, row by row. */
export function findInRows(
  textAt: (row: number, col: number) => string, cols: number, fromRow: number, toRow: number, matches: (text: string) => boolean,
): Cell[] {
  const found: Cell[] = [];
  for (let row = fromRow; row < toRow; row++) {
    for (let col = 0; col < cols; col++) if (matches(textAt(row, col))) found.push({ row, col });
  }
  return found;
}

const before = (a: Cell, b: Cell): boolean => a.row < b.row || (a.row === b.row && a.col < b.col);

/**
 * The index of the match to go to from a cell: the first one after it
 * (before it when going backwards), around the ends. -1 when there is none.
 * `matches` are in reading order.
 */
export function nextMatch(matches: readonly Cell[], from: Cell | null, backwards = false): number {
  if (matches.length === 0) return -1;
  if (!from) return backwards ? matches.length - 1 : 0;
  if (backwards) {
    for (let index = matches.length - 1; index >= 0; index--) if (before(matches[index]!, from)) return index;
    return matches.length - 1;
  }
  for (let index = 0; index < matches.length; index++) if (before(from, matches[index]!)) return index;
  return 0;
}

/** The position of a cell among the matches, or -1. */
export function matchIndex(matches: readonly Cell[], cell: Cell | null): number {
  return cell ? matches.findIndex((match) => match.row === cell.row && match.col === cell.col) : -1;
}
