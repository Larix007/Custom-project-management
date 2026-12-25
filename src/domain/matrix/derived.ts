// Computed columns of a matrix (R-SMX-28..32): the current step of a row, a
// status with its step, the count of extra lines of a role, a text put on one
// line. Pure texts; the lookups that read the workspace are registered derivations.
import { clean } from '../util/text';
import type { Closed } from './cells';
import { closedWord } from './cells';
import type { MatrixWords } from './options';

/**
 * R-SMX-28: the current step of a row. A closed line says its state (a root
 * row has no such test); else the header of the open item of lowest rank;
 * every item closed: "All steps closed"; no item: nothing.
 */
export function currentStepText(isRoot: boolean, lineClosed: Closed, openHeader: string | undefined, hasAny: boolean, words: MatrixWords): string {
  if (!isRoot && lineClosed) return closedWord(lineClosed, words);
  if (openHeader !== undefined) return openHeader;
  return hasAny ? words.allClosed : '';
}

/** R-SMX-29: "<STATUS> (<step>)"; the status alone without a step, the step alone without a status. */
export function statusWithStep(status: unknown, step: unknown): string {
  const left = clean(status);
  const right = clean(step);
  if (left === '') return right;
  return right === '' ? left : `${left} (${right})`;
}

/** R-SMX-30 (Smx_Model.FixedValue, FK_OCS): the lines of a role beyond the first, shown only when there is one: a single line shows nothing. */
export function extraCount(count: number): number | null {
  return count > 1 ? count - 1 : null;
}

/** R-SMX-32, C-SMX-40: a text of several lines on one, its lines joined by " | ", cut at `max` characters ("..." included). */
export function flatText(text: unknown, max = 255): string {
  const flat = String(text ?? '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0).join(' | ');
  return flat.length <= max ? flat : `${flat.slice(0, Math.max(0, max - 3))}...`;
}
