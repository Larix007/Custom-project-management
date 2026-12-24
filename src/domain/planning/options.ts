// What a pack says of its planning (`features.planning`): the calendar the
// lead times are counted on, the modes its menus offer, the bounds of a
// project, the baselines of its schedule. Nothing here names an entity or a
// field of a given pack; the workspace changes these options in the
// application (overrides of the feature), like every other configuration.
import { DEFAULT_CALENDAR, type CalendarOptions } from './calendar';
import type { PlanMode } from './lines';

export const PLANNING_FEATURE = 'planning';

/** C-PLN-18..22: where the baselines of a schedule are kept, what a version requires and how it is fingerprinted. */
export interface BaselineOptions {
  /** One record per version (append-only). */
  entity: string;
  fields: {
    project: string; version: string; name: string; takenOn: string; fingerprint: string;
    /** A copy of what names the project: the link of last resort once the project is gone. */
    projectLabel?: string; takenBy?: string; approvedBy?: string; reason?: string;
  };
  /** One record per item or sub-item frozen (append-only). */
  lineEntity: string;
  lineFields: {
    baseline: string; item: string; end: string;
    subItem?: string; line?: string; type?: string; subTitle?: string; completedOn?: string; status?: string; projectLabel?: string; version?: string;
  };
  /** C-PLN-18: what a version requires, among its name, its reason and its approver. */
  required: ('name' | 'reason' | 'approvedBy')[];
  maxName: number;
  maxApprover: number;
  maxReason: number;
  /** C-PLN-20: prefix of a fingerprint. */
  fingerprintPrefix: string;
  /** C-PLN-22: the status of a project; one that carries a closing role is not offered. */
  projectStatus?: { field: string; list: string };
  /** R-PLN-30: fields of the project that name it in the list ("number - name"). */
  projectName?: string[];
}

/** C-PLN-25: the revisions of an approved baseline (the budget's): a version is a draft, in force, or superseded by the roles of its status. */
export interface RevisionOptions {
  entity: string;
  fields: { project: string; version: string; status: string; approvedBy?: string; appliedOn?: string; comments?: string; /** The reference of the change a version was approved under. */ reference?: string; /** When the version was opened: the approval date of a superseded version that kept none (R-BUD-83). */ createdOn?: string };
  statusList: string;
  /** Roles of the status list that tell the three states. */
  roles: { draft: string; current: string; superseded: string };
  /** Records that hold the amounts of a version, deleted with a draft that is discarded. */
  lines?: { entity: string; fields: { project: string; version: string }; where?: Record<string, unknown> };
}

export interface PlanningOptions {
  /** R-PLN-06: the days a lead time is counted in. */
  calendar: CalendarOptions;
  /** R-PLN-13..15: the modes offered, in the order of the menus. */
  modes: PlanMode[];
  /** R-PLN-15: passes of From Last Date before it gives up. */
  maxPasses: number;
  /** C-PLN-15: an item whose float is at most this many days is critical. */
  criticalFloat: number;
  /** R-PLN-14, R-PLN-15: fields of the project that bound its schedule when no item gives a date. */
  bounds: { start?: string; end?: string };
  /** Fields of an item read in place of those of the work options (a pack without a catalogue of types). */
  fields: { leadTime?: string; predecessors?: string };
  /** Lead time of an item that has none, in days; undefined: such an item cannot be dated (R-PLN-05). */
  emptyLeadTime?: number;
  /** Head of the comments of an item kept by a change of level: the calculation does not read it. */
  keptHead?: string;
  /** The name of the catalogue of types in a message. */
  catalogueName?: string;
  baselines?: BaselineOptions;
  revisions?: RevisionOptions;
  /** What the queries of the Gantt read: the baseline shown per project, the critical path, how near an end is "soon". */
  gantt: { baselineSetting?: string; criticalSetting?: string; criticalHidden?: string; nearDays?: number };
}

const MODES: PlanMode[] = ['selected', 'first', 'last'];
const isMode = (value: unknown): value is PlanMode => value === 'selected' || value === 'first' || value === 'last' || value === 'forward';
const positive = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback);

/** The options as the engine reads them: what the pack leaves out takes its default (calendar days, every mode). */
export function readPlanningOptions(raw: unknown): PlanningOptions {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Partial<PlanningOptions>;
  const calendar = given.calendar ?? DEFAULT_CALENDAR;
  const modes = Array.isArray(given.modes) ? given.modes.filter(isMode) : [];
  const baselines = given.baselines?.entity && given.baselines.lineEntity ? {
    ...given.baselines,
    required: Array.isArray(given.baselines.required) ? given.baselines.required : ['name' as const],
    maxName: positive(given.baselines.maxName, 80), maxApprover: positive(given.baselines.maxApprover, 120),
    maxReason: positive(given.baselines.maxReason, 2000), fingerprintPrefix: given.baselines.fingerprintPrefix ?? 'F1-',
  } : undefined;
  return {
    calendar: {
      mode: calendar.mode === 'working' ? 'working' : 'calendar',
      week: Array.isArray(calendar.week) && calendar.week.length > 0 ? calendar.week : DEFAULT_CALENDAR.week,
      holidays: Array.isArray(calendar.holidays) ? calendar.holidays : [],
    },
    modes: modes.length > 0 ? modes : MODES,
    maxPasses: positive(given.maxPasses, 15),
    criticalFloat: typeof given.criticalFloat === 'number' && Number.isFinite(given.criticalFloat) ? given.criticalFloat : 0,
    bounds: given.bounds ?? {},
    fields: given.fields ?? {},
    emptyLeadTime: typeof given.emptyLeadTime === 'number' && given.emptyLeadTime >= 0 ? Math.floor(given.emptyLeadTime) : undefined,
    keptHead: given.keptHead || undefined,
    catalogueName: given.catalogueName || undefined,
    baselines,
    revisions: given.revisions?.entity ? given.revisions : undefined,
    gantt: given.gantt ?? {},
  };
}
