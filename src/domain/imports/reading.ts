// What a plan reads: the records of the workspace seen through a narrow
// window, and the cells of a row read by the rule of their column. A value
// that cannot be read the same way on every machine is refused, never guessed
// (R-IMP-03, R-IMP-15, R-IMP-16).
import { clean, fillTemplate } from '../util/text';
import { cellDisplay, cellText, isEmptyCell, rawOf, readCode, readImportDate, readQuantity, type SourceCell } from './cells';
import type { ImportColumnSpec, PersonLookup } from './profile';
import type { ImportResult } from './report';
import type { SourceRow } from './source';

export interface WorldRecord {
  id: string;
  values: Readonly<Record<string, unknown>>;
  /** In the bin: an import never revives it (R-IMP-15). */
  deleted: boolean;
}

export type FieldReading = { ok: true; value: unknown } | { ok: false; problem: string };

/** The workspace as an import sees it. */
export interface ImportWorld {
  records(entity: string): readonly WorldRecord[];
  /** The entry rule of the field: the same reading as a form, a grid and a paste. */
  read(entity: string, field: string, typed: unknown): FieldReading;
  /** The text a stored value is compared and shown by: a day as year-month-day, a reference as the code of its record. */
  text(entity: string, field: string, value: unknown): string;
  /** The list of a field: how a text is matched to one of its values (R-DAT-61), and the values still offered. */
  list(entity: string, field: string): { match(text: string): string | undefined; active: readonly string[] } | null;
  /** The year an import of yearly figures is run for. */
  year: number;
  /** The instant of the import, for the fields a profile stamps. */
  now?: string;
}

/** Where a file was read: the names a location is said with. */
export interface SourceInfo { book: string; sheet: string }

/** One cell read under its column. */
export interface CellReading {
  /** The value as a text ("" for a blank or a refused value). */
  text: string;
  /** The cell itself, for the entry rule of a field. */
  raw: string | number | boolean | null;
  refused: boolean;
  /** The column is in the file. */
  present: boolean;
}

const ABSENT: CellReading = { text: '', raw: null, refused: false, present: false };

/** Tab and comma runs evened, upper case: how two names of persons compare. */
export function normalizePersonName(name: string): string {
  return name.replace(/\t/g, ' ').replace(/,/g, ', ').replace(/ {2,}/g, ' ').replace(/ ,/g, ',').trim().toUpperCase();
}

/** R-IMP-16: "Jean Tremblay" and "Tremblay, Jean" name the same person; a person without a first name is never matched. */
export function isSamePerson(name: string, firstName: unknown, lastName: unknown): boolean {
  const wanted = normalizePersonName(name);
  const first = clean(firstName);
  const last = clean(lastName);
  if (wanted === '' || first === '' || last === '') return false;
  return wanted === normalizePersonName(`${first} ${last}`) || wanted === normalizePersonName(`${last}, ${first}`);
}

/** "Tremblay, Jean". */
export function personName(firstName: unknown, lastName: unknown): string {
  const first = clean(firstName);
  const last = clean(lastName);
  return first !== '' && last !== '' ? `${last}, ${first}` : last || first;
}

/** The persons a name matches, among the living records. */
export function matchingPersons(world: ImportWorld, lookup: PersonLookup, name: string): WorldRecord[] {
  return world.records(lookup.entity).filter((rec) => !rec.deleted && isSamePerson(name, rec.values[lookup.first], rec.values[lookup.last]));
}

/** Reads the cells of the rows, column by column; refusals are logged once per column and reason, with their rows. */
export class RowReader {
  private readonly cache = new Map<string, CellReading>();

  constructor(private readonly columns: readonly ImportColumnSpec[], private readonly source: SourceInfo, private readonly result: ImportResult) {}

  at(row: SourceRow): { book: string; sheet: string; row: number } {
    return { book: this.source.book, sheet: this.source.sheet, row: row.row };
  }

  private refuse(row: SourceRow, column: ImportColumnSpec, group: string, code: string, params: Record<string, unknown>, cell: SourceCell): CellReading {
    const say = this.result.say;
    this.result.recordRefusal(column.label);
    const head = column.refusal !== undefined && code !== 'CODE_IGNORED' ? fillTemplate(column.refusal, params) : say(code, params);
    this.result.addGroupedWarning(`${group}|${column.label}`, this.at(row), head, say('VALUES_LEAD'), cellDisplay(cell));
    return { text: '', raw: null, refused: true, present: true };
  }

  /** The cell of a column in a row, read once. */
  read(row: SourceRow, columnKey: string | undefined): CellReading {
    if (columnKey === undefined || !(columnKey in row.cells)) return ABSENT;
    const cacheKey = `${row.row}|${columnKey}`;
    const known = this.cache.get(cacheKey);
    if (known) return known;
    const column = this.columns.find((candidate) => candidate.key === columnKey);
    const reading = column ? this.readCell(row, column, row.cells[columnKey]) : ABSENT;
    this.cache.set(cacheKey, reading);
    return reading;
  }

  private readCell(row: SourceRow, column: ImportColumnSpec, cell: SourceCell): CellReading {
    const params = { column: column.label, value: cellDisplay(cell) };
    let text = '';
    let raw: CellReading['raw'] = rawOf(cell);
    switch (column.read ?? 'entry') {
      case 'code': {
        const code = readCode(cell);
        if (!code.ok) return this.refuse(row, column, `RC|${code.problem}`, 'CODE_IGNORED', { ...params, reason: code.problem }, cell);
        text = code.code;
        raw = text;
        break;
      }
      case 'date': {
        if (isEmptyCell(cell)) break;
        const date = readImportDate(cell);
        if (date === null) return this.refuse(row, column, 'RD', 'DATE_REFUSED', params, cell);
        text = date;
        raw = date;
        break;
      }
      case 'quantity': {
        if (isEmptyCell(cell)) break;
        const quantity = readQuantity(cell);
        if (quantity === null) return this.refuse(row, column, 'RV', 'QUANTITY_REFUSED', params, cell);
        text = quantity;
        raw = Number(quantity);
        break;
      }
      case 'text':
        text = cellText(cell);
        raw = text;
        break;
      default:
        text = cellText(cell);
    }
    const mapped = column.map ? Object.entries(column.map).find(([from]) => from.trim().toLowerCase() === text.toLowerCase()) : undefined;
    if (mapped) { text = mapped[1]; raw = mapped[1]; }
    if (text === '') raw = null;
    return { text, raw, refused: false, present: true };
  }

  /** A value of the file that the entry rule of its field refuses: logged as the strict readings are. */
  refuseEntry(row: SourceRow, columnKey: string, problem: string): void {
    const column = this.columns.find((candidate) => candidate.key === columnKey);
    if (!column) return;
    const cell = row.cells[columnKey];
    const reading = this.refuse(row, column, `RE|${problem}`, 'ENTRY_REFUSED', { column: column.label, value: cellDisplay(cell), problem }, cell);
    this.cache.set(`${row.row}|${columnKey}`, reading);
  }
}
