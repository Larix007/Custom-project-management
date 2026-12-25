// What a calculation says: its refusals, the lines it leaves out, the notes
// and the question of its preview. A message is a code and parameters; the
// wording below is the engine's own (English). The interface says it in its
// language (`plan.<CODE>` in the texts of the feature) and a pack words it its
// own way with a label of the same key: the Tracker keeps the exact sentences
// of the original (Dom_Cpm, Dom_CpmLevels, Dom_CpmAnchors).
import { fillTemplate } from '../util/text';

export const PLAN_MESSAGES = {
  // R-PLN-05: lead times.
  LEAD_NONE: "'{type}' has no lead time.",
  LEAD_UNUSABLE: "'{type}' has an unusable lead time: {value}.",
  LEAD_NO_DEFAULT: "'{type}' has no lead time, and its type has no default lead time.",
  LEAD_DEFAULT_UNUSABLE: "'{type}' has no lead time of its own, and the default lead time of its type is unusable: {value}.",
  OUT_OF_RANGE: "The lead time of '{type}' pushes the schedule outside the range of valid dates.",
  NOT_FROM_ANCHOR: "'{type}' cannot be dated from the anchor.",
  // R-PLN-07: what leaves a line out.
  DUPLICATE_TYPE: "Two items share the type '{type}'. The order between them is undefined.",
  OWN_LOOP: 'The own predecessors of its items make a loop (items with predecessors of their own: {names}). {loop}',
  CATALOGUE_LOOP: 'The predecessors of the types make a loop: {path}. Remove one of these links, then recalculate.',
  ITEM_LOOP: 'The predecessors of the items make a loop: {path}. Remove one of these links, then recalculate.',
  // R-PLN-13: refusals of a command.
  NO_OPEN_STEP: 'This line has no open item left to schedule.',
  NO_ACTIVITY: 'This line carries no item.',
  LINE_MISSING: "The line '{id}' does not exist.",
  PROJECT_MISSING: "The project '{id}' does not exist.",
  COMPLETED_NO_DATE: "'{type}' is completed without a date: no date to start from.",
  NO_ACTIVE_ANCHOR: "No open '{type}' item to start from.",
  ANCHOR_NO_DATE: "'{type}' has no end date to start from.",
  ANCHOR_COMPLETED: "'{type}' is completed: no open item to start from.",
  NO_DATED_TYPE: "no dated '{type}' item to start from.",
  NO_DATED: 'no dated item to start from.',
  CATALOGUE_EMPTY: 'The catalogue of types is empty: nothing can be dated.',
  NOTHING_TO_DATE: 'There is no item to date.',
  TYPE_UNKNOWN: "'{code}' is not in the catalogue of types: no other step is linked to it.",
  CATALOGUE: 'Types',
  // R-PLN-12: the two levels.
  LEVEL_LOOP: 'The levels of {project} date each other in a loop ({detail}). No date of this project was calculated.',
  STILL_MOVING: 'still moving: {types}',
  // R-PLN-14, R-PLN-15: From First Date, From Last Date.
  NO_FIRST_DATE: '{project} has no dated item and no start date: no date to calculate from.',
  NO_FIRST_DATE_SKIP: 'no dated item and no start date.',
  NO_LAST_DATE: '{project} has no open dated item and no end date: no date to calculate from.',
  NO_LAST_DATE_SKIP: 'no open dated item and no end date.',
  LAST_UNREACHED: 'the last date, {date}, cannot be reached, and there is no dated item and no start date to calculate From First Date from.',
  START_COMPLETED: 'Start: {type} of {line}, completed on {date} (kept).',
  FROM_FIRST: 'Forward from the first date: {type} of {line} on {date}. Every item follows its predecessors; one without a date and without a dated predecessor starts with the project, one without any predecessor when the first item of the project ends.',
  TO_LAST: 'To the last date: {type} of {line} on {date}. The dates of From First Date, moved together so that the latest open item lands on it.',
  FROM_START_BOUND: 'Forward from the start date of {project}: {date}.',
  TO_END_BOUND: 'To the end date of {project}: {date}.',
  FROM_FIRST_COMPLETED: 'Forward from the first completed item of {project}: {date}.',
  FROM_SELECTED: 'From the selected date: {type} of {line} on {date} (kept).',
  FROM_SELECTED_ALL: "From the selected date: the date of '{type}' is kept in every project.",
  // R-PLN-16, R-PLN-17, R-PLN-22: notes.
  NOTE_CUT_BY_LEVELS: "{count} upper step(s) before '{anchor}' were not recalculated: items of the lower lines stand between them and it.",
  NOTE_CUT_BY_COMPLETED: "{count} upper step(s) before '{anchor}' were not recalculated: a completed upper step stands between them and it.",
  NOTE_AFTER_HELD: '{count} date(s) of {line} end after a completed item that follows them: its completion date is kept.',
  NOTE_NOT_COUNTED: "Not counted in the latest '{type}': {line} (no date).",
  NOTE_KEPT_OWN: '{count} start(s) kept their own date: no dated item precedes them.',
  NOTE_UNDATED: '{count} open item(s) stay without a date.',
  NOTE_UNREACHED: 'The last date, {date}, cannot be reached: completed items set the end of the project ({end}); the dates are those of From First Date.',
  NOTE_EARLY: '{count} calculated date(s) are earlier than today.',
  NOTE_ORPHANS: "{count} item(s) with no predecessor start when the first item '{first}' ends.",
  NOTE_ORPHANS_LINE: '{count} item(s) with no predecessor start when the first item of their line ends.',
  NOTE_ORPHAN_BLOCKED: "'{type}' has no predecessor but leads to the first item '{first}': it does not follow it.",
  PREFIXED: '{label} : {text}',
  // R-PLN-21: the question.
  Q_REPLACED: '{count} date(s) will be replaced.',
  Q_BOTH: 'Both levels change: {upper} upper step date(s) and {lower} date(s) in {lines} lower line(s).',
  Q_UPPER: '{upper} upper step date(s) change; no date of a lower line changes.',
  Q_LOWER: '{lower} date(s) change in {lines} lower line(s); no upper step date changes.',
  Q_ACROSS: 'Across {projects} project(s).',
  Q_NO_UNDO: 'This calculation cannot be undone.',
  Q_CONTINUE: 'Continue?',
  // R-PLN-18..20: what the preview says of a calculation of every project, or of one that changes nothing.
  ALL_FIRST: 'One first date per project: its first open dated item, else its start date, else its first completed item. Every item follows its predecessors; one without a date and without a dated predecessor starts with the project.',
  ALL_LAST: 'One last date per project: its last open dated item, else its end date. The dates of From First Date, moved together so that the latest open item lands on it.',
  NOTHING_LINE: 'Every date of {project} and its lines already matches the lead times. Nothing to update.',
  NOTHING: 'No date to update.',
  UPDATED: '{count} date(s) updated.',
  // The preview was computed on other dates than the workspace holds now.
  STALE: 'The dates changed since the preview: calculate again.',
  // What the options of the planning refuse (the calendar, the modes, the thresholds are edited in the application).
  OPT_WEEK: 'A working calendar needs at least one working day.',
  OPT_HOLIDAY: "'{value}' is not a date (YYYY-MM-DD).",
  OPT_MODES: 'At least one calculation mode must stay offered.',
  OPT_NUMBER: "'{name}' must be a whole number of at least {min}.",
  // R-PLN-25..33: the baselines of a schedule.
  BL_NEEDS: 'A baseline needs: {missing}.',
  BL_NAME_LONG: 'The version name is longer than {max} characters.',
  BL_APPROVER_LONG: 'The approver is longer than {max} characters.',
  BL_REASON_LONG: 'The reason is longer than {max} characters.',
  BL_NO_ITEM: 'Project {project} has no item: there is nothing to freeze.',
  BL_NO_ITEM_ALL: 'No project has an item: there is nothing to freeze.',
  BL_NO_TABLES: 'This workspace keeps no baseline of its schedule.',
  BL_TAKEN: 'Baseline taken: version {version} of project {project}, {count} line(s) frozen.',
  BL_TAKEN_ALL: 'Baselines taken: {projects} project(s), {count} line(s) frozen.',
  BL_SKIPPED: 'Skipped, no item: {names}',
  BL_TAKE_ALL_Q: 'Take a baseline of all {count} open projects? Each project gets its own version, named "{name}", with the same reason and approver. A version can never be changed or deleted.',
  BL_SAME: 'Choose two different versions.',
  BL_GONE: 'A version compared no longer exists: compare again.',
  BL_ALTERED_Q: 'A version to compare is Altered: compare anyway?',
  BL_IMMUTABLE: 'A version of a baseline never changes: it can be neither modified nor deleted.',
  // R-DAT-96: the lines of a version that left the draft state (the wording of the Tracker for an approved version).
  REV_FROZEN: 'Baseline v{version} is approved: it is read-only.',
  BL_REMOVED_VERSIONS: 'Versions removed outside the application (their numbers are never given again): {versions}.',
  BL_INTACT: 'Intact',
  BL_ALTERED: 'Altered',
  BL_ADDED: 'Added',
  BL_REMOVED: 'Removed',
  BL_CURRENT: 'Current dates',
  BL_ALL_OPEN: '(All open projects)',
  BL_LABEL: 'Version {version} - {name} ({date})',
  BL_LABEL_ALTERED: 'Version {version} - {name} ({date}) - Altered',
  // R-PLN-34..36: the revisions of a baseline that is approved (draft, in force, superseded).
  RV_ALREADY_OPEN: 'A revision is already open for this project.\n\nApply or discard it before starting another one.',
  RV_NONE_OPEN: 'No revision is open for this project.',
  RV_NONE_OPEN_START: 'No revision is open for this project.\n\nStart Revision takes the forecast of today into a new draft.',
  RV_ALREADY_APPROVED: 'The version on display is already approved. Start a revision to change it.',
  RV_APPROVER: 'State who approves this revision.',
  RV_UNKNOWN_APPROVER: 'Unknown',
  RV_APPROVED_LOCKED: 'Baseline v{version} is approved and cannot be modified. Start a baseline revision to change it.',
  RV_CHOSEN: 'A chosen baseline version is on display, read-only.\nClear the chosen version to work on the active version.',
  RV_START_FIRST: 'This project has no baseline yet. Its first version, draft v{next}, starts from the forecast of today (every activity and adjustment copied month by month, the not dated included) or blank (its amounts typed in the Budget). Apply Revision approves it.',
  RV_START_NEXT: 'Start a revision of version {active}: the draft v{next} takes the forecast of today (every activity and adjustment, month by month, the not dated included) or starts blank (its amounts typed in the Budget). Version {active} stays in force until the revision is applied.',
  RV_NOTHING_NONE: 'This project has no baseline yet.\nStart Revision will create its first version.',
  RV_NOTHING_ONE: 'This project has only one baseline version (v{version}): there is nothing to compare.\nStart Revision opens a revision, which will create the next version.',
  RV_DISCARD_Q: 'Discard the open revision, draft v{version}? Its {lines} line(s) are deleted; the version in force is not touched.',
} as const;

export type PlanCode = keyof typeof PLAN_MESSAGES;
export type PlanParam = string | number | PlanMessage;
export interface PlanMessage { code: PlanCode; params?: Record<string, PlanParam> }

export const msg = (code: PlanCode, params?: Record<string, PlanParam>): PlanMessage => (params ? { code, params } : { code });

/** A wording for a code (the texts of the interface, the labels of a pack); undefined = the engine's own. */
export type PlanWording = (code: PlanCode) => string | undefined;

const isMessage = (value: PlanParam): value is PlanMessage => typeof value === 'object' && value !== null;

/** The sentence of a message; a parameter that is itself a message is said first. */
export function sayPlan(message: PlanMessage, wording?: PlanWording): string {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(message.params ?? {})) params[name] = isMessage(value) ? sayPlan(value, wording) : value;
  return fillTemplate(wording?.(message.code) ?? PLAN_MESSAGES[message.code], params);
}

export const sameMessage = (a: PlanMessage | null, b: PlanMessage | null): boolean => (a === null || b === null ? a === b : sayPlan(a) === sayPlan(b));
