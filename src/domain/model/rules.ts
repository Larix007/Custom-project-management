// The rules a feature plugs into the data (architecture § 5.2): business
// rules that run inside the transaction and may refuse, and the calculations
// of derived fields. Plain functions of the record and of what they can read.
import type { GestureInfo, Rec, Refusal } from './records';
import type { Reader } from './reading';
import type { EntityDef, FieldDef } from './schema';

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

/** The writes a rule may entail: the same transaction, the same pipeline. */
export interface RuleWriter extends Reader {
  insert(entity: string, values: Record<string, unknown>): Rec;
  update(entity: string, id: string, patch: Record<string, unknown>): Rec;
  softDelete(entity: string, ids: string[]): unknown;
}

export interface AfterWriteContext extends Omit<WriteContext, 'set'> {
  writer: RuleWriter;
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
  /**
   * What a write entails for OTHER records, in the same transaction (closing an item closes its
   * sub-items): called once the record holds its derived fields and passed `onWrite`. What it
   * writes goes through the same derivations, rules and constraints, and is undone with the gesture.
   */
  afterWrite?(ctx: AfterWriteContext): Refusal | void;
  /**
   * `purge`: the record leaves the workspace with the perimeter it belongs to (a project archived, a workspace
   * reset), or with the record it hangs under; it is not the Delete of a screen (R-IMP-84).
   */
  onRemove?(ctx: RecordContext & { purge?: boolean }): Refusal | void;
  /** What the removal of a record entails for others, in the same transaction (the next holder becomes the primary one). */
  afterRemove?(ctx: RecordContext & { writer: RuleWriter }): Refusal | void;
  onSoftDelete?(ctx: RecordContext): Refusal | void;
  /** `restoring`: every record coming back in the same restoration. */
  onRestore?(ctx: RecordContext & { restoring: ReadonlyMap<string, Rec[]> }): Refusal | void;
  /**
   * A record deleted WITH the record restored (never the one asked for) that stays deleted
   * instead, with what hangs under it: the text that names it (R-SCH-59). Nothing is refused.
   */
  staysDeleted?(ctx: RecordContext): string | void;
}

/** A registered calculation of a derived field (FieldDef.derived). */
export type Derivation = (rec: Rec, reader: Reader, def: EntityDef, field: FieldDef) => unknown;
