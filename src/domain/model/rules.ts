// The rules a feature plugs into the data (architecture § 5.2): business
// rules that run inside the transaction and may refuse, and the calculations
// of derived fields. Plain functions of the record and of what they can read.
import type { GestureInfo, Rec, Refusal } from './records';
import type { Reader } from './reading';
import type { EntityDef } from './schema';

export interface WriteContext {
  entity: string;
  def: EntityDef;
  /** Undefined for a creation. */
  before?: Rec;
  /** The record as it will be stored. */
  after: Rec;
  reader: Reader;
  gesture: GestureInfo;
  /** Changes a field of the record being written. */
  set(field: string, value: unknown): void;
}

export interface RecordContext {
  entity: string;
  def: EntityDef;
  rec: Rec;
  reader: Reader;
}

/**
 * A business rule plugged into the store: it runs inside the transaction and
 * may refuse (architecture § 5.2). Features register their own.
 */
export interface StoreRule {
  name: string;
  /** Entities the rule applies to; all when absent. */
  entity?: string | string[];
  onWrite?(ctx: WriteContext): Refusal | void;
  onRemove?(ctx: RecordContext): Refusal | void;
  onSoftDelete?(ctx: RecordContext): Refusal | void;
  /** `restoring`: every record coming back in the same restoration. */
  onRestore?(ctx: RecordContext & { restoring: ReadonlyMap<string, Rec[]> }): Refusal | void;
}

/** A registered calculation of a derived field (FieldDef.derived). */
export type Derivation = (rec: Rec, reader: Reader, def: EntityDef) => unknown;
