// The links of rows read from a file, resolved against the records they can
// name: those of the workspace and those of the file itself. A link is kept
// by the pack as an id, as a value of its target, as a natural key or as a
// value reached through the target (`options.link`).
import { isDeleted } from '../data/deleted';
import type { Rec } from '../model/records';
import type { Reader, Table } from '../model/reading';
import type { EntityDef, FieldDef } from '../model/schema';
import { clean, normalizeCode } from '../util/text';
import { keyOf, linkOf, valueAt, type CodecWorld } from './tables';

/** A reader that sees the rows of a file over (or instead of) the records of the workspace. */
export function overlayReader(base: Reader, extra: ReadonlyMap<string, ReadonlyMap<string, Rec>>, only = false): Reader {
  const tableOf = <T extends Rec>(entity: string): Table<T> => {
    const under = base.table<T>(entity);
    const over = (extra.get(entity) ?? new Map<string, Rec>()) as ReadonlyMap<string, T>;
    const all = (opts?: { includeDeleted?: boolean }): T[] => {
      const mine = [...over.values()].filter((rec) => opts?.includeDeleted || !isDeleted(rec));
      return only ? mine : [...mine, ...under.all(opts).filter((rec) => !over.has(rec.id))];
    };
    return {
      entity,
      get: (id) => over.get(id) ?? (only ? undefined : under.get(id)),
      all,
      where: (pred, opts) => all(opts).filter(pred),
      byKey: (values, opts) => all(opts).find((rec) => Object.entries(values).every(([key, value]) => normalizeCode(rec[key]) === normalizeCode(value))),
      find: (field, value, opts) => all(opts).filter((rec) => rec[field] === value),
      count: (opts) => all(opts).length,
    };
  };
  return {
    table: tableOf,
    entityDef: (entity) => base.entityDef(entity),
    isHidden: (entity, id) => { const rec = tableOf(entity).get(id); return rec ? isDeleted(rec) : false; },
  };
}

function parentLinks(def: EntityDef): { entity: string; field: string }[] {
  return !def.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
}

/** False when the target hangs under another container than the row (the version 2 of another project). */
function sameContainer(targetDef: EntityDef, target: Rec, rowDef: EntityDef, row: Record<string, unknown>, through: string): boolean {
  const owners = [...parentLinks(targetDef), ...targetDef.fields.filter((field) => field.kind === 'ref' && field.ref).map((field) => ({ entity: field.ref!, field: field.key }))];
  for (const owner of owners) {
    const mine = rowDef.fields.find((field) => field.kind === 'ref' && field.ref === owner.entity && field.key !== through && linkOf(field).by === 'id');
    if (!mine) continue;
    const a = row[mine.key];
    const b = target[owner.field];
    if (typeof a === 'string' && a.length > 0 && typeof b === 'string' && b.length > 0 && a !== b) return false;
  }
  return true;
}

export interface LinkIndex {
  /** The id of the record a cell names, null when none does. */
  resolve(def: EntityDef, field: FieldDef, cell: unknown, row: Record<string, unknown>): string | null;
  /** How many cells were read through a former name. */
  aliased(): number;
}

/**
 * Resolves the cells of the links other than by id. `aliases` gives, per entity, the current
 * value of a former one (a type renamed since the file was written: R-IMP-80, R-DAT-84).
 */
export function linkIndex(world: CodecWorld, aliases: Readonly<Record<string, Readonly<Record<string, string>>>> = {}): LinkIndex {
  const indexes = new Map<string, Map<string, Rec[]>>();
  let aliased = 0;
  const indexOf = (entity: string, name: string, read: (rec: Rec) => unknown): Map<string, Rec[]> => {
    const id = `${entity}\u0000${name}`;
    let index = indexes.get(id);
    if (!index) {
      index = new Map();
      for (const rec of world.reader.table(entity).all({ includeDeleted: true })) {
        const key = normalizeCode(read(rec));
        if (key.length === 0) continue;
        const list = index.get(key);
        if (list) list.push(rec); else index.set(key, [rec]);
      }
      indexes.set(id, index);
    }
    return index;
  };
  const pick = (found: Rec[] | undefined, targetDef: EntityDef, def: EntityDef, row: Record<string, unknown>, through: string): string | null => {
    const near = (found ?? []).filter((rec) => sameContainer(targetDef, rec, def, row, through));
    return (near.find((rec) => !isDeleted(rec)) ?? near[0])?.id ?? null;
  };
  return {
    aliased: () => aliased,
    resolve(def, field, cell, row) {
      const entity = field.ref;
      const targetDef = entity ? world.reader.entityDef(entity) : undefined;
      if (!entity || !targetDef) return null;
      const recipe = linkOf(field);
      const text = clean(cell);
      if (text.length === 0) return null;
      if (recipe.by === 'id') return text;
      const index = recipe.by === 'field' ? indexOf(entity, `f:${recipe.field}`, (rec) => valueAt(world, entity, rec, recipe.field))
        : recipe.by === 'key' ? indexOf(entity, `k:${recipe.recipe}`, (rec) => keyOf(world, entity, rec, recipe.recipe))
          : indexOf(entity, `p:${recipe.path}`, (rec) => valueAt(world, entity, rec, recipe.path));
      // R-DAT-61: a record that carries a code is named by its code first, by the field of the link next.
      if (recipe.by === 'field' && targetDef.idSpec?.kind === 'code') {
        const coded = pick(indexOf(entity, 'id', (rec) => rec.id).get(normalizeCode(text)), targetDef, def, row, field.key);
        if (coded !== null) return coded;
      }
      const direct = pick(index.get(normalizeCode(text)), targetDef, def, row, field.key);
      if (direct !== null || recipe.by !== 'field') return direct;
      const current = Object.entries(aliases[entity] ?? {}).find(([former]) => normalizeCode(former) === normalizeCode(text))?.[1];
      if (current === undefined) return null;
      const renamed = pick(index.get(normalizeCode(current)), targetDef, def, row, field.key);
      if (renamed !== null) aliased += 1;
      return renamed;
    },
  };
}
