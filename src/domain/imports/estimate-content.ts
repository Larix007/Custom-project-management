// What an estimate sheet says once read: its activity columns, the rows of
// its parts table, its work rows, its amount tables, its totals. Rows and
// columns keep the numbers of the file (from 1), so that every message can
// name them. Port of the Tracker's Imp_EceFile and of the row helpers of
// Imp_EceReader and Dom_ImportDiff (R-IMP-25..31, F-IMP-05).
import { fillTemplate } from '../util/text';
import { cellText, isErrorCell, isFormattedCell, type SourceCell } from './cells';
import { columnKey, parseNumber, type ColumnKind, type EstimateLayout } from './estimate';
import type { AttributeSetup } from './estimate-seed';
import type { Say } from './report';

/** What a workbook says of a sheet beside its values. Keys are "row,column" from 1. */
export interface SheetLayout {
  /** The formula of a cell ("=SUM(A1:A3)"). */
  formulas?: Record<string, string>;
  /** Merged areas: [top, left, bottom, right], from 1. */
  merges?: number[][];
  /** The cells aligned "centre across selection". */
  centered?: string[];
  hidden?: boolean;
}

/** One sheet handed to the reader of estimates. */
export interface EstimateSheet { name: string; rows: SourceCell[][]; layout?: SheetLayout }

export interface EstimateColumn {
  /** The column of the file, from 1. */
  index: number;
  category: string;
  type: string;
  kind: ColumnKind;
  /** The reader named it ("Empty activity [1]"). */
  generated: boolean;
}

/** A row of the parts table: a part, a general row (no part, a check or an amount) or a quiet one. */
export interface EstimateRow {
  label: string;
  /** The row of the file; minus the file column for a row an answer added (R-IMP-34). */
  row: number;
  values: Record<number, SourceCell>;
  /** The attribute columns the row holds a value in ("QTY new HW, CRA"). */
  info?: string;
}

export interface WorkRow { category: string; type: string; rate: number | null; row: number; hours: Record<number, number> }
export interface AmountRow { cost: string; section: string; label: string; row: number; amounts: Record<number, number> }
export interface WorkComment { row: number; label: string; comment: string }

export interface EstimateContent {
  fileName: string;
  sheetName: string;
  /** The columns that carry data, each mapped to an activity type. */
  columns: EstimateColumn[];
  /** The typed columns without data, kept so that a re-import may remove their rows (R-IMP-36). */
  emptyColumns: EstimateColumn[];
  /** The attribute columns the workspace has a field for and that hold a value. */
  infoColumns: EstimateColumn[];
  unknownInfo: string[];
  workComments: WorkComment[];
  hasWorkComments: boolean;
  partRows: EstimateRow[];
  generalRows: EstimateRow[];
  quietRows: EstimateRow[];
  workRows: WorkRow[];
  amountRows: AmountRow[];
  /** Total kind -> its label in the file and its amount (R-IMP-30). */
  fileTotals: Record<string, { label: string; amount: number }>;
  warnings: string[];
  /** R-IMP-53: the folder this content was rebuilt from ('' for a file). */
  storedFolder: string;
  /** R-IMP-53: the keys of the rows a rebuilt folder cannot give back: never touched. */
  keptKeys: string[];
  /** R-IMP-53: column key -> the project step its rows without part have in the folder. */
  projectSteps: Record<string, string>;
  /** R-IMP-53: column key -> the type id the folder was rebuilt with. */
  rebuiltMappings: Record<string, string>;
  windowNotes: string[];
}

/** What reads and words an estimate: the layout and attribute titles of the pack, its sentences. */
export interface EstimateSetup {
  layout: EstimateLayout;
  attributes: AttributeSetup;
  say: Say;
  /** The prefix of the name given to a column without one ("Empty activity ["). */
  generatedPrefix: string;
}

export const emptyContent = (fileName: string, sheetName: string): EstimateContent => ({
  fileName, sheetName, columns: [], emptyColumns: [], infoColumns: [], unknownInfo: [], workComments: [], hasWorkComments: false,
  partRows: [], generalRows: [], quietRows: [], workRows: [], amountRows: [], fileTotals: {}, warnings: [],
  storedFolder: '', keptKeys: [], projectSteps: {}, rebuiltMappings: {}, windowNotes: [],
});

export const keyOfColumn = (column: Pick<EstimateColumn, 'category' | 'type'>): string => columnKey(column.category, column.type);

/** "Category / Type", or the type alone. */
export const columnLabel = (category: string, type: string): string => (category.trim() === '' ? type.trim() : `${category.trim()} / ${type.trim()}`);
export const labelOfColumn = (column: Pick<EstimateColumn, 'category' | 'type'>): string => columnLabel(column.category, column.type);

/** A cell that holds a number (never a number typed as text). */
export const isNumberCell = (cell: SourceCell): boolean => typeof cell === 'number' || isFormattedCell(cell);
export const numberOfCell = (cell: SourceCell): number => (typeof cell === 'number' ? cell : isFormattedCell(cell) ? cell.number : 0);

/** A cell that holds something: a text that is not blank, any number, a boolean. */
export function hasCellValue(cell: SourceCell): boolean {
  if (cell === null || cell === undefined || isErrorCell(cell)) return false;
  return typeof cell === 'string' ? cell.trim() !== '' : true;
}

/** R-IMP-27: a part is checked for a column by a number other than 0, TRUE, or a text that is not "0". */
export function isChecked(cell: SourceCell): boolean {
  if (cell === null || cell === undefined || isErrorCell(cell)) return false;
  if (typeof cell === 'boolean') return cell;
  if (typeof cell === 'string') {
    const number = parseNumber(cell.trim());
    return number !== null ? number !== 0 : cell.trim() !== '';
  }
  const number = isNumberCell(cell) ? numberOfCell(cell) : parseNumber(cellText(cell));
  return number !== null && number !== 0;
}

export const hoursOf = (work: WorkRow, column: number): number => work.hours[column] ?? 0;
export const valueOf = (row: EstimateRow, column: number): SourceCell => (Object.prototype.hasOwnProperty.call(row.values, column) ? row.values[column] : null);
export const holds = (row: EstimateRow, column: number): boolean => Object.prototype.hasOwnProperty.call(row.values, column);
export const isRequired = (row: EstimateRow, column: number): boolean => isChecked(valueOf(row, column));

/** R-IMP-44: the amount of a part in an amount column, when it is a number other than 0. */
export function amountOf(row: EstimateRow, column: number): number {
  const cell = valueOf(row, column);
  return isNumberCell(cell) ? numberOfCell(cell) : 0;
}

/** The hours of a column, every work row added up. */
export const columnHoursTotal = (content: EstimateContent, column: number): number => content.workRows.reduce((sum, work) => sum + hoursOf(work, column), 0);
export const hasHours = (content: EstimateContent, column: number): boolean => content.workRows.some((work) => hoursOf(work, column) !== 0);
export const amountInTable = (row: AmountRow, column: number): number => row.amounts[column] ?? 0;

/** A name no column of the category has yet: "Design", "Design (2)". */
export function uniqueTypeName(used: Set<string>, category: string, type: string): string {
  let candidate = type;
  for (let suffix = 2; used.has(columnKey(category, candidate)); suffix++) candidate = `${type} (${suffix})`;
  used.add(columnKey(category, candidate));
  return candidate;
}

/** "A", "AB": the letters of a column of the file. */
export function columnLetters(index: number): string {
  let letters = '';
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters;
}

/** "1,234.50": an amount as a report writes it. */
export function amountText(value: number): string {
  const cents = Math.round(Math.abs(value) * 100 + 1e-7);
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${value < 0 && cents !== 0 ? '-' : ''}${whole}.${String(cents % 100).padStart(2, '0')}`;
}

/** "1,234.5": hours as a report writes them (two decimals at most). */
export function hoursText(value: number): string {
  const [whole, decimals = ''] = amountText(value).split('.');
  const kept = decimals.replace(/0+$/, '');
  return kept === '' ? whole! : `${whole}.${kept}`;
}

/** Two lists of rows in file order, merged in file order (the first list wins a tie). */
export function mergedByRow<T extends { row: number }>(first: readonly T[], second: readonly T[]): T[] {
  const merged: T[] = [];
  let i = 0;
  let j = 0;
  while (i < first.length || j < second.length) {
    if (j >= second.length || (i < first.length && first[i]!.row <= second[j]!.row)) merged.push(first[i++]!);
    else merged.push(second[j++]!);
  }
  return merged;
}

/** A template filled without a catalogue (tests, defaults). */
export const fill = (template: string, params?: Record<string, unknown>): string => fillTemplate(template, params);
