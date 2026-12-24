// The file of a project archive (R-IMP-82, R-IMP-83, R-IMP-86), ported from
// the Tracker's Dom_Archive: a JSON document that names its format, its
// project and its tables — each a name, its columns and its rows of cells.
// The same document serves every pack: the pack names the format, the table
// of the projects and the column of their number.
import { parseDate } from '../util/dates';
import { numberText } from '../util/numbers';
import { clean, isBlank, normalizeCode } from '../util/text';

export const FORMAT_VERSION = 1;
export const FILE_EXTENSION = '.json';
/** R-IMP-83: an archive file never grows beyond this. */
export const MAX_ARCHIVE_BYTES = 200_000_000;
/** R-IMP-83: the names tried for one day before giving up. */
export const MAX_NAME_ATTEMPTS = 99;

export interface ArchiveTable {
  name: string;
  columns: string[];
  rows: unknown[][];
}

export interface ArchiveDocument {
  format: string;
  formatVersion: number;
  schemaVersion: number;
  projectNumber: string;
  projectId: string;
  projectName: string;
  archivedOn: string;
  archivedBy: string;
  sourceWorkbook: string;
  addinVersion: string;
  tables: ArchiveTable[];
  /** The files of the project carried beside the document (their filed paths). */
  files?: string[];
}

/** What a pack says of the shape of its archives. */
export interface ArchiveShape {
  format: string;
  /** How the format is named in the messages: "a Tracker project archive". */
  formatLabel: string;
  projectTable: string;
  numberColumn: string;
  /** The word for the application in the messages: "add-in", "application". */
  product: string;
}

const BAD_FILE_CHARACTERS = '\\/:*?"<>|';
const MAX_STEM_LENGTH = 80;

/** R-IMP-83: the stem of the file: the project number, else its id, without what a file name refuses. */
export function fileStem(projectNumber: unknown, projectId: unknown): string {
  const source = clean(projectNumber) || clean(projectId);
  let result = '';
  for (const ch of source) result += BAD_FILE_CHARACTERS.includes(ch) || ch.charCodeAt(0) < 32 ? '_' : ch;
  result = result.replace(/[. ]+$/, '').trim().slice(0, MAX_STEM_LENGTH);
  return result.length === 0 ? 'project' : result;
}

/** R-IMP-83: `<stem>-<yyyy-mm-dd>.json`, then `-2`, `-3`… when the name is taken. */
export function fileName(stem: string, day: string, attempt: number, extension = FILE_EXTENSION): string {
  return `${stem}-${day}${attempt > 1 ? `-${attempt}` : ''}${extension}`;
}

/** The first free name of the day, null after 99 attempts. */
export function freeFileName(stem: string, day: string, taken: (name: string) => boolean, extension = FILE_EXTENSION): string | null {
  for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt += 1) {
    const name = fileName(stem, day, attempt, extension);
    if (!taken(name)) return name;
  }
  return null;
}

export type CellType = 'text' | 'number' | 'date' | 'bool' | 'id';

/** An ISO date, or a date and time to the millisecond, without zone (Dom_Archive.IsoText). */
export function isoText(stamp: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?)?/.exec(stamp.trim());
  if (!match) return '';
  const [, day, time, fraction] = match;
  if (!time || (time === '00:00:00' && !Number(fraction ?? 0))) return day!;
  const millis = (fraction ?? '').padEnd(3, '0').slice(0, 3);
  return `${day}T${time}${Number(millis) ? `.${millis}` : ''}`;
}

/** True for an ISO date, or date and time with a sound fraction (Dom_Archive.TryParseIsoText). */
export function isIsoText(text: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?)?Z?$/.exec(text.trim());
  if (!match || !parseDate(match[1])) return false;
  return match[2] === undefined || (Number(match[2]) < 24 && Number(match[3]) < 60 && Number(match[4]) < 60);
}

/**
 * The cell of an archive for a stored value, by the type of its column (Dom_Archive.CellJson):
 * a date as ISO text, a number of a text or id column as text, anything else as it is; no value is null.
 */
export function cellOf(value: unknown, type: CellType): string | number | boolean | null {
  if (value === null || value === undefined || typeof value === 'object') return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return type === 'text' || type === 'id' ? numberText(value) : value;
  }
  const text = String(value);
  if (type === 'date' && isIsoText(text)) return isoText(text);
  return text;
}

/**
 * The value of a cell read back (Dom_Archive.CellValue): a number of a text or id column is its
 * text, an ISO text of a date column the date (and time), a text that is no date stays a text.
 */
export function valueOf(cell: unknown, type: CellType): unknown {
  if (typeof cell === 'boolean') return cell;
  if (typeof cell === 'number') return type === 'text' || type === 'id' ? numberText(cell) : cell;
  if (typeof cell !== 'string') return undefined;
  return type === 'date' && isIsoText(cell) ? isoText(cell) : cell;
}

/** A text as a JSON string, every character beyond ASCII written as an escape (Dom_Json.Quote): the file reads the same everywhere. */
export function quoteJson(text: string): string {
  return JSON.stringify(text).replace(/[\u007f-\uffff]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

const cellText = (cell: unknown): string => (typeof cell === 'string' ? quoteJson(cell) : JSON.stringify(cell ?? null));
/** The cells of a row, or the names of the columns, as one line (Dom_Archive.RowText). */
export const rowText = (cells: readonly unknown[]): string => `[${cells.map(cellText).join(', ')}]`;

/** The archive as the text of its file: one row per line, the tables in their order. */
export function documentText(doc: ArchiveDocument): string {
  const members: [string, string][] = [
    ['format', quoteJson(doc.format)], ['formatVersion', String(doc.formatVersion)], ['schemaVersion', String(doc.schemaVersion)],
    ['projectNumber', quoteJson(doc.projectNumber)], ['projectId', quoteJson(doc.projectId)],
    ['projectName', quoteJson(doc.projectName)], ['archivedOn', quoteJson(doc.archivedOn)],
    ['archivedBy', quoteJson(doc.archivedBy)], ['sourceWorkbook', quoteJson(doc.sourceWorkbook)],
    ['addinVersion', quoteJson(doc.addinVersion)],
  ];
  if (doc.files && doc.files.length > 0) members.push(['files', rowText(doc.files)]);
  const tables = doc.tables.map((table) => {
    const rows = table.rows.length === 0 ? '[]' : `[\r\n        ${table.rows.map(rowText).join(',\r\n        ')}\r\n      ]`;
    return `    {\r\n      "name": ${quoteJson(table.name)},\r\n      "columns": ${rowText(table.columns)},\r\n      "rows": ${rows}\r\n    }`;
  });
  members.push(['tables', tables.length === 0 ? '[]' : `[\r\n${tables.join(',\r\n')}\r\n  ]`]);
  return `{\r\n  ${members.map(([key, text]) => `"${key}": ${text}`).join(',\r\n  ')}\r\n}\r\n`;
}

export interface DocumentIssue {
  code: string;
  params?: Record<string, unknown>;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

function wholeNumberIssue(doc: Record<string, unknown>, member: string): DocumentIssue | null {
  if (!(member in doc)) return { code: 'ARCHIVE_MEMBER_MISSING', params: { member } };
  const value = doc[member];
  if (typeof value !== 'number') return { code: 'ARCHIVE_MEMBER_NOT_NUMBER', params: { member } };
  return !Number.isInteger(value) || value < 1 || value > 100000 ? { code: 'ARCHIVE_MEMBER_NOT_WHOLE', params: { member } } : null;
}

function tableIssue(item: unknown, position: number, names: Set<string>): DocumentIssue | null {
  if (!isObject(item)) return { code: 'ARCHIVE_TABLE_NOT_OBJECT', params: { position } };
  const table = typeof item.name === 'string' ? item.name.trim() : '';
  if (table.length === 0) return { code: 'ARCHIVE_TABLE_NO_NAME', params: { position } };
  if (names.has(table.toLowerCase())) return { code: 'ARCHIVE_TABLE_TWICE', params: { table } };
  names.add(table.toLowerCase());
  const columns = item.columns;
  if (!Array.isArray(columns)) return { code: 'ARCHIVE_NO_COLUMN_LIST', params: { table } };
  if (columns.length === 0) return { code: 'ARCHIVE_NO_COLUMN', params: { table } };
  const seen = new Set<string>();
  for (const column of columns) {
    if (typeof column !== 'string') return { code: 'ARCHIVE_COLUMN_NOT_NAME', params: { table } };
    if (column.trim().length === 0) return { code: 'ARCHIVE_COLUMN_BLANK', params: { table } };
    if (seen.has(column.trim().toLowerCase())) return { code: 'ARCHIVE_COLUMN_TWICE', params: { table, column } };
    seen.add(column.trim().toLowerCase());
  }
  if (!Array.isArray(item.rows)) return { code: 'ARCHIVE_NO_ROW_LIST', params: { table } };
  for (let r = 0; r < item.rows.length; r += 1) {
    const row: unknown = item.rows[r];
    if (!Array.isArray(row)) return { code: 'ARCHIVE_ROW_NOT_LIST', params: { table, row: r + 1 } };
    if (row.length !== columns.length) return { code: 'ARCHIVE_ROW_LENGTH', params: { table, row: r + 1, cells: row.length, columns: columns.length } };
    if (row.some((cell) => typeof cell === 'object' && cell !== null)) return { code: 'ARCHIVE_CELL_NOT_VALUE', params: { table, row: r + 1 } };
  }
  return null;
}

/**
 * R-IMP-86: why a parsed file is not a usable archive of this pack; null when it is. The checks
 * and their order are those of Dom_Archive.DocumentProblem.
 */
export function documentIssue(doc: unknown, shape: ArchiveShape): DocumentIssue | null {
  if (!isObject(doc)) return { code: 'ARCHIVE_NOT_OBJECT' };
  if (typeof doc.format !== 'string') return { code: 'ARCHIVE_NO_FORMAT' };
  if (doc.format !== shape.format) return { code: 'ARCHIVE_OTHER_FORMAT', params: { format: doc.format } };
  const number = wholeNumberIssue(doc, 'formatVersion') ?? wholeNumberIssue(doc, 'schemaVersion');
  if (number) return number;
  if ((doc.formatVersion as number) > FORMAT_VERSION) return { code: 'ARCHIVE_NEWER_FORMAT', params: { version: doc.formatVersion } };
  const projectNumber = typeof doc.projectNumber === 'string' ? doc.projectNumber.trim() : '';
  if (projectNumber.length === 0) return { code: 'ARCHIVE_NO_PROJECT' };
  if (!Array.isArray(doc.tables)) return { code: 'ARCHIVE_NO_TABLES' };
  const names = new Set<string>();
  let projectTable: ArchiveTable | undefined;
  for (let i = 0; i < doc.tables.length; i += 1) {
    const issue = tableIssue(doc.tables[i], i + 1, names);
    if (issue) return issue;
    const table = doc.tables[i] as ArchiveTable;
    if (sameName(table.name, shape.projectTable)) projectTable = table;
  }
  if (!projectTable) return { code: 'ARCHIVE_NO_PROJECT_TABLE' };
  if (projectTable.rows.length !== 1) return { code: 'ARCHIVE_PROJECT_ROWS' };
  const at = projectTable.columns.findIndex((column) => sameName(column, shape.numberColumn));
  if (at < 0) return { code: 'ARCHIVE_NO_NUMBER_COLUMN' };
  if (normalizeCode(projectTable.rows[0]![at]) !== normalizeCode(projectNumber)) return { code: 'ARCHIVE_OTHER_PROJECT', params: { number: projectNumber } };
  return null;
}

/** Set_Archive.ReadTextFile (R-GAP-03, C-GAP-02): a file without a byte, or beyond the largest archive, is not read. */
export function fileSizeIssue(bytes: number): DocumentIssue | null {
  if (bytes <= 0) return { code: 'ARCHIVE_FILE_EMPTY' };
  return bytes > MAX_ARCHIVE_BYTES ? { code: 'ARCHIVE_FILE_TOO_LARGE' } : null;
}

/** R-IMP-87: an archive of a newer schema than the application knows is refused. */
export function newerSchemaIssue(fileSchema: number, appSchema: number): DocumentIssue | null {
  return fileSchema > appSchema ? { code: 'ARCHIVE_NEWER_SCHEMA', params: { file: fileSchema, app: appSchema } } : null;
}

export const rowCountOf = (doc: Pick<ArchiveDocument, 'tables'>): number => doc.tables.reduce((sum, table) => sum + table.rows.length, 0);

/** "P1 - Name (COMPLETED)", or "P1 (deleted on 2026-11-23 by Ann)" (Dom_Archive.ChoiceLabel). */
export function choiceLabel(projectNumber: unknown, projectName: unknown, status: unknown, deletedPhrase: string): string {
  let label = clean(projectNumber);
  if (!isBlank(projectName)) label += ` - ${clean(projectName)}`;
  if (deletedPhrase.length > 0) return `${label} (${deletedPhrase})`;
  return isBlank(status) ? label : `${label} (${clean(status).toUpperCase()})`;
}

/** R-IMP-81: a status that closes a project, case and blanks aside. */
export function isArchivableStatus(status: unknown, statuses: readonly string[]): boolean {
  const wanted = clean(status).toUpperCase();
  return wanted.length > 0 && statuses.some((item) => item.toUpperCase() === wanted);
}

/**
 * R-IMP-80, R-IMP-88: the names of a table or of its columns as they are today, for a file
 * written under an older schema: a rename made by a later schema is applied, unless the file
 * already holds the new name (Dat_Archive.TableOfArchive, ColumnsOfArchive).
 */
export interface Rename {
  schema: number;
  table: string;
  /** "" for the rename of the table itself. */
  column: string;
  former: string;
}

export function tableOfArchive(name: string, fileSchema: number, renames: readonly Rename[]): string {
  let current = name.trim();
  for (const rename of renames) {
    if (rename.schema > fileSchema && rename.column.length === 0 && sameName(rename.former, current)) current = rename.table;
  }
  return current;
}

export function columnsOfArchive(table: string, columns: readonly string[], fileSchema: number, renames: readonly Rename[]): string[] {
  const result = columns.map((column) => String(column).trim());
  const present = new Set(result.map((column) => column.toLowerCase()));
  for (const rename of renames) {
    if (rename.schema <= fileSchema || rename.column.length === 0 || !sameName(rename.table, table)) continue;
    for (let i = 0; i < result.length; i += 1) {
      if (sameName(result[i]!, rename.former) && !present.has(rename.column.toLowerCase())) {
        result[i] = rename.column;
        present.add(rename.column.toLowerCase());
      }
    }
  }
  return result;
}
