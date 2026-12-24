// The cells of a source file and how an import reads them: codes kept as they
// are written, whole quantities, dates in a writing every machine shares.
// Port of the reading helpers of the Tracker's Dom_ImportDiff (R-IMP-03,
// R-IMP-17, C-IMP-56).
import { buildDate, isIsoDate, parseDateStrict, fromSerial, type IsoDate } from '../util/dates';
import { numberText } from '../util/numbers';
import { clean } from '../util/text';

/** A cell that holds a date (a workbook says so by its number format). */
export interface DateCell { date: IsoDate }
/** A cell that holds an error of the source ("#N/A"). */
export interface ErrorCell { error: string }
/** A number shown through a number format ("0000000000" keeps the leading zeros of a code). */
export interface FormattedCell { number: number; format: string }

export type SourceCell = string | number | boolean | null | undefined | DateCell | ErrorCell | FormattedCell;

/** One table of a source: its name, and its rows of cells as they were read (headers not yet found). */
export interface SourceSheet {
  name: string;
  rows: SourceCell[][];
}

export const isDateCell = (cell: unknown): cell is DateCell => typeof cell === 'object' && cell !== null && 'date' in cell;
export const isErrorCell = (cell: unknown): cell is ErrorCell => typeof cell === 'object' && cell !== null && 'error' in cell;
export const isFormattedCell = (cell: unknown): cell is FormattedCell => typeof cell === 'object' && cell !== null && 'number' in cell;

/** What an error cell shows in a report: it is not empty, and it is no value either. */
export const ERROR_DISPLAY = '#error';

/** The value under its format: the number of a formatted cell, the date of a date cell. */
export function rawOf(cell: SourceCell): string | number | boolean | null {
  if (cell === null || cell === undefined) return null;
  if (isDateCell(cell)) return cell.date;
  if (isErrorCell(cell)) return null;
  if (isFormattedCell(cell)) return cell.number;
  return cell;
}

/** The text of a cell, trimmed; "" for an error or an empty cell (CellText). */
export function cellText(cell: SourceCell): string {
  if (isErrorCell(cell)) return '';
  return clean(rawOf(cell));
}

/** What a report shows for a cell: its text, "#error" for an error. */
export function cellDisplay(cell: SourceCell): string {
  return isErrorCell(cell) ? ERROR_DISPLAY : cellText(cell);
}

/** True for a cell with nothing in it; an error cell is not empty. */
export function isEmptyCell(cell: SourceCell): boolean {
  if (isErrorCell(cell)) return false;
  return cellText(cell) === '';
}

/** Line breaks and non-breaking spaces read as spaces, runs of spaces as one, upper case: how two labels compare. R-IMP-01 */
export function normalizeLabel(text: unknown): string {
  return clean(text).replace(/[\r\n\u00a0]/g, ' ').trim().replace(/ {2,}/g, ' ').toUpperCase();
}

/** A number format made of zeros only ("0000000000", "00000;-00000"): the mask of a code with leading zeros. */
export function isZeroMask(format: string): boolean {
  return format.includes('0') && format.replace(/[0;\- ]/g, '') === '';
}

export const MAX_CODE_NUMBER = 1e15;
export const NO_SHARED_WRITING = 'this value has no writing that every machine shares';

export type CodeReading = { ok: true; code: string } | { ok: false; problem: string };

/** A code as the file writes it: a text trimmed, a number under its zero mask, never a number no machine writes the same way. R-IMP-03 */
export function readCode(cell: SourceCell): CodeReading {
  if (cell === null || cell === undefined || isErrorCell(cell)) return { ok: true, code: '' };
  if (isDateCell(cell)) return { ok: false, problem: NO_SHARED_WRITING };
  if (typeof cell === 'string') return { ok: true, code: cell.trim() };
  if (typeof cell === 'boolean') return { ok: true, code: cell ? 'True' : 'False' };
  const value = isFormattedCell(cell) ? cell.number : cell;
  const format = isFormattedCell(cell) ? cell.format : '';
  if (isZeroMask(format)) {
    const width = (format.split(';')[0] ?? '').replace(/[^0]/g, '').length;
    const whole = Math.round(Math.abs(value));
    return { ok: true, code: `${value < 0 ? '-' : ''}${String(whole).padStart(width, '0')}` };
  }
  if (!Number.isFinite(value) || Math.abs(value) >= MAX_CODE_NUMBER) return { ok: false, problem: NO_SHARED_WRITING };
  const text = numberText(value);
  if (/e/i.test(text) || text.includes(',')) return { ok: false, problem: NO_SHARED_WRITING };
  return { ok: true, code: text.trim() };
}

export const MAX_QUANTITY = 999999999;

/** A whole quantity from 0 to 999 999 999: a number without decimals, or a text of digits only; null for anything else. R-IMP-03, R-IMP-17 */
export function readQuantity(cell: SourceCell): string | null {
  if (cell === null || cell === undefined || isErrorCell(cell) || isDateCell(cell) || typeof cell === 'boolean') return null;
  if (typeof cell === 'string') {
    const candidate = cell.trim();
    if (candidate.length === 0 || candidate.length > 9 || !/^[0-9]+$/.test(candidate)) return null;
    return String(Number(candidate));
  }
  const amount = isFormattedCell(cell) ? cell.number : cell;
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_QUANTITY || amount !== Math.trunc(amount)) return null;
  return String(amount);
}

/** The day of a date cell, or of a text written year-month-day; never a local writing ("10/01/2026"). R-IMP-03 */
export function readImportDate(cell: SourceCell): IsoDate | null {
  if (cell === null || cell === undefined || isErrorCell(cell) || typeof cell === 'boolean') return null;
  if (isDateCell(cell)) return isIsoDate(cell.date) ? cell.date : null;
  if (typeof cell === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(cell.trim());
    return match ? buildDate(Number(match[1]), Number(match[2]), Number(match[3])) : null;
  }
  const serial = isFormattedCell(cell) ? cell.number : cell;
  return Number.isFinite(serial) ? fromSerial(Math.floor(serial)) : null;
}

/** The text two dates compare by: the ISO day of a date, else the text itself (DateText). */
export function dateText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && isDateCell(value)) return value.date;
  const text = clean(value);
  if (text === '') return '';
  return parseDateStrict(text.slice(0, 10)) ?? text;
}
