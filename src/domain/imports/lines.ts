// The lines of a file that number themselves ("1.2.1"): the table of a
// breakdown exported and read again. The number says under which line a line
// stands, which lines only name a group, and which cells of a line are the
// sum of those under it (R-IMP-24). Plain rules on rows: nothing is written.
import { splitListEntry } from '../lists/rules';
import { cellText } from './cells';
import type { ImportNumbering } from './profile';
import type { SourceRow } from './source';

/** A record another line of the same import creates, until it has an id. */
export interface UnitValue { unit: string }
export const isUnit = (value: unknown): value is UnitValue => typeof value === 'object' && value !== null && typeof (value as UnitValue).unit === 'string';

const keyOf = (code: string): string => code.trim().toLowerCase();

/** The number of the line above in the breakdown: "1.2.1" -> "1.2"; '' at the top. */
export function numberAbove(code: string): string {
  return code.trim().replace(/[\p{L}\p{N}]+$/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
}

/**
 * The rows with their number and the line each stands under. A line that only names the group of the lines
 * under it is left out, and the cells a summary line computes are taken off: they are not values of that line.
 */
export function numberedRows(rows: readonly SourceRow[], numbering: ImportNumbering | undefined): readonly SourceRow[] {
  if (!numbering || !rows.some((row) => cellText(row.cells[numbering.column]) !== '')) return rows;
  const codeOf = (row: SourceRow): string => cellText(row.cells[numbering.column]).trim();
  const byCode = new Map<string, SourceRow>();
  for (const row of rows) if (codeOf(row) !== '' && !byCode.has(keyOf(codeOf(row)))) byCode.set(keyOf(codeOf(row)), row);
  const above = (row: SourceRow): SourceRow | undefined => byCode.get(keyOf(numberAbove(codeOf(row))));
  const summary = new Set(rows.map(above).filter((row): row is SourceRow => row !== undefined));
  const group = numbering.group;
  const isGroup = (row: SourceRow): boolean => group !== undefined && summary.has(row) && cellText(row.cells[group.column]) === ''
    && rows.some((other) => above(other) === row && cellText(other.cells[group.column]).toLowerCase() === cellText(row.cells[group.title]).toLowerCase());
  const groups = new Set(rows.filter(isGroup));
  return rows.filter((row) => !groups.has(row)).map((row): SourceRow => {
    const code = codeOf(row);
    if (code === '') return row;
    const over = above(row);
    // A number whose line above is not in the file (a filtered table) says nothing of where the line stands.
    const place = over === undefined ? (numberAbove(code) === '' ? null : undefined) : groups.has(over) ? null : over.row;
    const cells = summary.has(row) ? Object.fromEntries(Object.entries(row.cells).filter(([key]) => !(numbering.summed ?? []).includes(key))) : row.cells;
    return { row: row.row, cells, code, above: place };
  });
}

/** The lines a cell names: their numbers when every piece is one ("1.2; 3"), else the names it lists. */
export function namedPieces(text: string, many: boolean, isCode: (piece: string) => boolean, known: (piece: string) => boolean): string[] {
  if (!many) return [text.trim()];
  const codes = text.split(/[;,\s]+/).filter((piece) => piece !== '');
  return codes.every(isCode) ? codes : splitListEntry(text, known);
}

/** A value of a plan with the ids its new records received; `undefined` when one of them does not exist. */
export function settled(value: unknown, idOf: (unit: string) => string | undefined): unknown {
  if (isUnit(value)) return idOf(value.unit);
  if (!Array.isArray(value)) return value;
  const ids = value.map((item: unknown) => (isUnit(item) ? idOf(item.unit) : item));
  return ids.includes(undefined) ? undefined : ids;
}
