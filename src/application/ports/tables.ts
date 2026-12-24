// The tables port: what is displayed in a grid or a report, as plain typed
// data that can be written to a file (architecture § 8 bis A and B: export of
// what is shown). The writer of the .xlsx format is an adapter: the
// application only describes the table.

export type SheetValue = string | number | boolean | null;

/**
 * How the cells of a column are typed in the file: `date` cells hold
 * yyyy-mm-dd, `money` cells an amount in units (not cents), `percent` cells
 * the number shown before the sign (50 for "50 %").
 */
export type SheetColumnType = 'text' | 'number' | 'integer' | 'money' | 'percent' | 'date' | 'bool';

export interface SheetColumn {
  title: string;
  type: SheetColumnType;
  /** Width on screen, in pixels. */
  width?: number;
  /** The band the column is under, when headers have two levels. */
  band?: string;
}

export interface SheetRow {
  cells: SheetValue[];
  /** A row that heads a group (its label and its subtotals): written in bold. */
  heading?: boolean;
  /** Depth of the row in the groups (0: none): the outline of the sheet. */
  level?: number;
}

export interface SheetTable {
  /** Names the sheet and the file. */
  name: string;
  columns: SheetColumn[];
  rows: SheetRow[];
  /** Leading columns and rows (after the header) that stay in place. */
  frozenColumns?: number;
  frozenRows?: number;
}

export interface SheetWriter {
  /** The bytes of an .xlsx workbook holding the table on one sheet. */
  xlsx(table: SheetTable): Uint8Array;
}
