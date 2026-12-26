// The budget of the Tracker (Dom_BudgetTree, Dom_Forecast, Dom_BudgetPeriod,
// Dom_Currency): the ledger tb_budget_entries and its four levels, the three
// entry types, the calendar of the actuals, the forecast computed from the
// activities, the currencies and the purchase orders. Options of the generic
// budget engine: nothing here is code.
import type { BudgetOptions } from '../../../domain/budget/options';
import { adjustmentsFeature } from './budget-adjust';

export const budgetFeature: BudgetOptions = {
  ledger: {
    entity: 'budgetEntry',
    fields: {
      project: 'project', scenario: 'entryType', month: 'periodMonth', amount: 'amount', version: 'baselineVersion',
      order: 'poNumber', sourceReference: 'sourceReference', comments: 'comments', source: 'sourceType', target: 'targetAmount',
    },
    // R-BUD-07: Budget Type > Expense Category > PN Level > activity.
    dimensions: [
      { key: 'type', field: 'budgetType', kind: 'value', list: 'BUDGET_TYPE', label: 'Budget Type' },
      { key: 'category', field: 'expenseCategory', kind: 'value', list: 'EXPENSE_CATEGORY', label: 'Expense Category' },
      { key: 'line', field: 'transition', kind: 'line', label: 'PN Level' },
      { key: 'item', field: 'activity', kind: 'item', label: 'Activity' },
    ],
    sourceList: 'SOURCE_TYPE',
    sourceRoles: { entered: 'entered', derived: 'derived' },
  },
  // R-BUD-01: FORECAST is computed, ACTUAL typed a month at a time, BASELINE a snapshot.
  scenarios: { list: 'ENTRY_TYPE', roles: { computed: 'forecast', actual: 'actual', snapshot: 'baseline' } },
  // R-BUD-21, R-BUD-24: two months open at most, the closing offered from the 20th.
  periods: { closedThroughSetting: 'Tracker_ActualsClosedThrough', openMonthsMax: 2, offerFromDay: 20 },
  corrections: {
    entity: 'actualCorrection',
    fields: {
      project: 'project', scenario: 'entryType', month: 'periodMonth', oldAmount: 'oldAmount', newAmount: 'newAmount', reason: 'reason',
      by: 'correctedBy', on: 'correctedOn', gesture: 'gestureId',
      dimensions: { type: 'budgetType', category: 'expenseCategory', item: 'activityKey', line: 'transitionKey' },
    },
  },
  forecast: {
    fields: {
      cost: 'forecastedTotalCost', estimate: 'estimatedCost', mode: 'spreadMode', currency: 'currency',
      dimensions: { type: 'budgetType', category: 'expenseCategory' },
    },
    modeList: 'SPREAD_MODE',
    modeRoles: { start: 'start', end: 'end', even: 'even', manual: 'manual' },
    // Dom_Spread.FIRST_MONTH_COUNTS_REMAINING_DAYS.
    countsRemainingDays: true,
    // R-SCH-87 (Sch_Activities.AddRowWith, V-234): "t.SetValue r, COST_COLUMN, 0" - a new activity costs 0 until an estimate, a form or the batch says more.
    costStartsAtZero: true,
    spread: { entity: 'activitySpread', fields: { item: 'activity', project: 'project', month: 'periodMonth', amount: 'amount', percent: 'percent' } },
    // R-BUD-04: "Raw Material Allocation" suggests RAW_MATERIALS.
    suggestFromTypeName: 'category',
    // R-SCH-57, R-SCH-58 (Dom_LevelPast.PAST_HEAD): the head of the notes of an item cut at the current month by a change of level.
    levelPast: { noteHead: 'Change of level (V-299)', completed: 'Completed', cancelled: 'Cancelled' },
    // F-SCH-15, R-SCH-99 (Sch_ActivityBudget): what the Budget section of the activity form shows in place of an amount.
    summary: { none: '--', negative: 'negative, counted 0', noRate: 'no rate ({codes})' },
  },
  currencies: {
    entity: 'currency',
    fields: { rate: 'rate', updatedOn: 'updatedOn' },
    defaultSetting: 'Tracker_DefaultCurrency',
    displaySetting: 'Tracker_BudgetCurrency',
    // Dom_Currency.DELIVERED_DEFAULT: the currency an empty value reads as; it is never deleted.
    protectedCodes: ['USD'],
    // R-VAR-60 (Dom_Currency.DeliveredCodes): what the forms offer while the table holds no currency.
    deliveredCodes: ['USD', 'CAD'],
    projectField: 'budgetCurrency',
    usedBy: [
      { entity: 'project', field: 'budgetCurrency', label: 'project(s)' },
      { entity: 'activity', field: 'currency', label: 'activity(ies)' },
      { entity: 'purchaseOrder', field: 'currency', label: 'purchase order(s)' },
      { entity: 'sourcing', field: 'currency', label: 'sourcing line(s)' },
      { entity: 'quote', field: 'currency', label: 'quote(s)' },
    ],
  },
  orders: {
    entity: 'purchaseOrder',
    fields: { number: 'number', project: 'project', supplier: 'supplier', amount: 'amount', currency: 'currency', status: 'status' },
    statusList: 'PO_STATUS',
    closedRole: 'closed',
    lines: { entity: 'poLine', fields: { order: 'purchaseOrder', line: 'transition', amount: 'amount' } },
  },
  // Dom_BudgetRows: PN Level > Budget Type > Expense Category > Activity; 53 columns of amounts at most (R-BUD-64).
  tree: { levels: ['line', 'type', 'category', 'item'], maxColumns: 53, detailedMonths: 12, listOrder: ['type'], lastRole: 'reserved' },  // R-BUD-47, R-BUD-53: the totals typed (Dom_BudgetAdjust, Dom_GroupAdjust).
  adjustments: adjustmentsFeature,
};

const ONE_MONTH_HINT = 'An ACTUAL amount is entered one month at a time: type it in the cell of its month on the Budget sheet '
  + '(double-click that cell to add a PO Number, a Source Reference or Comments).';
const SPLIT_TAIL = ' holds several ACTUAL entries: an amount typed, pasted or deleted here would change only one of them. '
  + 'Double-click the cell and choose the entry to change in the entry form, or use Add Entry to add another one.';
const SETTINGS_PATH = 'Setup > Settings > Currencies...';

/** The exact words of the Tracker (Dom_BudgetTree, Dom_BudgetActual, Dom_BudgetPeriod, Dom_BudgetCell, Dom_Currency). */
export const budgetLabels: Record<string, string> = {
  // Sch_ActivityBudget (SPREAD_OFF_TIP, the tip of the months box): the words of the activity form.
  'budget.item.monthsTip': 'What the budget puts on months for this activity, as saved: {value}',
  'budget.item.spreadOff': 'Choose Spread = Manual to spread the Forecasted Cost month by month.',
  'refusal.BUD_SCENARIO_INVALID': "Invalid Entry Type value: '{value}'.",
  'refusal.BUD_SCOPE_BOTH': 'A budget entry carries an activity OR a PN Level, not both: the activity already carries its part.',
  'refusal.BUD_DIM_NEEDS.line': 'A PN Level entry needs an expense category: it is the amount of a category of its PN Level.',
  'refusal.BUD_DIM_NEEDS.item': 'Expense Category is required when an activity is selected.',
  'refusal.BUD_MONTH_REQUIRED': 'Period Month is required for all budget entries.',
  'refusal.BUD_ITEM_MISSING': 'The budget activity does not exist: {id}.',
  'refusal.BUD_ITEM_OTHER_PROJECT': 'The activity {id} belongs to project {owner}, not to {project}.',
  'refusal.BUD_LINE_MISSING': "The PN Level '{id}' does not exist in project {project}.",
  'refusal.BUD_OVERLAP_TOP': 'A budget-type level amount cannot coexist with category or activity amounts for the same entry type, budget type, and period.',
  'refusal.BUD_OVERLAP.category_item': "Category-level and activity-level amounts cannot coexist for category '{value}' within the same entry type, budget type, and period.",
  'refusal.BUD_OVERLAP.category_line': "PN Level and category-level amounts cannot coexist for category '{value}' within the same entry type, budget type, and period.",
  'refusal.BUD_OVERLAP.line_item': "PN Level and activity-level amounts cannot coexist for category '{value}' within the same entry type, budget type, and period.",
  'refusal.BUD_HIDDEN_NOTE': 'The amount in the way belongs to a deleted activity or PN Level: it is hidden, not erased. Restore it (Setup > Restore Deleted...) to see it.',
  'refusal.BUD_COMPUTED': 'Forecast amounts come from the activities: open the activity to change one.',
  'refusal.BUD_SNAPSHOT_LOCKED': 'The baseline is typed in the cells of the Budget, on the BASELINE rows of the open revision: '
    + 'Baseline > Start Revision opens one (blank or a copy of the forecast). An approved version is read-only.',
  'refusal.BUD_ONE_MONTH_COLUMN': `This column adds up several months.\n\n${ONE_MONTH_HINT}\n\nShow the month (Detailed Months, From / To in Budget Filters...) to type it.`,
  'refusal.BUD_ONE_MONTH_PASTE': 'Nothing was written: this paste would change ACTUAL amounts in several months. '
    + `A paste (or a clearing) may change one month, on one line or several.\n\n${ONE_MONTH_HINT}`,
  'refusal.BUD_ONE_MONTH_YEARLY': `A yearly allocation writes twelve months.\n\n${ONE_MONTH_HINT}\n\nChoose a month in Period Month.`,
  'refusal.BUD_ONE_MONTH_SPREAD': `A spread writes several months.\n\n${ONE_MONTH_HINT}\n\nChoose Manual (no spread) in Spread Mode.`,
  'refusal.BUD_KEEPS_MONTH': 'An ACTUAL entry keeps its month: the form changes its amount, PO Number, Source Reference or Comments, not its month.'
    + `\n\n${ONE_MONTH_HINT}\n\nTo move the amount, delete this entry and type the amount in the cell of the other month.`,
  'refusal.BUD_FUTURE_MONTH': '{month} has not started: an ACTUAL amount is entered in the current month ({current}) or in a month before it, '
    + 'never in a month to come.\n\nAn amount a month to come already holds can still be deleted.',
  'refusal.BUD_CLOSED_KEEPS_LINE': 'In a closed month, an ACTUAL entry keeps its line. To move the amount, delete this entry, '
    + 'then add it on the other line (each change asks for a reason).',
  'refusal.BUD_SPLIT_CELL': `{cell}${SPLIT_TAIL}`,
  'refusal.BUD_NO_JOURNAL': 'This tracker has no journal of corrections yet (tb_actual_corrections): a closed month cannot be corrected.',
  'refusal.BUD_NOTHING_TO_REOPEN': 'Nothing to reopen: two months at most are open, the current month and the one before ({previous} and {current}), and {month} stays closed.',
  'refusal.BUD_NOT_ENTRY_LINE': 'This row is a label or a consolidation. Select an ACTUAL row to delete.',
  'refusal.BUD_COST_NEGATIVE': 'Forecasted Cost cannot be negative.',
  'refusal.BUD_CUR_MISSING_RATE.one': `{codes} has no rate towards the default currency: nothing can be converted. Set its rate in ${SETTINGS_PATH} first.`,
  'refusal.BUD_CUR_MISSING_RATE.many': `{codes} have no rate towards the default currency: nothing can be converted. Set their rates in ${SETTINGS_PATH} first.`,
  'refusal.BUD_CUR_DEFAULT_NO_RATE': '{code} has no rate: give it one first (Edit...), so that the other rates can be recomputed against it.',
  'refusal.BUD_CUR_IS_DEFAULT': '{code} is the default currency.',
  // C-DAT-settings (settings.yaml Tracker_DefaultCurrency, Set_Currencies.MakeDefault): the default currency changes by Set as Default only.
  'refusal.BUD_CUR_DEFAULT_UNKNOWN': "'{code}' is not in the currencies: the default currency is chosen in Setup > Currencies... (Set as Default).",
  'refusal.BUD_CUR_DEFAULT_BY_COMMAND': 'The default currency is changed by Setup > Currencies... > Set as Default only: {code} needs a rate there, and every other rate is recomputed against it. Nothing was changed.',
  'refusal.BUD_CUR_PROTECTED': '{code} is the currency a blank value reads as.',
  'refusal.BUD_CUR_IN_USE': '{code} is used by {places}.',
  'refusal.BUD_CUR_NOT_DELETED': 'Nothing was deleted: a currency in use, or the default one, cannot be deleted.\n\n{problems}',
  'refusal.BUD_CUR_RATE_OF_DEFAULT': '{code} is the default currency: its rate is always 1. To change it, make another currency the default (Set as Default).',
  // R-BUD-88 (Bud_Orders.DeleteSelected): one question for the whole selection, saying what the budget entries keep.
  'records.deleteOne.purchaseOrder': 'Delete the {count} selected purchase order(s)?',
  'records.deleteMany.purchaseOrder': 'Delete the {count} selected purchase order(s)?',
  'records.deleteForGood.purchaseOrder': 'Budget entries keep the order numbers they cite. To keep a trace instead, set the order to CANCELLED: it leaves the committed amount.',
  'refusal.BUD_CUR_LOCKED.one': 'Validation failed: the budget currency of project {project} cannot change from {old} to {next}: the project already has {count} budget entry in {old}, and the tracker converts nothing.',
  'refusal.BUD_CUR_LOCKED.many': 'Validation failed: the budget currency of project {project} cannot change from {old} to {next}: the project already has {count} budget entries in {old}, and the tracker converts nothing.',
  'budget.currency.default.question': 'Make {code} the default currency?\n\nEvery rate is recomputed against {code} (1 {code} = 1); a currency without a rate stays without. The amounts keep their own currency: nothing typed changes.',
  'budget.currency.default.done': '{code} is now the default currency; the rates were recomputed against it.',
  'budget.currency.default.already': '{code} is already the default currency.',
  'budget.currency.context': 'Default currency: {code}. Rate: how many {code} for 1 unit of the currency; without a rate, nothing converts.',
  'budget.currency.rate.saved': 'Rate saved: 1 {code} = {rate} {default}.',
  'budget.currency.rate.none': '{code} has no rate any more.',
  'budget.currency.added': '{code} added to the currencies.',
  'budget.currency.deleted': '{names} deleted from the currencies.',
  'budget.currency.delete.question': 'Delete {names} from the currencies?',
  'budget.currency.readOnly': 'The Budget shows the amounts converted from {from} to {to}: it is read-only. Choose {from} as the Currency in Budget Filters... to enter amounts.',
  // R-BUD-86 (Bud_Orders.CheckOrder): a line names a PN Level of the project of its order.
  'refusal.BUD_PO_LINE_OTHER_PROJECT': "The part '{label}' has no PN Level in project {project}: a purchase order only covers PN Levels of its own project.",
  'refusal.BUD_PO_LINE_REQUIRED': 'Choose the PN Level the line covers.',
  'refusal.BUD_PO_LINE_NEGATIVE': 'The amount of a purchase order line cannot be negative (part {label}).',
  'refusal.BUD_PO_LINE_TWICE': 'The PN Level of part {label} is already in this purchase order: edit its line instead.',
  'refusal.BUD_FC_ROLLUP': 'This row adds up the forecast of the rows below it: the forecast of an activity is typed on its own line, one month at a time, or changed in its form.',
  'refusal.BUD_FC_SHARED': 'This line adds up {count} activities of the same type on the same PN Level: the forecast of each one is changed in its own form.',
  'refusal.BUD_FC_GONE': 'No activity of this line can be opened from the Budget (no Activity ID): open it from the Schedule.',
  'refusal.BUD_FC_AUTOMATIC': 'This activity spreads its cost automatically ({mode}): its months follow its dates and its Forecasted Cost, they are not typed.\n\nTo type its months, choose Manual in its Spread Mode.',
  'refusal.BUD_FC_PERCENT': 'This activity spreads its cost in percentages of its Forecasted Cost: the Budget takes amounts only.\n\nChange its months in Spread... of the activity.',
  'refusal.BUD_FC_NEGATIVE': 'A month of the manual spread of this activity holds a negative amount (typed in the data sheet): the Budget counts it 0.\n\nCorrect its months in Spread... of the activity.',
  'refusal.BUD_FC_CURRENCY': 'This activity is in {item} and the Budget shows its forecast converted to {project}: its months are typed in {item}, in Spread... of the activity.',
  'refusal.BUD_FC_NOT_DATED': 'Not dated is what the months of the manual spread leave of the Forecasted Cost: it follows the months, it is not typed.',
  'refusal.BUD_FC_COLUMN': 'This column adds up several months: the forecast of an activity is typed one month at a time.\n\nShow the month (Detailed Months, From / To in Budget Filters...) to type it.',
  'refusal.BUD_COST_BELOW_MONTHS.amount': 'The Forecasted Cost, {amount}, is below the months of the manual spread, {total}.\n\nChange the months in Spread..., or the Forecasted Cost.',
  'refusal.BUD_COST_BELOW_MONTHS.percent': 'The Forecasted Cost, {amount}, is below the months of the manual spread, {total}.\n\nChange the months in Spread... (percentages: 100 % at most).',
  'budget.forecast.offerItem': 'Open the activity to change its forecast?',
  'budget.forecast.offerList': 'Open the list of the activities of this cell?',
  'budget.tree.total': 'TOTAL PROJECT',
  'budget.tree.totalOf': 'TOTAL {scenario}',
  'budget.tree.none.line': 'Project level',
  'budget.tree.unknown.line': 'Unknown PN Level',
  // Dom_BudgetRows: last, beside the PN Levels, one ADJUSTMENT line per budget type (RowPath "ADJUSTMENT / MANAGED").
  'budget.tree.adjustments': 'ADJUSTMENT',
  'budget.tree.line': 'P/N {label}',
  'budget.tree.notBrokenDown.type': 'Not broken down to budget type',
  'budget.tree.notBrokenDown.category': 'Not broken down to category',
  'budget.tree.notBrokenDown.item': 'Not broken down to activity',
  'budget.tree.tooManyColumns': 'The period produces {count} columns; the sheet layout supports at most {max}. Narrow the From/To months or lower Detailed Months{hint}.',
  'budget.tree.tooManyColumns.hint': ', or set Past Months to By Year',
  'budget.column.outside': 'This column adds up the amounts outside the months shown.\n\nWiden From / To to change them month by month.',
  'budget.close.question': 'Close {month} for the actuals?\n\nIts ACTUAL amounts will then need a reason to change (cells, paste, entry form, Delete Line): '
    + 'the old and the new amount, the reason, who and when are kept in the journal of corrections. Budget > Entries > Reopen Month... reopens it.',
  'budget.reopen.question': 'Reopen {month} for the actuals?\n\nIts ACTUAL amounts can be typed, changed and deleted again without a reason until it is closed again (Close Month...).',
  'budget.close.log': 'Actuals closed through {month} by {author} ({how}).',
  'budget.reopen.log': '{month} reopened for the actuals by {author} (Reopen Month): actuals closed through {previous}.',
  'budget.offer.question': 'Close {month}? Its actuals will then need a reason to change.',
  // Dom_ManualSpread.MonthLabel: "Oct 2026", the months of the Tracker whatever the language of the interface.
  'budget.monthNames': 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec',
  'budget.closedThrough': 'Actuals closed through: {month}',
  'budget.held.title': 'This Month Already Holds an Entry',
  'budget.held.one': '{month} already holds an ACTUAL entry on this line: {entry}.\n\nYes: add another entry of {new}; both are kept.\n'
    + 'No: replace the existing entry with this one; the amount, PO Number, Source Reference and Comments of the existing entry are lost.\n'
    + 'Cancel: write nothing and go back to the form.',
  // Dom_BudgetCell.HeldQuestion words its answers Yes, No and Cancel: the buttons say the same.
  'budget.held.add': 'Yes',
  'budget.held.replace': 'No',
  'budget.held.many': '{month} already holds {count} ACTUAL entries on this line, {total} in total.\n\nOK: add another entry of {new}; the others are kept.\n'
    + 'Cancel: write nothing and go back to the form.\n\nTo change one of them, cancel, close the form, then double-click the cell and choose it.',
  'budget.held.movingOne': '{month} already holds an ACTUAL entry on that line: {entry}.\n\nOK: move this entry there, {new}; what the cell holds is kept beside it.\n'
    + 'Cancel: write nothing and go back to the form.',
  'budget.held.movingMany': '{month} already holds {count} ACTUAL entries on that line, {total} in total.\n\nOK: move this entry there, {new}; what the cell holds is kept beside it.\n'
    + 'Cancel: write nothing and go back to the form.',
  'budget.choice.title': 'Entries of this Cell',
  'budget.choice.caption': 'Entry to open',
  'budget.choice.note': '{month} holds {count} ACTUAL entries on this line, {total} in total.',
  // R-SCH-62 (Dom_LevelPast.DeleteWarning).
  'budget.delete.cancel.one': 'To keep it, cancel the activity instead (Status = Cancelled):',
  'budget.delete.cancel.many': 'To keep it, cancel them instead (Status = Cancelled):',
  'budget.delete.convert': 'To keep it, choose Convert: the past stays on the old activities.',
  'budget.order.word': 'PO Number',
  // R-BUD-91 (Bud_EntryForm), R-BUD-88 (Bud_Orders.ReportBudgetImpact).
  'budget.order.otherCurrency': 'The entry was saved in {project}, the currency of project {name}, but purchase order {number} is in {order}: nothing is converted.\n\nCheck that the amount was typed in {project}; the Budget Variance shows this order as OTHER CURRENCY, outside the totals.',
  'budget.order.impact.title': 'Purchase Order',
  'budget.order.impact.current': '{count} budget entry(ies) of project {project} cite this number, for {amount}.',
  'budget.order.none': 'no PO Number',
  'budget.leave.title': 'Entry Leaves Its Activity',
  'budget.leave.question': 'This entry is on the {scope} "{label}".\n\nSaving takes it off this {scope}: the entry will move to {level}.\n\nMove the entry?',
  'budget.leave.level.category': 'the category level ({value})',
  'budget.leave.level.type': 'the budget type level ({value})',
  'budget.correction.title': 'Correct a Closed Month',
  'budget.correction.reason': 'Reason for the correction',
  // C-BUD-58 (Bud_Corrections.AskReason, ShowList): the button of the reason, the note and the caption of the list of a cell.
  'budget.correction.save': 'Save Correction',
  'budget.corrections.cellNote': 'The corrections of this line and this month, the most recent first.',
  'budget.corrections.list': 'Corrections (read only)',
  'budget.correction.prompt.one': '{months} is closed for the actuals{closed}. 1 ACTUAL amount changes: {old} -> {new}.\n'
    + 'The reason is kept with the old and the new amount, your name and the date, in the journal of corrections.',
  'budget.correction.prompt.many': '{months} is closed for the actuals{closed}. {count} ACTUAL amounts change.\n'
    + 'The reason is kept with the old and the new amount, your name and the date, in the journal of corrections.',
  'budget.corrections.cell': 'Corrections of this Month',
  'budget.corrections.project': 'Corrections of the Actuals',
  'budget.corrections.none': 'No correction was recorded for this line and month.',
  'budget.corrections.noneProject': 'No correction of a closed month was recorded for this project.',
  'budget.corrections.heading': 'Project {project}: {count} correction(s) of a closed month, every line (deleted ones too), the most recent first.',
  'budget.noRate.notice': 'NOT COUNTED (no rate): {names}{others}. Set the rates in Setup > Settings > Currencies...',
  'budget.noRate.line': 'P/N {line} - {type} ({codes})',
  'budget.noRate.item': '{type} ({codes})',
  // Bud_Entries.QUESTION_TITLE, Dom_BudgetTree.UnderPoQuestion (R-BUD-90): {line} is the part number of the PN Level.
  'budget.order.under.title': 'Budget Under Purchase Order',
  'budget.order.under': '{count} open purchase order(s) cover the PN Level of P/N {line}, for {amounts}.\n\nChanging its budget may require action on the purchasing side.\n\nContinue?',
  // C-BUD-58 (Bud_Orders.CheckOrders): the window of Check Orders, word for word.
  'budget.order.check.title': 'Check Purchase Orders',
  'budget.order.check.ok': 'Every purchase order matches its lines.',
  'budget.order.check.fix': 'Set the amount of {count} order(s) to the sum of their lines?',
  'budget.order.check.fixed': '{count} order(s) corrected.',
  'budget.order.gap': 'Purchase order {number}: its amount ({amount}) differs from the sum of its {lines} line(s) ({total}).',
};
