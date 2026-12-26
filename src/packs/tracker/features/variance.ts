// The Budget Variance of the Tracker (Dom_Variance, Dom_VarianceLines,
// Dom_VarianceCost, Dom_EarnedValue, Dom_VarianceAlert, Var_*): the options
// of the generic report engine and the exact words of the original. Nothing
// here is code: sections, columns, levels, thresholds and labels are data the
// workspace may change.
import type { ViewDef } from '../../../domain/model/schema';

export const varianceFeature = {
  // R-VAR-45: the order of the sections of the original.
  sections: ['lines', 'indicators', 'commitments', 'earned', 'orders', 'monthly'],
  // C-VAR-17: Project, then MANAGED and CAPITAL (the reserved UNKNOWN is no level).
  levelDimension: 'type',
  tree: {
    // C-VAR-19, R-VAR-08: PN Level > Budget Type > Expense Category > activity.
    levels: ['line', 'type', 'category', 'item'],
    // C-VAR-16, R-VAR-07: a line needs a known budget type (the totals keep every entry).
    gateDimension: 'type',
    // C-VAR-18, R-VAR-04: the reserved ADJUSTMENT category makes one line per budget type, last.
    adjustment: { dimension: 'category', role: 'reserved', by: 'type' },
    // R-VAR-10: MANAGED, CAPITAL, UNKNOWN in the order of their list; the categories by their text.
    listOrder: ['type'],
  },
  // R-VAR-40, R-VAR-41: 30 000.00 or 10 %, changed in the settings.
  alerts: { amountSetting: 'Tracker_VarianceAlertAmount', percentSetting: 'Tracker_VarianceAlertPercent', amount: 3000000, percent: 10 },
  // R-VAR-43: the version is shared with the Budget.
  filters: { projectSetting: 'Tracker_BudgetProject', versionSetting: 'Tracker_BudgetBaselineVersion', totalSetting: 'Tracker_VarianceProjectTotal', statusMonthSetting: 'Tracker_VarianceStatusMonth' },
  // Dom_VarianceCost.MAX_NAMED_ORDERS, Dom_Forecast.NO_RATE_SHOWN, the note of a cell.
  caps: { excludedOrders: 10, noRate: 15, eventNote: 2000 },
  charts: ['sCurve', 'bars'],
  chartDimension: 'category',
  // F-VAR-16, C-VAR-57, C-VAR-58: Compare Versions belongs to the budget versions; the report only offers it.
  links: ['budget.versions.compare'],
  // F-VAR-15: Back to Budget, when the reader did not come from another view.
  backView: 'budget',
};

export const varianceViews: ViewDef[] = [
  { id: 'budgetVariance', label: 'Budget Variance', kind: 'report', scope: 'project', order: 52 },
];

/** The wording of the Tracker (Dom_Variance.ReportRows and InfoLine, Dom_VarianceCost, Dom_EarnedValue.FillRows, Dom_VarianceAlert, Var_Menu, Var_Filters). */
export const varianceLabels: Record<string, string> = {
  'variance.title': 'Budget Variance',
  'variance.gesture.filters': 'Variance Filters',
  'variance.section.lines': 'Budget Variance',
  'variance.section.monthly': 'Monthly variance - Forecast (MML) vs Actual',
  'variance.col.lines.eac': 'Estimate at Completion (EAC)', 'variance.col.lines.vac': 'Variance at Completion (VAC)', 'variance.col.lines.etc': 'Estimate to Complete (ETC)',
  'variance.col.earned.pv': 'Planned Value (PV)', 'variance.col.earned.ev': 'Earned Value (EV)',
  'variance.col.monthly.forecast': 'Forecast (MML)',
  'variance.row.line': 'P/N {name}',
  'variance.row.own': 'Not broken down to activity', 'variance.row.totalsLine': 'Unknown PN Level',
  'variance.row.adjustment': 'ADJUSTMENT / {name}', 'variance.row.adjustments': 'ADJUSTMENT',
  'variance.row.outside': 'Outside its PN Levels',
  'variance.order.unnamed': '(no PO number)',
  'variance.status.notOnLine': 'NOT ON A PO LINE',
  'variance.note.eac': 'EAC = forecast of the activities (every month, not dated, adjustments) + actuals of cancelled activities ({amount}).',
  'variance.note.status.chosen': 'Status month: {month} (chosen in Variance Filters...). PV: baseline x the share of its planned window elapsed.',
  'variance.note.completed': 'Completed: 100% (from its Completed On); cancelled: 0%. EV = baseline of each activity x its progress.',
  'variance.note.plannedWindow': 'Planned window: today\'s window moved by the months its baseline moved (Manual: the baseline months). On time: SV 0, SPI 1.',
  'variance.note.unknown': 'No forecast date (out of PV, EV, AC counted): {count} activities, baseline {baseline}, actuals {actuals}.',
  'variance.note.unlinked': 'Baseline tied to no activity (adjustments, amounts above an activity) is earned as planned: {amount}.',
  'variance.legend.off': 'monthly alerts: off (Settings...)',
  // "Oct 2026": the months of the Tracker whatever the language of the interface, as the Budget names them (budget.monthNames).
  'variance.monthNames': 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec',
  'variance.info.noRate': 'NOT COUNTED (no rate): {names}{others}. Set the rates in Setup > Settings > Currencies...',
  'variance.comment.notMonth': 'Select a month of the Monthly variance (below the report), then Comment Variance...',
  'variance.toolbar.filters': 'Variance Filters...', 'variance.toolbar.events': 'Project Events...', 'variance.toolbar.comment': 'Comment Variance...',
  'variance.filters.title': 'Variance Filters', 'variance.filters.version': 'Baseline Version', 'variance.filters.total': 'Show the project total',
  // Var_Filters: the caption of the field says how the month is typed.
  'variance.filters.statusMonth': 'Status Month (yyyy-mm; empty = the last full month)',
  'variance.filters.versionHelp': 'The baseline version is the one of the Budget sheet: changed here, it changes there too.',
  'variance.filters.statusMonthHelp': 'The status month is the Variance\'s own (earned value); the Budget does not use it.',
  'variance.menu.openOrder': 'Edit Purchase Order...', 'variance.menu.openProject': 'Edit Project...', 'variance.menu.comment': 'Comment Variance...',
  'variance.menu.filters': 'Variance Filters...', 'variance.menu.events': 'Project Events...',
  'variance.menu.orderGone': 'This purchase order no longer exists: refresh the variance.',
  'variance.events.title': 'Project Events',
  'refusal.VAR_VERSION': 'Baseline Version: leave it empty for the active version, or type a version number from 1 to 9999.',
  'refusal.VAR_STATUS_MONTH': 'Status Month: type a month as yyyy-mm (2026-11), or leave it empty for the last full month.',
};
