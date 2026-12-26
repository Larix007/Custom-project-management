// The external reading contract of a workspace (F-DAT-24, R-DAT-87..93): what
// a reporting tool (Power BI, an ETL) reads. The Excel workbook read "by table
// name and by header" is replaced by one extract: the business tables under
// the names and the headers the pack declares (`exportTable`, `export.column`),
// in loading order, without the deleted rows nor the technical tables, with
// the checks a loader is asked to run. Pure: the file is written elsewhere.
import type { ListLookup, Reader, SettingReader } from '../model/reading';
import type { Rec } from '../model/records';
import type { EntityDef, FieldDef, ParentLink } from '../model/schema';
import { clean, isBlank, textOf } from '../util/text';
import { effective } from './effective';

export type ContractValue = string | number | boolean | null;

export interface ContractTable {
  /** The name the table is found by (R-DAT-87, rule 2). */
  name: string;
  entity: string;
  /** Loading rank: a table comes after every table it references (R-DAT-89). */
  rank: number;
  headers: string[];
  /** The contract type of each column: text, number, date, bool or id. */
  types: string[];
  rows: ContractValue[][];
}

export interface ContractExtract {
  format: 'jalons-data';
  /** Full snapshot of one workspace: a loader replaces every row that came from this source (R-DAT-89). */
  mode: 'snapshot';
  source: string;
  extractedOn: string;
  schemaVersion: number;
  tables: ContractTable[];
  /** R-DAT-92: what a loader would log without stopping. */
  checks: string[];
}

const parentsOf = (def: EntityDef): ParentLink[] => (def.parent === undefined ? [] : Array.isArray(def.parent) ? def.parent : [def.parent]);
const columnsOf = (def: EntityDef): FieldDef[] => def.fields.filter((field) => field.export !== undefined);

/** R-DAT-93: the tables of the contract: those the pack names for the export, the technical ones (settings, meta, log, saved views) left out. */
export function contractEntities(defs: readonly EntityDef[]): EntityDef[] {
  return defs.filter((def) => def.exportTable !== undefined && def.class !== 'system' && columnsOf(def).length > 0);
}

/** R-DAT-89: the loading rank of each table: 1 for a table that references no other, else one more than the highest table it references. */
export function loadRanks(defs: readonly EntityDef[]): Map<string, number> {
  const tables = contractEntities(defs);
  const keys = new Set(tables.map((def) => def.key));
  const targets = new Map(tables.map((def) => [def.key, new Set([
    ...def.fields.filter((field) => field.export !== undefined && field.ref !== undefined).map((field) => field.ref!),
    ...parentsOf(def).map((link) => link.entity),
  ].filter((key) => key !== def.key && keys.has(key)))] as const));
  const ranks = new Map<string, number>();
  const rankOf = (key: string, path: Set<string>): number => {
    const known = ranks.get(key);
    if (known !== undefined) return known;
    // A circle of references has no first table: the link that closes it is not counted.
    if (path.has(key)) return 0;
    path.add(key);
    let rank = 1;
    for (const target of targets.get(key) ?? []) rank = Math.max(rank, rankOf(target, path) + 1);
    path.delete(key);
    ranks.set(key, rank);
    return rank;
  };
  for (const def of tables) rankOf(def.key, new Set());
  return ranks;
}

/** The tables in loading order: by rank, then as the pack declares them. */
export function loadOrder(defs: readonly EntityDef[]): EntityDef[] {
  const ranks = loadRanks(defs);
  return contractEntities(defs).map((def, index) => ({ def, index })).sort((a, b) => (ranks.get(a.def.key)! - ranks.get(b.def.key)!) || a.index - b.index).map((entry) => entry.def);
}

/**
 * R-DAT-90: the rows a reader keeps: not marked deleted, and no parent of theirs excluded. The frozen
 * tables (a parent link that does not cascade) are kept whole: a baseline outlives what it froze.
 */
export function contractRows(reader: Reader, def: EntityDef): Rec[] {
  return reader.table(def.key).all({ includeDeleted: true }).filter((rec) => isBlank(rec._deletedOn) && !reader.isHidden(def.key, rec.id));
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** One cell in the form of the contract: an id in lower case, a code as text, a date yyyy-mm-dd, an amount in units to the cent, an empty amount null (never 0). */
export function contractCell(reader: Reader, settings: SettingReader, def: EntityDef, field: FieldDef, rec: Rec): ContractValue {
  const type = field.export?.type ?? 'text';
  // A copy and a calculated column are read at their source; a stored value is given as it is stored.
  const computed = field.inherit !== undefined || field.derived !== undefined || type === 'bool';
  const raw = computed ? effective(reader, settings, def.key, rec, field.key) : rec[field.key];
  if (type === 'bool') return raw === true || ['TRUE', '1', 'YES', 'Y'].includes(clean(textOf(raw)).toUpperCase());
  if (raw === null || raw === undefined || raw === '') return type === 'text' || type === 'id' ? '' : null;
  if (Array.isArray(raw)) return raw.map((item) => textOf(item)).join(typeof field.options?.['separator'] === 'string' ? field.options['separator'] as string : ', ');
  if (type === 'id') return field.ref !== undefined || field.key === 'id' ? clean(textOf(raw)).toLowerCase() : clean(textOf(raw));
  if (type === 'number') {
    const value = typeof raw === 'number' ? raw : Number(clean(textOf(raw)));
    if (!Number.isFinite(value)) return clean(textOf(raw));
    return field.kind === 'money' ? Math.round(value) / 100 : value;
  }
  if (type === 'date') {
    if (raw instanceof Date) return `${raw.getFullYear()}-${pad(raw.getMonth() + 1)}-${pad(raw.getDate())}`;
    return clean(textOf(raw));
  }
  return typeof raw === 'boolean' ? raw : clean(textOf(raw));
}

/** One table of the contract: its headers in the order of the pack, its living rows. */
export function contractTable(reader: Reader, settings: SettingReader, def: EntityDef, rank: number): ContractTable {
  const columns = columnsOf(def);
  return {
    name: def.exportTable ?? def.key, entity: def.key, rank,
    headers: columns.map((field) => field.export!.column),
    types: columns.map((field) => field.export!.type),
    rows: contractRows(reader, def).map((rec) => columns.map((field) => contractCell(reader, settings, def, field, rec))),
  };
}

/** What a table that mirrors the engine (its lists, its settings) gives a reader (`options.contract` of the entity): nothing when it is absent. */
interface MirrorContract { lists?: readonly string[]; keys?: readonly string[] }
const MIRRORED_LISTS = '_listValue';
const MIRRORED_SETTINGS = '_setting';

/**
 * R-DAT-89, R-DAT-93: the value lists a team edits - their values, their order, the inactive ones marked - come first, and of
 * the settings only those a reader needs (the currency the rates are expressed in): the engine keeps both, the pack
 * says under which table and which columns they are read, and which ones.
 */
export function mirrorTables(defs: readonly EntityDef[], settings: SettingReader, lists: Pick<ListLookup, 'values'>): ContractTable[] {
  const out: ContractTable[] = [];
  for (const def of defs) {
    const asked = def.options?.['contract'] as MirrorContract | undefined;
    if (!asked || def.exportTable === undefined) continue;
    const columns = columnsOf(def);
    const rowOf = (values: Record<string, ContractValue>): ContractValue[] => columns.map((field) => values[field.key] ?? null);
    const rows = def.options?.['mirrors'] === MIRRORED_LISTS
      ? (asked.lists ?? []).flatMap((list) => lists.values(list).map((value) => rowOf({ list, value: value.value, sortOrder: value.sort, isActive: value.active ? 'Yes' : 'No' })))
      : def.options?.['mirrors'] === MIRRORED_SETTINGS
        ? (asked.keys ?? []).map((key) => rowOf({ id: key, value: clean(textOf(settings.get<unknown>(key))) }))
        : [];
    out.push({ name: def.exportTable, entity: def.key, rank: 1, headers: columns.map((field) => field.export!.column), types: columns.map((field) => field.export!.type), rows });
  }
  return out;
}

const keyText = (value: unknown): string => clean(textOf(value)).toUpperCase();

/**
 * R-DAT-92: the checks recommended at loading, on the rows of the extract: a link without its parent, a
 * value out of its closed list, a key met twice, a text where a number is expected. Nothing blocks.
 */
export function contractChecks(reader: Reader, defs: readonly EntityDef[], lists: Pick<ListLookup, 'def' | 'resolve'>): string[] {
  const out: string[] = [];
  const tables = contractEntities(defs);
  const inContract = new Set(tables.map((def) => def.key));
  for (const def of tables) {
    const rows = contractRows(reader, def);
    const name = def.exportTable ?? def.key;
    const count = (label: string, n: number): void => { if (n > 0) out.push(`${name}: ${n} ${label}`); };
    for (const field of columnsOf(def)) {
      const header = field.export!.column;
      if (field.kind === 'ref' && field.ref !== undefined && inContract.has(field.ref)) {
        const target = reader.table(field.ref);
        count(`row(s) whose '${header}' names no row of the table it points to`, rows.filter((rec) => !isBlank(rec[field.key]) && !target.get(textOf(rec[field.key]))).length);
      }
      if (field.kind === 'list' && field.list !== undefined && lists.def(field.list)?.strict !== false) {
        count(`row(s) whose '${header}' is not a value of its list`, rows.filter((rec) => !isBlank(rec[field.key]) && lists.resolve(field.list!, rec[field.key]) === undefined).length);
      }
      if (field.export!.type === 'number') {
        count(`row(s) whose '${header}' is not a number`, rows.filter((rec) => !isBlank(rec[field.key]) && !Number.isFinite(typeof rec[field.key] === 'number' ? rec[field.key] as number : Number(clean(textOf(rec[field.key]))))).length);
      }
    }
    const ids = new Set<string>();
    count('row(s) whose id is met twice', rows.filter((rec) => { const id = keyText(rec.id); const twice = ids.has(id); ids.add(id); return twice; }).length);
    if (def.businessKey && def.businessKey.length > 0) {
      const seen = new Set<string>();
      const twice = rows.filter((rec) => {
        if (def.businessKey!.some((key) => isBlank(rec[key]))) return false;
        const key = def.businessKey!.map((part) => keyText(rec[part])).join('|');
        const met = seen.has(key);
        seen.add(key);
        return met;
      }).length;
      count(`row(s) whose key (${def.businessKey.map((key) => def.fields.find((field) => field.key === key)?.label ?? key).join(' + ')}) is met twice`, twice);
    }
  }
  return out;
}

/** F-DAT-24: the whole extract of a workspace, in loading order. */
export function contractExtract(
  reader: Reader, settings: SettingReader, defs: readonly EntityDef[], lists: Pick<ListLookup, 'def' | 'resolve' | 'values'>,
  about: { source: string; extractedOn: string; schemaVersion: number },
): ContractExtract {
  const ranks = loadRanks(defs);
  return {
    format: 'jalons-data', mode: 'snapshot', ...about,
    tables: [...mirrorTables(defs, settings, lists), ...loadOrder(defs).map((def) => contractTable(reader, settings, def, ranks.get(def.key) ?? 1))],
    checks: contractChecks(reader, defs, lists),
  };
}
