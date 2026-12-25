// What an estimate sheet says under its work table: the tables of amounts
// (a labelled row opens one, a "Total" row or the next table closes it), the
// totals of the file found by their label, the comments of the work table;
// and how an attribute column is filed. Nothing sits at a fixed position.
// Port of the Tracker's Imp_EceAmounts and of the reading half of
// Imp_EceInfo (R-IMP-30, R-IMP-48, C-IMP-20).
import { cellText, isErrorCell, normalizeLabel, type SourceCell } from './cells';
import { rowRanges } from './diff';
import { classifyDataCell, endsAmountTable, fileTotalKind, sectionCostCategory } from './estimate';
import { columnLetters, isNumberCell, numberOfCell, type EstimateColumn, type EstimateContent, type EstimateSetup, type EstimateSheet } from './estimate-content';
import { attributeTarget } from './estimate-seed';

/** The cells of a sheet by their row and column, from 1. */
export interface Grid {
  lastRow: number;
  lastColumn: number;
  /** The value as it is, an error included. */
  raw(row: number, column: number): SourceCell;
  /** The value, nothing for an error. */
  value(row: number, column: number): SourceCell;
  formula(row: number, column: number): string;
  text(row: number, column: number): string;
  label(row: number, column: number): string;
}

export function gridOf(sheet: EstimateSheet): Grid {
  const lastRow = sheet.rows.length;
  const lastColumn = sheet.rows.reduce((max, row) => Math.max(max, row?.length ?? 0), 0);
  const raw = (row: number, column: number): SourceCell => (row < 1 || column < 1 ? null : sheet.rows[row - 1]?.[column - 1] ?? null);
  const value = (row: number, column: number): SourceCell => (isErrorCell(raw(row, column)) ? null : raw(row, column));
  const formulas = sheet.layout?.formulas ?? {};
  return {
    lastRow, lastColumn, raw, value,
    formula: (row, column) => {
      const text = formulas[`${row},${column}`] ?? '';
      return text.startsWith('=') ? text : '';
    },
    text: (row, column) => cellText(value(row, column)),
    label: (row, column) => normalizeLabel(cellText(value(row, column))),
  };
}

/** Notes of the cells not read, per reason: its rows (each once, ascending) and its cells. */
export class CellIssues {
  private readonly rows = new Map<string, number[]>();
  private readonly cells = new Map<string, number>();

  note(reason: string, row: number): void {
    const list = this.rows.get(reason) ?? [];
    if (list[list.length - 1] !== row) list.push(row);
    this.rows.set(reason, list);
    this.cells.set(reason, (this.cells.get(reason) ?? 0) + 1);
  }

  /** One warning per reason, in the order given. */
  report(content: EstimateContent, setup: EstimateSetup, reasons: readonly string[]): void {
    for (const reason of reasons) {
      const rows = this.rows.get(reason);
      if (!rows || rows.length === 0) continue;
      const params = { sheet: content.sheetName.trim(), reason: setup.say(reason), cells: this.cells.get(reason) ?? 0, row: rows[0], rows: rowRanges(rows) };
      content.warnings.push(setup.say(rows.length === 1 ? 'EST_CELL_ISSUE_ONE' : 'EST_CELL_ISSUE_MANY', params));
    }
  }
}

/** "<lead> (3): Engineering: Design, Analysis; Quality: FAI." */
export function listWarning(setup: EstimateSetup, lead: string, count: number, names: string): string {
  return setup.say('EST_LIST', { lead: setup.say(lead), count, names });
}

const numberIn = (grid: Grid, setup: EstimateSetup, row: number, column: number, withFormula = true): number | null => {
  const cell = classifyDataCell(grid.raw(row, column), withFormula ? grid.formula(row, column) : '', setup.layout);
  return cell.kind === 'number' ? cell.number : null;
};

/** True when an activity column of the row holds a number other than 0 that is no total formula (typed: a constant only). */
function rowAmount(grid: Grid, setup: EstimateSetup, candidates: readonly EstimateColumn[], row: number, typedOnly: boolean): boolean {
  return candidates.some((column) => {
    if (column.kind === 'attribute') return false;
    if (typedOnly && grid.formula(row, column.index) !== '') return false;
    const number = numberIn(grid, setup, row, column.index);
    return number !== null && number !== 0;
  });
}

/** R-IMP-30: the totals of the file, by kind; the first of a kind wins, read by its value whatever its formula. */
function readTotals(content: EstimateContent, grid: Grid, setup: EstimateSetup, labelColumn: number, firstRow: number, totalColumn: number): void {
  if (totalColumn < 1) return;
  for (let row = Math.max(firstRow, 1); row <= grid.lastRow; row++) {
    const kind = fileTotalKind(grid.text(row, labelColumn), setup.layout);
    if (kind === '' || content.fileTotals[kind]) continue;
    const amount = numberIn(grid, setup, row, totalColumn, false);
    if (amount !== null) content.fileTotals[kind] = { label: grid.text(row, labelColumn), amount };
  }
}

/** R-IMP-30: the tables of amounts from firstTableRow on, each read once, and the totals from firstTotalRow on. */
export function readTables(
  content: EstimateContent, grid: Grid, setup: EstimateSetup, candidates: readonly EstimateColumn[],
  labelColumn: number, firstTotalRow: number, firstTableRow: number, totalColumn: number,
): void {
  readTotals(content, grid, setup, labelColumn, firstTotalRow, totalColumn);
  const seen = new Set<string>();
  const issues = new CellIssues();
  let row = Math.max(firstTableRow, 1);
  while (row <= grid.lastRow) {
    const section = sectionCostCategory(grid.text(row, labelColumn), setup.layout);
    if (section === '' || seen.has(section)) { row += 1; continue; }
    seen.add(section);
    const sectionLabel = grid.text(row, labelColumn);
    for (row += 1; row <= grid.lastRow; row++) {
      const label = grid.text(row, labelColumn);
      if (endsAmountTable(label, rowAmount(grid, setup, candidates, row, true), setup.layout)) break;
      if (label === '') {
        if (rowAmount(grid, setup, candidates, row, false)) issues.note('EST_ISSUE_NO_LABEL', row);
        continue;
      }
      const amounts: Record<number, number> = {};
      for (const column of candidates) {
        if (column.kind === 'attribute') continue;
        const raw = grid.raw(row, column.index);
        const cell = classifyDataCell(raw, grid.formula(row, column.index), setup.layout);
        if (cell.kind === 'number') { if (cell.number !== 0) amounts[column.index] = cell.number; }
        else if (cell.kind === 'error' || cell.kind === 'text') issues.note('EST_ISSUE_AMOUNT', row);
        // A compilation of the parts is expected in an amount column; elsewhere a total typed as an amount is told.
        else if (cell.kind === 'total' && column.kind !== 'amount' && isNumberCell(raw) && numberOfCell(raw) !== 0) issues.note('EST_ISSUE_AMOUNT_TOTAL', row);
      }
      if (Object.keys(amounts).length > 0) content.amountRows.push({ cost: section, section: sectionLabel, label, row, amounts });
    }
  }
  issues.report(content, setup, ['EST_ISSUE_AMOUNT', 'EST_ISSUE_AMOUNT_TOTAL', 'EST_ISSUE_NO_LABEL']);
}

export const columnHasAmount = (content: EstimateContent, column: number): boolean =>
  content.amountRows.some((row) => Object.prototype.hasOwnProperty.call(row.amounts, column));

/** R-IMP-48: the comments of the work table: the column its header row titles "Comments", read on every row up to lastRow. */
export function readWorkComments(content: EstimateContent, grid: Grid, setup: EstimateSetup, labelColumn: number, headerRow: number, lastRow: number): void {
  if (headerRow < 1 || headerRow > grid.lastRow) return;
  const wanted = setup.layout.markers.comments.map((title) => normalizeLabel(title));
  let commentColumn = 0;
  for (let column = 1; column <= grid.lastColumn && commentColumn === 0; column++) {
    if (column !== labelColumn && wanted.includes(grid.label(headerRow, column))) commentColumn = column;
  }
  if (commentColumn === 0) return;
  content.hasWorkComments = true;
  for (let row = headerRow + 1; row <= Math.min(lastRow, grid.lastRow); row++) {
    const comment = grid.text(row, commentColumn);
    if (comment !== '') content.workComments.push({ row, label: grid.text(row, labelColumn), comment });
  }
}

/** R-IMP-48: files an attribute column: one the workspace has a field for and that holds a value is read; any other is named once. */
export function addAttributeColumn(content: EstimateContent, setup: EstimateSetup, column: EstimateColumn, hasData: boolean): void {
  const title = column.type.trim();
  if (title !== '') content.emptyColumns.push({ ...column, type: title, generated: false });
  if (attributeTarget(title, setup.attributes)) {
    if (hasData) content.infoColumns.push({ ...column, type: title, generated: false });
  } else if (title !== '') content.unknownInfo.push(title);
  else if (hasData) content.unknownInfo.push(setup.say('EST_NO_NAME_COLUMN', { letters: columnLetters(column.index) }));
}

/** One warning for the attribute columns the workspace has no field for. */
export function warnUnknownColumns(content: EstimateContent, setup: EstimateSetup): void {
  if (content.unknownInfo.length === 0) return;
  content.warnings.push(setup.say('EST_UNKNOWN_INFO', { count: content.unknownInfo.length, names: content.unknownInfo.join(', ') }));
}
