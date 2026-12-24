// The in-memory store (architecture § 5.2): tables with indexes, atomic
// transactions with full rollback, undo by gesture, soft deletion in cascade,
// optimistic versions, audit stamps, subscriptions and the read-only mode.
import {
  RefusalError, isRefusalError, type ChangeKind, type ChangeSet, type DeleteReport, type GestureInfo,
  type History, type ImpactReport, type Rec, type RecChange, type Refusal, type RestoreCandidate,
  type RestoreReport, type Result, type UndoResult,
} from '../model/records';
import type { Clock, Derivation, Store, StoreRule, Table, UserProvider, Writer } from '../model/services';
import type { EntityDef } from '../model/schema';
import { uuid } from '../util/ids';
import { Core, logWrite, type TxState } from './core';
import { batchRoots, deleteImpact, planRestore, restoreCandidates } from './softdelete';
import { TableImpl } from './table';
import {
  DEFAULT_UNDO_LIMIT, DELETION_MARKS, steppedRecord, undoProblem, undoRefusal, type UndoEntry,
} from './undo';
import { finishTx, TxWriter } from './writer';

export interface StoreOptions {
  entities: readonly EntityDef[];
  /** ISO timestamp provider; the system clock by default. */
  clock?: Clock;
  /** Current user for the audit stamps. */
  user?: UserProvider;
  /** Number of gestures kept for undo; all of them by default (§ 8 bis A), 10 in the Tracker (R-APP-20). */
  undoLimit?: number;
  /** Id generator, for tests. */
  newUuid?: () => string;
}

const systemClock: Clock = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

interface TxOutcome<R> {
  value: R;
  /** The gesture with its id. */
  gesture: GestureInfo;
  changes: RecChange[];
  softDeleted: boolean;
}

class StoreImpl implements Store {
  private readonly core: Core;
  private undoEntries: UndoEntry[] = [];
  private redoEntries: UndoEntry[] = [];
  private undoLimit: number;
  private readonly listeners = new Set<(change: ChangeSet) => void>();

  constructor(options: StoreOptions) {
    this.core = new Core(
      options.entities, options.clock ?? systemClock, options.user ?? (() => ''), options.newUuid ?? uuid,
    );
    this.undoLimit = Math.max(0, options.undoLimit ?? DEFAULT_UNDO_LIMIT);
  }

  // ---- reads ---------------------------------------------------------------

  table<T extends Rec = Rec>(entity: string): Table<T> {
    return this.core.reader.table<T>(entity);
  }

  entityDef(entity: string): EntityDef | undefined {
    return this.core.reader.entityDef(entity);
  }

  isHidden(entity: string, id: string): boolean {
    return this.core.isHidden(entity, id);
  }

  version(entity: string, id: string): number {
    return this.core.tableOf(entity)?.get(id)?._v ?? 0;
  }

  schema(): EntityDef[] {
    return this.core.schema.entities();
  }

  readOnly(): { on: boolean; reason?: string } {
    const reason = this.core.readOnlyReason;
    return reason === null ? { on: false } : { on: true, reason };
  }

  setReadOnly(reason: string | null): void {
    this.core.readOnlyReason = reason;
  }

  // ---- transactions ----------------------------------------------------------

  private readOnlyRefusal(): Refusal {
    return {
      code: 'READ_ONLY', message: `Read-only: ${this.core.readOnlyReason ?? ''}`.trim(),
      params: { reason: this.core.readOnlyReason ?? '' },
    };
  }

  /** Runs `fn` atomically; `raw` skips rules and derivations (undo, restore). */
  private run<R>(gesture: GestureInfo, raw: boolean, fn: (w: Writer, tx: TxState) => R): TxOutcome<R> {
    if (this.core.tx) throw new Error('A transaction is already open.');
    if (this.core.readOnlyReason !== null) throw new RefusalError(this.readOnlyRefusal());
    const tx: TxState = {
      gesture: { ...gesture, id: gesture.id ?? this.core.newUuid() }, log: new Map(), softDeleted: false, raw,
    };
    this.core.tx = tx;
    try {
      const value = fn(new TxWriter(this.core, tx), tx);
      finishTx(this.core, tx);
      return { value, gesture: tx.gesture, changes: this.core.changesOf(tx), softDeleted: tx.softDeleted };
    } catch (error) {
      // Everything is put back: nothing of the gesture stays written (R-APP-27).
      this.core.rollback(tx);
      throw error;
    } finally {
      this.core.tx = null;
    }
  }

  tx<R>(gesture: GestureInfo, fn: (w: Writer) => R): R {
    // A transaction opened inside another one joins it: one gesture, one undo entry.
    if (this.core.tx) return fn(new TxWriter(this.core, this.core.tx));
    const outcome = this.run(gesture, false, fn);
    // Every gesture can be undone, a deletion included, unless it says otherwise (§ 8 bis A).
    this.journal(outcome.gesture, outcome.changes, gesture.undoable ?? true);
    this.emit(outcome.softDeleted ? 'delete' : 'tx', outcome.gesture, outcome.changes);
    return outcome.value;
  }

  tryTx<R>(gesture: GestureInfo, fn: (w: Writer) => R): Result<R> {
    try {
      return { ok: true, value: this.tx(gesture, fn) };
    } catch (error) {
      if (isRefusalError(error)) return { ok: false, refusal: error.refusal };
      throw error;
    }
  }

  private journal(gesture: GestureInfo, changes: RecChange[], undoable: boolean): void {
    const journaled = changes.filter((change) => this.core.schema.info(change.entity)?.def.undo !== false);
    if (!undoable) {
      if (gesture.undoStack === 'clear') this.clearUndo();
      else if (journaled.length > 0) this.redoEntries = [];
      return;
    }
    if (journaled.length === 0) return;
    // Who, when, how many records: what a history panel shows. The instant is the one of the last write.
    let at = '';
    for (const change of journaled) {
      const stamp = String(change.after?._deletedOn ?? change.after?.updatedOn ?? '');
      if (stamp > at) at = stamp;
    }
    const stamped: GestureInfo = { ...gesture, at: at || this.core.clock(), by: this.core.user(), records: journaled.length };
    this.undoEntries.push({ gesture: stamped, changes: journaled });
    while (this.undoEntries.length > this.undoLimit) this.undoEntries.shift();
    this.redoEntries = [];
  }

  // ---- undo ----------------------------------------------------------------

  undoStack(): GestureInfo[] {
    return this.undoEntries.map((entry) => entry.gesture);
  }

  redoStack(): GestureInfo[] {
    return this.redoEntries.map((entry) => entry.gesture);
  }

  setUndoLimit(size: number): void {
    this.undoLimit = Number.isNaN(size) ? DEFAULT_UNDO_LIMIT : Math.max(0, Math.floor(size));
    while (this.undoEntries.length > this.undoLimit) this.undoEntries.shift();
  }

  clearUndo(): void {
    this.undoEntries = [];
    this.redoEntries = [];
  }

  exportHistory(): History {
    return { undo: this.undoEntries.slice(), redo: this.redoEntries.slice() };
  }

  loadHistory(history: History | undefined): void {
    const readable = (entries: unknown): UndoEntry[] =>
      (Array.isArray(entries) ? entries : []).filter((entry: UndoEntry | null) =>
        entry !== null && typeof entry === 'object' && typeof entry.gesture?.label === 'string'
        && Array.isArray(entry.changes)
        && entry.changes.every((c) => c && typeof c.entity === 'string' && typeof c.id === 'string'));
    this.undoEntries = readable(history?.undo);
    this.redoEntries = readable(history?.redo);
    while (this.undoEntries.length > this.undoLimit) this.undoEntries.shift();
  }

  undoTo(gestureId: string): UndoResult {
    if (!this.undoEntries.some((entry) => entry.gesture.id === gestureId)) {
      return {
        ok: false, removed: false,
        refusal: { code: 'NOTHING_TO_UNDO', message: 'This change is no longer in the history.' },
      };
    }
    for (;;) {
      const top = this.undoEntries[this.undoEntries.length - 1]!;
      const result = this.step('undo');
      if (!result.ok || top.gesture.id === gestureId) return result;
    }
  }

  undo(): UndoResult {
    return this.step('undo');
  }

  redo(): UndoResult {
    return this.step('redo');
  }

  private step(direction: 'undo' | 'redo'): UndoResult {
    const from = direction === 'undo' ? this.undoEntries : this.redoEntries;
    const to = direction === 'undo' ? this.redoEntries : this.undoEntries;
    const verb = direction === 'undo' ? 'undone' : 'redone';
    const entry = from[from.length - 1];
    if (!entry) {
      return {
        ok: false, removed: false,
        refusal: { code: 'NOTHING_TO_UNDO', message: `Nothing to ${direction}.` },
      };
    }
    if (this.core.readOnlyReason !== null) {
      return {
        ok: false, removed: false, gesture: entry.gesture,
        refusal: {
          code: 'READ_ONLY', message: `Nothing can be ${verb}: ${this.core.readOnlyReason}`,
          params: { reason: this.core.readOnlyReason },
        },
      };
    }
    // A refused gesture leaves the list: it will never apply (R-APP-24).
    const refuse = (problem: string): UndoResult => {
      from.pop();
      return { ok: false, removed: true, gesture: entry.gesture, refusal: undoRefusal(entry.gesture.label, problem, direction) };
    };
    const problem = undoProblem(this.core, entry, direction);
    if (problem) return refuse(problem);
    const gesture: GestureInfo = { label: entry.gesture.label, undoable: false };
    let outcome: TxOutcome<void>;
    try {
      outcome = this.run(gesture, true, (_w, tx) => this.applyStep(entry, direction, tx));
    } catch (error) {
      if (isRefusalError(error)) return refuse(error.refusal.message.replace(/\.$/, ''));
      throw error;
    }
    from.pop();
    to.push(entry);
    this.emit(direction, gesture, outcome.changes);
    return { ok: true, gesture: entry.gesture };
  }

  private applyStep(entry: UndoEntry, direction: 'undo' | 'redo', tx: TxState): void {
    const stamp = this.core.clock();
    const by = this.core.user();
    const ordered = direction === 'undo' ? entry.changes.slice().reverse() : entry.changes;
    for (const change of ordered) {
      const table = this.core.requireTable(change.entity);
      const next = steppedRecord(this.core, change, direction, stamp, by);
      logWrite(this.core, tx, change.entity, change.id, true);
      if (next) table.put(next);
      else table.delete(change.id);
    }
  }

  // ---- soft deletion ---------------------------------------------------------

  deleteImpact(entity: string, ids: string[]): ImpactReport {
    return deleteImpact(this.core, entity, ids);
  }

  softDelete(entity: string, ids: string[], gesture: GestureInfo): DeleteReport {
    const withId = { ...gesture, id: gesture.id ?? this.core.newUuid() };
    const result = this.tryTx(withId, (w) => w.softDelete(entity, ids));
    if (!result.ok) return { ok: false, batchId: withId.id, marked: 0, counts: {}, refusal: result.refusal };
    return { ok: true, batchId: withId.id, marked: result.value.marked, counts: result.value.counts };
  }

  restoreCandidates(): RestoreCandidate[] {
    return restoreCandidates(this.core);
  }

  restore(target: string | { entity: string; id: string }): RestoreReport {
    const refusedWith = (refusal: Refusal): RestoreReport => ({ ok: false, restored: 0, counts: {}, refusal });
    if (this.core.readOnlyReason !== null) {
      return refusedWith({
        code: 'READ_ONLY',
        message: `This workspace is open read-only: nothing can be restored. ${this.core.readOnlyReason}`.trim(),
        params: { reason: this.core.readOnlyReason },
      });
    }
    const roots = typeof target === 'string' ? batchRoots(this.core, target) : [target];
    if (roots.length === 0) {
      return refusedWith({ code: 'NOT_DELETED', message: 'This element is not deleted any more: the list was out of date.' });
    }
    // Everything is checked before anything is written: a refusal changes nothing.
    const restoring = new Map<string, Rec[]>();
    for (const root of roots) {
      const plan = planRestore(this.core, root.entity, root.id);
      if (plan.refusal) return refusedWith(plan.refusal);
      for (const [entity, recs] of plan.restoring) {
        const list = restoring.get(entity) ?? [];
        for (const rec of recs) if (!list.includes(rec)) list.push(rec);
        restoring.set(entity, list);
      }
    }
    const gesture: GestureInfo = { label: 'Restore Deleted' };
    const counts: Record<string, number> = {};
    let restored = 0;
    let outcome: TxOutcome<void>;
    try {
      outcome = this.run(gesture, true, (_w, tx) => {
        for (const [entity, recs] of restoring) {
          const table = this.core.requireTable(entity);
          for (const rec of recs) {
            const alive: Rec = { ...rec, _v: rec._v + 1 };
            for (const mark of DELETION_MARKS) delete alive[mark];
            // Marks only: the twins and parents were checked by the plan.
            logWrite(this.core, tx, entity, rec.id, false);
            table.put(alive);
            counts[entity] = (counts[entity] ?? 0) + 1;
            restored += 1;
          }
        }
      });
    } catch (error) {
      if (isRefusalError(error)) return refusedWith(error.refusal);
      throw error;
    }
    this.journal(outcome.gesture, outcome.changes, true);
    this.emit('restore', outcome.gesture, outcome.changes);
    return { ok: true, restored, counts };
  }

  // ---- subscriptions, rules, metadata ---------------------------------------

  subscribe(fn: (change: ChangeSet) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(kind: ChangeKind, gesture: GestureInfo, changes: RecChange[], meta?: string[]): void {
    if (changes.length === 0 && !meta && kind !== 'load' && kind !== 'schema') return;
    const change: ChangeSet = {
      kind, gesture, changes, entities: Array.from(new Set(changes.map((c) => c.entity))), ...(meta ? { meta } : {}),
    };
    let failure: unknown;
    for (const listener of Array.from(this.listeners)) {
      try {
        listener(change);
      } catch (error) {
        failure ??= error;
      }
    }
    if (failure !== undefined) throw failure;
  }

  addRule(rule: StoreRule): () => void {
    this.core.rules.push(rule);
    return () => {
      const at = this.core.rules.indexOf(rule);
      if (at >= 0) this.core.rules.splice(at, 1);
    };
  }

  registerDerivation(name: string, fn: Derivation): void {
    this.core.derivations.set(name, fn);
  }

  setSchema(entities: EntityDef[]): void {
    if (this.core.tx) throw new Error('The schema cannot change inside a transaction.');
    this.core.setSchema(entities);
    this.emit('schema', { label: 'Schema', undoable: false }, []);
  }

  getMeta<T = unknown>(key: string): T | undefined {
    return this.core.meta[key] as T | undefined;
  }

  setMeta(key: string, value: unknown): void {
    if (this.core.readOnlyReason !== null) throw new RefusalError(this.readOnlyRefusal());
    if (value === undefined) delete this.core.meta[key];
    else this.core.meta[key] = value;
    this.emit('meta', { label: 'Metadata', undoable: false }, [], [key]);
  }

  metaEntries(): Record<string, unknown> {
    return { ...this.core.meta };
  }

  exportTables(): Record<string, Rec[]> {
    const tables: Record<string, Rec[]> = {};
    for (const [key, table] of this.core.tables) tables[key] = table.all({ includeDeleted: true });
    return tables;
  }

  load(tables: Record<string, Rec[]>, meta: Record<string, unknown> = {}): void {
    if (this.core.tx) throw new Error('A workspace cannot be loaded inside a transaction.');
    for (const table of this.core.tables.values()) table.clear();
    for (const [key, table] of Array.from(this.core.tables)) {
      if (!table.info) this.core.tables.delete(key);
    }
    for (const [key, recs] of Object.entries(tables)) {
      let table = this.core.tables.get(key);
      // A table the schema does not know is kept and stored back as it is.
      if (!table) this.core.tables.set(key, (table = new TableImpl(key, undefined)));
      for (const rec of recs) {
        if (rec && typeof rec.id === 'string') table.put({ ...rec, _v: typeof rec._v === 'number' ? rec._v : 1 });
      }
    }
    this.core.meta = { ...meta };
    this.clearUndo();
    this.emit('load', { label: 'Load', undoable: false }, []);
  }
}

export function createStore(options: StoreOptions): Store {
  return new StoreImpl(options);
}
