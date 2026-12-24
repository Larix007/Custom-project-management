// What the data rules (constraints, undo checks, soft deletion) need from
// whoever holds the records: the indexed schema and keyed look-ups. The store
// engine of the infrastructure implements it; the rules stay pure.
import type { Rec } from '../model/records';
import type { Reader, Table } from '../model/reading';
import type { StoreRule } from '../model/rules';
import type { SchemaIndex } from './schema-index';

/** A table that can also be looked up by a computed key (uniqueness rules). */
export interface KeyedTable extends Table<Rec> {
  /** Ids of the records whose key under the named index is `key`; the index is built once from `keyOf`. */
  lookup(name: string, keyOf: (rec: Rec) => string | string[] | null, key: string): string[];
}

export interface ConstraintHost {
  schema: SchemaIndex;
  /** Undefined for an entity nobody holds. */
  tableOf(entity: string): KeyedTable | undefined;
}

/** A host that also knows the business rules plugged in (restoration asks them). */
export interface RuleHost extends ConstraintHost {
  readonly reader: Reader;
  rulesFor(entity: string): StoreRule[];
}
