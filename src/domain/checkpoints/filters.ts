// The filters of the view of the derived checkpoints (port of the Milestones
// part of Dom_ViewFilters): what "Show" keeps, the project kept, the counters
// (F-SMX-42, R-SMX-95; the choices and the project kept are settings: C-SMX-82, C-SMX-83).
import { clean, normalizeCode } from '../util/text';
import { countDistinct, countState, type DerivedRow } from './derived';
import type { ShowDef } from './options';

/** R-PLN-60: the choice a stored value names; blank or unknown reads as the first one (everything). */
export function showOf(shows: readonly ShowDef[], value: unknown): ShowDef {
  const code = clean(value).toUpperCase();
  return shows.find((show) => show.code.toUpperCase() === code) ?? shows[0] ?? { code: 'ALL' };
}
/** R-PLN-60: clicking the counter of the choice already shown comes back to everything. */
export function toggledShow(shows: readonly ShowDef[], current: unknown, clicked: string): string {
  const all = shows[0]?.code ?? 'ALL';
  return showOf(shows, current).code === showOf(shows, clicked).code ? all : showOf(shows, clicked).code;
}
/** R-PLN-60: whether a row is kept by a choice. */
export function rowShown(show: ShowDef, row: DerivedRow): boolean {
  if (show.states) return show.states.includes(row.state);
  if (show.has) return row[show.has].length > 0;
  return true;
}
/** R-PLN-60: a blank project keeps every row; codes are compared without case nor spaces. */
export const rowOfProject = (project: unknown, row: DerivedRow): boolean => normalizeCode(project) === '' || normalizeCode(project) === normalizeCode(row.project);

/** R-PLN-58: what each counter says: rows in the states of the choice, or distinct (project, line, type) of its list. */
export function showCount(show: ShowDef, rows: readonly DerivedRow[]): number {
  if (show.states) return show.states.reduce((sum, state) => sum + countState(rows, state), 0);
  if (show.has) return countDistinct(rows, show.has);
  return rows.length;
}

/** R-PLN-60: the rows a view shows: those of the project kept, then those of the choice. */
export function filterRows<T extends DerivedRow>(rows: readonly T[], show: ShowDef, project: unknown): T[] {
  return rows.filter((row) => rowOfProject(project, row) && rowShown(show, row));
}
