// Reads an estimate laid out as a cross table: the sheet is found by its
// labels (never by its name nor a position), the columns by the category
// above their type, the parts down to the work table, the work rows down to
// the first compilation row, then the amount tables and the totals. Every
// cell left out is told once, with its rows. Port of the Tracker's
// Imp_EceReader (R-IMP-25..31, F-IMP-05).
import { cellDisplay, cellText, isErrorCell, normalizeLabel, readCode, type SourceCell } from './cells';
import { groupedNames, quotedList, rowRanges } from './diff';
import { classifyDataCell, columnKind, isGeneralLabel, isWorkTableEnd } from './estimate';
import {
  amountOf, columnHoursTotal, emptyContent, hasCellValue, holds, hoursOf, isRequired, uniqueTypeName, columnLetters,
  type EstimateColumn, type EstimateContent, type EstimateSetup, type EstimateSheet,
} from './estimate-content';
import { addRowWithoutPart, carriesData, columnCarried, hasData, labelledRowsHold } from './estimate-rows';
import { CellIssues, addAttributeColumn, columnHasAmount, gridOf, listWarning, readTables, readWorkComments, warnUnknownColumns, type Grid } from './estimate-tables';

export type EstimateReading = { ok: true; content: EstimateContent } | { ok: false; problem: string };

class Unreadable extends Error {}

const find = (grid: Grid, wanted: string, firstRow: number, lastRow: number): { row: number; column: number } | null => {
  for (let row = Math.max(firstRow, 1); row <= Math.min(lastRow, grid.lastRow); row++) {
    for (let column = 1; column <= grid.lastColumn; column++) if (grid.label(row, column) === wanted) return { row, column };
  }
  return null;
};
const columnInRow = (grid: Grid, row: number, wanted: string): number => {
  for (let column = 1; column <= grid.lastColumn; column++) if (grid.label(row, column) === wanted) return column;
  return 0;
};

interface Reading { grid: Grid; setup: EstimateSetup; sheet: EstimateSheet; issues: CellIssues; workStart: string }

/** How a data cell reads; a total formula or an error is noted on a row that is read, a text too where a number is expected. */
function dataCell(reading: Reading, row: number, column: number, note: boolean, numberExpected: boolean): ReturnType<typeof classifyDataCell> {
  const cell = classifyDataCell(reading.grid.raw(row, column), reading.grid.formula(row, column), reading.setup.layout);
  if (note) {
    if (cell.kind === 'total') reading.issues.note('EST_ISSUE_TOTAL', row);
    else if (cell.kind === 'error') reading.issues.note('EST_ISSUE_ERROR', row);
    else if (cell.kind === 'text' && numberExpected) reading.issues.note('EST_ISSUE_TEXT', row);
  }
  return cell;
}

/** The hourly rate of a work row: the value of its cell whatever its formula (a rate is never a compilation of the file). */
function rateCell(reading: Reading, row: number, column: number, note: boolean): number | null {
  const cell = classifyDataCell(reading.grid.raw(row, column), '', reading.setup.layout);
  if (note && cell.kind === 'error') reading.issues.note('EST_ISSUE_ERROR', row);
  if (note && cell.kind === 'text') reading.issues.note('EST_ISSUE_TEXT', row);
  return cell.kind === 'number' ? cell.number : null;
}

/** R-IMP-27: every column under a category (merged across its columns, or centred across them), with its type and kind. */
function candidateColumns(reading: Reading, content: EstimateContent, categoryRow: number, typeRow: number, firstColumn: number): EstimateColumn[] {
  const { grid, setup, sheet } = reading;
  const merges = sheet.layout?.merges ?? [];
  const centered = new Set(sheet.layout?.centered ?? []);
  const categoryAt = (column: number): string => {
    const area = merges.find(([top, left, bottom, right]) => categoryRow >= top! && categoryRow <= bottom! && column >= left! && column <= right!);
    return area ? grid.text(area[0]!, area[1]!) : grid.text(categoryRow, column);
  };
  const result: EstimateColumn[] = [];
  const orphans: Array<{ column: number; type: string }> = [];
  let carried = '';
  let lastCategoryColumn = 0;
  let lastKind: EstimateColumn['kind'] = 'hoursPerPart';
  for (let column = firstColumn; column <= grid.lastColumn; column++) {
    let category = categoryAt(column);
    const isCentered = centered.has(`${categoryRow},${column}`);
    if (category !== '') carried = isCentered ? category : '';
    else if (isCentered && carried !== '') category = carried;
    else carried = '';
    const type = grid.text(typeRow, column);
    if (category !== '') {
      lastKind = columnKind(category, setup.layout);
      result.push({ index: column, category, type, kind: lastKind, generated: false });
      lastCategoryColumn = column;
    } else if (type !== '') orphans.push({ column, type });
  }
  const kept: Array<[string, string]> = [];
  for (const orphan of orphans) {
    if (orphan.column < lastCategoryColumn) kept.push(['', orphan.type]);
    else if (lastKind === 'attribute') content.unknownInfo.push(orphan.type);
  }
  if (kept.length > 0) content.warnings.push(listWarning(setup, 'EST_ORPHAN_COLUMNS', kept.length, groupedNames(kept)));
  return result;
}

/** The cells of a row of the parts table: file column -> number, or text (an attribute typed as text keeps its text). */
function rowValues(reading: Reading, candidates: readonly EstimateColumn[], row: number, note: boolean): Record<number, SourceCell> {
  const values: Record<number, SourceCell> = {};
  for (const column of candidates) {
    const cell = dataCell(reading, row, column.index, note, column.kind === 'amount');
    const raw = reading.grid.raw(row, column.index);
    if (cell.kind === 'number') values[column.index] = column.kind === 'attribute' && typeof raw === 'string' ? raw : cell.number;
    else if (cell.kind === 'text' && hasCellValue(raw)) values[column.index] = raw;
  }
  return values;
}

/** R-IMP-29: the work table stops at its first compilation row; a row with a rate is a work row whatever its label. */
function lastWorkRow(reading: Reading, partColumn: number, rateColumn: number, firstWorkRow: number): number {
  for (let row = Math.max(firstWorkRow, 1); row <= reading.grid.lastRow; row++) {
    if (isWorkTableEnd(reading.grid.text(row, partColumn), reading.setup.layout) && rateCell(reading, row, rateColumn, false) === null) return row - 1;
  }
  return reading.grid.lastRow;
}

/** R-IMP-28: the part rows stop at the end marker, else just above the work table; never below it. */
function lastPartRow(reading: Reading, typeRow: number, partColumn: number): number {
  const { grid, setup } = reading;
  let last = grid.lastRow;
  const work = find(grid, reading.workStart, typeRow + 1, grid.lastRow);
  if (work) last = work.row - 1;
  const marker = normalizeLabel(setup.layout.markers.partsEnd);
  for (let row = typeRow + 1; row <= grid.lastRow; row++) {
    if (grid.label(row, partColumn) === marker) { if (row - 1 < last) last = row - 1; break; }
  }
  return last;
}

function readPartRows(reading: Reading, content: EstimateContent, candidates: readonly EstimateColumn[], typeRow: number, partColumn: number): void {
  const { grid, setup } = reading;
  const refused = new Map<string, { rows: number[]; values: string[] }>();
  for (let row = typeRow + 1; row <= lastPartRow(reading, typeRow, partColumn); row++) {
    const raw = grid.raw(row, partColumn);
    const errorCell = isErrorCell(raw);
    const code = readCode(grid.value(row, partColumn));
    let refusal = code.ok ? '' : code.problem;
    const part = code.ok ? code.code : '';
    // R-IMP-31: an error in the part number cell of a row with data.
    if (errorCell && hasData(candidates, rowValues(reading, candidates, row, false))) refusal = setup.say('EST_REFUSED_ERROR');
    if (refusal !== '') {
      const entry = refused.get(refusal) ?? { rows: [], values: [] };
      entry.rows.push(row);
      entry.values.push(cellDisplay(raw));
      refused.set(refusal, entry);
    } else if (part !== '' && !isGeneralLabel(part, setup.layout)) {
      content.partRows.push({ label: part, row, values: rowValues(reading, candidates, row, true) });
    } else if (!errorCell) {
      // A row without part: a labelled one is read as a part row was; a blank one quietly, aloud when it carries a check or an amount.
      let values = rowValues(reading, candidates, row, part !== '');
      if (part === '' && carriesData(candidates, values)) values = rowValues(reading, candidates, row, true);
      addRowWithoutPart(content, candidates, part, row, values);
    }
  }
  for (const [reason, entry] of refused) {
    const params = { sheet: content.sheetName, reason, values: quotedList(entry.values, 5), row: entry.rows[0], rows: rowRanges(entry.rows), count: entry.rows.length };
    content.warnings.push(setup.say(entry.rows.length === 1 ? 'EST_REFUSED_NUMBER_ONE' : 'EST_REFUSED_NUMBER_MANY', params));
  }
}

const carriesHours = (column: EstimateColumn): boolean => column.kind === 'hoursPerPart' || column.kind === 'genericHours';

function readWorkRows(reading: Reading, content: EstimateContent, candidates: readonly EstimateColumn[], headerRow: number, partColumn: number, rateColumn: number): void {
  const { grid } = reading;
  let category = '';
  for (let row = headerRow + 1; row <= lastWorkRow(reading, partColumn, rateColumn, headerRow + 1); row++) {
    const label = grid.text(row, partColumn);
    if (label === '') continue;
    // A row without rate whose hours are all formulas is a category row with its subtotals: never read nor told.
    const typedHours = candidates.some((column) => {
      if (!carriesHours(column) || grid.formula(row, column.index) !== '') return false;
      const cell = dataCell(reading, row, column.index, false, true);
      return cell.kind === 'number' && cell.number !== 0;
    });
    if (rateCell(reading, row, rateColumn, false) === null && !typedHours) { category = label; continue; }
    const rate = rateCell(reading, row, rateColumn, true);
    const hours: Record<number, number> = {};
    for (const column of candidates) {
      if (!carriesHours(column)) continue;
      const cell = dataCell(reading, row, column.index, true, true);
      if (cell.kind === 'number') hours[column.index] = cell.number;
    }
    content.workRows.push({ category, type: label, rate, row, hours });
  }
}

/** The rule that numbered the columns without a name: a value in a part row (attribute, amount), hours on a work row, a part checked. */
function legacyHasData(content: EstimateContent, column: EstimateColumn): boolean {
  const { index, kind } = column;
  if (labelledRowsHold(content, index, kind)) return true;
  if ((kind === 'attribute' || kind === 'amount') && content.partRows.some((row) => holds(row, index))) return true;
  if (content.workRows.some((work) => hoursOf(work, index) !== 0)) return true;
  return kind === 'hoursPerPart' && content.partRows.some((row) => isRequired(row, index));
}

/** R-IMP-27: a column is kept when it carries data. */
export function columnHasData(content: EstimateContent, column: EstimateColumn, withBlankRows = true): boolean {
  const { index, kind } = column;
  if (columnHasAmount(content, index) || columnCarried(content, column, withBlankRows)) return true;
  if (kind === 'attribute') { if (content.partRows.some((row) => holds(row, index))) return true; }
  else if (kind === 'amount') { if (content.partRows.some((row) => amountOf(row, index) !== 0)) return true; }
  // A generic column whose hours add up to 0 is not imported.
  else if (kind === 'genericHours') return columnHoursTotal(content, index) !== 0;
  if (content.workRows.some((work) => hoursOf(work, index) !== 0)) return true;
  return kind === 'hoursPerPart' && content.partRows.some((row) => isRequired(row, index));
}

/** R-IMP-27: the columns kept: a column without a name gets one (the numbers of the earlier rule first), duplicate names are told apart. */
function finalizeColumns(content: EstimateContent, setup: EstimateSetup, candidates: readonly EstimateColumn[]): void {
  const used = new Set<string>();
  const numbers = new Map<number, number>();
  let generated = 0;
  for (const column of candidates) if (column.type === '' && legacyHasData(content, column)) numbers.set(column.index, ++generated);
  for (const column of candidates) if (column.type === '' && !numbers.has(column.index) && columnHasData(content, column, false)) numbers.set(column.index, ++generated);
  const name = (n: number): string => `${setup.generatedPrefix}${n}]`;
  const skipped: Array<[string, string]> = [];
  const unnamed: Array<[string, string]> = [];
  const renamed: Array<[string, string]> = [];
  for (const column of candidates) {
    if (column.kind === 'attribute') { addAttributeColumn(content, setup, column, columnHasData(content, column)); continue; }
    if (columnHasData(content, column)) {
      let type = column.type;
      const wasGenerated = type === '';
      if (wasGenerated) {
        type = name(numbers.get(column.index) ?? ++generated);
        unnamed.push([column.category, type]);
      }
      const unique = uniqueTypeName(used, column.category, type);
      if (unique !== type) renamed.push([column.category, setup.say('EST_RENAMED', { from: type, to: unique })]);
      content.columns.push({ ...column, type: unique, generated: wasGenerated });
    } else if (column.type !== '') {
      skipped.push([column.category, column.type]);
      content.emptyColumns.push({ ...column, generated: false });
    } else if (numbers.has(column.index)) {
      // A column without a name that had data by the earlier rule and has none now: told, kept aside under the name it had.
      skipped.push([column.category, setup.say('EST_NO_NAME_COLUMN', { letters: columnLetters(column.index) })]);
      content.emptyColumns.push({ ...column, type: name(numbers.get(column.index)!), generated: true });
    }
  }
  const warn = (lead: string, pairs: Array<[string, string]>): void => {
    if (pairs.length > 0) content.warnings.push(listWarning(setup, lead, pairs.length, groupedNames(pairs)));
  };
  warn('EST_SKIPPED_COLUMNS', skipped);
  warn('EST_UNNAMED_COLUMNS', unnamed);
  warn('EST_DUPLICATE_NAMES', renamed);
  warnUnknownColumns(content, setup);
}

function validateContent(content: EstimateContent, setup: EstimateSetup, workStart: string): void {
  if (content.columns.length === 0) throw new Unreadable(setup.say('EST_NO_COLUMN'));
  if (content.workRows.length === 0) throw new Unreadable(setup.say('EST_NO_WORK_ROW', { header: workStart }));
  if (content.partRows.length === 0 && content.generalRows.length === 0) content.warnings.push(setup.say('EST_NO_PART'));
  const hoursNoParts: Array<[string, string]> = [];
  const partsNoHours: Array<[string, string]> = [];
  for (const column of content.columns) {
    if (column.kind !== 'hoursPerPart') continue;
    const withHours = content.workRows.some((work) => hoursOf(work, column.index) !== 0);
    const withParts = [...content.partRows, ...content.generalRows].some((row) => isRequired(row, column.index));
    if (withHours && !withParts) hoursNoParts.push([column.category, column.type]);
    else if (withParts && !withHours) partsNoHours.push([column.category, column.type]);
  }
  const noRate: Array<[string, string]> = [];
  const zeroRate: Array<[string, string]> = [];
  for (const work of content.workRows) {
    if (!Object.values(work.hours).some((hours) => hours !== 0)) continue;
    if (work.rate === null) noRate.push([work.category, work.type]);
    else if (work.rate === 0) zeroRate.push([work.category, setup.say('EST_ROW_SUFFIX', { type: work.type, row: work.row })]);
  }
  const warn = (lead: string, pairs: Array<[string, string]>): void => {
    if (pairs.length > 0) content.warnings.push(listWarning(setup, lead, pairs.length, groupedNames(pairs)));
  };
  warn('EST_HOURS_NO_PARTS', hoursNoParts);
  warn('EST_PARTS_NO_HOURS', partsNoHours);
  warn('EST_NO_RATE', noRate);
  warn('EST_ZERO_RATE', zeroRate);
}

function extractSheet(sheet: EstimateSheet, fileName: string, setup: EstimateSetup, typeRow: number, partColumn: number): EstimateContent {
  const grid = gridOf(sheet);
  const { markers } = setup.layout;
  const workStart = normalizeLabel(markers.workStart);
  const reading: Reading = { grid, setup, sheet, issues: new CellIssues(), workStart };
  const content = emptyContent(fileName, sheet.name);
  if (typeRow - 1 < 1) throw new Unreadable(setup.say('EST_NO_CATEGORY_ROW'));
  const headers = markers.topHeaders.map((header) => normalizeLabel(header));
  const rateColumn = columnInRow(grid, typeRow, headers[0] ?? '');
  // The first activity column follows the last known header of the top table.
  const firstColumn = Math.max(partColumn, ...headers.map((header) => columnInRow(grid, typeRow, header))) + 1;
  const candidates = candidateColumns(reading, content, typeRow - 1, typeRow, firstColumn);
  readPartRows(reading, content, candidates, typeRow, partColumn);
  const work = find(grid, workStart, typeRow + 1, grid.lastRow);
  if (!work) throw new Unreadable(setup.say('EST_NO_WORK_HEADER', { header: workStart }));
  if (rateColumn <= 0) throw new Unreadable(setup.say('EST_NO_RATE_COLUMN', { header: headers[0] ?? '' }));
  readWorkRows(reading, content, candidates, work.row, partColumn, rateColumn);
  const lastWork = lastWorkRow(reading, partColumn, rateColumn, work.row + 1);
  readTables(content, grid, setup, candidates, partColumn, work.row + 1, lastWork + 1, work.column);
  readWorkComments(content, grid, setup, partColumn, work.row, lastWork);
  finalizeColumns(content, setup, candidates);
  validateContent(content, setup, workStart);
  reading.issues.report(content, setup, ['EST_ISSUE_TOTAL', 'EST_ISSUE_ERROR', 'EST_ISSUE_TEXT']);
  return content;
}

/** R-IMP-25, R-IMP-26: the sheets that hold the layout, the visible ones first; the first that gives data is read. */
export function readEstimate(sheets: readonly EstimateSheet[], fileName: string, setup: EstimateSetup): EstimateReading {
  const { markers } = setup.layout;
  const parts = normalizeLabel(markers.parts);
  const workStart = normalizeLabel(markers.workStart);
  const matches: Array<{ sheet: EstimateSheet; typeRow: number; partColumn: number }> = [];
  for (const sheet of sheets) {
    const grid = gridOf(sheet);
    if (grid.lastRow === 0 || grid.lastColumn === 0) continue;
    const header = find(grid, parts, 1, Math.min(markers.headerScanRows, grid.lastRow));
    if (header && find(grid, workStart, header.row, grid.lastRow)) matches.push({ sheet, typeRow: header.row, partColumn: header.column });
  }
  matches.sort((a, b) => Number(a.sheet.layout?.hidden === true) - Number(b.sheet.layout?.hidden === true));
  if (matches.length === 0) return { ok: false, problem: setup.say('EST_NO_LAYOUT', { parts, work: workStart }) };
  let content: EstimateContent | null = null;
  let firstProblem = '';
  for (const match of matches) {
    if (content) break;
    try {
      content = extractSheet(match.sheet, fileName, setup, match.typeRow, match.partColumn);
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      if (firstProblem === '') firstProblem = matches.length > 1 ? setup.say('EST_SHEET_PREFIX', { sheet: match.sheet.name, text: error.message }) : error.message;
    }
  }
  if (!content) return { ok: false, problem: firstProblem };
  if (matches.length > 1) content.warnings.push(setup.say('EST_SEVERAL_SHEETS', { sheets: matches.map((match) => match.sheet.name).join(', '), sheet: content.sheetName }));
  return { ok: true, content };
}

export { cellText };
