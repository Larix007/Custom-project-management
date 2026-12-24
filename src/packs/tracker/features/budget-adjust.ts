// The adjustments of the Tracker (Dom_BudgetAdjust, Dom_GroupAdjust,
// Bmx_Adjust, Bmx_GroupAdjust): the options of the generic engine and the
// exact wording of the original, as labels over the texts of the engine
// (`adjust.<code>`). Nothing here is code.
import type { AdjustmentOptions } from '../../../domain/budget/options';

// C-BUD-39, C-BUD-40: the scopes of ADJUSTMENT_SCOPE, the reserved keys of the journal, 4 named in a notice (C-BUD-33).
export const adjustmentsFeature: AdjustmentOptions = {
  sourceRole: 'adjustment',
  type: 'type',
  unknownRole: 'reserved',
  category: 'category',
  adjustmentRole: 'reserved',
  scopes: { all: 'ALL', group: 'GROUP', total: 'TOTAL' },
  fields: { updatedBy: 'updatedBy', updatedOn: 'updatedOn' },
  journalKeys: { group: '#ADJUSTMENT', total: '#TOTAL-ADJUSTMENT' },
  offTargetShown: 4,
};

export const adjustLabels: Record<string, string> = {
  // Dom_BudgetAdjust, Bmx_Adjust: the FORECAST total (R-BUD-47..52).
  'adjust.ADJ_MONTHLY_ONLY': 'Type the total of one month: this column adds up several months (a year, Before, After or Not dated).\n\nShow the month (Detailed Months, From / To) to type its total.',
  'adjust.ADJ_CLOSED': 'The FORECAST total takes a month typed in the FORECAST, FORECAST + ACTUAL or ALL view, in the currency of the project, on a tracker open for writing.',
  'adjust.ADJ_ONE_AT_A_TIME': 'type one total of the FORECAST at a time (each one asks for its reason).',
  // Bmx_Edit.ADJUSTMENT_LINE_MESSAGE (R-BUD-52).
  'adjust.ADJ_LINE_TYPED': 'Type the total in the TOTAL row, or double-click to edit the adjustment. The TOTAL row shows when Show the project total is ticked in Budget Filters...',
  'adjust.ADJ_NOTICE_HINT': 'Type a month of the FORECAST total to set it: an ADJUSTMENT line holds the difference; a yellow month is off the total typed.',
  'adjust.ADJ_NEEDS_TYPE': 'An adjustment needs a Budget Type: MANAGED or CAPITAL.',
  'adjust.ADJ_SCOPE_INVALID': 'The total of an adjustment is that of ALL, MANAGED or CAPITAL.',
  'adjust.ADJ_GONE': 'This adjustment no longer exists. The Budget is redrawn.',
  'adjust.ADJ_CAPTION_ALL': 'the total of both budget types',
  'adjust.ADJ_STATE_OFF': 'Now {caption} is {total}, not the {target} typed: the activities changed since. Save to bring it back to the target.',
  'adjust.ADJ_T1_TITLE': 'Forecast Total - {month}',
  'adjust.ADJ_T1_TYPE_FIELD': 'Budget Type of the adjustment',
  'adjust.ADJ_NOTHING_TO_REMOVE': '{month} has no adjustment to remove: its total is the one computed from the activities.',
  'adjust.ADJ_NOTHING_UNDER_ALL': '{month} has no adjustment typed into {caption}: nothing was removed.\n\nAn adjustment typed under MANAGED or CAPITAL is removed under that Budget Type.',
  'adjust.ADJ_EDIT_REMOVE_Q': 'Remove the adjustment of {record}?\n\nThe total of {month} comes back to the one computed from the activities.',
  'adjust.ADJ_NO_ADJUSTMENT': '{month} has no adjustment of {type}.\n\nType the month in the FORECAST total to make one{hint}.',
  'adjust.ADJ_TOTAL_HINT': ' (tick Show the project total in Budget Filters... to show it)',
  // Dom_GroupAdjust, Bmx_GroupAdjust: a subtotal, a total of the project (R-BUD-53..62).
  'adjust.GRP_SUBTOTAL': 'This row adds up the rows below it.\n\nTo adjust it, type its new total in the cell of the month: an Adjustment line under it records the difference, with a reason. To change an amount of an activity, open its own row.',
  'adjust.GRP_UNKNOWN_TYPE': 'The cell does not tell MANAGED from CAPITAL: the difference is recorded as UNKNOWN (nothing is deduced).',
  'adjust.GRP_KEPT_TYPE': '{type} is the Budget Type of the adjustment already in this cell: it keeps it (nothing is deduced).',
  'adjust.GRP_SEVERAL_TYPES': 'This PN Level already holds adjustments of several Budget Types in {month} ({types}): the cell does not tell which one to change.\n\nShow one Budget Type alone in Budget Filters..., or type into the row of that Budget Type.',
  'adjust.GRP_TOTAL_HIDDEN': 'A FORECAST total by Budget Type is the FORECAST total of that Budget Type: it takes a total typed only while Show the project total is ticked in Budget Filters....',
  'adjust.GRP_UNKNOWN_LINE': 'This total adds up every PN Level: the difference is recorded under Unknown PN Level (nothing is deduced).',
  'adjust.GRP_TOTAL_GROUP': 'This group holds the adjustments typed into a total of the project (the ACTUAL total, or a total by Budget Type and Expense Category): they belong to no PN Level.\n\nType the new total of the month in that total: its adjustment takes the difference.',
  'adjust.GRP_GROUPED_REFUSED': 'This total takes no total typed: it adds up amounts without an Expense Category, or adjustments.\n\nType the total of its Budget Type, or of a category.',
  'adjust.GRP_NO_TYPE': 'This PN Level holds no amount of this entry type yet: show one Budget Type alone in Budget Filters..., then type the total again (it is adjusted in that Budget Type).',
  'adjust.GRP_STALE': 'The subtotal shown is not the one the data gives (the Budget was out of date, or a line of it is not counted here): nothing was written.\n\nThe Budget is redrawn: type the total again.',
  'adjust.GRP_NO_RATE': 'An activity of this project has no exchange rate to its currency: the forecast shown leaves it out, so no total of the FORECAST can be adjusted.\n\nAdd the rate (Setup > Currencies), then type the total again.',
  'adjust.GRP_LOCKED': 'A subtotal is adjusted in the ACTUAL or the FORECAST, on a tracker open for writing, in the currency of the project, without a filter by activity.',
  'adjust.GRP_NO_JOURNAL': 'This tracker has no journal of corrections yet (tb_actual_corrections): a closed month cannot be adjusted. Close the tracker and open it again with this add-in to update it.',
  'adjust.GRP_NOT_ADJUSTABLE': 'A subtotal is adjusted in the ACTUAL or the FORECAST.',
  'adjust.GRP_NEEDS_TYPE': 'An adjustment needs a Budget Type: MANAGED, CAPITAL or UNKNOWN.',
  'adjust.GRP_BAD_CATEGORY': "The category '{category}' is not an Expense Category.",
  'adjust.GRP_LINE_MISSING': "The PN Level '{line}' does not exist in project {project}.",
  'adjust.GRP_FACTS_HOW_TOTAL': 'To change it, type the new total of the month in the total it was typed into (TOTAL ACTUAL, or a total by Budget Type and Expense Category); a blank, or the total without it, removes it.',
};
