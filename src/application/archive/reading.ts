// The tables of a file read into rows of the workspace: the archive of a
// project and the workbook of the former application go through the same
// reading — tables found by their name, columns by their header (renames of
// older schemas applied), cells by the type of their column, links resolved
// against the records of the workspace and of the file.
import { columnsOfArchive, tableOfArchive, type ArchiveTable } from '../../domain/archive/format';
import { linkIndex, overlayReader } from '../../domain/archive/links';
import { tableNameOf } from '../../domain/archive/options';
import { columnDifferences, columnPositions, columnsOf, decodeRow, isCopy, linkOf } from '../../domain/archive/tables';
import { isDeleted } from '../../domain/data/deleted';
import type { Rec } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { EntityDef } from '../../domain/model/schema';
import { matches } from '../../domain/util/conditions';
import { clean, normalizeCode } from '../../domain/util/text';
import { worldOf, type ArchiveContext, type ArchiveServices } from './context';

export interface ReadRow {
  /** The id the file gives the row ("" when it gives none). */
  id: string;
  /** The row as a record: its values, then its links once resolved. */
  rec: Rec;
  system: Record<string, string>;
  links: Record<string, unknown>;
  copies: Record<string, unknown>;
  deleted: boolean;
}

export interface ReadTable {
  def: EntityDef;
  /** The name of the table in the file. */
  name: string;
  rows: ReadRow[];
  unknownColumns: string[];
  absentColumns: string[];
  /** Columns that held a cell that could not be read, and how many. */
  unread: Map<string, number>;
  /** Computed rows left out: the engine computes them again. */
  derived: number;
  blank: number;
}

export interface Reading {
  tables: ReadTable[];
  /** Tables of the file no entity of the reading answers to. */
  ignored: string[];
  /** A table the file holds under its former name and its current one. */
  twice?: string;
}

const isBlankRow = (cells: readonly unknown[]): boolean => cells.every((cell) => cell === null || cell === undefined || (typeof cell === 'string' && cell.trim().length === 0));

/** Reads the tables of a file that answer to one of the entities, in the order of the entities. */
export function readTables(context: ArchiveContext, defs: readonly EntityDef[], tables: readonly ArchiveTable[], fileSchema: number): Reading {
  const byName = new Map<string, ArchiveTable & { current: string }>();
  const reading: Reading = { tables: [], ignored: [] };
  const known = new Map(defs.map((def) => [tableNameOf(def).toLowerCase(), def]));
  for (const table of tables) {
    const current = tableOfArchive(table.name, fileSchema, context.options.renames);
    const key = current.toLowerCase();
    if (!known.has(key)) { reading.ignored.push(table.name.trim()); continue; }
    if (byName.has(key)) { reading.twice = current; continue; }
    byName.set(key, { ...table, current });
  }
  for (const def of defs) {
    const table = byName.get(tableNameOf(def).toLowerCase());
    if (!table) continue;
    const columns = columnsOf(def);
    const headers = columnsOfArchive(table.current, table.columns, fileSchema, context.options.renames);
    const at = columnPositions(columns, headers);
    const differences = columnDifferences(columns, headers);
    const read: ReadTable = {
      def, name: table.name.trim(), rows: [], unknownColumns: differences.unknown, absentColumns: differences.absent,
      unread: new Map(), derived: 0, blank: 0,
    };
    for (const cells of table.rows) {
      if (isBlankRow(cells)) { read.blank += 1; continue; }
      const decoded = decodeRow(columns, at, cells);
      for (const column of decoded.unread) read.unread.set(column, (read.unread.get(column) ?? 0) + 1);
      if (def.derivedRows && matches(decoded.values, def.derivedRows)) { read.derived += 1; continue; }
      const id = decoded.system.id ?? '';
      const rec: Record<string, unknown> = { ...decoded.values, id };
      for (const field of def.fields) {
        if (field.kind === 'ref' && decoded.links[field.key] !== undefined && linkOf(field).by === 'id') rec[field.key] = clean(decoded.links[field.key]);
      }
      const deleted = decoded.system._deletedOn !== undefined;
      if (deleted) { rec._deletedOn = decoded.system._deletedOn; rec._deletedBy = decoded.system._deletedBy ?? ''; }
      read.rows.push({ id, rec: rec as Rec, system: decoded.system, links: decoded.links, copies: decoded.copies, deleted });
    }
    reading.tables.push(read);
  }
  return reading;
}

export interface LinkReport {
  /** Links that name nothing, by table of the file. */
  lost: Map<string, number>;
  relinked: Map<string, number>;
  cleared: Map<string, number>;
  /** Numbers the file names that the workspace does not hold, by entity. */
  missing: Map<string, Set<string>>;
  /** Among them, those a row cannot come back without (the link is required on the row), by entity. */
  required: Map<string, Set<string>>;
  /** Deleted records a living row of the file names, by entity. */
  deletedTargets: Map<string, Set<string>>;
  /** R-DAT-49: the rows that wait for a target the import creates with them (the pack says it may: `relink.create`). */
  waiting: WaitingLink[];
  aliased: number;
}

/** A required link to a record the workspace does not hold, that the import brings along. */
export interface WaitingLink {
  entity: string;
  /** The number as the file writes it, and the id the file gave its target ('' when none). */
  number: string;
  id: string;
  rec: Rec;
  field: string;
}

const bump = (map: Map<string, number>, key: string): void => { map.set(key, (map.get(key) ?? 0) + 1); };
const note = (map: Map<string, Set<string>>, key: string, value: string): void => { map.set(key, (map.get(key) ?? new Set()).add(value)); };

/** The reader that sees the rows of the file over the records of the workspace. */
export function readerOver(base: Reader, reading: Reading, only = false): Reader {
  const extra = new Map<string, Map<string, Rec>>();
  for (const table of reading.tables) {
    const rows = new Map<string, Rec>();
    for (const row of table.rows) if (row.id.length > 0) rows.set(row.id, row.rec);
    extra.set(table.def.key, rows);
  }
  return overlayReader(base, extra, only);
}

/**
 * Resolves every link of the rows: by number for the entities the pack says so (an archive keeps
 * the ids of where it came from), by value, key or path for the links kept that way, and checks
 * that a link by id names a record of the file or of the workspace.
 */
export function resolveLinks(services: ArchiveServices, context: ArchiveContext, reading: Reading, base: Reader, replaces = false): LinkReport {
  const reader = readerOver(base, reading);
  const world = worldOf(services, context, reader);
  const index = linkIndex(world, context.options.aliases);
  const report: LinkReport = { lost: new Map(), relinked: new Map(), cleared: new Map(), missing: new Map(), required: new Map(), deletedTargets: new Map(), waiting: [], aliased: 0 };
  const inFile = new Set(reading.tables.map((table) => table.def.key));
  // The ids of the file that became others: a link written as such an id follows (the part of a PN Level).
  const moved = new Map<string, Map<string, string>>();
  const endOf = (entity: string, path: string): string | undefined => {
    const next = (from: string | undefined, step: string): string | undefined => {
      const target = (from ? reader.entityDef(from) : undefined)?.fields.find((item) => item.key === step);
      return target?.kind === 'ref' ? target.ref : undefined;
    };
    return path.split(/[.:]/).reduce<string | undefined>(next, entity);
  };
  // A link nothing here can carry is emptied once the other links are read: the rows of the file that
  // hang together through it (the activities of a PN Level, by its part) still find each other (R-DAT-49).
  const emptied: { rec: Record<string, unknown>; field: string }[] = [];
  // Links by number first: the other links may read through them.
  for (const table of reading.tables) {
    for (const field of table.def.fields) {
      const relink = field.kind === 'ref' && linkOf(field).by === 'id' ? context.options.relink.find((item) => item.entity === field.ref) : undefined;
      if (!relink || (replaces && inFile.has(relink.entity))) continue;
      const copy = table.def.fields.find((item) => isCopy(item) && item.inherit?.some((step) => 'via' in step && step.via === field.key && step.field === relink.numberField));
      if (!copy) continue;
      const targets = base.table(relink.entity);
      for (const row of table.rows) {
        const number = clean(row.copies[copy.key]);
        if (number.length === 0) continue;
        const found = targets.where((rec) => normalizeCode(rec[relink.numberField]) === normalizeCode(number), { includeDeleted: true });
        const target = found.find((rec) => !isDeleted(rec)) ?? found[0];
        const written = clean(row.rec[field.key]);
        if (target) {
          if (isDeleted(target) && !row.deleted && relink.refuseDeleted) note(report.deletedTargets, relink.entity, clean(target[relink.numberField]));
          // Dat_ArchiveLinks.TryRelinked (R-DAT-50): an id this workspace holds stays, whatever its number is today.
          if (target.id !== written && !(written.length > 0 && targets.get(written))) {
            (row.rec as Record<string, unknown>)[field.key] = target.id;
            bump(report.relinked, relink.entity);
            if (written.length > 0) moved.set(relink.entity, (moved.get(relink.entity) ?? new Map<string, string>()).set(written, target.id));
          }
        } else if (written.length === 0 || !targets.get(written)) {
          // R-DAT-49: a row that cannot live without its target brings it along when the pack lets it be created.
          const brought = field.required === true && relink.create !== undefined;
          if (brought) report.waiting.push({ entity: relink.entity, number, id: written, rec: row.rec, field: field.key });
          else note(report.missing, relink.entity, number);
          if (field.required && !row.deleted && !brought) note(report.required, relink.entity, number);
          if (written.length > 0) { emptied.push({ rec: row.rec as Record<string, unknown>, field: field.key }); if (!brought) bump(report.cleared, relink.entity); }
        }
      }
    }
  }
  for (const table of reading.tables) {
    for (const field of table.def.fields) {
      if (field.kind !== 'ref' || !field.ref || isCopy(field)) continue;
      const recipe = linkOf(field);
      const byId = recipe.by === 'id';
      const follows = recipe.by === 'path' ? moved.get(endOf(field.ref, recipe.path) ?? '') : undefined;
      for (const row of table.rows) {
        let cell = byId ? row.rec[field.key] : row.links[field.key];
        if (cell === undefined || cell === null || clean(cell).length === 0) continue;
        if (emptied.some((item) => item.rec === row.rec && item.field === field.key)) continue;
        cell = follows?.get(clean(cell)) ?? cell;
        const id = byId ? clean(cell) : index.resolve(table.def, field, cell, row.rec);
        if (id !== null && reader.table(field.ref).get(id)) { (row.rec as Record<string, unknown>)[field.key] = id; continue; }
        delete (row.rec as Record<string, unknown>)[field.key];
        if (!context.options.relink.some((item) => item.entity === field.ref)) bump(report.lost, table.name);
      }
    }
    // A natural key kept as a text: its last segment follows a renamed value.
    for (const field of table.def.fields) {
      const names = context.options.aliases[context.options.aliasKeys[`${table.def.key}.${field.key}`] ?? ''];
      if (!names) continue;
      for (const row of table.rows) {
        const text = row.rec[field.key];
        if (typeof text !== 'string') continue;
        const cut = text.lastIndexOf('|');
        const current = Object.entries(names).find(([former]) => normalizeCode(former) === normalizeCode(text.slice(cut + 1)))?.[1];
        if (current !== undefined) { (row.rec as Record<string, unknown>)[field.key] = text.slice(0, cut + 1) + current; report.aliased += 1; }
      }
    }
  }
  for (const item of emptied) delete item.rec[item.field];
  report.aliased += index.aliased();
  return report;
}
