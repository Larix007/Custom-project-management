// A table as CSV text (RFC 4180): one line per row, the header first, a cell
// quoted when it holds the separator, a quote, a line end or a space at an
// end. Pure. The separator and the decimal mark follow the language of the
// spreadsheet that will open the file (";" and "," in French).
import type { SheetTable, SheetValue } from '../ports/tables';

export interface CsvOptions {
  separator?: ',' | ';' | '\t';
  decimal?: '.' | ',';
}

const LINE_END = '\r\n';

export function csvOptionsFor(locale: string): Required<CsvOptions> {
  return locale.toLowerCase().startsWith('fr') ? { separator: ';', decimal: ',' } : { separator: ',', decimal: '.' };
}

/**
 * True for a text a spreadsheet would read as a formula (R-GAP-09, Tracker
 * Dom_RowWrite.StartsLikeFormula): it starts with = or @, or with + or - and
 * is not a number.
 */
export function startsLikeFormula(text: string): boolean {
  if (text.length === 0) return false;
  const first = text[0]!;
  if (first === '=' || first === '@') return true;
  if (first === '+' || first === '-') return !/^[+-]\s*\d[\d\s]*([.,]\d+)?(e[+-]?\d+)?\s*%?$/i.test(text.trim());
  return false;
}

/** A text kept inert in the file: an apostrophe in front of what would be read as a formula (R-GAP-09). */
export function inertText(text: string): string {
  return startsLikeFormula(text) ? `'${text}` : text;
}

function cellText(value: SheetValue, decimal: string): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value).replace('.', decimal) : '';
  return inertText(value);
}

function quoted(text: string, separator: string): string {
  return text.includes(separator) || /["\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(table: SheetTable, options: CsvOptions = {}): string {
  const separator = options.separator ?? ',';
  const decimal = options.decimal ?? '.';
  const line = (cells: readonly string[]): string => cells.map((cell) => quoted(cell, separator)).join(separator);
  const lines = [line(table.columns.map((column) => column.title))];
  for (const row of table.rows) lines.push(line(table.columns.map((_column, index) => cellText(row.cells[index] ?? null, decimal))));
  return lines.join(LINE_END) + LINE_END;
}
