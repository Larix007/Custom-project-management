// The one-off repairs of a workbook of the former application, replayed on the rows read from it before their
// links are resolved (R-IMP-94; Set_Repair.ReplayV1Migrations, called by Set_Import after the copy). Each repair is
// data of the pack (`workbook.repairs`), runs in the order given and says one line when it did something.
import { effective } from '../../domain/data/effective';
import { tableNameOf } from '../../domain/archive/options';
import {
  isLostLeadingZero, repointKeyPrefix, scopedKey, type FillRepair, type LostZerosRepair, type SideColumnsRepair, type SideLinesRepair, type WorkbookRepair,
} from '../../domain/archive/repairs';
import type { Rec } from '../../domain/model/records';
import { clean, normalizeCode } from '../../domain/util/text';
import type { IdGenerator } from '../ports/system';
import { chain, deliver, renumber, type FileSettings } from './catalog-repairs';
import { say, type ArchiveServices } from './context';
import { readerOver, type Reading, type ReadRow, type ReadTable } from './reading';

const isBlank = (value: unknown): boolean => value === undefined || value === null || (typeof value === 'string' && value.trim().length === 0);
const tableOf = (reading: Reading, entity: string): ReadTable | undefined => reading.tables.find((table) => table.def.key === entity);
const idKey = (value: unknown): string => clean(value).toLowerCase();

/** The sentence of a repair: the one the pack gives it by its id, else the engine's for its kind. */
function line(services: ArchiveServices, repair: WorkbookRepair, params: Record<string, unknown>, part = ''): string {
  const own = `workbook.repair.${repair.id}${part}`;
  return say(services.i18n, services.i18n.has(own) ? own : `workbook.repair.${repair.kind}${part}`, params);
}

/** Set_Repair.FillBlanks: the blank cells of a column get a value; the rows deleted in the file too. */
function fill(services: ArchiveServices, reading: Reading, repair: FillRepair): string[] {
  const table = tableOf(reading, repair.entity);
  const field = table?.def.fields.find((item) => item.key === repair.field);
  if (!table || !field) return [];
  // The value names a record (a template): written only when the file holds that record.
  if (repair.ifRecord && !tableOf(reading, repair.ifRecord.entity)?.rows.some((row) => idKey(row.id) === idKey(repair.ifRecord!.id))) return [];
  let count = 0;
  for (const row of table.rows) {
    if (!isBlank(row.rec[repair.field])) continue;
    (row.rec as Record<string, unknown>)[repair.field] = repair.value;
    count += 1;
  }
  return count === 0 ? [] : [line(services, repair, { count, table: table.name, field: field.label, value: repair.value })];
}

/** v1 B-193 (Set_Repair.RestorePartNumbers): the keys that cite a row whose number lost its zero follow it. */
function lostZeros(services: ArchiveServices, reading: Reading, repair: LostZerosRepair): string[] {
  const numbers = new Map<string, string>();
  for (const row of tableOf(reading, repair.target.entity)?.rows ?? []) {
    if (row.id.length > 0 && !numbers.has(idKey(row.id))) numbers.set(idKey(row.id), clean(row.rec[repair.target.field]));
  }
  if (numbers.size === 0) return [];
  const moved = new Map<string, string>();
  const healthy = new Set<string>();
  const counts: Record<string, number> = {};
  for (const holder of repair.holders) {
    counts[holder.entity] = 0;
    for (const row of tableOf(reading, holder.entity)?.rows ?? []) {
      const stored = clean(row.copies[holder.copy]);
      const full = numbers.get(idKey(row.links[holder.link] ?? row.rec[holder.link])) ?? '';
      const scope = row.copies[holder.scope];
      if (isLostLeadingZero(stored, full)) {
        moved.set(scopedKey(scope, stored), scopedKey(scope, full));
        row.copies[holder.copy] = full;
        counts[holder.entity]! += 1;
      } else if (holder.healthy) healthy.add(scopedKey(scope, stored));
    }
  }
  const restored = Object.values(counts).reduce((total, count) => total + count, 0);
  if (restored === 0) return [];
  // A key that also names a healthy row of the same scope stays: it cannot be told whose it is.
  let ambiguous = 0;
  for (const key of healthy) if (moved.delete(key)) ambiguous += 1;
  let keys = 0;
  for (const target of repair.keys) {
    for (const row of tableOf(reading, target.entity)?.rows ?? []) {
      const where = (target.field in row.links ? row.links : row.rec) as Record<string, unknown>;
      const stored = clean(where[target.field]);
      if (stored.length === 0) continue;
      const next = repointKeyPrefix(stored, moved);
      if (next === stored) continue;
      where[target.field] = next;
      keys += 1;
    }
  }
  const lines = [line(services, repair, { ...counts, count: restored, keys })];
  if (ambiguous > 0) lines.push(line(services, repair, { count: ambiguous }, '.ambiguous'));
  return lines;
}

/** v1 B-095 (Set_Repair.MigrateTransitionSourcing): the columns of a row that says something and has no line become its lines. */
function sideLines(services: ArchiveServices, reading: Reading, repair: SideLinesRepair, newId: IdGenerator): string[] {
  const table = tableOf(reading, repair.entity);
  const lineDef = services.config.pack().entities.find((def) => def.key === repair.lines.entity);
  if (!table || table.rows.length === 0 || !lineDef) return [];
  const lines: string[] = [];
  let lineTable = tableOf(reading, repair.lines.entity);
  const parentOf = (row: ReadRow): string => idKey(row.rec[repair.lines.parent]);
  const owners = new Set((lineTable?.rows ?? []).map(parentOf).filter((id) => id.length > 0));
  const says = (row: ReadRow, side: SideLinesRepair['sides'][number]): boolean => Object.values(side.fields).some((column) => !isBlank(row.rec[column]));
  let created = 0;
  let moved = 0;
  let unnamed = 0;
  for (const row of table.rows) {
    if (row.id.length === 0 || !repair.sides.some((side) => says(row, side))) continue;
    if (!owners.has(idKey(row.id))) {
      for (const side of repair.sides) {
        if (!says(row, side)) continue;
        const rec: Record<string, unknown> = { id: newId(), [repair.lines.parent]: row.id, [repair.lines.role]: side.role };
        let copied = false;
        for (const [field, column] of Object.entries(side.fields)) {
          const def = lineDef.fields.find((item) => item.key === field);
          if (!def || isBlank(row.rec[column])) continue;
          // What the line only copies from a record it names (the number and the name of its supplier) is not written on it.
          if (def.inherit?.some((step) => 'via' in step)) { copied = true; continue; }
          rec[field] = def.kind === 'ref' ? idKey(row.rec[column]) : row.rec[column];
        }
        // The side names its record by number only: the record of the file that bears it. A name nothing bears is counted.
        const by = side.byNumber;
        const target = by ? lineDef.fields.find((item) => item.key === by.field)?.ref : undefined;
        if (by && target && isBlank(rec[by.field]) && copied) {
          const found = isBlank(row.rec[by.column]) ? undefined
            : tableOf(reading, target)?.rows.find((item) => normalizeCode(item.rec[by.targetField]) === normalizeCode(row.rec[by.column]));
          if (found) rec[by.field] = found.id; else unnamed += 1;
        }
        if (repair.lines.currency) rec[repair.lines.currency.field] = repair.lines.currency.value;
        if (!lineTable) {
          lineTable = { def: lineDef, name: tableNameOf(lineDef), rows: [], unknownColumns: [], absentColumns: [], unread: new Map(), derived: 0, blank: 0 };
          reading.tables.push(lineTable);
        }
        lineTable.rows.push({ id: String(rec.id), rec: rec as Rec, system: {}, links: {}, copies: {}, deleted: false });
        created += 1;
      }
    }
    moved += 1;
  }
  if (moved > 0) lines.push(line(services, repair, { count: created, rows: moved, table: lineTable ? lineTable.name : tableNameOf(lineDef), from: table.name }));
  if (unnamed > 0) lines.push(line(services, repair, { count: unnamed }, '.unnamed'));
  return lines;
}

/** The facade (Set_Repair.SyncSupplierFacades): the columns of a row read its lines again - the first of each role; a row without any line keeps its cells. */
function sideColumns(services: ArchiveServices, reading: Reading, repair: SideColumnsRepair): string[] {
  const table = tableOf(reading, repair.entity);
  const lineTable = tableOf(reading, repair.lines.entity);
  if (!table || !lineTable) return [];
  const lines: string[] = [];
  const parentOf = (row: ReadRow): string => idKey(row.rec[repair.lines.parent]);
  const reader = readerOver(services.store, reading);
  const first = new Map<string, ReadRow>();
  for (const item of lineTable.rows) {
    const key = `${parentOf(item)}|${normalizeCode(item.rec[repair.lines.role])}`;
    if (parentOf(item).length > 0 && !first.has(key)) first.set(key, item);
  }
  let rebuilt = 0;
  for (const row of table.rows) {
    if (row.id.length === 0 || !repair.sides.some((side) => first.has(`${idKey(row.id)}|${normalizeCode(side.role)}`))) continue;
    for (const side of repair.sides) {
      const source = first.get(`${idKey(row.id)}|${normalizeCode(side.role)}`);
      const currency = repair.lines.currency;
      const counts = !source || !currency || isBlank(source.rec[currency.field]) || normalizeCode(source.rec[currency.field]) === normalizeCode(currency.value);
      for (const [field, column] of Object.entries(side.fields)) {
        const value = source && (counts || !side.amounts?.includes(field)) ? effective(reader, services.settings, repair.lines.entity, source.rec, field) : null;
        if (isBlank(value)) delete (row.rec as Record<string, unknown>)[column];
        else (row.rec as Record<string, unknown>)[column] = value;
      }
    }
    rebuilt += 1;
  }
  if (rebuilt > 0) lines.push(line(services, repair, { count: rebuilt, table: table.name }));
  return lines;
}

/** Replays the repairs on the rows read, in place; returns the lines of the report. */
export function applyRepairs(services: ArchiveServices, reading: Reading, repairs: readonly WorkbookRepair[], newId: IdGenerator, settings?: FileSettings): string[] {
  const lines: string[] = [];
  for (const repair of repairs) {
    const say = (params: Record<string, unknown>, part = ''): string => line(services, repair, params, part);
    if (repair.kind === 'fill') lines.push(...fill(services, reading, repair));
    else if (repair.kind === 'lostZeros') lines.push(...lostZeros(services, reading, repair));
    else if (repair.kind === 'sideLines') lines.push(...sideLines(services, reading, repair, newId));
    else if (repair.kind === 'sideColumns') lines.push(...sideColumns(services, reading, repair));
    else if (repair.kind === 'deliver') lines.push(...deliver(services, reading, repair, newId, say));
    else if (repair.kind === 'chain') lines.push(...chain(reading, repair, settings, say));
    else lines.push(...renumber(reading, repair, say));
  }
  return lines;
}
