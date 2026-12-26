// What the Tracker says of its Schedule (`features.matrix`): two sheets on
// one engine (R-SMX-01) - "Project Schedule" (rows = projects) and "PN Level
// Schedule" (rows = PN Levels) -, the catalogue of fixed columns and their
// families, the five modes with their priorities, the colours of states and
// deadlines, and the fields Mass Update offers. The workspace may change all of it.
import type { MatrixOptions } from '../../../domain/matrix/options';
import type { ViewDef } from '../../../domain/model/schema';
import { fixedColumns } from './matrix-columns';

export const matrixFeature: Partial<MatrixOptions> = {
  sheets: [
    {
      // R-SMX-03, R-SMX-07, C-SMX-02: the projects; Project family plus Current Step; key = Project Number.
      id: 'project', level: 'PROJECT', scope: 'all',
      owners: { project: '' },
      families: ['PROJECT'], codes: ['STEP'],
      keys: ['PN'],
      defaults: ['PN', 'PNAME', 'P.MAM', 'P.BCM', 'P.ECAR', 'PIO'],
      statusField: 'status', statusList: 'PROJECT_STATUS',
      // R-SMX-86 (Smx_MenuSpec: flag X:PROJECT): what concerns a PN Level is not offered on a project.
      menuExcept: ['matrix.batch', 'window.suppliers', 'work.subset'],
    },
    {
      // R-SMX-02, R-SMX-07, C-SMX-03: the PN Levels; everything but Project Status (Current Step); keys = Project Number, Part Number.
      id: 'line', level: 'TRANSITION', scope: 'project',
      owners: { transition: '', project: 'project', part: 'part' },
      families: ['PROJECT', 'PART', 'TRANSITION', 'ACTUAL_SUPPLIER', 'FUTURE_SUPPLIER', 'DERIVED'], except: ['PSTEP'],
      keys: ['PN', 'PART'],
      defaults: ['PN', 'T.NNPO', 'T.DVPM', 'T.SPACE', 'PART', 'PDESC', 'T.ENGINE', 'T.PPAP'],
      requires: ['project', 'part'], uniqueBy: ['project', 'part'],
      statusField: 'status',
      // R-SMX-86 (Smx_MenuSpec: Add Project Activity... has the flag X:PART).
      menuExcept: ['work.addRootItem'],
    },
  ],
  columns: fixedColumns,
  // R-SCH-126: Add Parts Activities offers one Forecasted Cost for every new activity, in the Budget Currency of the project.
  batch: { amount: { field: 'forecastedTotalCost', caption: 'Forecasted Cost', currencyField: 'budgetCurrency' } },
  // R-SMX-37, C-SMX-22..27: the families, their caption in the chooser and the colour of their headers (one blue until a family is recoloured: Change Color…).
  families: [
    { key: 'PROJECT', label: 'Project', color: '#305496', rank: 1 },
    { key: 'PART', label: 'Part', color: '#305496', rank: 2 },
    { key: 'TRANSITION', label: 'Transition', caption: 'PN Level', color: '#305496', rank: 3 },
    { key: 'ACTUAL_SUPPLIER', label: 'Supplier', color: '#305496', rank: 4 },
    { key: 'FUTURE_SUPPLIER', label: 'Supplier', color: '#305496', rank: 4 },
    { key: 'DERIVED', label: 'Computed', color: '#305496', rank: 5 },
  ],
  defaultColor: '#305496',
  // R-SMX-26: Comments > Lead Time > Forecasted Cost > Next Deadline > Dates (the priorities); Next Deadline never with the task columns.
  // R-SMX-84 (Smx_Menu.Smx_RibbonContent): the buttons in the order of the View menu - Dates, Next Deadline, Comments, Lead Time, Forecasted Cost.
  modes: [
    { key: 'dates', label: 'Dates', kind: 'end', priority: 0 },
    // Smx_Logic.ModeLabel: the information line says "Showing: Next Deadline date".
    { key: 'deadline', label: 'Next Deadline', infoLabel: 'Next Deadline date', kind: 'deadline', priority: 1, withoutSubItems: true },
    { key: 'comments', label: 'Comments', kind: 'text', field: 'comments', priority: 4 },
    { key: 'lead', label: 'Lead Time', kind: 'lead', priority: 3, noDeadlineColors: true },
    { key: 'cost', label: 'Forecasted Cost', kind: 'amount', field: 'forecastedTotalCost', priority: 2, noDeadlineColors: true, total: 'Total Forecasted Cost',
      // C-SMX-53 (Dom_CostView.LEGEND).
      legend: 'grey: locked, yellow: converted' },
  ],
  // C-SMX-44: a deadline is "soon" from today to today + 14 days.
  soonDays: 14,
  // C-SMX-45..52: the colours of the states, in the order of R-SMX-35.
  looks: {
    done: { background: '#C0E6F5', color: '#153D64' },
    cancelled: { background: '#D9D9D9', color: '#595959' },
    missing: { background: '#FAEABE', color: '#BE5014' },
    noText: { color: '#595959', italic: true },
    late: { background: '#FFCDCE', color: '#9E0000' },
    soon: { background: '#FFFFCC', color: '#706D00' },
    default: { color: '#595959', italic: true },
    total: { background: '#D9D9D9', bold: true },
  },
  // R-SMX-73 (Smx_MassPlan.MAX_CELL_TEXT): a comment Mass Update would make longer than a cell holds is left as is.
  massMaxText: 32767,
  // C-SMX-67: the fields of Mass Update, by family of selected cells.
  mass: {
    line: [
      { code: 'T.STAT', caption: 'PN Level Status', field: 'status', kind: 'status', required: true },
      { code: 'SUBST', caption: 'Substantiation Type', field: 'substantiationType', kind: 'list' },
      { code: 'T.PRIO', caption: 'Priority', field: 'priority', kind: 'text' },
      { code: 'T.PC', caption: 'Project Coordinator', field: 'projectCoordinator', kind: 'text' },
      { code: 'T.MAME', caption: 'MA name', field: 'maName', kind: 'text' },
      { code: 'T.PCE', caption: 'PCE name', field: 'pceName', kind: 'text' },
      { code: 'T.STOPE', caption: 'STO name', field: 'stoName', kind: 'text' },
      { code: 'T.COVEND', caption: 'Current Supplier Coverage End Date', field: 'currentSupplierCoverageEndDate', kind: 'date' },
      { code: 'T.COM', caption: 'PN Comments', field: 'comments', kind: 'comment' },
    ],
    item: [
      { code: 'A.STAT', caption: 'Status', field: 'status', kind: 'status', required: true },
      { code: 'A.FCST', caption: 'Forecasted Completion Date', field: 'forecastedCompletionDate', kind: 'date' },
      { code: 'A.LEAD', caption: 'Lead Time', field: 'leadTime', kind: 'lead' },
      { code: 'A.COM', caption: 'Comments', field: 'comments', kind: 'comment' },
    ],
    subItem: [
      { code: 'K.STAT', caption: 'Status', field: 'status', kind: 'status', required: true },
      { code: 'K.FCST', caption: 'Forecast Date', field: 'forecastDate', kind: 'date' },
      { code: 'K.COM', caption: 'Comments', field: 'comments', kind: 'comment' },
    ],
  },
  subItemsFirst: true,
  // R-SMX-09: one column per activity type met; a type without activity has none.
  typeColumns: 'met',
  // R-SMX-57: a project never starts after its end.
  orders: [{ entity: 'project', start: 'startDate', end: 'endDate' }],
  // R-SMX-86 (Smx_MenuSpec): what the menu of a cell adds to the gestures of the cell itself - Dependencies...,
  // Dates > Update Line / Update All from the selected, first or last date, and the baselines of the schedule.
  menu: [
    'work.predecessors', '-',
    // F-SCH-08, F-SCH-16, F-SCH-30, F-SCH-40: a step of the project, the tasks of the activity of the cell, the suppliers and the type of the PN Level of the row.
    // R-SMX-86, F-SCH-35: Add Project Activity... on the projects, Add Parts Activities... on the PN Levels (`menuExcept` of each sheet).
    'work.addRootItem', 'matrix.batch', 'window.tasks', 'window.suppliers', 'work.subset', '-',
    'planning.line.selected', 'planning.line.first', 'planning.line.last', '-',
    'planning.all.selected', 'planning.all.first', 'planning.all.last', '-',
    'planning.baseline.take', 'planning.baseline.list', '-',
    // R-SMX-49: the spread of the activity of the cell (its months, its Forecasted Cost when the spread is manual).
    // F-SCH-05: Open Budget shows the budget of the project of the line.
    'budget.spread', 'budget.open', '-', 'core.undo',
  ],
  // C-DAT-03..11, C-DAT-20..26: what the workbook settings said of the Schedule is where a view starts from and the
  // colours a user gave the families; what the user arranges afterwards is kept by the saved views.
  defaultsFrom: {
    modes: {
      deadline: 'Tracker_ScheduleDeadlineMode', comments: 'Tracker_ScheduleCommentsMode',
      lead: 'Tracker_ScheduleLeadTimeMode', cost: 'Tracker_ScheduleForecastCostMode',
    },
    subItems: 'Tracker_ScheduleTasksMode',
    familyColors: {
      PROJECT: 'Tracker_ScheduleColor_Project', PART: 'Tracker_ScheduleColor_Part', TRANSITION: 'Tracker_ScheduleColor_Transition',
      ACTUAL_SUPPLIER: 'Tracker_ScheduleColor_Supplier', FUTURE_SUPPLIER: 'Tracker_ScheduleColor_Supplier', DERIVED: 'Tracker_ScheduleColor_Computed',
    },
    otherFamilyColor: 'Tracker_ScheduleColor_Computed',
    sheets: {
      line: { layout: 'Tracker_ScheduleFixedColumns', hiddenStages: 'Tracker_ScheduleHiddenStages', view: 'Tracker_ScheduleView', viewSheet: 'PART' },
      project: { layout: 'Tracker_ProjectScheduleFixedColumns', hiddenStages: 'Tracker_ProjectScheduleHiddenStages', view: 'Tracker_ProjectScheduleView', viewSheet: 'PROJECT' },
    },
    layoutSeparator: '|',
    stageSeparator: ';',
    views: { entity: 'scheduleView', fields: { sheet: 'sheet', layout: 'fixedColumns', mode: 'mode', hiddenStages: 'hiddenStages' } },
  },
};

/** F-SMX-01, F-SMX-02: the two sheets of the Schedule, as tabs of a project. */
export const matrixViews: ViewDef[] = [
  { id: 'pnSchedule', label: 'PN Level Schedule', kind: 'matrix', scope: 'project', level: 'TRANSITION', order: 10, options: { sheet: 'line' } },
  { id: 'projectSchedule', label: 'Project Schedule', kind: 'matrix', scope: 'project', level: 'PROJECT', order: 11, options: { sheet: 'project' } },
];
