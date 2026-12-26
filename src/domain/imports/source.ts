// Reading a source into rows of cells, finding its headers and mapping them
// to the columns of a profile: delimited text (CSV, TSV, a pasted table),
// JSON, the sheets of a workbook (F-IMP-01, R-IMP-01, C-IMP-03, C-IMP-56).
import { readInert } from '../util/inert';
import { isBlank } from '../util/text';
import { cellText, isEmptyCell, normalizeLabel, type SourceCell, type SourceSheet } from './cells';
import { DEFAULT_HEADER_SCAN, type ColumnMapping, type ImportColumnSpec, type ImportProfileSpec, type MatrixShape } from './profile';

/** The delimiter of a text: the one that splits its first lines most evenly; a tab for a pasted table. */
export function sniffDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '').slice(0, 10);
  let best = ',';
  let bestScore = 0;
  for (const candidate of ['\t', ';', ',', '|']) {
    const counts = lines.map((line) => splitDelimited(line, candidate)[0]?.length ?? 0);
    const first = counts[0] ?? 0;
    if (first < 2) continue;
    const score = counts.filter((count) => count === first).length * first;
    if (score > bestScore) { best = candidate; bestScore = score; }
  }
  return best;
}

/** The rows of a delimited text: quoted cells keep their delimiters, line breaks and doubled quotes (RFC 4180). */
export function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; } else if (char === '"') quoted = false; else cell += char;
    } else if (char === '"' && cell === '' && !wasQuoted) {
      quoted = true;
      wasQuoted = true;
    } else if (char === delimiter) {
      row.push(cell); cell = ''; wasQuoted = false;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = ''; wasQuoted = false;
    } else cell += char;
  }
  if (cell !== '' || row.length > 0 || wasQuoted) { row.push(cell); rows.push(row); }
  return rows;
}

/** A delimited text as one sheet; cells stay texts (a code keeps its zeros), empty ones are null; the apostrophe that keeps a formula inert in a file is taken off (R-IMP-24). */
export function readDelimited(name: string, text: string, delimiter: string = sniffDelimiter(text)): SourceSheet {
  const rows = splitDelimited(text, delimiter).map((row) => row.map((cell): SourceCell => (cell.trim() === '' ? null : readInert(cell))));
  return { name, rows: rows.filter((row) => row.some((cell) => cell !== null)) };
}

const scalar = (value: unknown): SourceCell => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return JSON.stringify(value);
};

/** JSON as sheets: an array of objects is one sheet; an object of arrays is one sheet per property. Null when it is neither. */
export function readJson(name: string, text: string): SourceSheet[] | null {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  const sheetOf = (sheetName: string, list: unknown[]): SourceSheet => {
    if (list.every((item) => Array.isArray(item))) return { name: sheetName, rows: (list as unknown[][]).map((row) => row.map(scalar)) };
    const headers: string[] = [];
    for (const item of list) {
      if (typeof item !== 'object' || item === null) continue;
      for (const key of Object.keys(item)) if (!headers.includes(key)) headers.push(key);
    }
    const rows = list.filter((item) => typeof item === 'object' && item !== null).map((item) => headers.map((key) => scalar((item as Record<string, unknown>)[key])));
    return { name: sheetName, rows: [headers, ...rows] };
  };
  if (Array.isArray(data)) return [sheetOf(name, data)];
  if (typeof data !== 'object' || data === null) return null;
  const sheets = Object.entries(data).filter(([, value]) => Array.isArray(value)).map(([key, value]) => sheetOf(key, value as unknown[]));
  return sheets.length > 0 ? sheets : null;
}

/** A matrix read as rows: one per filled cell under the two heading rows, the describing columns repeated. */
export function unpivot(sheet: SourceSheet, headerRow: number, shape: MatrixShape): SourceSheet {
  const groups = sheet.rows[headerRow - 1] ?? [];
  const measures = sheet.rows[headerRow] ?? [];
  const keys = measures.slice(0, shape.keyColumns).map((cell, index) => cellText(cell) || cellText(groups[index]));
  const rows: SourceCell[][] = [[...keys, shape.group, shape.measure, shape.value]];
  let group = '';
  const groupOf: string[] = [];
  for (let c = shape.keyColumns; c < Math.max(groups.length, measures.length); c++) {
    if (!isEmptyCell(groups[c])) group = cellText(groups[c]);
    groupOf[c] = group;
  }
  for (const row of sheet.rows.slice(headerRow + 1)) {
    for (let c = shape.keyColumns; c < row.length; c++) {
      if (isEmptyCell(row[c]) || isEmptyCell(measures[c])) continue;
      rows.push([...row.slice(0, shape.keyColumns), groupOf[c] ?? '', cellText(measures[c]), row[c]]);
    }
  }
  return { name: sheet.name, rows };
}

/** Every header that names a column, normalised. */
export function acceptedHeaders(column: ImportColumnSpec): string[] {
  return [column.label, ...(column.headers ?? [])].map(normalizeLabel).filter((header) => header !== '');
}

export interface HeaderMatch {
  /** 1-based row of the headers in the sheet. */
  row: number;
  /** Index of the cell that carries each column of the profile, by column key. */
  indexes: Record<string, number>;
  /** The headers of that row, as written. */
  headers: string[];
}

/** The columns of the profile found in one row of cells. */
function matchRow(cells: readonly SourceCell[], columns: readonly ImportColumnSpec[]): Record<string, number> {
  const labels = cells.map((cell) => normalizeLabel(cellText(cell)));
  const indexes: Record<string, number> = {};
  for (const column of columns) {
    const accepted = acceptedHeaders(column);
    const at = labels.findIndex((label) => label !== '' && accepted.includes(label));
    if (at >= 0) indexes[column.key] = at;
  }
  return indexes;
}

/**
 * R-IMP-01: the row of the headers is the first of the leading rows that carries every required
 * column; without one, the row that names the most columns (so the missing ones can be said).
 */
export function findHeaders(sheet: SourceSheet, profile: Pick<ImportProfileSpec, 'columns' | 'headerScanRows'>): HeaderMatch | null {
  const scan = Math.min(sheet.rows.length, profile.headerScanRows ?? DEFAULT_HEADER_SCAN);
  const required = profile.columns.filter((column) => column.required);
  let best: HeaderMatch | null = null;
  let bestCount = 0;
  for (let r = 0; r < scan; r++) {
    const cells = sheet.rows[r] ?? [];
    const indexes = matchRow(cells, profile.columns);
    const count = Object.keys(indexes).length;
    const match: HeaderMatch = { row: r + 1, indexes, headers: cells.map((cell) => cellText(cell)) };
    if (count > 0 && required.length > 0 && required.every((column) => column.key in indexes)) return match;
    if (count > bestCount) { best = match; bestCount = count; }
  }
  return best;
}

/** The sheet an import reads: the one the profile names, else the first whose leading rows carry the most columns. */
export function pickSheet(sheets: readonly SourceSheet[], profile: Pick<ImportProfileSpec, 'columns' | 'headerScanRows' | 'sheets'>): { sheet: SourceSheet; headers: HeaderMatch | null } | null {
  const named = (profile.sheets ?? []).map(normalizeLabel);
  const ordered = [...sheets.filter((sheet) => named.includes(normalizeLabel(sheet.name))), ...sheets.filter((sheet) => !named.includes(normalizeLabel(sheet.name)))];
  let best: { sheet: SourceSheet; headers: HeaderMatch | null } | null = null;
  let bestScore = -1;
  for (const sheet of ordered) {
    const headers = findHeaders(sheet, profile);
    const complete = headers !== null && profile.columns.filter((column) => column.required).every((column) => column.key in headers.indexes);
    const score = (headers ? Object.keys(headers.indexes).length : 0) + (complete ? 1000 : 0);
    if (score > bestScore) { best = { sheet, headers }; bestScore = score; }
  }
  return best;
}

/** The mapping an import starts with: what the headers say, then what the user chose last time when the file still has that header. */
export function suggestMapping(profile: Pick<ImportProfileSpec, 'columns'>, headers: HeaderMatch | null, remembered: ColumnMapping = {}): ColumnMapping {
  const mapping: ColumnMapping = {};
  const written = headers?.headers ?? [];
  for (const column of profile.columns) {
    const kept = remembered[column.key];
    const keptAt = kept === undefined ? -1 : written.findIndex((header) => normalizeLabel(header) === normalizeLabel(kept));
    if (kept === '' && column.key in remembered) mapping[column.key] = '';
    else if (keptAt >= 0 && !isBlank(kept)) mapping[column.key] = written[keptAt]!;
    else mapping[column.key] = headers && column.key in headers.indexes ? written[headers.indexes[column.key]!] ?? '' : '';
  }
  return mapping;
}

/** The required columns the mapping leaves without a header. */
export function missingColumns(profile: Pick<ImportProfileSpec, 'columns'>, mapping: ColumnMapping): ImportColumnSpec[] {
  return profile.columns.filter((column) => column.required && isBlank(mapping[column.key]));
}

/** One row of the file under the columns of the profile. */
export interface SourceRow {
  /** 1-based row in the sheet. */
  row: number;
  cells: Record<string, SourceCell>;
  /** The number the line carries in a breakdown ("1.2"), and the row of the line it stands under: null at the top, absent when the file does not say. R-IMP-24 */
  code?: string;
  above?: number | null;
}

/** The rows with a value the whole file shares, in the columns the file does not carry (`single`). R-IMP-24 */
export function withShared(rows: readonly SourceRow[], shared: Readonly<Record<string, string>>): SourceRow[] {
  return rows.map((row) => ({ ...row, cells: { ...shared, ...row.cells } }));
}

/** The rows under the headers, by column key; rows with nothing in the mapped columns are left out. */
export function mappedRows(sheet: SourceSheet, headers: HeaderMatch, mapping: ColumnMapping): SourceRow[] {
  const indexOf: Record<string, number> = {};
  for (const [key, header] of Object.entries(mapping)) {
    if (isBlank(header)) continue;
    const at = headers.headers.findIndex((written) => normalizeLabel(written) === normalizeLabel(header));
    if (at >= 0) indexOf[key] = at;
  }
  const rows: SourceRow[] = [];
  for (let r = headers.row; r < sheet.rows.length; r++) {
    const source = sheet.rows[r] ?? [];
    const cells: Record<string, SourceCell> = {};
    let filled = false;
    for (const [key, at] of Object.entries(indexOf)) {
      cells[key] = source[at] ?? null;
      if (!isEmptyCell(cells[key])) filled = true;
    }
    if (filled) rows.push({ row: r + 1, cells });
  }
  return rows;
}
