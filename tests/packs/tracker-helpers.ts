// Shared readers of the Tracker pack for its tests.
import type { ConfigPack } from '../../src/domain/model/pack';
import type { EntityDef, FieldDef, ListDef } from '../../src/domain/model/schema';
import trackerPack from '../../src/packs/tracker';

export type Row = Record<string, unknown>;

export const pack: ConfigPack = trackerPack;
export const entity = (key: string): EntityDef => {
  const def = pack.entities.find((e) => e.key === key);
  if (!def) throw new Error(`no entity ${key}`);
  return def;
};
export const byTable = (table: string): EntityDef => {
  const def = pack.entities.find((e) => e.exportTable === table);
  if (!def) throw new Error(`no entity for ${table}`);
  return def;
};
export const field = (entityKey: string, key: string): FieldDef => {
  const def = entity(entityKey).fields.find((f) => f.key === key);
  if (!def) throw new Error(`no field ${entityKey}.${key}`);
  return def;
};
export const byHeader = (table: string, header: string): FieldDef => {
  const def = byTable(table).fields.find((f) => f.label === header);
  if (!def) throw new Error(`no column ${table}.${header}`);
  return def;
};
export const list = (id: string): ListDef => {
  const def = pack.lists.find((l) => l.id === id);
  if (!def) throw new Error(`no list ${id}`);
  return def;
};
export const values = (id: string): string[] => list(id).values.map((v) => v.value);
export const withRole = (id: string, role: string): string[] =>
  list(id).values.filter((v) => v.roles?.includes(role)).map((v) => v.value);
export const seed = (key: string): Row[] => (pack.seeds[key] ?? []) as Row[];
export const ids = (key: string): string[] => seed(key).map((row) => String(row['id']));
