// The refusals of the matrix rules: a code, parameters and a default English
// wording. The interface says them in its language ("refusal.<CODE>"); a pack
// words them its own way with a label of the same key (the Tracker keeps the
// exact messages of the original, R-SMX-44..56).
import type { Refusal } from '../model/records';
import { fillTemplate } from '../util/text';

export const MATRIX_MESSAGES = {
  MX_READ_ONLY_COLUMN: '{column} is read-only here. Nothing was changed.',
  MX_NOT_ON_THIS_SHEET: '{column} belongs to the lines below: type it in their own view. Nothing was changed.',
  MX_NO_OWNER: 'This row has no record that holds {column}: nothing was changed.',
  MX_NO_ROLE_RECORD: 'This row has no such record yet, so {column} cannot be typed: nothing was changed.',
  MX_ROLE_NOT_EMPTIED: '{column} cannot be emptied here.',
  MX_PICK_UNKNOWN: "{column}: nothing is recorded as '{value}'. Nothing was changed.",
  MX_PICK_AMBIGUOUS: "'{value}' designates several records ({matches}): type their number in {other} instead.",
  MX_CONFLICT: "The same record {record} receives several values for {column} in one gesture ({values}): it keeps its value. Nothing was changed.",
  MX_ENTRY_INVALID: 'Enter either a valid status or a date (yyyy-mm-dd or dd-mm-yyyy). Nothing was changed.',
  MX_NO_ITEM_YET: 'This cell has no item yet: nothing was changed. Type a date or a status to create it.',
  MX_NO_ITEM_FOR: 'No item exists for this cell ({type}): create it first, then type its {what}. Nothing was changed.',
  MX_LEAD_INVALID: 'The lead time must be a whole number of calendar days, zero or more (empty: the default of the type). Nothing was changed.',
  MX_SUB_NO_LEAD: 'A sub-item has no lead time: its cells stay empty in this mode. Nothing was changed.',
  MX_SUB_NO_AMOUNT: 'A sub-item has no amount: its cells stay empty in this mode. Nothing was changed.',
  MX_SUB_NO_ITEM: "This row has no '{type}' item, so its sub-item '{title}' cannot be created: nothing was changed.",
  MX_SUB_CLOSED: 'The sub-item shown in this cell is closed: nothing was changed.',
  MX_TOTAL: 'The total is the sum of the row: type the amounts of the items. Nothing was changed.',
  MX_AMOUNT_APART: 'In this mode, type the amounts apart from the other columns: nothing was changed.',
  MX_AMOUNT_DATE: 'A date is not an amount. Nothing was changed.',
  MX_AMOUNT_INVALID: 'The amount must be a number, 0 or more. Nothing was changed.',
  MX_AMOUNT_AMBIGUOUS: "'{value}' is ambiguous: type 1250 for one thousand two hundred fifty, or 1.25 for the decimal. Nothing was changed.",
  MX_AMOUNT_CLOSED: 'This item is {state}: its amount is not changed here. Nothing was changed.',
  MX_AMOUNT_MANUAL: 'The spread of this item is manual: its amount is the sum of its months. Nothing was changed.',
  MX_AMOUNT_CONVERTED: 'The amounts of this item are in {currency}: the cell shows its amount converted to {project}, the currency of its project, and is changed in its form. Nothing was changed.',
  MX_MASS_NOTHING: 'Select the cells to update first: fixed columns or whole rows for lines, item cells for items, sub-item cells for sub-items. Nothing was changed.',
  MX_MASS_ALL_HIDDEN: 'Every selected row is hidden (filtered out): show the rows to update, then select them again. Nothing was changed.',
  MX_MASS_MIXED: 'The selection mixes {kinds}: Mass Update changes one kind of item at a time. Nothing was changed.',
  MX_MASS_ROOT_ROWS: 'Here a row is a root record: it is not updated in mass. Select item cells. Nothing was changed.',
  MX_MASS_NO_ID: 'A selected row has no identifier: leave that row out of the selection. Nothing was changed.',
  MX_MASS_NO_SUB_ITEM: 'None of the selected cells shows a sub-item ({count} empty cells): Mass Update changes existing sub-items only. Nothing was changed.',
  MX_MASS_NO_FIELD: 'Tick at least one field to update (the box on the left of the field).',
  MX_MASS_STATUS_EMPTY: '{field} cannot be empty (accepted: {accepted}). Nothing was changed.',
  MX_MASS_STATUS_UNKNOWN: "{field}: '{value}' is not a status (accepted: {accepted}). Nothing was changed.",
  MX_MASS_DATE: "{field}: '{value}' is not a date. Enter it as yyyy-mm-dd, or leave it empty to clear it. Nothing was changed.",
  MX_MASS_APPEND_EMPTY: '{field}: type the text to append, or choose Replace to empty the comments. Nothing was changed.',
  MX_MASS_CHOICE: 'Choose what to do with the selected cells without an item.',
  MX_MASS_GONE: '{label}: this record no longer exists. Nothing was changed.',
  MX_COLOR: "The colour must read #RRGGBB, got '{value}'.",
  MX_STAGE_UNKNOWN: 'This stage no longer exists.',
  MX_DATE_ORDER: '{record}: {startLabel} ({start}) cannot be after {endLabel} ({end}). Nothing was changed.',
} as const;

export type MatrixCode = keyof typeof MATRIX_MESSAGES;

/** A refusal of the matrix rules, worded in English by default; `variant` selects a more specific text of the pack. */
export function matrixRefusal(code: MatrixCode, params: Record<string, unknown> = {}, extra: Partial<Omit<Refusal, 'code' | 'message' | 'params'>> = {}): Refusal {
  return { code, message: fillTemplate(MATRIX_MESSAGES[code], params), params, ...extra };
}
