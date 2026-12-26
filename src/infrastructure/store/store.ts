// The in-memory store (architecture § 5.2): tables with indexes, atomic
// transactions with full rollback, soft deletion in cascade, optimistic
// versions, audit stamps, subscriptions and the read-only mode. The history
// lives beside it: the journal (journal.ts) and the undo steps (steps.ts).
import {
  RefusalError, isRefusalError, type ChangeKind, type ChangeSet, type DeleteReport, type GestureInfo,
  type History, type ImpactReport, type MetaChange, type Rec, type RecChange, type Refusal, type RestoreCandidate,
  type RestoreReport, type Result, type StayingRecord, type UndoResult,
} from '../../domain/model/records';
import type { Derivation, StoreRule } from '../../domain/model/rules';
import type { Store, StoreOptions, Writer } from '../../application/ports/store';
import type { Table } from '../../domain/model/reading';
import type { EntityDef } from '../../domain/model/schema';
import { systemClock } from '../system/clock';
import { systemUuid } from '../system/uuid';
import { Core, logWrite, type TxState } from './core';
import { batchRoots, deleteImpact, planRestore, restoreCandidates } from '../../domain/data/softdelete';
import { TableImpl } from './table';
import { DELETION_MARKS } from '../../domain/data/undo';
import { Journal } from './journal';
import { Steps } from './steps';
import { finishTx, TxWriter } from './writer';

/** The options of the port; the clock and the id generator of the machine are used when none is given. */
export type EngineOptions = Omit<StoreOptions, 'clock' | 'newUuid'> & Partial<Pick<StoreOptions, 'clock' | 'newUuid'>>;

interface TxOutcome<R> {
  value: R;
  /** The gesture with its id. */
  gesture: GestureInfo;
  changes: RecChange[];
  /** The journaled metadata the transaction changed. */
  meta: MetaChange[];
  softDeleted: boolean;
}

/** What a probe throws once its rules accepted it: the transaction is taken back. */
const PROBED = Symbol('probed');

class StoreImpl implements Store {
  private readonly core: Core;
  private readonly journal: Journal;
  private readonly steps: Steps;
  private readonly listeners = new Set<(change: ChangeSet) => void>();
  private readonly word: (refusal: Refusal) => Refusal;

  constructor(options: EngineOptions) {
    this.word = options.word ?? ((refusal) => refusal);
    this.core = new Core(
      options.entities, options.clock ?? systemClock, options.user ?? (() => ''), options.newUuid ?? systemUuid,
    );
    this.journal = new Journal(this.core, { limit: options.undoLimit, coalesceMs: options.coalesceMs });
    this.steps = new Steps({
      core: this.core, journal: this.journal,
      runRaw: (gesture, fn) => {
        const outcome = this.run(gesture, true, (_w, tx) => fn(tx));
        return { changes: outcome.changes, meta: outcome.meta.map((change) => change.key) };
      },
      // A step that writes nothing (a gesture whose changes cancel out) still moves the history: the buttons that name it follow.
      announce: (direction, gesture, changes, meta) => (changes.length === 0 && meta.length === 0
        ? this.historyChanged(gesture.label) : this.emit(direction, gesture, changes, meta.length > 0 ? meta : undefined)),
      historyChanged: (label) => this.historyChanged(label),
    });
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
      gesture: { ...gesture, id: gesture.id ?? this.core.newUuid() }, log: new Map(), meta: new Map(), softDeleted: false, raw,
    };
    this.core.tx = tx;
    try {
      const value = fn(new TxWriter(this.core, tx), tx);
      finishTx(this.core, tx);
      return {
        value, gesture: tx.gesture, changes: this.core.changesOf(tx), meta: this.core.metaChangesOf(tx), softDeleted: tx.softDeleted,
      };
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
    // Every gesture can be undone, a deletion included (§ 8 bis A); only one that destroys an outside resource says otherwise.
    const historyId = this.journal.record(outcome.gesture, outcome.changes, outcome.meta, gesture.undoable ?? true);
    const meta = outcome.meta.map((change) => change.key);
    this.emit(outcome.softDeleted ? 'delete' : 'tx', outcome.gesture, outcome.changes, meta.length > 0 ? meta : undefined, historyId);
    return outcome.value;
  }

  group<R>(gesture: GestureInfo, fn: () => R, options: { atomic?: boolean } = {}): R {
    this.journal.openGroup({ ...gesture, id: gesture.id ?? this.core.newUuid() });
    const from = this.journal.grouped;
    const failed = (): void => {
      const written = options.atomic ? this.journal.takeFrom(from) : undefined;
      if (written) this.steps.takeBack(written);
    };
    const checked = <V>(value: V): V => {
      if (typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false) failed();
      return value;
    };
    const close = (): void => {
      const entry = this.journal.closeGroup();
      if (entry) this.emit('history', entry.gesture, [], undefined, entry.gesture.id);
    };
    let result: R;
    try {
      result = fn();
    } catch (error) {
      failed();
      close();
      throw error;
    }
    if (result instanceof Promise) return result.then(checked, (error: unknown) => { failed(); throw error; }).finally(close) as R;
    checked(result);
    close();
    return result;
  }

  tryTx<R>(gesture: GestureInfo, fn: (w: Writer) => R): Result<R> {
    try {
      return { ok: true, value: this.tx(gesture, fn) };
    } catch (error) {
      if (isRefusalError(error)) return { ok: false, refusal: this.word(error.refusal) };
      throw error;
    }
  }

  probe(fn: (w: Writer) => void): Refusal | null {
    if (this.core.tx) throw new Error('A transaction is already open.');
    try {
      // The rules run when a transaction finishes: it is finished, then taken back whatever they said.
      this.run({ label: 'probe' }, false, (w, tx) => {
        fn(w);
        finishTx(this.core, tx);
        throw PROBED;
      });
    } catch (error) {
      if (error === PROBED) return null;
      if (isRefusalError(error)) return this.word(error.refusal);
      throw error;
    }
    return null;
  }

  // ---- history ---------------------------------------------------------------

  undoStack(): GestureInfo[] {
    return this.journal.undo.map((entry) => entry.gesture);
  }

  redoStack(): GestureInfo[] {
    return this.journal.redo.map((entry) => entry.gesture);
  }

  setUndoLimit(size: number, maxChanges?: number): void {
    if (this.journal.setLimit(size, maxChanges)) this.historyChanged('History limit');
  }

  setCoalesceWindow(milliseconds: number): void {
    this.journal.setCoalesceWindow(milliseconds);
  }

  clearUndo(): void {
    this.journal.clear();
  }

  exportHistory(): History {
    return this.journal.export();
  }

  loadHistory(history: History | undefined): void {
    this.journal.load(history);
  }

  /** The lists of the history changed without the data: screens follow, the workspace is saved. */
  private historyChanged(label: string): void {
    this.emit('history', { label, undoable: false }, []);
  }

  undo(): UndoResult {
    return this.steps.undo();
  }

  redo(): UndoResult {
    return this.steps.redo();
  }

  undoTo(gestureId: string, options: { inclusive?: boolean } = {}): UndoResult {
    return this.steps.undoTo(gestureId, options.inclusive !== false);
  }

  undoOnly(gestureId: string, options: { cascade?: boolean } = {}): UndoResult {
    return this.steps.only('undo', gestureId, options.cascade === true);
  }

  redoOnly(gestureId: string, options: { cascade?: boolean } = {}): UndoResult {
    return this.steps.only('redo', gestureId, options.cascade === true);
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

  restore(target: string | { entity: string; id: string }, named?: GestureInfo): RestoreReport {
    const refusedWith = (refusal: Refusal): RestoreReport => ({ ok: false, restored: 0, counts: {}, refusal: this.word(refusal) });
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
    const stayed: StayingRecord[] = [];
    for (const root of roots) {
      const plan = planRestore(this.core, root.entity, root.id);
      if (plan.refusal) return refusedWith(plan.refusal);
      stayed.push(...(plan.staying ?? []));
      for (const [entity, recs] of plan.restoring) {
        const list = restoring.get(entity) ?? [];
        for (const rec of recs) if (!list.includes(rec)) list.push(rec);
        restoring.set(entity, list);
      }
    }
    // The business rules have their say on each record coming back (a refusal changes nothing).
    for (const [entity, recs] of restoring) {
      const def = this.core.requireInfo(entity).def;
      for (const rec of recs) {
        for (const rule of this.core.rulesFor(entity)) {
          const refusal = rule.onRestore?.({ entity, def, rec, reader: this.core.reader, restoring });
          if (refusal) return refusedWith(refusal);
        }
      }
    }
    const gesture: GestureInfo = named ?? { label: 'Restore Deleted' };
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
    const historyId = this.journal.record(outcome.gesture, outcome.changes, [], true);
    this.emit('restore', outcome.gesture, outcome.changes, undefined, historyId);
    return { ok: true, restored, counts, ...(stayed.length > 0 ? { stayed } : {}) };
  }

  // ---- subscriptions, rules, metadata ---------------------------------------

  subscribe(fn: (change: ChangeSet) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(kind: ChangeKind, gesture: GestureInfo, changes: RecChange[], meta?: string[], historyId?: string): void {
    if (changes.length === 0 && !meta && kind !== 'load' && kind !== 'schema' && kind !== 'history') return;
    const change: ChangeSet = {
      kind, gesture, changes, entities: Array.from(new Set(changes.map((c) => c.entity))),
      ...(meta ? { meta } : {}), ...(historyId ? { historyId } : {}),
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

export function createStore(options: EngineOptions): Store {
  return new StoreImpl(options);
}
