// The writer handed to a transaction, and the commit pipeline: derivations,
// business rules, constraints (architecture § 5.2).
import { RefusalError, SYSTEM_FIELDS, type Rec, type Refusal } from '../../domain/model/records';
import type { ReadOptions, Table } from '../../domain/model/reading';
import type { RemoveOptions, UpdateOptions, Writer } from '../../application/ports/store';
import type { EntityDef } from '../../domain/model/schema';
import { nextDerivedId, nextSequenceId, uniqueUuid } from '../../domain/util/ids';
import { makeUniqueCode, textOf, typeCodeFromName } from '../../domain/util/text';
import { checkRecord, restrictingReferrers } from '../../domain/data/constraints';
import { logWrite, type Core, type LogEntry, type TxState } from './core';
import { itemName, type EntityInfo } from '../../domain/data/schema-index';
import { isDeleted } from '../../domain/data/deleted';
import { sameValue } from '../../domain/data/values';

const SYSTEM = new Set(SYSTEM_FIELDS);
/** How many times the records of a transaction may be taken again after a rule wrote others. */
const MAX_RULE_PASSES = 25;

function fail(refusal: Refusal): never {
  throw new RefusalError(refusal);
}

function newId(core: Core, info: EntityInfo, values: Record<string, unknown>): string {
  const table = core.requireTable(info.def.key);
  const spec = info.def.idSpec ?? { kind: 'uuid' as const };
  const ids = (): string[] => table.all({ includeDeleted: true }).map((rec) => rec.id);
  switch (spec.kind) {
    case 'uuid':
      return uniqueUuid((id) => table.get(id) !== undefined, info.def.key, core.newUuid);
    case 'sequence':
      // Highest + 1, deleted records included: an id is never given again (R-DAT-05).
      return nextSequenceId(spec.prefix, ids(), { pad: spec.pad, floor: spec.floor });
    case 'derived': {
      const parentId = values[spec.parentField];
      if (typeof parentId !== 'string' || parentId.length === 0) {
        fail({
          code: 'ID_REQUIRED', entity: info.def.key, field: spec.parentField,
          message: `A ${itemName(info.def)} needs its ${info.fields.get(spec.parentField)?.label ?? spec.parentField}.`,
          params: { item: itemName(info.def), field: info.fields.get(spec.parentField)?.label ?? spec.parentField, variant: 'parent' },
        });
      }
      return nextDerivedId(parentId, ids(), spec.pad ?? 2);
    }
    case 'code': {
      // R-CFG-16: the code a name forms, unique among every record ever created (deleted ones included).
      const name = spec.from ? values[spec.from] : undefined;
      if (typeof name === 'string' && name.trim().length > 0) return makeUniqueCode(typeCodeFromName(name, spec.max), ids(), spec.max);
      return fail({ code: 'ID_REQUIRED', entity: info.def.key, message: `A ${itemName(info.def)} needs a code.`, params: { item: itemName(info.def) } });
    }
  }
}

export class TxWriter implements Writer {
  constructor(private readonly core: Core, private readonly tx: TxState) {}

  get gesture() {
    return this.tx.gesture;
  }

  table<T extends Rec = Rec>(entity: string): Table<T> {
    return this.core.reader.table<T>(entity);
  }

  entityDef(entity: string): EntityDef | undefined {
    return this.core.reader.entityDef(entity);
  }

  isHidden(entity: string, id: string): boolean {
    return this.core.isHidden(entity, id);
  }

  refuse(code: string, message: string, extra?: Omit<Refusal, 'code' | 'message'>): never {
    return fail({ code, message, ...extra });
  }

  setMeta(key: string, value: unknown): void {
    this.core.writeMeta(this.tx, key, value === undefined ? undefined : structuredCloneSafe(value));
  }

  insert<T extends Rec = Rec>(entity: string, values: Record<string, unknown>): T {
    const info = this.core.requireInfo(entity);
    const table = this.core.requireTable(entity);
    const given = values.id;
    const id = typeof given === 'string' && given.length > 0 ? given : newId(this.core, info, values);
    if (table.get(id)) {
      fail({
        code: 'DUPLICATE_ID', entity, id,
        message: `A ${itemName(info.def)} with the id '${id}' already exists.`, params: { item: itemName(info.def), id },
      });
    }
    const now = this.core.clock();
    const by = this.core.user();
    const rec: Rec = { id, _v: 1, createdOn: now, createdBy: by, updatedOn: now, updatedBy: by };
    for (const field of info.def.fields) {
      if (field.default !== undefined) rec[field.key] = structuredCloneSafe(field.default);
    }
    for (const [key, value] of Object.entries(values)) {
      if (SYSTEM.has(key) || value === undefined) continue;
      rec[key] = value;
    }
    logWrite(this.core, this.tx, entity, id, true);
    table.forget(id);
    table.put(rec);
    return table.get(id) as T;
  }

  update<T extends Rec = Rec>(entity: string, id: string, patch: Record<string, unknown>, opts: UpdateOptions = {}): T {
    const info = this.core.requireInfo(entity);
    const table = this.core.requireTable(entity);
    const current = table.get(id);
    if (!current) {
      fail({ code: 'NOT_FOUND', entity, id, message: `This ${itemName(info.def)} no longer exists.` });
    }
    if (opts.expectedVersion !== undefined && opts.expectedVersion !== current._v) {
      fail({
        code: 'STALE', entity, id,
        message: `This ${itemName(info.def)} was changed since it was read: nothing was saved.`,
        params: { item: itemName(info.def), expected: opts.expectedVersion, actual: current._v },
      });
    }
    if (isDeleted(current)) {
      fail({ code: 'DELETED', entity, id, message: `This ${itemName(info.def)} is deleted: it cannot be changed.`, params: { item: itemName(info.def) } });
    }
    const changes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (SYSTEM.has(key) || value === undefined) continue;
      if (!sameValue(current[key], value)) changes[key] = value;
    }
    // Writing what is already there writes nothing.
    if (Object.keys(changes).length === 0) return current as T;
    const entry = logWrite(this.core, this.tx, entity, id, true);
    const baseVersion = entry.before ? entry.before._v : 0;
    table.put({
      ...current, ...changes, _v: baseVersion + 1, updatedOn: this.core.clock(), updatedBy: this.core.user(),
    });
    return table.get(id) as T;
  }

  remove(entity: string, id: string, opts: RemoveOptions = {}): void {
    const info = this.core.requireInfo(entity);
    const table = this.core.requireTable(entity);
    const current = table.get(id);
    if (!current) return;
    if (info.def.removal !== 'hard' && !opts.purge) {
      const how = info.def.removal === 'soft' ? 'it is deleted and can be restored' : 'it is deactivated';
      fail({
        code: 'REMOVAL_POLICY', entity, id,
        message: `A ${itemName(info.def)} is never removed: ${how}.`, params: { item: itemName(info.def), variant: info.def.removal },
      });
    }
    for (const rule of this.core.rulesFor(entity)) {
      const refusal = rule.onRemove?.({ entity, def: info.def, rec: current, reader: this.core.reader, purge: opts.purge === true });
      if (refusal) fail(refusal);
    }
    logWrite(this.core, this.tx, entity, id, true);
    table.delete(id);
    // Referrers that follow their target: removed with it, or emptied.
    for (const referrer of info.referrers) {
      const mode = referrer.field.onTargetRemoved ?? 'restrict';
      if (mode === 'restrict') continue;
      const referrerTable = this.core.tableOf(referrer.entity);
      if (!referrerTable) continue;
      const all: ReadOptions = { includeDeleted: true };
      for (const rec of referrerTable.find(referrer.field.key, id, all)) {
        if (mode === 'cascade') {
          this.remove(referrer.entity, rec.id, { purge: true });
        } else {
          const held = rec[referrer.field.key];
          const cleared = Array.isArray(held) ? held.filter((item) => item !== id) : null;
          const entry = logWrite(this.core, this.tx, referrer.entity, rec.id, true);
          referrerTable.put({ ...rec, [referrer.field.key]: cleared, _v: (entry.before?._v ?? 0) + 1 });
        }
      }
    }
  }

  softDelete(entity: string, ids: string[]): { marked: number; counts: Record<string, number> } {
    const info = this.core.requireInfo(entity);
    if (info.def.removal !== 'soft') {
      fail({
        code: 'NOT_SOFT_DELETABLE', entity,
        message: `A ${itemName(info.def)} cannot be deleted this way.`, params: { item: itemName(info.def) },
      });
    }
    const stamp = this.core.clock();
    const by = this.core.user();
    const counts: Record<string, number> = {};
    let marked = 0;
    const mark = (markedEntity: string, rec: Rec): void => {
      const entry = logWrite(this.core, this.tx, markedEntity, rec.id, false);
      this.core.requireTable(markedEntity).put({
        ...rec, _deletedBatch: this.tx.gesture.id, _deletedOn: stamp, _deletedBy: by, _v: (entry.before?._v ?? 0) + 1,
      });
      counts[markedEntity] = (counts[markedEntity] ?? 0) + 1;
      marked += 1;
    };
    // One batch for the record and its LIVING descendants; a descendant already
    // deleted keeps its own mark (R-DAT-36).
    const descend = (parentEntity: string, parentId: string): void => {
      for (const link of this.core.requireInfo(parentEntity).children) {
        if (!link.cascade) continue;
        const childInfo = this.core.schema.info(link.entity);
        const childTable = this.core.tableOf(link.entity);
        if (!childInfo || !childTable) continue;
        for (const child of childTable.find(link.field, parentId)) {
          if (childInfo.def.removal === 'soft') mark(link.entity, child);
          descend(link.entity, child.id);
        }
      }
    };
    const table = this.core.requireTable(entity);
    for (const id of ids) {
      const rec = table.get(id);
      if (!rec || isDeleted(rec)) continue;
      for (const rule of this.core.rulesFor(entity)) {
        const refusal = rule.onSoftDelete?.({ entity, def: info.def, rec, reader: this.core.reader });
        if (refusal) fail(refusal);
      }
      mark(entity, rec);
      descend(entity, id);
    }
    if (marked > 0) this.tx.softDeleted = true;
    return { marked, counts };
  }
}

function structuredCloneSafe<T>(value: T): T {
  return typeof value === 'object' && value !== null ? (JSON.parse(JSON.stringify(value)) as T) : value;
}

/** True when two versions of a record hold the same data (stamps and version aside). */
function sameData(a: Rec, b: Rec): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (key === '_v' || key === 'updatedOn' || key === 'updatedBy') continue;
    if (!sameValue(a[key], b[key])) return false;
  }
  return true;
}

/**
 * Finishes a transaction: derived fields, business rules, then constraints on
 * every record it leaves written. Throws a RefusalError on a violation.
 */
export function finishTx(core: Core, tx: TxState): void {
  // What a rule writes for other records (`afterWrite`) is finished like any other write: the
  // records left unfinished are taken again until none is, a rule that never settles being a defect.
  const finished = new Map<string, Rec>();
  const unfinished = (): LogEntry[] => Array.from(tx.log.entries())
    .filter(([key, entry]) => { const rec = core.tableOf(entry.entity)?.get(entry.id); return rec !== undefined && finished.get(key) !== rec; })
    .map(([, entry]) => entry);
  const removed = new Set<string>();
  for (let pass = 0, entries = unfinished(); entries.length > 0 || afterRemovals(core, tx, removed); entries = unfinished()) {
    if (++pass > MAX_RULE_PASSES) throw new Error('The rules of the store never settle: one of them rewrites what another writes.');
    finishEntries(core, tx, entries, finished);
  }
  checkTx(core, tx);
}

/** What the removal of a record entails for others (`afterRemove`), once per record; true when a rule was called. */
function afterRemovals(core: Core, tx: TxState, done: Set<string>): boolean {
  if (tx.raw) return false;
  let called = false;
  for (const [key, entry] of Array.from(tx.log.entries())) {
    const info = core.schema.info(entry.entity);
    if (done.has(key) || !entry.before || !info || core.tableOf(entry.entity)?.get(entry.id)) continue;
    done.add(key);
    for (const rule of core.rulesFor(entry.entity)) {
      if (!rule.afterRemove) continue;
      called = true;
      const refusal = rule.afterRemove({ entity: entry.entity, def: info.def, rec: entry.before, reader: core.reader, writer: new TxWriter(core, tx) });
      if (refusal) fail(refusal);
    }
  }
  return called;
}

function finishEntries(core: Core, tx: TxState, entries: LogEntry[], finished: Map<string, Rec>): void {
  for (const entry of entries) {
    const key = `${entry.entity}\u0000${entry.id}`;
    const table = core.tableOf(entry.entity);
    const info = core.schema.info(entry.entity);
    if (!table || !info) continue;
    const stored = table.get(entry.id);
    if (!stored) continue;
    if (entry.data && tx.raw && info.derivedFields.length > 0) {
      // An undo puts back what was typed, never a derived field (R-APP-25): those are calculated again.
      const draft: Rec = { ...stored };
      let dirty = false;
      for (const field of info.derivedFields) {
        const derive = core.derivations.get(field.derived!);
        const value = derive ? derive(draft, core.reader, info.def, field) : draft[field.key];
        if (derive && !sameValue(draft[field.key], value)) { draft[field.key] = value; dirty = true; }
      }
      if (dirty) table.put(draft);
    }
    if (entry.data && !tx.raw) {
      const draft: Rec = { ...stored };
      let dirty = false;
      const set = (field: string, value: unknown): void => {
        if (SYSTEM.has(field)) throw new Error(`The field '${field}' belongs to the store.`);
        if (sameValue(draft[field], value)) return;
        draft[field] = value;
        dirty = true;
      };
      const derive = (): void => {
        for (const field of info.derivedFields) {
          const calculation = core.derivations.get(field.derived!);
          if (calculation) set(field.key, calculation(draft, core.reader, info.def, field));
        }
      };
      derive();
      for (const rule of core.rulesFor(entry.entity)) {
        const refusal = rule.onWrite?.({
          entity: entry.entity, def: info.def, before: entry.before, after: draft, reader: core.reader,
          gesture: tx.gesture, set,
        });
        if (refusal) fail(refusal);
      }
      // R-SCH-29, R-SCH-90: a rule may have changed what a derived field reads (a date reopened the
      // record): the derived fields are those of the record as it is stored.
      derive();
      if (dirty) table.put(draft);
      finished.set(key, table.get(entry.id)!);
      for (const rule of core.rulesFor(entry.entity)) {
        const refusal = rule.afterWrite?.({
          entity: entry.entity, def: info.def, before: entry.before, after: table.get(entry.id) ?? draft, reader: core.reader,
          gesture: tx.gesture, writer: new TxWriter(core, tx),
        });
        if (refusal) fail(refusal);
      }
    }
    // A record written back to what it was is not a change.
    const final = table.get(entry.id);
    if (!final) continue;
    if (finished.get(key) !== final && entry.data && !tx.raw) continue;
    finished.set(key, final);
    if (entry.before && sameData(entry.before, final)) {
      table.put(entry.before);
      tx.log.delete(key);
    }
  }
}

/** The constraints on every record the transaction leaves written. */
function checkTx(core: Core, tx: TxState): void {
  for (const entry of tx.log.values()) {
    const table = core.tableOf(entry.entity);
    const info = core.schema.info(entry.entity);
    if (!table || !info) continue;
    const final = table.get(entry.id);
    if (final) {
      if (!entry.data) continue;
      const refusal = checkRecord(core, info, entry.before, final);
      if (refusal) fail(refusal);
    } else if (entry.before) {
      const users = restrictingReferrers(core, info, entry.id);
      if (users.length > 0) {
        const first = users[0]!;
        const userInfo = core.schema.info(first.entity);
        fail({
          code: 'REFERENCED', entity: entry.entity, id: entry.id,
          message: `This ${itemName(info.def)} is still used by ${users.length} ` +
            `${userInfo ? itemName(userInfo.def) : first.entity} ${users.length === 1 ? 'record' : 'records'}: it cannot be removed.`,
          // `variant`, `title`: a pack words the refusal by entity, naming the record (R-CFG-17: a template projects follow).
          params: { count: users.length, by: first.entity, item: itemName(info.def), users: userInfo ? itemName(userInfo.def) : first.entity, variant: entry.entity, title: textOf(entry.before[info.def.titleField ?? info.def.businessKey?.[0] ?? 'id']) || entry.id },
        });
      }
    }
  }
}
