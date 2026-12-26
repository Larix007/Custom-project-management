// The printing of a grid. On screen a grid draws only the rows and columns in
// view, with sticky titles and its own scroll: a printer would cut the columns
// that do not fit and leave the titles blank from the second page on. For the
// printer it is written again as a plain table - every row displayed, every
// column shown, the titles repeated on each page, no control - between the
// "beforeprint" and "afterprint" events of the page. (The export takes the
// same rows and columns: `export.ts`.)
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { aggregateText } from './aggregate';
import { cellText } from './edits';
import type { DisplayRow, Subtotal } from './grouping';
import { alignOf } from './renderers';
import type { GridRuntime } from './runtime';
import type { CellFormat, GridColumn } from './types';

export interface PrintedCell {
  text: string;
  align: 'left' | 'right' | 'center';
  /** Depth in a tree, or of a group. */
  indent?: number;
  format?: CellFormat;
  /** The classes the hosting view gives the cell. */
  cls?: string;
}
export interface PrintedBand {
  text: string;
  span: number;
  color?: string;
}
export interface PrintedGrid {
  /** Absent when no column belongs to a band. */
  bands?: PrintedBand[];
  titles: PrintedCell[];
  rows: { cells: PrintedCell[]; heading: boolean; cls?: string }[];
  /** How the text shrinks with the number of columns, so that all of them stay on the page. */
  size: 'normal' | 'small' | 'smaller' | 'smallest';
}

export interface PrintSource<R> {
  columns: readonly GridColumn<R>[];
  display: readonly DisplayRow<R>[];
  subtotals: readonly Subtotal[];
  titleOf(columnId: string): string | undefined;
  format?(row: R, column: GridColumn<R>): CellFormat | undefined;
  cellClass?(row: R, column: GridColumn<R>): string | undefined;
  rowClass?(row: R): string | undefined;
  /** What a group of empty cells is called. */
  blank: string;
}

/** From how many columns the text gets smaller: a landscape sheet holds about a dozen of them at its normal size. */
const SIZES: readonly [number, PrintedGrid['size']][] = [[28, 'smallest'], [18, 'smaller'], [11, 'small'], [0, 'normal']];

export function printedGrid<R>(source: PrintSource<R>): PrintedGrid {
  const { columns, display } = source;
  const bands: PrintedBand[] = [];
  for (const column of columns) {
    const last = bands[bands.length - 1];
    if (last && last.text === (column.band ?? '')) last.span += 1;
    else bands.push({ text: column.band ?? '', span: 1, ...(column.bandColor ? { color: column.bandColor } : {}) });
  }
  const aggregateOf = new Map(source.subtotals.map((item) => [item.columnId, item.aggregate]));
  const rows = display.map((item) => {
    if (item.kind === 'data') {
      const rowCls = source.rowClass?.(item.row);
      return {
        heading: false, ...(rowCls ? { cls: rowCls } : {}),
        cells: columns.map((column): PrintedCell => {
          const indent = column.indent?.(item.row);
          const format = source.format?.(item.row, column);
          const cls = source.cellClass?.(item.row, column);
          return { text: cellText(column, item.row), align: alignOf(column), ...(indent ? { indent } : {}), ...(format ? { format } : {}), ...(cls ? { cls } : {}) };
        }),
      };
    }
    return {
      heading: true,
      cells: columns.map((column, index): PrintedCell => {
        if (index === 0) {
          const title = source.titleOf(item.columnId) ?? item.columnId;
          return { text: `${title}: ${item.text === '' ? source.blank : item.text} (${item.count})`, align: 'left', ...(item.depth > 0 ? { indent: item.depth } : {}) };
        }
        const total = item.totals[column.id];
        const aggregate = aggregateOf.get(column.id);
        return { text: total !== undefined && total !== null && aggregate ? aggregateText(total, column.kind, aggregate) : '', align: alignOf(column) };
      }),
    };
  });
  return {
    ...(bands.some((band) => band.text !== '') ? { bands } : {}),
    titles: columns.map((column) => ({ text: column.title, align: alignOf(column) })), rows,
    size: SIZES.find(([from]) => columns.length >= from)![1],
  };
}

/** A word longer than this may be broken; the others, and the dates, stay whole while the columns are not too many. */
const LONG_WORD = 14;

const TONES = new Set(['muted', 'strong', 'warn', 'good', 'bad', 'info']);

function cellElement(tag: 'th' | 'td', cell: PrintedCell): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = cell.text;
  if (cell.cls) element.className = cell.cls;
  if (/^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(cell.text)) element.classList.add('grid-print__whole');
  else if (cell.text.split(/\s+/).some((word) => word.length > LONG_WORD)) element.classList.add('grid-print__long');
  if (cell.align !== 'left') element.classList.add(`grid-print__${cell.align}`);
  if (cell.indent) element.style.paddingLeft = `${4 + cell.indent * 9}pt`;
  const { format } = cell;
  if (format?.tone && TONES.has(format.tone)) element.classList.add(`grid__cell--${format.tone}`);
  if (format?.color) element.style.color = format.color;
  if (format?.background) element.style.background = format.background;
  if (format?.bold) element.style.fontWeight = '600';
  return element;
}

/** The table for the printer; the browser repeats its head on every page. */
export function printElement(grid: PrintedGrid, label: string): HTMLTableElement {
  const table = document.createElement('table');
  table.className = `grid-print grid-print--${grid.size}`;
  table.setAttribute('aria-label', label);
  table.dataset.testid = 'grid-print';
  const head = table.createTHead();
  if (grid.bands) {
    const line = head.insertRow();
    line.className = 'grid-print__bands';
    for (const band of grid.bands) {
      const cell = document.createElement('th');
      cell.colSpan = band.span;
      cell.textContent = band.text;
      if (band.color) { cell.style.background = band.color; cell.style.color = '#fff'; }
      line.append(cell);
    }
  }
  head.insertRow().append(...grid.titles.map((title) => cellElement('th', title)));
  const body = table.createTBody();
  for (const row of grid.rows) {
    const line = body.insertRow();
    line.className = row.heading ? 'grid-print__group' : row.cls ?? '';
    line.append(...row.cells.map((cell) => cellElement('td', cell)));
  }
  return table;
}

/** While the page is printed, the grid is that table; the printing over, it is itself again. */
export function useGridPrint<R>(root: RefObject<HTMLElement | null>, latest: () => GridRuntime<R>): void {
  useEffect(() => {
    let sheet: HTMLElement | null = null;
    const after = (): void => {
      sheet?.remove();
      sheet = null;
      root.current?.classList.remove('grid--printing');
    };
    const before = (): void => {
      after();
      const { model, props, t } = latest();
      if (!root.current || model.columns.length === 0) return;
      sheet = printElement(printedGrid({
        columns: model.columns, display: model.display, subtotals: model.subtotals, titleOf: (id) => model.columnById.get(id)?.title,
        format: model.format, cellClass: props.cellClass, rowClass: props.rowClass, blank: t('grid.blank'),
      }), props.label);
      root.current.append(sheet);
      root.current.classList.add('grid--printing');
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      after();
    };
  }, []);
}
