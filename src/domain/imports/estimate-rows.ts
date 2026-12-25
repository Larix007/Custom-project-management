// The rows of the parts table that name no part, as the reader files them:
// a GENERAL row carries a check or an amount (what "project level" writes),
// a QUIET row holds only other values. Port of the reading half of the
// Tracker's Imp_EceGeneral (R-IMP-31, F-IMP-08).
import type { SourceCell } from './cells';
import { parseNumber, type ColumnKind } from './estimate';
import {
  amountOf, hasCellValue, holds, isChecked, isNumberCell, isRequired, numberOfCell, valueOf,
  type EstimateColumn, type EstimateContent, type EstimateRow,
} from './estimate-content';

type Values = Record<number, SourceCell>;
const cellOf = (values: Values, column: number): SourceCell => (Object.prototype.hasOwnProperty.call(values, column) ? values[column] : null);

/** A check (hours per part) or an amount other than 0: never an attribute nor a generic hours column. */
export function cellCarried(values: Values, column: number, kind: ColumnKind): boolean {
  if (!Object.prototype.hasOwnProperty.call(values, column)) return false;
  const cell = cellOf(values, column);
  if (kind === 'hoursPerPart') return isChecked(cell);
  return kind === 'amount' && isNumberCell(cell) && numberOfCell(cell) !== 0;
}

/** True when the cells of a row carry a check or an amount: what the project level writes. */
export const carriesData = (candidates: readonly EstimateColumn[], values: Values): boolean =>
  candidates.some((column) => cellCarried(values, column.index, column.kind));

/** The attribute columns the row holds a value in: a text, a number other than 0 (FALSE is none). */
export function informationText(candidates: readonly EstimateColumn[], values: Values): string {
  const names: string[] = [];
  for (const column of candidates) {
    if (column.kind !== 'attribute' || !Object.prototype.hasOwnProperty.call(values, column.index)) continue;
    const cell = cellOf(values, column.index);
    let held: boolean;
    if (typeof cell === 'boolean') held = cell;
    else if (isNumberCell(cell)) held = numberOfCell(cell) !== 0;
    else {
      const number = parseNumber(cell);
      held = number !== null ? number !== 0 : hasCellValue(cell);
    }
    if (held) names.push(column.type.trim() !== '' ? column.type.trim() : column.category.trim());
  }
  return names.join(', ');
}

/** True when the row carries a check, an amount or an attribute value. */
export const hasData = (candidates: readonly EstimateColumn[], values: Values): boolean =>
  carriesData(candidates, values) || informationText(candidates, values) !== '';

/** Files a row that names no part: general when it carries a check or an amount, quiet when it holds some value, nothing otherwise. */
export function addRowWithoutPart(content: EstimateContent, candidates: readonly EstimateColumn[], label: string, row: number, values: Values): void {
  const filed: EstimateRow = { label, row, values, info: informationText(candidates, values) };
  if (carriesData(candidates, values)) content.generalRows.push(filed);
  else if (Object.keys(values).length > 0) content.quietRows.push(filed);
}

/** A row with a label holds the column as a part row would: a value (attribute), an amount other than 0, a check. */
function partHolds(row: EstimateRow, column: number, kind: ColumnKind): boolean {
  if (row.label.trim() === '') return false;
  if (kind === 'attribute') return holds(row, column);
  if (kind === 'amount') return amountOf(row, column) !== 0;
  return kind === 'hoursPerPart' && isRequired(row, column);
}

/** True when a row without part keeps the column: a general row carries it, or a labelled row holds it by the rule of a part row. */
export function columnCarried(content: EstimateContent, column: EstimateColumn, withBlankRows = true): boolean {
  const { index, kind } = column;
  if (content.generalRows.some((row) => ((withBlankRows || row.label.trim() !== '') && cellCarried(row.values, index, kind)) || partHolds(row, index, kind))) return true;
  return content.quietRows.some((row) => partHolds(row, index, kind));
}

/** The earlier rule for the labelled rows without part, which were part rows then: it numbers the columns without a name. */
export function labelledRowsHold(content: EstimateContent, column: number, kind: ColumnKind): boolean {
  const legacy = (rows: readonly EstimateRow[]): boolean => rows.some((row) => {
    if (row.label.trim() === '') return false;
    if (kind === 'attribute' || kind === 'amount') return holds(row, column);
    return kind === 'hoursPerPart' && isRequired(row, column);
  });
  return legacy(content.generalRows) || legacy(content.quietRows);
}

/** A part row as a general row: its attribute columns named. */
export const asGeneralRow = (content: EstimateContent, row: EstimateRow): EstimateRow =>
  ({ label: row.label, row: row.row, values: row.values, info: informationText(content.infoColumns, row.values) });

export { valueOf };
