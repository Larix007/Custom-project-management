// Use case: hand what a grid or a report displays to the user as a file, in
// CSV or in XLSX (architecture § 8 bis B). The table is described by the
// screen; the formats are written here (CSV) and by the sheet writer the
// composition root plugged in (XLSX).
import type { Environment } from '../ports/environment';
import type { SheetTable } from '../ports/tables';
import { toCsv, type CsvOptions } from './csv';

export type TableFormat = 'csv' | 'xlsx';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** Tells a spreadsheet that the text is UTF-8. */
const BYTE_ORDER_MARK = '\ufeff';

/** A name a file system accepts: the characters it forbids become spaces. */
export function fileNameOf(name: string, extension: string): string {
  const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  return `${safe.length > 0 ? safe : 'export'}.${extension}`;
}

/** Saves the table as a file of that format; returns the name of the file. */
export function exportTable(
  env: Pick<Environment, 'files' | 'sheets'>, table: SheetTable, format: TableFormat, options: { csv?: CsvOptions } = {},
): string {
  const fileName = fileNameOf(table.name, format);
  if (format === 'xlsx') env.files.saveBytes(fileName, env.sheets.xlsx(table), XLSX_TYPE);
  else env.files.saveText(fileName, BYTE_ORDER_MARK + toCsv(table, options.csv), 'text/csv;charset=utf-8');
  return fileName;
}
