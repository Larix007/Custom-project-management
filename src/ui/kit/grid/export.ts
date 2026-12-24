// What the grid displays as a table to export (architecture § 8 bis B): the
// columns shown, in order, and the rows as they are filtered, sorted and
// grouped — group headers with their subtotals included. Values keep their
// type (numbers, dates) so that a spreadsheet can compute on them.
import type { SheetColumn, SheetColumnType, SheetRow, SheetTable, SheetValue } from '../../../application/ports/tables';
import type { FieldKind } from '../../../domain/model/schema';
import { cellText } from './edits';
import type { DisplayRow } from './grouping';
import type { GridColumn } from './types';

const CENTS = 100;

export function sheetTypeOf(kind: FieldKind): SheetColumnType {
  switch (kind) {
    case 'integer': return 'integer';
    case 'number': return 'number';
    case 'money': return 'money';
    case 'percent': return 'percent';
    case 'date': return 'date';
    case 'bool': return 'bool';
    default: return 'text';
  }
}

/** The value of a cell as the file types it; the shown text when the value is not of the type of its column. */
export function sheetValue<R>(column: GridColumn<R>, row: R): SheetValue {
  const value = column.value(row);
  if (value === null || value === undefined || value === '') return null;
  switch (sheetTypeOf(column.kind)) {
    case 'money': return typeof value === 'number' ? value / CENTS : cellText(column, row);
    case 'integer': case 'number': case 'percent': return typeof value === 'number' ? value : cellText(column, row);
    case 'bool': return typeof value === 'boolean' ? value : cellText(column, row);
    case 'date': return typeof value === 'string' ? value.slice(0, 10) : cellText(column, row);
    default: return cellText(column, row);
  }
}

export interface ExportSource<R> {
  name: string;
  columns: readonly GridColumn<R>[];
  widths?: readonly number[];
  display: readonly DisplayRow<R>[];
  frozenColumns?: number;
  frozenRows?: number;
  /** The title of a column the rows are grouped by; needed when that column is hidden. */
  titleOf?(columnId: string): string | undefined;
  /** How a group header is written in the first column: "Phase: Design (12)". */
  groupLabel(columnTitle: string, text: string, count: number): string;
}

export function buildSheet<R>(source: ExportSource<R>): SheetTable {
  const { columns } = source;
  const titles = new Map(columns.map((column) => [column.id, column.title]));
  const grouped = source.display.some((row) => row.kind === 'group');
  const sheetColumns: SheetColumn[] = columns.map((column, index) => ({
    title: column.title,
    // A grouped sheet writes its group labels in the first column: that column holds texts.
    type: grouped && index === 0 ? 'text' : sheetTypeOf(column.kind),
    ...(source.widths?.[index] !== undefined ? { width: source.widths[index] } : {}),
    ...(column.band ? { band: column.band } : {}),
  }));
  const depth = source.display.reduce((deepest, row) => (row.kind === 'group' ? Math.max(deepest, row.depth + 1) : deepest), 0);
  const rows: SheetRow[] = source.display.map((item) => {
    if (item.kind === 'data') {
      const cells = columns.map((column, index) => (grouped && index === 0 ? cellText(column, item.row) || null : sheetValue(column, item.row)));
      return depth > 0 ? { cells, level: depth } : { cells };
    }
    const cells: SheetValue[] = columns.map((column, index) => {
      if (index === 0) return source.groupLabel(titles.get(item.columnId) ?? source.titleOf?.(item.columnId) ?? item.columnId, item.text, item.count);
      const total = item.totals[column.id];
      if (total === null || total === undefined) return null;
      return column.kind === 'money' ? total / CENTS : total;
    });
    return { cells, heading: true, level: item.depth };
  });
  return {
    name: source.name, columns: sheetColumns, rows,
    ...(source.frozenColumns ? { frozenColumns: source.frozenColumns } : {}), ...(source.frozenRows ? { frozenRows: source.frozenRows } : {}),
  };
}
