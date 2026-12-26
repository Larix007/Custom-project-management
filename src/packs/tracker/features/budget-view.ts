// The Budget sheet of the Tracker (Bmx_View, Bmx_Text, Bmx_Edit, Bmx_Menu,
// Dom_BudgetFilters): a view of the generic kind `pivot` on the budget
// ledger, with its five views of entry types, its filters, its totals by
// Budget Type and Expense Category, and the exact sentences of the sheet.
// Options and labels only: nothing here is code.
import type { ViewDef } from '../../../domain/model/schema';
import type { PivotOptions } from '../../../domain/budget/pivot-state';

const budgetOptions: PivotOptions = {
  // C-BUD-02 (Dom_BudgetFilters.VIEW_*): BASELINE, FORECAST, ACTUAL, FORECAST + ACTUAL, ALL.
  layouts: [
    { key: 'BASELINE', label: 'Baseline', scenarios: ['BASELINE'] },
    { key: 'FORECAST', label: 'Forecast', scenarios: ['FORECAST'] },
    { key: 'ACTUAL', label: 'Actual', scenarios: ['ACTUAL'] },
    { key: 'FORECAST + ACTUAL', label: 'Forecast + Actual', scenarios: ['FORECAST', 'ACTUAL'] },
    { key: 'ALL', label: 'All', scenarios: ['BASELINE', 'FORECAST', 'ACTUAL'] },
  ],
  defaultLayout: 'FORECAST',
  // C-BUD-03: Budget Type is the filter of values of the sheet.
  filters: ['type'],
  // R-BUD-70: totals by Budget Type and Expense Category, every PN Level together.
  groupTotals: ['type', 'category'],
  itemFilter: true,
  // R-BUD-75 (Bud_Context.ProjectLabel): "NUMBER - Name".
  projectName: ['number', 'name'],
  // C-BUD-04: January of the current year to December of the current year + 2.
  yearsAhead: 2,
  detailedMonths: 12,
  // C-BUD-34: a version number from 1 to 9999.
  versionMax: 9999,
  // R-BUD-71: the filters a workbook was left with are the first values of the view.
  defaultsFrom: {
    layout: 'Tracker_BudgetView', from: 'Tracker_BudgetFrom', to: 'Tracker_BudgetTo', detailed: 'Tracker_BudgetDetailedMonths', depth: 'Tracker_BudgetLevel',
    pastByYear: 'Tracker_BudgetPastMonths', total: 'Tracker_BudgetProjectTotal', groups: 'Tracker_BudgetGroupTotals', status: 'Tracker_BudgetActivityStatus', types: 'Tracker_BudgetActivityTypes',
  },
  filterDefaultsFrom: { type: 'Tracker_BudgetTypeFilter' },
  levelCodes: ['PN_LEVEL', 'BUDGET_TYPE', 'CATEGORY', 'ACTIVITY'],
  // R-BUD-94: Budget > Close Month..., Purchase orders, Check Orders, the currencies.
  // F-BUD-27, F-BUD-32..37: the adjustments of the totals, and the Baseline menu (its revisions and Compare Versions...).
  menu: ['budget.periods', 'budget.orders.check', 'budget.currencies', '-', 'budget.adjustments', 'budget.versions', 'budget.versions.compare'],
};

export const budgetViews: ViewDef[] = [
  { id: 'budget', label: 'Budget', kind: 'pivot', scope: 'project', order: 50, options: budgetOptions as unknown as Record<string, unknown> },
];

const FILTERS = 'Budget Filters...';
const ALL_ACTIVITIES = `Set Activity Types to all and Activity Status to All in ${FILTERS}`;

/** The exact wording of the Budget sheet (Bmx_Text, Bmx_Edit, Bmx_Filters, Dom_BudgetFilters, Dom_ForecastEdit, Bmx_CellList). */
export const budgetViewLabels: Record<string, string> = {
  'budget.pivot.layout': 'View',
  'budget.pivot.layout.all': 'ALL',
  // Bmx_Text.NoticeText.
  'budget.pivot.notice.amountsIn': 'Amounts in {currency}.',
  'budget.pivot.notice.version': `READ-ONLY -- baseline v{version}. Clear Baseline Version in ${FILTERS} to return to the active version.`,
  'budget.pivot.notice.versionMissing': 'Baseline v{version} does not exist for this project: the active version is shown.',
  'budget.pivot.notice.versionTyped': 'ACTUAL rows stay editable.',
  'budget.pivot.notice.all': 'All three entry types. Amounts are entered on the ACTUAL rows (and the BASELINE rows of an open revision); group rows are labels only. '
    + '\'Not broken down\' rows hold amounts entered above the detail level.',
  'budget.pivot.notice.multi': 'FORECAST and ACTUAL. Amounts are entered on the ACTUAL rows; group rows are labels only. \'Not broken down\' rows hold amounts entered above the detail level.',
  'budget.pivot.notice.locked': 'Cream rows are subtotals.',
  'budget.pivot.notice.typed': 'Blue cells are editable. A blank cell means no entry; zero is an explicit amount. Cream rows are subtotals; '
    + '\'Not broken down\' rows hold amounts entered above the detail level.',
  'budget.pivot.notice.computed': 'FORECAST amounts come from the activities: type a month of an activity whose spread is Manual in amounts; for any other, open the activity.',
  'budget.pivot.notice.snapshot': 'BASELINE amounts are typed in the open revision only (Baseline > Start Revision: blank or a copy of the forecast; '
    + 'Update Draft from Forecast takes the forecast again); an approved version is read-only.',
  'budget.pivot.notice.outside': 'Before, After and Not dated hold what falls outside the months shown; Total counts them.',
  // Bmx_Text.ConvertedNoticeText (R-BUD-74).
  'budget.pivot.notice.converted': `READ-ONLY -- amounts converted from {from} (the currency of the project) to {to} at 1 {from} = {factor} {to}. Choose {from} as the Currency in ${FILTERS} to enter amounts.`,
  // Dom_BudgetFilters.ACTIVITY_NOTICE, CANCELLED_NOTICE (R-BUD-73).
  'budget.pivot.notice.filtered': 'ACTUAL ONLY -- filtered by activity: the totals add up the activities shown; the adjustments of the FORECAST total and the ACTUAL entered above the activity are hidden. '
    + `An ACTUAL amount is entered on a line shown; ${ALL_ACTIVITIES.replace('Set', 'set')} to see everything and enter the rest.`,
  'budget.pivot.notice.cancelled': 'A cancelled activity has no FORECAST: its BASELINE and ACTUAL show.',
  // Bmx_Text.TOTAL_HIDDEN_HINT.
  'budget.pivot.notice.totalHidden': `The project total is hidden: tick Show the project total in ${FILTERS} to show it.`,
  // Bmx_Text.TOTAL_HIDDEN_TYPED; Dom_BudgetAdjust.NOTICE_HINT (R-BUD-75, F-BUD-06).
  'budget.pivot.notice.totalHiddenTyped': `The project total is hidden: tick Show the project total in ${FILTERS} to show it (the FORECAST total is typed there).`,
  'budget.pivot.notice.totalTyped': 'Type a month of the FORECAST total to set it: an ADJUSTMENT line holds the difference; a yellow month is off the total typed.',
  // Bmx_Edit.ROLLUP_MESSAGE, NOT_DATED_MESSAGE; Dom_BudgetFilters.ACTIVITY_REFUSAL, HIDDEN_WRITE_REFUSAL.
  'budget.pivot.lock.consolidation': 'This row is a consolidation: it adds up the rows below it and holds no entry of its own.\n\n'
    + 'Open the ACTUAL row of the activity to change an amount; forecast amounts come from the activities, baseline amounts are typed on the lines of an open revision.',
  'budget.pivot.lock.notDated': 'This column adds up the forecast of the activities without a date (and, on a BASELINE row, the snapshot of it); it takes no entry.\n\n'
    + 'Date the activity (Schedule) to spread its amount over its months.',
  'budget.pivot.lock.filtered': 'The Budget is filtered by Activity Types or Activity Status: only an ACTUAL amount on a line shown can be entered (typed, pasted on ACTUAL lines alone, or Add Entry). '
    + `${ALL_ACTIVITIES} for the rest.`,
  'budget.pivot.lock.hiddenWrite': 'The Budget is filtered by activity: this amount would go to a line the filter hides (another activity of the same line, or above the activity). '
    + `${ALL_ACTIVITIES} to enter it.`,
  'budget.pivot.lock.structure': 'Group rows are labels only: amounts are entered on the rows below.',
  'budget.pivot.lock.heldElsewhere': 'Read-only: the amount of this line and month is held at another level.',
  'budget.pivot.lock.converted': `The Budget shows amounts converted to another currency: choose the currency of the project in ${FILTERS} to enter amounts.`,
  // Dom_BudgetGroups.GROUP_LABEL.
  'budget.pivot.group.label': 'All PN Levels / {label}',
  'budget.pivot.group.scenario': '{scenario} {label}',
  'budget.pivot.types.inactive': ' - inactive',
  // Bmx_Text.FilterLines (R-BUD-75).
  'budget.pivot.summary.version': 'Baseline Version',
  'budget.pivot.summary.types': 'Activity Types',
  'budget.pivot.summary.status': 'Activity Status',
  'budget.pivot.summary.unlinkedHidden': 'Lines without an activity: hidden',
  'budget.pivot.summary.total': 'Project total',
  'budget.pivot.summary.all': 'ALL',
  'budget.pivot.rows': 'PN Level / Budget Type / Expense Category / Activity',
  'budget.pivot.level.line': 'PN_LEVEL',
  'budget.pivot.level.type': 'BUDGET_TYPE',
  'budget.pivot.level.category': 'CATEGORY',
  'budget.pivot.level.item': 'ACTIVITY',
  // Bmx_Filters (R-BUD-72).
  'budget.pivot.menu.filters': FILTERS,
  'budget.pivot.filters.title': 'Budget Filters',
  'budget.pivot.filters.detailed': 'Detailed Months',
  'budget.pivot.filters.total': 'Show the project total',
  'budget.pivot.filters.version': 'Baseline Version',
  'budget.pivot.filters.items': 'Activities',
  'budget.pivot.filters.typesHelp': 'Tick the activity types the Budget shows; none ticked shows them all. Search filters the list: the ticks of the lines it hides are kept.',
  'budget.pivot.filters.noTypes': 'The catalogue has no activity type (Home > Data > Activity Types).',
  'budget.pivot.filters.currencyHelp': 'The Currency is the one of the project shown: another project keeps its own.',
  'budget.pivot.filters.currencyKept': 'The Budget stays in {currency}.',
  'budget.pivot.filters.problem.detailed': 'Detailed Months: a whole number from 1.',
  'budget.pivot.filters.problem.detailedMax': 'Detailed Months: a whole number from 1 to {max}.',
  'budget.pivot.filters.problem.version': 'Baseline Version: leave it empty for the active version, or type a version number.',
  'budget.pivot.filters.problem.versionMax': 'Baseline Version: leave it empty for the active version, or type a version number from 1 to {max}.',
  // Bmx_Menu.BuildRows (R-BUD-94).
  'budget.pivot.menu.openItem': 'Open Activity...',
  'budget.pivot.menu.listCell': 'Activities of this cell...',
  'budget.pivot.menu.openLine': 'Edit PN Level...',
  'budget.pivot.menu.openProject': 'Edit Project...',
  'budget.pivot.menu.entries': 'Budget Entries...',
  // C-BUD-58 (Bud_EntryForm.DeleteLine, TITLE_DELETE): the question of Delete Line..., word for word.
  'budget.pivot.deleteLine.title': 'Delete Budget Line',
  'budget.pivot.deleteLine.question': 'Delete all direct entries on this line?\n\n{line}',
  'budget.pivot.menu.reason.noItem': 'This row holds no activity.',
  'budget.pivot.menu.reason.noLine': 'This row is not under a PN Level.',
  'budget.pivot.menu.reason.noEntryLine': 'Select an ACTUAL line that holds entries.',
  'budget.pivot.menu.reason.notTyped': 'Amounts are entered on the ACTUAL rows.',
  // Bmx_Text.PasteReport (R-BUD-77).
  'budget.pivot.report.total': '- {count} on the FORECAST total: {reason}',
  'budget.pivot.report.computed': '- {count} on a FORECAST row. {reason}',
  'budget.pivot.report.severalMonths': '- {count} in a yearly column: an ACTUAL amount is entered one month at a time, in the cell of its month.',
  'budget.pivot.report.snapshot': '- {count} on a BASELINE row. {reason}',
  'budget.pivot.report.locked': '- {count} read-only (amount held at another level, a grouping or consolidation row, or the baseline of a version on display).',
  'budget.pivot.report.outside': '- {count} outside the entry area (total row, or a column with no month).',
  'budget.pivot.report.underOrder': '- {count} on a PN Level whose change was refused (open purchase orders).',
  'budget.pivot.report.rules': '- {count} refused by the budget rules (first: {reason}).',
  // Dom_ForecastEdit.ConfirmText, RefusalText (R-BUD-45).
  'budget.pivot.forecast.confirm.one': 'Change {months} month(s) of the forecast of {items} activity?\n\nThe Forecasted Cost of each activity follows its months; its Not dated stays as it is.',
  'budget.pivot.forecast.confirm.many': 'Change {months} month(s) of the forecast of {items} activities?\n\nThe Forecasted Cost of each activity follows its months; its Not dated stays as it is.',
  'budget.pivot.forecast.refused': 'Nothing was changed: {count} FORECAST cell(s) cannot take their value.\n{reasons}',
  'budget.pivot.forecast.refused.line': '- Row {row}, {month}{more}: {reason}',
  // Bmx_CellList (R-BUD-46).
  'budget.pivot.list.title': 'Forecast of the Cell',
  // The list of an ACTUAL or BASELINE cell is not a forecast: it takes the title of the entries of a cell (Dom_BudgetCell).
  'budget.pivot.list.title.entered': 'Entries of this Cell',
  'budget.pivot.list.empty': 'No activity has a forecast amount in this cell.',
  'budget.pivot.list.noRecord': 'This activity has no Activity ID: open it from the Schedule.',
  // Bud_EntryList (R-BUD-92).
  'budget.pivot.entries.title': 'Budget Entries (read-only)',
  'budget.pivot.entries.detailsTitle': 'Budget Entry',
  'budget.pivot.entries.readOnly': 'Budget entries are read-only here: amounts are written by the Budget sheet, where the baseline lifecycle decides what may be touched.',
  'budget.pivot.entries.selectOne': 'Select exactly one budget entry.',
  // R-SMX-49 (Dom_CostView.RaisedQuestion, V-285): asked before the Spread window opens on months above the amount typed.
  'budget.spread.raisedQuestion': 'The months of this activity already add up to {months}, more than the {typed} typed: the Spread window opens with a Total of {months}. Lower the months there to reach your amount. Continue?',
  'budget.spread.kind.manual': 'Manual',
  'budget.choice.new': '(add another entry)',
  // frm_budget_entry.InitForCreate / InitForEdit (F-BUD-13, F-BUD-14): the caption of the entry form.
  'budget.entry.title.add': 'Add Budget Entry',
  'budget.entry.title.edit': 'Edit Budget Entry',
  'budget.entry.delete': 'Delete',
  // frm_budget_entry (F-BUD-14): the fields of an entry under their names of the Tracker.
  'budget.entry.order': 'PO Number',
  'budget.entry.reference': 'Source Reference',
};
