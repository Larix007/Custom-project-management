// The 50 settings of the Tracker (schema/settings.yaml: 18 carried from v1, 32
// of v2), with their scope in Jalons (architecture § 8 bis: every setting has a
// scope). The Tracker keeps them all in the workbook, shared by the team; here:
//   - `workspace`: what changes a result for everyone (default currency, closed
//     months of the actuals, alert thresholds) and the two technical values;
//   - `user`: every display preference (Schedule, Gantt, Budget, Variance,
//     Agenda and Milestones filters), the document root (a folder of the
//     user's own machine) and the developer switches (condensé 02 § 4).
// `options.tracker` keeps the type and the default of the original key; a
// colour is kept as #rrggbb (the Tracker stores the BGR number), a month as
// yyyy-mm (the Tracker writes yyyy-mm-01), the alert amount in cents.
// C-DAT-52: the Budget filters and the status month are forgotten when the
// workspace is emptied (`forgetOnReset`). R-DAT-32: typed key-value settings.
import type { FieldKind, SettingDef } from '../../domain/model/schema';

type TrackerType = 'text' | 'number' | 'bool' | 'date';
type More = Partial<Omit<SettingDef, 'key' | 'label' | 'kind' | 'scope' | 'help'>>;

function setting(
  scope: 'workspace' | 'user', name: string, label: string, kind: FieldKind, tracker: [TrackerType, unknown],
  help: string, more: More = {},
): SettingDef {
  const [type, trackerDefault] = tracker;
  const def = more.default !== undefined ? more.default : trackerDefault;
  return {
    key: `Tracker_${name}`, label, kind, scope, help,
    ...more,
    ...(def !== null && def !== undefined ? { default: def } : {}),
    options: { ...(more.options ?? {}), tracker: { type, default: trackerDefault } },
  };
}

const user = (name: string, label: string, kind: FieldKind, tracker: [TrackerType, unknown], help: string, more?: More) =>
  setting('user', name, label, kind, tracker, help, more);
const shared = (name: string, label: string, kind: FieldKind, tracker: [TrackerType, unknown], help: string, more?: More) =>
  setting('workspace', name, label, kind, tracker, help, more);

/** #305496: the header colour of every column family as delivered (BGR number 9851952). */
const FAMILY_COLOR = '#305496';
const color = (family: string): SettingDef =>
  user(`ScheduleColor_${family}`, `${family} columns colour`, 'color', ['number', 9851952],
    `Header colour of the "${family}" family of fixed columns of the Schedule.`,
    { group: 'schedule', default: FAMILY_COLOR, options: { family } });

const BUDGET: More = { group: 'budget', forgetOnReset: true };

export const settings: SettingDef[] = [
  // --- carried from v1
  user('DeveloperMode', 'Developer mode', 'bool', ['bool', false], 'Shows the development commands.', { group: 'developer' }),
  user('DocumentRoot', 'Document root', 'text', ['text', null],
    'Root folder of the documents: an anchor (ONEDRIVE or PROFILE), then a relative path; never an absolute path.',
    { group: 'documents', options: { format: 'ANCHOR|relative path' } }),
  user('ScheduleFixedColumns', 'PN Level Schedule fixed columns', 'text', ['text', ''],
    'Short codes of the fixed columns shown, in display order; empty = the default choice.',
    { group: 'schedule', options: { separator: '|' } }),
  color('Project'), color('Part'), color('Transition'), color('Supplier'), color('Computed'),
  user('ScheduleDeadlineMode', 'Next Deadline view', 'bool', ['bool', false],
    'The Schedule cells show the combined deadline instead of the dates; Comments wins when both are on.',
    { group: 'schedule' }),
  user('ScheduleCommentsMode', 'Comments view', 'bool', ['bool', false],
    'The Schedule cells show the comment of the activity instead of a date.', { group: 'schedule' }),
  user('ScheduleTasksMode', 'Tasks mode', 'bool', ['bool', false],
    'Adds one column per task to the Dates and Comments views.', { group: 'schedule' }),
  user('GanttScope', 'Gantt scope', 'text', ['text', null],
    'A project number, or *ALL* for every project; absent = the Gantt was never set up.',
    { group: 'gantt', options: { all: '*ALL*' } }),
  user('GanttScale', 'Gantt scale', 'list', ['text', 'WEEKS'], 'WEEKS, MONTHS, QUARTERS or YEARS; unknown reads WEEKS.',
    { group: 'gantt', list: 'GANTT_SCALE' }),
  user('GanttShowClosed', 'Gantt shows closed activities', 'bool', ['bool', false],
    'The Gantt also draws the closed activities.', { group: 'gantt' }),
  user('GanttLevels', 'Gantt levels', 'multilist', ['text', 'PROJECT|PART|ACTIVITY'],
    'Levels drawn by the Gantt among PROJECT, PART, ACTIVITY, STAGES, GATES and TASKS.',
    { group: 'gantt', list: 'GANTT_LEVEL', default: ['PROJECT', 'PART', 'ACTIVITY'], options: { separator: '|' } }),
  user('GanttCriticalPath', 'Critical path', 'list', ['text', 'SHOWN'], 'SHOWN or HIDDEN.',
    { group: 'gantt', list: 'GANTT_CRITICAL_PATH' }),
  shared('PredecessorsSeeded', 'Default predecessors written', 'bool', ['bool', false],
    'The default chain of predecessors of the catalogue was written once; links a user removed never come back.',
    { group: 'technical', options: { technical: true, hidden: true } }),
  shared('ScheduleToday', 'Schedule today anchor', 'date', ['date', null],
    'Derived at each drawing of the Schedule and the Agenda; never copied by an import.',
    { group: 'technical', options: { technical: true, derived: true, hidden: true } }),
  // --- v2
  user('Perf', 'Performance log', 'bool', ['bool', false], 'Logs the duration of the measured operations.', { group: 'developer' }),
  user('ProjectScheduleFixedColumns', 'Project Schedule fixed columns', 'text', ['text', ''],
    'As the PN Level Schedule fixed columns, for the Project Schedule.', { group: 'schedule', options: { separator: '|' } }),
  user('ScheduleHiddenStages', 'PN Level Schedule hidden stages', 'text', ['text', ''],
    'Stage ids whose activity columns are not drawn; a type without stage is never hidden.',
    { group: 'schedule', options: { separator: ';', entity: 'stage' } }),
  user('ProjectScheduleHiddenStages', 'Project Schedule hidden stages', 'text', ['text', ''],
    'As the PN Level Schedule hidden stages, for the Project Schedule.',
    { group: 'schedule', options: { separator: ';', entity: 'stage' } }),
  user('ScheduleLeadTimeMode', 'Lead Time view', 'bool', ['bool', false],
    'The activity cell shows and edits the lead time (the default of the type in grey italics).', { group: 'schedule' }),
  user('ScheduleForecastCostMode', 'Forecasted Cost view', 'bool', ['bool', false],
    'The activity cell shows and edits the Forecasted Cost of the activity.', { group: 'schedule' }),
  user('ScheduleView', 'PN Level Schedule active view', 'text', ['text', ''],
    'Id of the last view applied or saved; empty or unknown = Standard.', { group: 'schedule', options: { entity: 'scheduleView' } }),
  user('ProjectScheduleView', 'Project Schedule active view', 'text', ['text', ''],
    'As the PN Level Schedule active view, for the Project Schedule.', { group: 'schedule', options: { entity: 'scheduleView' } }),
  user('GanttBaseline', 'Gantt baseline', 'text', ['text', ''],
    'The Schedule baseline shown by the Gantt, one per project: pairs "project number=Baseline ID" joined by ";".',
    { group: 'gantt', options: { format: 'pairs', separator: ';' } }),
  shared('DefaultCurrency', 'Default currency', 'text', ['text', 'USD'],
    'The currency every rate is expressed in (its own rate is 1). Changed by Set as Default, which recomputes the rates.',
    { group: 'currencies', options: { entity: 'currency', command: 'budget.currencies' } }),
  user('BudgetCurrency', 'Budget display currency', 'text', ['text', ''],
    'Display currency of the Budget, one per project: pairs "project number=code" joined by ";".',
    { ...BUDGET, options: { format: 'pairs', separator: ';' } }),
  user('BudgetProject', 'Budget project', 'text', ['text', ''],
    'The project shown by the Budget and by the Budget Variance (one for both): a project number.', BUDGET),
  user('BudgetView', 'Budget view', 'list', ['text', 'FORECAST'], 'BASELINE, FORECAST, ACTUAL, FORECAST + ACTUAL or ALL.',
    { ...BUDGET, list: 'BUDGET_VIEW' }),
  user('BudgetBaselineVersion', 'Budget baseline version', 'integer', ['number', null],
    'Number of the baseline version shown; empty or 0 = the active version.', { ...BUDGET, min: 0 }),
  user('BudgetFrom', 'Budget first month', 'month', ['date', null],
    'First month shown by the Budget; empty = January of the current year.', BUDGET),
  user('BudgetTo', 'Budget last month', 'month', ['date', null],
    'Last month shown by the Budget; empty = December of the current year + 2.', BUDGET),
  user('BudgetTypeFilter', 'Budget type shown', 'list', ['text', 'ALL'], 'A Budget Type, or ALL.',
    { ...BUDGET, list: 'BUDGET_TYPE_FILTER' }),
  user('BudgetDetailedMonths', 'Detailed months', 'integer', ['number', 12],
    'Number of months the Budget details one by one; out of 1 to 120 reads 12.', { ...BUDGET, min: 1, max: 120 }),
  user('BudgetLevel', 'Budget level', 'list', ['text', 'ACTIVITY'],
    'How deep the Budget unfolds its rows: PN_LEVEL, BUDGET_TYPE, CATEGORY or ACTIVITY.', { ...BUDGET, list: 'BUDGET_LEVEL' }),
  user('BudgetPastMonths', 'Past months', 'list', ['text', 'By Month'], 'By Month (one column each) or By Year.',
    { ...BUDGET, list: 'BUDGET_PAST_MONTHS' }),
  user('BudgetProjectTotal', 'Budget project total', 'bool', ['bool', false], 'The Budget shows the total of the project.', BUDGET),
  user('BudgetGroupTotals', 'Budget group totals', 'bool', ['bool', false],
    'The Budget shows the totals by Budget Type and Expense Category.', BUDGET),
  user('BudgetActivityTypes', 'Budget activity types', 'text', ['text', ''],
    'Codes of the activity types the Budget keeps; empty = all.',
    { ...BUDGET, options: { separator: '|', entity: 'activityType' } }),
  user('BudgetActivityStatus', 'Budget activity status', 'list', ['text', 'All'], 'All, Active, Completed or Cancelled.',
    { ...BUDGET, list: 'ACTIVITY_STATUS_FILTER' }),
  user('VarianceProjectTotal', 'Variance project total', 'bool', ['bool', false],
    'The Budget Variance shows its PROJECT TOTAL row.', { group: 'variance' }),
  user('VarianceStatusMonth', 'Variance status month', 'month', ['date', null],
    'Month where the earned value of the Budget Variance stops; empty = the last complete month.',
    { group: 'variance', forgetOnReset: true }),
  user('AgendaWeeks', 'Agenda weeks', 'integer', ['number', 4],
    'Number of weeks the Agenda shows after the late block, 1 to 26.', { group: 'agenda', min: 1, max: 26 }),
  user('MilestoneShow', 'Milestones shown', 'list', ['text', 'ALL'], 'ALL, LATE, SOON, MISSING, UNJUSTIFIED or DONE.',
    { group: 'milestones', list: 'MILESTONE_SHOW' }),
  user('MilestoneProject', 'Milestones project', 'text', ['text', ''],
    'The project shown by the Milestones view: a project number; empty = every project.', { group: 'milestones' }),
  shared('ActualsClosedThrough', 'Actuals closed through', 'month', ['date', null],
    'Last month closed for the actuals of the Budget, for the whole workspace; empty = closed through the month before last. The later of the two is in force.',
    { group: 'budget' }),
  shared('VarianceAlertAmount', 'Variance alert amount', 'money', ['number', 30000],
    'A month is flagged when |forecast - actual| exceeds this amount, in the currency of the project.',
    { group: 'variance', default: 3000000, min: 0 }),
  shared('VarianceAlertPercent', 'Variance alert percent', 'percent', ['number', 10],
    'A month is flagged when |forecast - actual| / |forecast| x 100 strictly exceeds this number (10 = 10 %).',
    { group: 'variance', min: 0 }),
];
