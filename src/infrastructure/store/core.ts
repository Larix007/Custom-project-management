// Shared state of the store: tables, schema, rules, the open transaction.
import type { GestureInfo, MetaChange, Rec, RecChange } from '../../domain/model/records';
import type { Clock, UserProvider } from '../../application/ports/system';
import type { Derivation, StoreRule } from '../../domain/model/rules';
import type { Reader, Table } from '../../domain/model/reading';
import type { EntityDef } from '../../domain/model/schema';
import { SchemaIndex, type EntityInfo } from '../../domain/data/schema-index';
import { isDeleted } from '../../domain/data/deleted';
import { TableImpl } from './table';
import type { ConstraintHost } from '../../domain/data/host';
import { isEmptyValue } from '../../domain/data/values';

export interface LogEntry {
  entity: string;
  id: string;
  /** The record before the transaction; undefined when it creates it. */
  before: Rec | undefined;
  /** A data field was written (not only deletion marks): rules and constraints apply. */
  data: boolean;
}

export interface TxState {
  gesture: GestureInfo & { id: string };
  log: Map<string, LogEntry>;
  /** The journaled metadata written, by key, with the value before the transaction. */
  meta: Map<string, { before: unknown }>;
  /** A soft deletion happened: the change is announced as a deletion (R-DAT-43). */
  softDeleted: boolean;
  /** Rules and derivations are skipped (undo, redo, restore marks). */
  raw: boolean;
}

const MAX_ANCESTOR_DEPTH = 32;

export class Core implements ConstraintHost {
  schema: SchemaIndex;
  readonly tables = new Map<string, TableImpl>();
  meta: Record<string, unknown> = {};
  readonly rules: StoreRule[] = [];
  readonly derivations = new Map<string, Derivation>();
  tx: TxState | null = null;
  readOnlyReason: string | null = null;
  readonly reader: Reader;

  constructor(
    entities: readonly EntityDef[],
    readonly clock: Clock,
    readonly user: UserProvider,
    readonly newUuid: () => string,
  ) {
    this.schema = new SchemaIndex(entities);
    for (const def of entities) this.tables.set(def.key, new TableImpl(def.key, this.schema.info(def.key)));
    this.reader = {
      table: <T extends Rec = Rec>(entity: string) => this.requireTable(entity) as unknown as Table<T>,
      entityDef: (entity) => this.schema.info(entity)?.def,
      isHidden: (entity, id) => this.isHidden(entity, id),
    };
  }

  tableOf(entity: string): TableImpl | undefined {
    return this.tables.get(entity);
  }

  requireTable(entity: string): TableImpl {
    const table = this.tables.get(entity);
    if (!table || !table.info) throw new Error(`Unknown entity '${entity}'.`);
    return table;
  }

  requireInfo(entity: string): EntityInfo {
    const info = this.schema.info(entity);
    if (!info) throw new Error(`Unknown entity '${entity}'.`);
    return info;
  }

  rulesFor(entity: string): StoreRule[] {
    return this.rules.filter((rule) =>
      rule.entity === undefined || (Array.isArray(rule.entity) ? rule.entity.includes(entity) : rule.entity === entity));
  }

  /** A deleted record, or one whose ancestor is deleted, is hidden (R-DAT-37). */
  isHidden(entity: string, id: string, depth = 0): boolean {
    const rec = this.tables.get(entity)?.get(id);
    if (!rec) return false;
    if (isDeleted(rec)) return true;
    if (depth >= MAX_ANCESTOR_DEPTH) return false;
    const info = this.schema.info(entity);
    if (!info) return false;
    for (const link of info.parents) {
      if (link.cascade === false) continue;
      const parentId = rec[link.field];
      if (typeof parentId !== 'string' || isEmptyValue(parentId)) continue;
      if (this.isHidden(link.entity, parentId, depth + 1)) return true;
    }
    return false;
  }

  /** Replaces the schema, keeping every record; a table the schema drops stays stored. */
  setSchema(entities: readonly EntityDef[]): void {
    this.schema = new SchemaIndex(entities);
    for (const def of entities) {
      const table = this.tables.get(def.key);
      if (table) table.rebind(this.schema.info(def.key));
      else this.tables.set(def.key, new TableImpl(def.key, this.schema.info(def.key)));
    }
    for (const [key, table] of this.tables) {
      if (!this.schema.info(key)) table.rebind(undefined);
    }
  }

  /** The changes of a finished transaction, in the order of the first write of each record. */
  changesOf(tx: TxState): RecChange[] {
    const changes: RecChange[] = [];
    for (const entry of tx.log.values()) {
      const after = this.tables.get(entry.entity)?.get(entry.id);
      if (!entry.before && !after) continue;
      if (entry.before && after && entry.before === after) continue;
      const op = !entry.before ? 'insert' : !after ? 'remove' : 'update';
      changes.push({ entity: entry.entity, id: entry.id, op, before: entry.before, after });
    }
    return changes;
  }

  /** The journaled metadata a finished transaction changed. */
  metaChangesOf(tx: TxState): MetaChange[] {
    const changes: MetaChange[] = [];
    for (const [key, { before }] of tx.meta) {
      const after = this.meta[key];
      if (JSON.stringify(before ?? null) !== JSON.stringify(after ?? null)) changes.push({ key, before, after });
    }
    return changes;
  }

  /** Writes a metadata value inside the transaction: journaled with the gesture, rolled back with it. */
  writeMeta(tx: TxState, key: string, value: unknown): void {
    if (!tx.meta.has(key)) tx.meta.set(key, { before: this.meta[key] });
    if (value === undefined) delete this.meta[key];
    else this.meta[key] = value;
  }

  /** Puts every record and every metadata value touched by the transaction back as it was. */
  rollback(tx: TxState): void {
    for (const entry of tx.log.values()) {
      const table = this.tables.get(entry.entity);
      if (!table) continue;
      if (entry.before) table.put(entry.before);
      else table.delete(entry.id);
    }
    for (const [key, { before }] of tx.meta) {
      if (before === undefined) delete this.meta[key];
      else this.meta[key] = before;
    }
  }
}

export function logKey(entity: string, id: string): string {
  return `${entity}\u0000${id}`;
}

/** Records the state of a record before its first write in the transaction. */
export function logWrite(core: Core, tx: TxState, entity: string, id: string, data: boolean): LogEntry {
  const key = logKey(entity, id);
  let entry = tx.log.get(key);
  if (!entry) {
    entry = { entity, id, before: core.tables.get(entity)?.get(id), data };
    tx.log.set(key, entry);
  } else if (data) {
    entry.data = true;
  }
  return entry;
}
