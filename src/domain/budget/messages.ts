// The refusals and questions of the budget rules: a code, parameters, and a
// default English wording. The interface says them in its language
// (`refusal.<code>` in the texts of the feature); a pack words them its own
// way with a label of the same key (the Tracker keeps its exact messages).
import type { Refusal } from '../model/records';
import { fillTemplate } from '../util/text';

export const BUDGET_MESSAGES = {
  // The validity of an entry (R-BUD-06) and its place in the ledger (R-BUD-11).
  BUD_SCENARIO_INVALID: "Invalid {label} value: '{value}'.",
  BUD_DIM_REQUIRED: '{label} is required.',
  BUD_DIM_INVALID: "Invalid {label} value: '{value}'.",
  BUD_SCOPE_BOTH: 'A budget entry carries {item} OR {line}, not both.',
  BUD_DIM_NEEDS: '{label} is required when {lower} is selected.',
  BUD_MONTH_REQUIRED: 'The month is required for all budget entries.',
  BUD_PROJECT_MISSING: "The project '{project}' does not exist.",
  BUD_ITEM_MISSING: 'The {item} does not exist: {id}.',
  BUD_ITEM_OTHER_PROJECT: 'The {item} {id} belongs to project {owner}, not to {project}.',
  BUD_LINE_MISSING: "The {line} '{id}' does not exist in project {project}.",
  BUD_ENTRY_GONE: 'This budget entry no longer exists.',
  BUD_AMOUNT_NOT_NUMERIC: 'Budget amounts must be numeric.',
  // One level per scenario, top value and month (R-BUD-07).
  BUD_OVERLAP_TOP: 'A {top}-level amount cannot coexist with finer amounts for the same scenario, {top} and month.',
  BUD_OVERLAP: "{upper}-level and {lower}-level amounts cannot coexist for {shared} '{value}' within the same scenario, {top} and month.",
  BUD_HIDDEN_NOTE: 'The amount in the way belongs to a deleted record: it is hidden, not erased. Restore it to see it.',
  // Scenarios that are not typed (R-BUD-08).
  BUD_COMPUTED: '{scenario} amounts are computed from the work items: open the item to change one.',
  BUD_SNAPSHOT_LOCKED: '{scenario} amounts are typed on the open revision only; an approved version is read-only.',
  // One month at a time (R-BUD-19) and the calendar of periods (R-BUD-21..25).
  BUD_ONE_MONTH_COLUMN: 'This column adds up several months: an {scenario} amount is entered one month at a time. Show the month to type it.',
  BUD_ONE_MONTH_PASTE: 'Nothing was written: this paste would change {scenario} amounts in several months. A paste (or a clearing) may change one month, on one line or several.',
  BUD_ONE_MONTH_YEARLY: 'A yearly allocation writes twelve months: an {scenario} amount is entered one month at a time. Choose a month.',
  BUD_ONE_MONTH_SPREAD: 'A spread writes several months: an {scenario} amount is entered one month at a time. Choose no spread.',
  BUD_KEEPS_MONTH: 'An {scenario} entry keeps its month: the form changes its amount and its notes, not its month. To move the amount, delete this entry and type the amount in the other month.',
  BUD_FUTURE_MONTH: '{month} has not started: an {scenario} amount is entered in the current month ({current}) or in a month before it, never in a month to come.\n\nAn amount a month to come already holds can still be deleted.',
  BUD_CLOSED_KEEPS_LINE: 'In a closed month, an {scenario} entry keeps its line. To move the amount, delete this entry, then add it on the other line (each change asks for a reason).',
  BUD_SPLIT_CELL: '{cell} holds several {scenario} entries: an amount typed, pasted or deleted here would change only one of them. Open the cell and choose the entry to change, or add another entry.',
  BUD_REASON_REQUIRED: 'Give the reason of the correction: {months} is closed.',
  BUD_NO_JOURNAL: 'This workspace has no journal of corrections: a closed month cannot be corrected.',
  BUD_NOTHING_TO_CLOSE: 'Nothing to close: the oldest open month is {month}, and a month is closed once it has ended (the current month is {current}).',
  BUD_NOTHING_TO_REOPEN: 'Nothing to reopen: {max} months at most are open ({previous} and {current}), and {month} stays closed.',
  BUD_PLAN_REFUSED: 'Nothing was written.\n\n{month}: {reason}',
  BUD_NOT_ENTRY_LINE: 'This row is a label or a consolidation. Select a row of direct entries to delete.',
  // The cost of a work item and its spread (R-BUD-28, R-BUD-37..46).
  BUD_COST_NEGATIVE: '{label} cannot be negative.',
  BUD_SPREAD_NOT_NUMBER: '"{value}" is not a number.',
  BUD_SPREAD_AMBIGUOUS: '"{value}" is ambiguous: type it without a thousands separator (1250 or 1.25).',
  BUD_SPREAD_AMOUNT_NEGATIVE: 'An amount cannot be negative.',
  BUD_SPREAD_PERCENT_NEGATIVE: 'A percentage cannot be negative.',
  BUD_SPREAD_ABOVE_100: '"{value}" is above 100 %: the months add up to 100 % at most.',
  BUD_SPREAD_TOO_LARGE: '"{value}" is too large: an amount stays below 1,000,000,000,000.',
  BUD_SPREAD_MONTH: '{month}: {reason}',
  BUD_SPREAD_NEGATIVE: 'Line {line}: an amount or a percentage cannot be negative.',
  BUD_SPREAD_OVER_100: 'In percentages, the months cannot add up to more than 100 % (they add up to {total} %).\n\nLower a month, or use Spread evenly.',
  BUD_SPREAD_NEEDS_TOTAL: 'Type the Total the percentages apply to.',
  BUD_SPREAD_NOT_MANUAL: 'The months of this item follow its dates and its cost: choose the manual mode to type them.',
  BUD_COST_BELOW_MONTHS: '{subject}, {amount}, is below the months of the manual spread, {total}.\n\nChange the months of the spread, or the cost.',
  BUD_FC_ROLLUP: 'This row adds up the forecast of the rows below it: the forecast of an item is typed on its own line, one month at a time, or changed in its form.',
  BUD_FC_SHARED: 'This line adds up {count} items: the forecast of each one is changed in its own form.',
  BUD_FC_GONE: 'No item of this line can be opened.',
  BUD_FC_AUTOMATIC: 'This item spreads its cost automatically ({mode}): its months follow its dates and its cost, they are not typed.\n\nTo type its months, choose the manual mode.',
  BUD_FC_PERCENT: 'This item spreads its cost in percentages of its cost: the budget takes amounts only.\n\nChange its months in the spread of the item.',
  BUD_FC_NEGATIVE: 'A month of the manual spread of this item holds a negative amount: the budget counts it 0.\n\nCorrect its months in the spread of the item.',
  BUD_FC_CURRENCY: 'This item is in {item} and the budget shows its forecast converted to {project}: its months are typed in {item}, in the spread of the item.',
  BUD_FC_NOT_DATED: 'Not dated is what the months of the manual spread leave of the cost: it follows the months, it is not typed.',
  BUD_FC_COLUMN: 'This column adds up several months: the forecast of an item is typed one month at a time.\n\nShow the month to type it.',
  BUD_FC_READ_ONLY: 'The budget is shown converted: it is read-only.',
  BUD_FORECAST_NOT_ITEM: 'This amount adds up several work items: open the item whose month changes.',
  BUD_FORECAST_NOT_DATED: 'The part without a date is what the months leave of the cost: give the item a date, or spread it by hand.',
  BUD_FORECAST_CLOSED_ITEM: 'This {item} is {status}: its cost no longer changes from the budget.',
  BUD_FORECAST_NO_RATE: 'no rate ({codes})',
  // Currencies (R-DAT-51..57, R-VAR-48..62).
  BUD_CUR_CODE_EMPTY: 'Type the code of the currency (three letters: EUR, GBP...).',
  BUD_CUR_CODE_LENGTH: "A currency code has three letters (USD, CAD, EUR...): '{code}' is not one.",
  BUD_CUR_CODE_LETTERS: "A currency code has three letters A to Z: '{code}' is not one.",
  BUD_CUR_EXISTS: '{code} is already in the list.',
  BUD_CUR_RATE: "The rate must be a number above zero (1.35, 0.74...), or blank for no rate: '{value}' is not one.",
  BUD_CUR_MISSING_RATE: '{codes} has no rate towards the default currency: nothing can be converted. Set its rate in the currencies first.',
  BUD_CUR_DEFAULT_NO_RATE: '{code} has no rate: give it one before making it the default currency.',
  BUD_CUR_DEFAULT_UNKNOWN: "'{code}' is not one of the currencies: the default currency is chosen among them, in the currencies.",
  BUD_CUR_DEFAULT_BY_COMMAND: 'The default currency is not typed: choose {code} in the currencies and make it the default there. That gesture needs its rate and recomputes the rates of the others; nothing was changed.',
  BUD_CUR_IS_DEFAULT: '{code} is the default currency: choose another default before deleting it.',
  BUD_CUR_PROTECTED: '{code} is delivered with the application and cannot be deleted.',
  BUD_CUR_IN_USE: '{code} is used by {places}: it cannot be deleted.',
  BUD_CUR_NOT_DELETED: 'Nothing was deleted: a currency in use, or the default one, cannot be deleted.\n\n{problems}',
  BUD_CUR_RATE_OF_DEFAULT: '{code} is the default currency: its rate is always 1. To change it, make another currency the default.',
  BUD_CUR_LOCKED: 'The budget currency of project {project} cannot change from {old} to {next}: the project already has {count} budget entry(ies) in {old}, and nothing is converted.',
  // Purchase orders (R-BUD-85..91).
  BUD_PO_NUMBER_REQUIRED: 'The purchase order number is required.',
  BUD_PO_PROJECT_REQUIRED: 'The project is required.',
  BUD_PO_SUPPLIER_REQUIRED: 'The supplier is required.',
  BUD_PO_NEGATIVE: 'The amount cannot be negative.',
  BUD_PO_NUMBER_TAKEN: "The purchase order '{number}' already exists.",
  BUD_PO_PROJECT_LOCKED: 'The project of an order with lines cannot change: its lines cover {lines} of project {project}. Delete the lines first.',
  BUD_PO_LINE_REQUIRED: 'Choose the {line} the line covers.',
  BUD_PO_LINE_NO_AMOUNT: 'Enter the amount of the line (0 when it is not known yet).',
  BUD_PO_LINE_NEGATIVE: 'The amount of a purchase order line cannot be negative ({label}).',
  BUD_PO_LINE_TWICE: '{label} is already in this purchase order: edit its line instead.',
  BUD_PO_LINE_OTHER_PROJECT: "'{label}' is not in project {project}: a purchase order only covers {lines} of its own project.",
} as const;

export type BudgetMessageCode = keyof typeof BUDGET_MESSAGES;

export function budgetRefusal(code: BudgetMessageCode, params: Record<string, unknown> = {}, extra: Omit<Refusal, 'code' | 'message' | 'params'> = {}): Refusal {
  return { code, message: fillTemplate(BUDGET_MESSAGES[code], params), params, ...extra };
}
