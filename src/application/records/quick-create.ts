// A record created from where it is needed: a person who is not in the list yet
// is added from the field that asks for one, by his name alone. The pack says
// which entities allow it (`options.createAnywhere`): the referentials another
// role keeps are only chosen from. The same option puts the entity in the menu
// that creates and in the palette. The record is one gesture of its own.
import type { EntityDef, FieldDef } from '../../domain/model/schema';
import type { Rec, Result } from '../../domain/model/records';
import { nextSortValue, sortFieldOf, typedTitle } from '../../domain/records';
import type { Store } from '../ports/store';
import { createRecord } from './actions';

/** The entities that can be created from any place, in the order of the schema. */
export function createdAnywhere(store: Pick<Store, 'schema'>): EntityDef[] {
  return store.schema().filter((def) => def.options?.createAnywhere === true);
}

/** The entity a reference field may add to by a name alone; undefined when a form must ask more. */
export function quickEntity(store: Store, field: Pick<FieldDef, 'kind' | 'ref'>): EntityDef | undefined {
  if ((field.kind !== 'ref' && field.kind !== 'multiref') || !field.ref || store.readOnly().on) return undefined;
  const def = createdAnywhere(store).find((candidate) => candidate.key === field.ref);
  const title = def ? typedTitle(def) : undefined;
  if (!def || !title) return undefined;
  return def.fields.some((other) => other.required && other.default === undefined && other.key !== title.key) ? undefined : def;
}

/** Adds the record named so, last of its list; the rules of its entity apply as in its own form. */
export function quickCreate(store: Store, def: EntityDef, name: string, label: string): Result<Rec> {
  const values: Record<string, unknown> = { [typedTitle(def)!.key]: name.trim() };
  const sort = sortFieldOf(def)?.key;
  if (sort && def.options?.autoPlace === undefined) values[sort] = nextSortValue(store.table(def.key).all(), sort);
  return createRecord(store, def.key, values, { label });
}
