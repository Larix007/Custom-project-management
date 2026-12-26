// Import of a workbook of the former application (F-IMP-24, R-IMP-92..94):
// every table the pack knows is read by its name and its column headers into
// the tables of an empty workspace, with a report of what was read, what was
// not and why. The settings kept as hidden names and the value lists of the
// workbook become those of the workspace.
import type { ArchiveTable } from '../../domain/archive/format';
import { tableNameOf } from '../../domain/archive/options';
import { isDeleted } from '../../domain/data/deleted';
import { stampBatches } from '../../domain/archive/stamps';
import { LIST_VALUE_ENTITY, SETTING_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import type { EntityDef, SettingDef } from '../../domain/model/schema';
import { parseDate } from '../../domain/util/dates';
import { roundCents } from '../../domain/util/money';
import { parseNumber } from '../../domain/util/numbers';
import { cappedList, clean, listKey, parseBool } from '../../domain/util/text';
import type { WorkbookContent } from '../ports/attachments';
import type { IdGenerator } from '../ports/system';
import { archiveContext, say, type ArchiveContext, type ArchiveServices } from './context';
import type { FileSettings } from './catalog-repairs';
import { readTables, resolveLinks, type Reading, type ReadRow, type ReadTable } from './reading';
import { applyRepairs } from './repairs';
import { applyUpgrades } from './upgrades';

const MAX_LISTED = 12;

export interface WorkbookPlan {
  fileName: string;
  context: ArchiveContext;
  tables: ReadTable[];
  /** The lines of the report, in the order the former application wrote them. */
  lines: string[];
  rowCount: number;
  settings: Record<string, string>;
  question: string;
}

const refuse = (services: ArchiveServices, code: string, params: Record<string, unknown> = {}): Result<never> =>
  refused({ code, message: `${say(services.i18n, `refusal.${code}`, params)}\n\n${say(services.i18n, 'archive.nothing')}`, params });

/** The tables a workbook can fill: those the pack gives a table name to. */
export function workbookEntities(services: Pick<ArchiveServices, 'config'>): EntityDef[] {
  return services.config.pack().entities.filter((def) => def.exportTable !== undefined);
}

/** The schema a workbook says it was written under (a row of its metadata table), 0 when it says nothing. */
function schemaOf(where: { table: string; key: string } | undefined, tables: readonly ArchiveTable[]): number {
  const table = where ? tables.find((item) => item.name.trim().toLowerCase() === where.table.toLowerCase()) : undefined;
  if (!where || !table) return 0;
  const row = table.rows.find((cells) => cells.some((cell) => clean(cell).toLowerCase() === where.key.toLowerCase()));
  const version = row?.map((cell) => parseNumber(cell)).find((value) => value !== null && Number.isInteger(value) && value > 0);
  return version ?? 0;
}

/**
 * R-IMP-92, R-IMP-93: what the import of a workbook would do. Refused when the file holds none
 * of the tables that mark a former workbook, or when the workspace already holds work data.
 */
export function planWorkbook(services: ArchiveServices, content: WorkbookContent, fileName: string, newId: IdGenerator): Result<WorkbookPlan> {
  const context = archiveContext(services);
  const defs = workbookEntities(services);
  const workbook = context?.options.workbook;
  if (!context || !workbook || defs.length === 0) return refuse(services, 'WORKBOOK_NO_PACK');
  const names = new Set(content.tables.map((table) => table.name.trim().toLowerCase()));
  if (!workbook.markers.some((marker) => names.has(marker.toLowerCase()))) {
    return refuse(services, 'WORKBOOK_NOT_FORMER', { file: fileName, tables: workbook.markers.join(', ') });
  }
  const busy = defs.filter((def) => def.class === 'work' || def.key === context.projectEntity)
    .map((def) => [tableNameOf(def), services.store.table(def.key).count({ includeDeleted: true })] as const).filter(([, count]) => count > 0);
  if (busy.length > 0) return refuse(services, 'WORKBOOK_NOT_EMPTY', { tables: cappedList(busy.map(([table, count]) => `${table} (${count})`), 5) });

  const tables: ArchiveTable[] = content.tables.map((table) => ({ name: table.name, columns: table.headers, rows: table.rows }));
  const refusedTables = new Map(Object.entries(workbook.refused ?? {}).map(([table, reason]) => [table.toLowerCase(), reason]));
  const reading = readTables(context, defs.filter((def) => !refusedTables.has(tableNameOf(def).toLowerCase())), tables, schemaOf(workbook.schema, tables));
  const lines: string[] = [];
  let rowCount = 0;
  for (const table of reading.tables) {
    // R-IMP-93: a row without key gets one — the prefix of the table and the number after the highest, else a new id.
    const prefix = workbook.keyPrefixes?.[tableNameOf(table.def)];
    const coded = table.def.idSpec?.kind === 'code' || prefix !== undefined;
    let highest = 0;
    if (coded && prefix !== undefined) {
      for (const row of table.rows) {
        const match = row.id.toUpperCase().startsWith(prefix.toUpperCase()) ? /^\d+$/.exec(row.id.slice(prefix.length)) : null;
        if (match) highest = Math.max(highest, Number(match[0]));
      }
    }
    const seen = new Set(table.rows.map((row) => row.id.toLowerCase()).filter((id) => id.length > 0));
    let generated = 0;
    for (const row of table.rows) {
      if (row.id.length > 0) continue;
      let id = newId();
      if (coded && prefix !== undefined) {
        do { highest += 1; id = `${prefix}${String(highest).padStart(2, '0')}`; } while (seen.has(id.toLowerCase()));
      }
      seen.add(id.toLowerCase());
      row.id = id;
      (row.rec as Record<string, unknown>).id = id;
      generated += 1;
    }
    if (table.rows.length > 0) lines.push(say(services.i18n, 'workbook.rows', { table: tableNameOf(table.def), count: table.rows.length }));
    if (generated > 0) lines.push(say(services.i18n, 'workbook.keys', { table: tableNameOf(table.def), count: generated }));
    if (table.unknownColumns.length > 0) {
      lines.push(say(services.i18n, 'workbook.unknownColumns', { table: tableNameOf(table.def), columns: cappedList(table.unknownColumns, MAX_LISTED) }));
    }
    const unread = [...table.unread.values()].reduce((total, count) => total + count, 0);
    if (unread > 0) lines.push(say(services.i18n, 'archive.note.unread', { count: unread, table: tableNameOf(table.def), columns: [...table.unread.keys()].join(', ') }));
    rowCount += table.rows.length;
  }
  // R-IMP-94 (Set_Repair.ReplayV1Migrations): the one-off repairs of an older file, before its links are read.
  const settings = settingsOf(workbook.settingPrefix, workbook.chunked ?? [], content.names);
  // What the file itself holds: a pass that runs once writes its flag in `settings` afterwards, and that is not a setting copied.
  const copied = Object.keys(settings).filter((key) => services.settings.def(key) !== undefined);
  const repaired = applyRepairs(services, reading, workbook.repairs ?? [], newId, fileSettings(reading, settings));
  const links = resolveLinks(services, context, reading, services.store, true);
  for (const [table, count] of links.lost) lines.push(say(services.i18n, 'archive.note.lost', { count, table }));
  lines.push(...repaired);
  // R-IMP-94: the initial costs and the Start Dates of the former workbook, as for an archive of its version.
  lines.push(...applyUpgrades(services, context, reading.tables, schemaOf(workbook.schema, tables)));
  if (links.aliased > 0) lines.push(say(services.i18n, 'archive.note.aliases', { count: links.aliased }));
  lines.push(say(services.i18n, 'workbook.total', { count: rowCount }));
  const read = new Set(reading.tables.map((table) => table.def.key));
  const absent = defs.filter((def) => !read.has(def.key) && !refusedTables.has(tableNameOf(def).toLowerCase())).map((def) => tableNameOf(def));
  if (absent.length > 0) lines.push(say(services.i18n, 'workbook.absent', { tables: `${cappedList(absent, MAX_LISTED)}.` }));
  for (const name of content.tables.map((table) => table.name.trim())) {
    const reason = refusedTables.get(name.toLowerCase());
    if (reason !== undefined || reading.ignored.includes(name)) {
      lines.push(say(services.i18n, 'workbook.unknownTable', { table: name, reason: reason ?? say(services.i18n, 'workbook.unknownReason') }));
    }
  }
  // R-IMP-93: what the pack warns about in an old file, said once.
  for (const text of new Set((workbook.warnings ?? []).filter((warning) => holdsValue(content, warning.table, warning.column)).map((warning) => warning.text))) lines.push(text);
  lines.push(copied.length === 0 ? say(services.i18n, 'workbook.noSettings')
    : say(services.i18n, 'workbook.settings', { count: copied.length, names: cappedList(copied, MAX_LISTED) }));
  return ok({
    fileName, context, tables: reading.tables, lines, rowCount, settings,
    question: say(services.i18n, 'workbook.question', { file: fileName, rows: rowCount, tables: reading.tables.filter((table) => table.rows.length > 0).length }),
  });
}

/** The settings of the file as a pass reads and writes them: the row of the table that mirrors them when it holds one, else the hidden name. */
function fileSettings(reading: Reading, names: Record<string, string>): FileSettings {
  const rowOf = (key: string): ReadRow | undefined =>
    reading.tables.find((table) => table.def.options?.mirrors === SETTING_ENTITY)?.rows.find((row) => row.id.toLowerCase() === key.toLowerCase());
  return {
    get: (key) => { const value = rowOf(key)?.rec.value; return typeof value === 'string' ? value : names[key]; },
    set: (key, value) => { const row = rowOf(key); if (row) (row.rec as Record<string, unknown>).value = value; else names[key] = value; },
  };
}

/** R-IMP-94: the settings a former workbook keeps as hidden names; one cut in chunks (`name`, `name_2`…) is joined back. */
export function settingsOf(prefix: string | undefined, chunked: readonly string[], names: Readonly<Record<string, string>>): Record<string, string> {
  const result: Record<string, string> = {};
  if (prefix === undefined) return result;
  const chunkOf = (name: string): string | undefined => chunked.find((base) => new RegExp(`^${base}_\\d+$`, 'i').test(name));
  for (const [name, value] of Object.entries(names)) {
    if (!name.toLowerCase().startsWith(prefix.toLowerCase()) || chunkOf(name) !== undefined) continue;
    let text = value;
    if (chunked.some((base) => base.toLowerCase() === name.toLowerCase())) {
      for (let part = 2; names[`${name}_${part}`] !== undefined; part += 1) text += names[`${name}_${part}`]!;
    }
    result[name] = text;
  }
  return result;
}

/** The value of a setting kept as text by the former application, as the workspace stores it. */
export function settingValue(def: SettingDef, text: string): unknown {
  const typed = text.trim();
  if (typed.length === 0) return undefined;
  switch (def.kind) {
    case 'integer': case 'number': case 'percent': { const value = parseNumber(typed); return value === null ? undefined : value; }
    case 'money': { const value = parseNumber(typed); return value === null ? undefined : roundCents(value); }
    case 'bool': return parseBool(typed, false);
    case 'date': return parseDate(typed) ?? undefined;
    case 'month': return (parseDate(typed) ?? typed).slice(0, 7);
    case 'color': {
      const value = /^\d+$/.test(typed) ? Number(typed) : null;
      if (value === null) return typed;
      // The former application keeps a colour as its BGR number.
      const hex = (n: number): string => n.toString(16).padStart(2, '0');
      return `#${hex(value & 255)}${hex((value >> 8) & 255)}${hex((value >> 16) & 255)}`;
    }
    default: return typed;
  }
}

/** True when the table of the file holds a row — with `column`, a row with a value under that header. */
function holdsValue(content: WorkbookContent, tableName: string, column?: string): boolean {
  const table = content.tables.find((item) => item.name.trim().toLowerCase() === tableName.toLowerCase());
  if (!table) return false;
  if (column === undefined) return table.rows.length > 0;
  const index = table.headers.findIndex((header) => clean(header).toLowerCase() === column.toLowerCase());
  return index >= 0 && table.rows.some((row) => clean(row[index]).length > 0);
}

const STAMP = /^\d{4}-\d{2}-\d{2}T/;
const zoned = (stamp: string | undefined, fallback: string): string => (stamp === undefined ? fallback : STAMP.test(stamp) && !stamp.endsWith('Z') ? `${stamp}Z` : stamp);

/**
 * The tables of the workspace once the workbook is read into them: every table the file fills
 * replaces the one of the workspace, with its stamps and its deleted rows as the file holds them;
 * a table the file leaves empty keeps what the workspace delivers. The tables that mirror the
 * settings and the lists of the engine fill those too.
 */
export function workbookTables(services: ArchiveServices, plan: WorkbookPlan, base: Readonly<Record<string, Rec[]>>, newId: IdGenerator): Record<string, Rec[]> {
  const now = services.clock();
  const user = services.user();
  const tables: Record<string, Rec[]> = { ...base };
  // C-IMP-54: what the file holds deleted at the same moment was deleted together, and comes back together.
  const batchOf = stampBatches(plan.tables.flatMap((table) => table.rows.filter((row) => row.deleted).map((row) => row.system._deletedOn)));
  for (const table of plan.tables) {
    if (table.rows.length === 0) continue;
    tables[table.def.key] = table.rows.map((row) => {
      const rec: Record<string, unknown> = {
        ...row.rec, id: row.id, _v: 1,
        createdOn: zoned(row.system.createdOn, now), createdBy: row.system.createdBy ?? user,
        updatedOn: zoned(row.system.updatedOn ?? row.system.createdOn, now), updatedBy: row.system.updatedBy ?? row.system.createdBy ?? user,
      };
      if (row.deleted) {
        rec._deletedOn = zoned(row.system._deletedOn, now);
        rec._deletedBy = row.system._deletedBy ?? '';
        rec._deletedBatch = `takeover:${batchOf(row.system._deletedOn)}`;
      }
      return rec as Rec;
    });
  }
  const stamps = { _v: 1, createdOn: now, createdBy: user, updatedOn: now, updatedBy: user };
  // The settings: the hidden names of the file, then the rows of the table that mirrors them.
  const typed: Record<string, string> = { ...plan.settings };
  const settingTable = plan.tables.find((table) => table.def.options?.mirrors === SETTING_ENTITY);
  for (const row of settingTable?.rows ?? []) if (typeof row.rec.value === 'string') typed[row.id] = row.rec.value;
  const settings = new Map((tables[SETTING_ENTITY] ?? []).map((rec) => [rec.id, rec]));
  for (const [key, text] of Object.entries(typed)) {
    const def = services.settings.def(key);
    const value = def ? settingValue(def, text) : undefined;
    if (!def || value === undefined || value === def.default) continue;
    const id = def.scope === 'user' ? `u:${user}:${key}` : `w:${key}`;
    settings.set(id, { ...stamps, ...(settings.get(id) ?? {}), id, key, scope: def.scope, user: def.scope === 'user' ? user : '', value } as Rec);
  }
  if (settings.size > 0) tables[SETTING_ENTITY] = [...settings.values()];
  // The value lists: a value the workspace knows follows the file (active, order); another one is added.
  const listTable = plan.tables.find((table) => table.def.options?.mirrors === LIST_VALUE_ENTITY);
  if (listTable) {
    const values = [...(tables[LIST_VALUE_ENTITY] ?? [])];
    const at = new Map(values.map((rec, i) => [`${String(rec.list).toUpperCase()}\u0000${listKey(rec.value)}`, i]));
    for (const row of listTable.rows) {
      const list = clean(row.rec.list).toUpperCase();
      const value = clean(row.rec.value);
      if (list.length === 0 || value.length === 0 || isDeleted(row.rec)) continue;
      const active = row.rec.isActive !== false;
      const sort = typeof row.rec.sortOrder === 'number' ? row.rec.sortOrder : undefined;
      const known = at.get(`${list}\u0000${listKey(value)}`);
      if (known !== undefined) values[known] = { ...values[known]!, active, ...(sort !== undefined ? { sort } : {}) };
      else values.push({ ...stamps, id: newId(), list, value, label: value, active, sort: sort ?? (values.length + 1) * 10, roles: [] } as unknown as Rec);
    }
    tables[LIST_VALUE_ENTITY] = values;
  }
  return tables;
}

/** The report shown once the workbook is in: the lines of the reading, as the former application wrote them. */
export function workbookReport(services: ArchiveServices, plan: WorkbookPlan): string {
  return [say(services.i18n, 'workbook.report', { file: plan.fileName }), '', ...plan.lines].join('\n');
}
