// The passes on the delivered catalogue a former workbook gets after its copy (R-IMP-94; Set_Catalog.SeedAll, called
// by Set_Import after Set_Repair.ReplayV1Migrations): the delivered rows the file lacks are added, the rows are
// chained once, and tied orders are separated. Each one is data of the pack (`workbook.repairs`) and runs on the
// rows read, before their links are resolved; a table the file does not fill keeps what the workspace delivers.
import { tableNameOf } from '../../domain/archive/options';
import { chainedPredecessors, hasTiedOrders, orderPositions, type ChainRepair, type DeliverRepair, type RenumberRepair } from '../../domain/archive/repairs';
import type { Rec } from '../../domain/model/records';
import { clean, normalizeCode, parseBool } from '../../domain/util/text';
import type { IdGenerator } from '../ports/system';
import type { ArchiveServices } from './context';
import type { Reading, ReadTable } from './reading';

/** The settings the file holds: read by a pass that runs once, and written when it has run. */
export interface FileSettings { get(key: string): string | undefined; set(key: string, value: string): void }

type Say = (params: Record<string, unknown>, part?: string) => string;

const filled = (reading: Reading, entity: string): ReadTable | undefined => {
  const table = reading.tables.find((held) => held.def.key === entity);
  return table && table.rows.length > 0 ? table : undefined;
};
const isBlank = (value: unknown): boolean => value === undefined || value === null || (typeof value === 'string' && value.trim().length === 0) || (Array.isArray(value) && value.length === 0);
const isRow = (row: unknown): row is Record<string, unknown> => typeof row === 'object' && row !== null && !Array.isArray(row);

/** Set_Catalog.SeedActivityTypes, SeedRoles: the delivered rows whose code the file does not hold; never a second row of one name (V-247). */
export function deliver(services: ArchiveServices, reading: Reading, repair: DeliverRepair, newId: IdGenerator, say: Say): string[] {
  const table = filled(reading, repair.entity);
  if (!table) return [];
  // A delivered row is known by its id when it carries one (a code), else by the business key of its table.
  const business = (table.def.businessKey ?? []).flat();
  const keyOf = (row: Record<string, unknown>): string => (business.every((field) => clean(row[field]) !== '') ? business.map((field) => normalizeCode(row[field])).join('|') : '');
  const seeds = (services.config.pack().seeds[repair.entity] ?? []).filter(isRow);
  const byId = seeds.every((seed) => clean(seed.id) !== '');
  const present = new Set(table.rows.map((row) => (byId ? normalizeCode(row.id) : keyOf(row.rec))));
  const names = new Set(repair.uniqueName ? table.rows.map((row) => normalizeCode(row.rec[repair.uniqueName!])) : []);
  let count = 0;
  for (const seed of seeds) {
    const key = byId ? normalizeCode(seed.id) : keyOf(seed);
    if (key === '' || present.has(key)) continue;
    const name = repair.uniqueName ? normalizeCode(seed[repair.uniqueName]) : '';
    if (name !== '' && names.has(name)) continue;
    const id = byId ? clean(seed.id) : newId();
    const rec: Record<string, unknown> = { ...seed, id };
    for (const field of repair.without ?? []) delete rec[field];
    table.rows.push({ id, rec: rec as Rec, system: {}, links: {}, copies: {}, deleted: false });
    present.add(key);
    if (name !== '') names.add(name);
    count += 1;
  }
  return count === 0 ? [] : [say({ count, table: tableNameOf(table.def) })];
}

/** Set_Catalog.ChainPredecessors (B-203): once, each row with a blank link follows the row above it; a link removed on purpose afterwards never comes back. */
export function chain(reading: Reading, repair: ChainRepair, settings: FileSettings | undefined, say: Say): string[] {
  const table = filled(reading, repair.entity);
  if (!table || (repair.flag && parseBool(settings?.get(repair.flag), false))) return [];
  const positions = orderPositions(table.rows.map((row) => row.rec[repair.order]));
  const codes = positions.map((at) => clean(table.rows[at]!.id));
  const parallels = positions.map((at) => (repair.parallel ? parseBool(table.rows[at]!.rec[repair.parallel], false) : false));
  let count = 0;
  chainedPredecessors(codes, parallels).forEach((predecessors, index) => {
    const row = table.rows[positions[index]!]!;
    if (predecessors.length === 0 || !isBlank(row.rec[repair.field])) return;
    (row.rec as Record<string, unknown>)[repair.field] = predecessors;
    count += 1;
  });
  if (repair.flag) settings?.set(repair.flag, 'TRUE');
  return count === 0 ? [] : [say({ count, table: tableNameOf(table.def) })];
}

/** Set_Catalog.SeparateTiedOrders (B-244): only when two rows share an order; the order shown does not change. */
export function renumber(reading: Reading, repair: RenumberRepair, say: Say): string[] {
  const table = filled(reading, repair.entity);
  if (!table || table.rows.length < 2) return [];
  const orders = table.rows.map((row) => row.rec[repair.field]);
  if (!hasTiedOrders(orders)) return [];
  orderPositions(orders).forEach((at, index) => { (table.rows[at]!.rec as Record<string, unknown>)[repair.field] = (index + 1) * repair.step; });
  return [say({ count: table.rows.length, table: tableNameOf(table.def), step: repair.step })];
}
