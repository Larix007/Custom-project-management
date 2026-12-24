// What a pack says of its agenda (`features.agenda`): thresholds, the bounds
// of the number of weeks, the user setting that keeps it, how "my items" are
// recognised. Every value may be changed in the application.
import type { WeekBounds } from './agenda';

export const AGENDA_FEATURE = 'agenda';

export interface AgendaOptions {
  /** C-PLN-58: an action due within this many days is near. */
  warningDays: number;
  /** C-PLN-57: the weeks shown after the overdue block: bounds and default. */
  weeks: WeekBounds;
  /** The user setting that keeps the number of weeks (C-PLN-56). */
  weeksSetting?: string;
  /** F-PLN-53: comments are typed in place; false keeps them read-only. */
  editComments: boolean;
  /** Per-user "my items": fields of an item that name a person, and whether the assignments of its lines count. */
  mine?: { fields?: string[]; assignments?: boolean };
  /** The fields that hold the comment of an item and of a sub-item (the comment field of the work options by default). */
  commentFields?: { item?: string; sub?: string };
  /** The view of a project the "show in the schedule" drill-through opens. */
  scheduleView?: string;
}

export const DEFAULT_AGENDA: AgendaOptions = { warningDays: 14, weeks: { min: 1, max: 26, default: 4 }, editComments: true };

export function readAgendaOptions(raw: unknown): AgendaOptions | undefined {
  if (raw === undefined || raw === null) return undefined;
  const given = raw as Partial<AgendaOptions>;
  const warning = Number(given.warningDays);
  const weeks = { ...DEFAULT_AGENDA.weeks, ...given.weeks };
  return {
    ...given, weeks,
    warningDays: Number.isFinite(warning) && warning >= 0 ? Math.floor(warning) : DEFAULT_AGENDA.warningDays,
    editComments: given.editComments !== false,
  };
}
