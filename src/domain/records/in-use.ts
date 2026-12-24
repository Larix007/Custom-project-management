// A record that others still use is not deleted (R-CFG-08: a part that a
// living PN Level names). Which records keep which, the pack says with the
// option `keptWhileUsed` of the entity; the wording of the refusal is a label
// of the pack under `refusal.RECORD_IN_USE.<entity>`.
import type { Rec, Refusal } from '../model/records';
import type { Reader } from '../model/reading';
import type { EntityDef } from '../model/schema';
import { recordTitle } from './policy';

/** One kind of user: the records of `entity` that name the record in their field `field`. */
export interface UseGuard { entity: string; field: string }

/** The guards an entity declares; anything that is not a pair of names is left out. */
export function useGuardsOf(def: EntityDef): UseGuard[] {
  const declared = def.options?.keptWhileUsed;
  if (!Array.isArray(declared)) return [];
  return declared.filter((guard): guard is UseGuard =>
    typeof guard === 'object' && guard !== null && typeof (guard as UseGuard).entity === 'string' && typeof (guard as UseGuard).field === 'string');
}

/** The living records that name `id` through the guard: a deleted or hidden one keeps nothing. */
export function livingUsers(reader: Reader, guard: UseGuard, id: string): Rec[] {
  if (!reader.entityDef(guard.entity)) return [];
  return reader.table(guard.entity).all().filter((rec) => {
    const held = rec[guard.field];
    const names = Array.isArray(held) ? held.includes(id) : held === id;
    return names && !reader.isHidden(guard.entity, rec.id);
  });
}

/** The refusal of a deletion, null when nothing living uses the record. */
export function inUseRefusal(reader: Reader, def: EntityDef, rec: Rec): Refusal | null {
  for (const guard of useGuardsOf(def)) {
    const users = livingUsers(reader, guard, rec.id);
    if (users.length === 0) continue;
    const userDef = reader.entityDef(guard.entity);
    const title = recordTitle(def, rec, reader);
    const names = (users.length === 1 ? userDef?.label : userDef?.labelPlural) ?? guard.entity;
    return {
      code: 'RECORD_IN_USE', entity: def.key, id: rec.id,
      message: `${def.label} ${title} cannot be deleted: ${users.length} ${names} still use it.`,
      params: { variant: def.key, item: def.label, title, count: users.length, users: names },
    };
  }
  return null;
}
