// A record as a row of cells, and back: the same reading serves the archive of
// a project, the archive of the former application and its workbooks. The
// columns and their types come from the definitions of the pack (`export`,
// `options.link`, `options.copy`…); without them, a table is written under the
// key of its entity and its columns under the keys of its fields.
import { effective } from '../data/effective';
import type { Rec } from '../model/records';
import type { Reader, SettingReader } from '../model/reading';
import type { EntityDef, FieldDef } from '../model/schema';
import { fromSerial, isMonthKey, parseDate } from '../util/dates';
import { fromCents, roundCents } from '../util/money';
import { numberText, parseNumber } from '../util/numbers';
import { clean, parseBool } from '../util/text';
import { cellOf, isIsoText, isoText, type CellType } from './format';

export type LinkRecipe =
  | { by: 'id' }
  | { by: 'field'; field: string }
  | { by: 'key'; recipe: string }
  | { by: 'path'; path: string };

export interface ColumnSpec {
  name: string;
  type: CellType;
  key: string;
  field?: FieldDef;
  system: boolean;
}

const SYSTEM_COLUMNS: [string, CellType][] = [
  ['id', 'id'], ['createdOn', 'date'], ['createdBy', 'text'], ['updatedOn', 'date'], ['updatedBy', 'text'],
  ['_deletedOn', 'date'], ['_deletedBy', 'text'],
];
const SYSTEM_KEYS = new Set(SYSTEM_COLUMNS.map(([key]) => key));

function typeOfKind(field: FieldDef): CellType {
  switch (field.kind) {
    case 'integer': case 'number': case 'percent': case 'money': return 'number';
    case 'date': case 'timestamp': return 'date';
    case 'bool': return 'bool';
    case 'ref': return 'id';
    default: return 'text';
  }
}

const cellTypeOf = (field: FieldDef): CellType => {
  const declared = field.export?.type;
  return declared === 'text' || declared === 'number' || declared === 'date' || declared === 'bool' || declared === 'id' ? declared : typeOfKind(field);
};

/** The columns of the table of an entity, in the order of its fields; the system columns the pack does not declare come last. */
export function columnsOf(def: EntityDef): ColumnSpec[] {
  const columns: ColumnSpec[] = def.fields.map((field) => ({
    name: field.export?.column ?? field.key, type: cellTypeOf(field), key: field.key, field, system: SYSTEM_KEYS.has(field.key),
  }));
  if (def.fields.some((field) => field.export)) return columns;
  const declared = new Set(columns.map((column) => column.key));
  for (const [key, type] of SYSTEM_COLUMNS) {
    if (declared.has(key) || (key.startsWith('_deleted') && def.removal !== 'soft')) continue;
    columns.push({ name: key, type, key, system: true });
  }
  return columns;
}

export const linkOf = (field: FieldDef): LinkRecipe => (field.options?.link as LinkRecipe | undefined) ?? { by: 'id' };
export const isCopy = (field: FieldDef): boolean => field.options?.copy === true;
const separatorOf = (field: FieldDef): string => (typeof field.options?.separator === 'string' ? field.options.separator : ';');
const linesOf = (field: FieldDef): string | null =>
  field.kind === 'longtext' && field.options?.lines !== undefined && typeof field.options?.separator === 'string' ? field.options.separator : null;

export interface CodecWorld {
  reader: Reader;
  settings?: SettingReader;
  /** The natural keys of the pack: recipe → paths. */
  keys: Record<string, string[]>;
}

/** The value at a path of fields that follows the links: `part.number`, `type:name`. */
export function valueAt(world: CodecWorld, entity: string, rec: Rec | Record<string, unknown>, path: string): unknown {
  let currentEntity = entity;
  let current: Record<string, unknown> | undefined = rec;
  const steps = path.split(/[.:]/);
  for (let i = 0; i < steps.length; i += 1) {
    if (!current) return undefined;
    const step = steps[i]!;
    const value: unknown = effective(world.reader, world.settings, currentEntity, current as Rec, step);
    if (i === steps.length - 1) return value;
    const field: FieldDef | undefined = world.reader.entityDef(currentEntity)?.fields.find((item) => item.key === step);
    if (!field?.ref || typeof value !== 'string') return undefined;
    currentEntity = field.ref;
    current = world.reader.table(currentEntity).get(value);
  }
  return undefined;
}

/** The natural key of a record under a recipe of the pack: its segments joined by `|`. */
export function keyOf(world: CodecWorld, entity: string, rec: Rec | Record<string, unknown>, recipe: string): string {
  const paths = world.keys[recipe];
  if (!paths) return '';
  return paths.map((path) => (path.length === 0 ? '' : clean(valueAt(world, entity, rec, path)))).join('|');
}

function plainCell(field: FieldDef, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  switch (field.kind) {
    case 'money': return typeof value === 'number' ? fromCents(value) : value;
    case 'bool': {
      const words = field.options?.exportBool as [string, string] | undefined;
      if (!words) return value;
      return value === true ? words[0] : words[1].length > 0 ? words[1] : null;
    }
    case 'month': return isMonthKey(value) && field.options?.exportAs === 'first-day-of-month' ? `${value}-01` : value;
    case 'multilist': case 'multiref': return Array.isArray(value) ? (value.length > 0 ? value.join(separatorOf(field)) : null) : value;
    case 'longtext': { const separator = linesOf(field); return separator !== null && typeof value === 'string' ? value.split('\n').join(separator) : value; }
    case 'json': return typeof value === 'string' ? value : JSON.stringify(value);
    default: return value;
  }
}

/** The cells of a record, in the order of the columns. */
export function encodeRow(world: CodecWorld, def: EntityDef, columns: readonly ColumnSpec[], rec: Rec): unknown[] {
  return columns.map((column) => {
    const field = column.field;
    if (!field || column.system) return cellOf(rec[column.key], column.type);
    if (isCopy(field)) return cellOf(plainCell(field, effective(world.reader, world.settings, def.key, rec, field.key)), column.type);
    const value = rec[field.key];
    if (field.kind === 'ref' && field.ref) {
      const recipe = linkOf(field);
      if (typeof value !== 'string' || value.length === 0) return null;
      if (recipe.by === 'id') return value;
      const target = world.reader.table(field.ref).get(value);
      if (!target) return null;
      const written = recipe.by === 'field' ? valueAt(world, field.ref, target, recipe.field)
        : recipe.by === 'key' ? keyOf(world, field.ref, target, recipe.recipe) : valueAt(world, field.ref, target, recipe.path);
      return cellOf(written, column.type);
    }
    return cellOf(plainCell(field, value), column.type);
  });
}

export interface DecodedRow {
  /** The values of the plain fields, as the store keeps them. */
  values: Record<string, unknown>;
  /** The system columns: id, stamps, deletion marks. */
  system: Record<string, string>;
  /** The cells of the links, to be resolved against the records (`resolveLink`). */
  links: Record<string, unknown>;
  /** The cells of the copies: what the row says of the records it names. */
  copies: Record<string, unknown>;
  /** Columns whose cell could not be read as their type. */
  unread: string[];
}

/** A date cell: an ISO text, or the serial number a workbook keeps. */
export function dateOfCell(cell: unknown, withTime: boolean): string | null {
  if (typeof cell === 'number') {
    const day = fromSerial(Math.floor(cell));
    if (!day) return null;
    const millis = Math.min(86399999, Math.round((cell - Math.floor(cell)) * 86400000));
    if (!withTime || millis === 0) return day;
    const seconds = Math.floor(millis / 1000);
    const two = (n: number): string => String(n).padStart(2, '0');
    const rest = millis % 1000;
    return `${day}T${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}${rest ? `.${String(rest).padStart(3, '0')}` : ''}`;
  }
  if (typeof cell !== 'string') return null;
  const text = cell.trim();
  if (isIsoText(text)) return withTime ? isoText(text) : text.slice(0, 10);
  return parseDate(text);
}

const textOfCell = (cell: unknown): string => (typeof cell === 'number' ? numberText(cell) : typeof cell === 'boolean' ? (cell ? 'TRUE' : 'FALSE') : String(cell));

function plainValue(field: FieldDef, cell: unknown): { value?: unknown; unread?: boolean } {
  switch (field.kind) {
    case 'integer': case 'number': case 'percent': case 'money': {
      const number = typeof cell === 'number' ? cell : parseNumber(cell);
      if (number === null || !Number.isFinite(number)) return { unread: true };
      if (field.kind === 'money') return { value: roundCents(number) };
      return field.kind === 'integer' && !Number.isInteger(number) ? { unread: true } : { value: number };
    }
    case 'date': { const day = dateOfCell(cell, false); return day ? { value: day } : { unread: true }; }
    case 'month': {
      if (isMonthKey(cell)) return { value: cell };
      const day = dateOfCell(cell, false);
      return day ? { value: day.slice(0, 7) } : { unread: true };
    }
    case 'timestamp': { const stamp = dateOfCell(cell, true); return stamp ? { value: stamp } : { unread: true }; }
    case 'bool': {
      if (typeof cell === 'boolean') return { value: cell };
      const words = field.options?.exportBool as [string, string] | undefined;
      const text = textOfCell(cell).trim();
      if (words && text.toLowerCase() === words[0].toLowerCase()) return { value: true };
      if (words && words[1].length > 0 && text.toLowerCase() === words[1].toLowerCase()) return { value: false };
      return { value: parseBool(text, false) };
    }
    case 'multilist': case 'multiref':
      return { value: textOfCell(cell).split(separatorOf(field)).map((item) => item.trim()).filter((item) => item.length > 0) };
    case 'longtext': { const separator = linesOf(field); const text = textOfCell(cell); return { value: separator !== null ? text.split(separator).map((line) => line.trim()).join('\n') : text }; }
    case 'json': { const text = textOfCell(cell); try { return { value: JSON.parse(text) as unknown }; } catch { return { value: text }; } }
    case 'code': case 'list': case 'user': case 'color': return { value: textOfCell(cell).trim() };
    default: return { value: textOfCell(cell) };
  }
}

/**
 * A row read back, column by column: `at[i]` is the position of column i in the cells (-1 when
 * the file does not have it). An empty cell gives no value; a link is kept as its cell.
 */
export function decodeRow(columns: readonly ColumnSpec[], at: readonly number[], cells: readonly unknown[]): DecodedRow {
  const row: DecodedRow = { values: {}, system: {}, links: {}, copies: {}, unread: [] };
  columns.forEach((column, i) => {
    const cell = at[i]! >= 0 ? cells[at[i]!] : undefined;
    if (cell === null || cell === undefined || (typeof cell === 'string' && cell.trim().length === 0)) return;
    const field = column.field;
    if (!field || column.system) {
      const text = column.type === 'date' ? dateOfCell(cell, true) : textOfCell(cell).trim();
      if (text) row.system[column.key] = text;
      return;
    }
    if (isCopy(field)) { row.copies[field.key] = cell; return; }
    if (field.kind === 'ref') { row.links[field.key] = cell; return; }
    const read = plainValue(field, cell);
    if (read.unread) row.unread.push(column.name);
    else row.values[field.key] = read.value;
  });
  return row;
}

/** Where each column is in the headers of a file (-1: absent), names compared without case nor edge blanks. */
export function columnPositions(columns: readonly ColumnSpec[], headers: readonly string[]): number[] {
  const index = new Map<string, number>();
  headers.forEach((header, i) => { const key = String(header).trim().toLowerCase(); if (!index.has(key)) index.set(key, i); });
  return columns.map((column) => index.get(column.name.trim().toLowerCase()) ?? -1);
}

/** The columns of a file the table does not have, and the columns of the table the file does not have. */
export function columnDifferences(columns: readonly ColumnSpec[], headers: readonly string[]): { unknown: string[]; absent: string[] } {
  const known = new Set(columns.map((column) => column.name.trim().toLowerCase()));
  const present = new Set(headers.map((header) => String(header).trim().toLowerCase()));
  return {
    unknown: headers.map((header) => String(header).trim()).filter((header) => header.length > 0 && !known.has(header.toLowerCase())),
    absent: columns.filter((column) => !present.has(column.name.trim().toLowerCase())).map((column) => column.name),
  };
}
