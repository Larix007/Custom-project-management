// The model of a derived multi-section report (R-VAR-45, C-VAR-47..52): a
// title, an information line, then sections made of typed columns, rows and
// explanatory notes. Nothing here knows what a section is about: the measures
// are computed elsewhere, this is what a screen, a print-out or a file shows.
// A cell is EMPTY (null) when its data is missing or cannot be divided; its
// format says how it reads and which side is unfavourable (drawn in red).
import { formatCents, type Cents } from '../util/money';
import { compareFrac, fracNumber, fracScaled, ONE, type Frac } from './frac';

/**
 * How a measure reads (Tracker number formats):
 * - `amount`        1,234.00 / -1,234.00
 * - `signed`        +1,234.00 / -1,234.00 / "-" at zero (VAC, CV, SV, monthly gap)
 * - `dash`          1,234.00 / -1,234.00 / "-" at zero (ETC, Available, Left to commit)
 * - `change`        +1,234.00 / -1,234.00 / 0.00 (Approved changes)
 * - `percent`       12.3%
 * - `signedPercent` +12.3% / -12.3% / 0.0%
 * - `index`         0.92
 * - `text`          as written
 */
export type MeasureFormat = 'amount' | 'signed' | 'dash' | 'change' | 'percent' | 'signedPercent' | 'index' | 'text';
export const MEASURE_FORMATS: readonly MeasureFormat[] = ['amount', 'signed', 'dash', 'change', 'percent', 'signedPercent', 'index', 'text'];

/** The side of a measure that is unfavourable (C-VAR-37): a negative value, a ratio below 1 or above 1; `never`: not judged. */
export type BadWhen = 'negative' | 'below1' | 'above1' | 'never';
export const BAD_SIDES: readonly BadWhen[] = ['negative', 'below1', 'above1', 'never'];

export interface MeasureDef {
  format: MeasureFormat;
  bad: BadWhen;
}

export interface ReportColumn extends MeasureDef {
  id: string;
  title: string;
}

/** An amount in cents, an exact ratio, a text; null: empty. */
export type CellValue = Cents | Frac | string | null;

export interface ReportCell {
  value: CellValue;
  /** When the cell does not read as its column (the measures of one column differ row by row). */
  format?: MeasureFormat;
  bad?: BadWhen;
  /** `alert`: over a threshold; `muted`: not judged; `bad`: unfavourable whatever its value. */
  tone?: 'alert' | 'muted' | 'bad';
  /** A longer text shown on demand (the events of a month). */
  hint?: string;
}

/** What a row opens (drill-through): the application knows the kinds, the report only carries them. */
export interface RowTarget {
  kind: string;
  id: string;
}

export interface ReportRow {
  key: string;
  /** What the row is, for its style: total, group, leaf, own, adjustment, level, measure, order, orderLine, outside, notice, month... */
  kind: string;
  label: string;
  depth: number;
  bold?: boolean;
  muted?: boolean;
  italic?: boolean;
  cells: Record<string, ReportCell>;
  targets?: RowTarget[];
}

export interface ReportSection {
  id: string;
  title: string;
  /** The title of the first column (the labels of the rows). */
  labelTitle: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Explanatory notes, shown under the rows. */
  notes: string[];
}

export interface Report {
  title: string;
  /** The information line, part by part. */
  info: string[];
  sections: ReportSection[];
}

export interface Signs {
  group: string;
  decimal: string;
}
export const PLAIN_SIGNS: Signs = { group: ',', decimal: '.' };

const isFrac = (value: CellValue): value is Frac => typeof value === 'object' && value !== null;

function scaledText(scaled: bigint, decimals: number, signs: Signs): string {
  const negative = scaled < 0n;
  const digits = (negative ? -scaled : scaled).toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals).replace(/\B(?=(\d{3})+(?!\d))/g, signs.group);
  return `${negative ? '-' : ''}${whole}${decimals > 0 ? `${signs.decimal}${digits.slice(-decimals)}` : ''}`;
}

/** An amount as "#,##0.00" with the signs of the reader. */
export const amountText = (cents: Cents, signs: Signs = PLAIN_SIGNS): string => formatCents(cents, { group: signs.group, decimal: signs.decimal });

/** C-VAR-47..52: the text of a value in a format; '' for an empty cell. */
export function formatValue(value: CellValue, format: MeasureFormat, signs: Signs = PLAIN_SIGNS): string {
  if (value === null) return '';
  if (typeof value === 'string') return value;
  if (isFrac(value)) {
    if (format === 'index') return scaledText(fracScaled(value, 2), 2, signs);
    const text = `${scaledText(fracScaled({ n: value.n * 100n, d: value.d }, 1), 1, signs)}%`;
    return format === 'signedPercent' && value.n > 0n ? `+${text}` : value.n < 0n && !text.startsWith('-') ? `-${text}` : text;
  }
  const text = amountText(value, signs);
  switch (format) {
    case 'signed': return value === 0 ? '-' : value > 0 ? `+${text}` : text;
    case 'dash': return value === 0 ? '-' : text;
    case 'change': return value > 0 ? `+${text}` : text;
    default: return text;
  }
}

/** C-VAR-37: the value is on the unfavourable side of its measure. */
export function isBad(value: CellValue, bad: BadWhen): boolean {
  if (value === null || typeof value === 'string' || bad === 'never') return false;
  if (isFrac(value)) return bad === 'negative' ? value.n < 0n : bad === 'below1' ? compareFrac(value, ONE) < 0 : compareFrac(value, ONE) > 0;
  return bad === 'negative' && value < 0;
}

export const cellFormat = (column: MeasureDef, cell: ReportCell | undefined): MeasureFormat => cell?.format ?? column.format;
export const cellText = (column: MeasureDef, cell: ReportCell | undefined, signs: Signs = PLAIN_SIGNS): string => (cell ? formatValue(cell.value, cellFormat(column, cell), signs) : '');
export const cellIsBad = (column: MeasureDef, cell: ReportCell | undefined): boolean => !!cell && (cell.tone === 'bad' || isBad(cell.value, cell.bad ?? column.bad));

/** The value as a number, for a sort or a file: units for an amount, the ratio itself; null for a text or an empty cell. */
export function cellNumber(cell: ReportCell | undefined): number | null {
  if (!cell || cell.value === null || typeof cell.value === 'string') return null;
  return isFrac(cell.value) ? fracNumber(cell.value) : cell.value / 100;
}
