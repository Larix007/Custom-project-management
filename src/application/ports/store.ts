// The store port (architecture § 5.2): the repository of the records, with
// atomic transactions, the history of the gestures and soft deletion. The use
// cases depend on this interface only; the engine lives in the infrastructure.
import type { Reader } from '../../domain/model/reading';
import type {
  ChangeSet, DeleteReport, GestureInfo, History, ImpactReport, Rec, Refusal, RestoreCandidate, RestoreReport,
  Result, UndoResult,
} from '../../domain/model/records';
import type { Derivation, StoreRule } from '../../domain/model/rules';
import type { EntityDef } from '../../domain/model/schema';
import type { Clock, IdGenerator, UserProvider } from './system';

export interface UpdateOptions {
  /** Optimistic lock: refused (code STALE) when the record is at another version. */
  expectedVersion?: number;
}

export interface RemoveOptions {
  /** Physically removes a record of an entity whose policy is `soft` or `deactivate` (archive, reset). */
  purge?: boolean;
}

/** Write access inside a transaction; reads see the writes already made. */
export interface Writer extends Reader {
  readonly gesture: GestureInfo;
  /**
   * Creates a record; `values.id` is kept when given, else an id is generated (EntityDef.idSpec).
   * Derived fields, business rules and constraints run when the transaction commits: the record
   * returned here is the one written so far, to be read again from the table after the commit.
   */
  insert<T extends Rec = Rec>(entity: string, values: Record<string, unknown>): T;
  update<T extends Rec = Rec>(entity: string, id: string, patch: Record<string, unknown>, opts?: UpdateOptions): T;
  /** Physical removal, following the removal policy of the entity. */
  remove(entity: string, id: string, opts?: RemoveOptions): void;
  /** Marks the records and their living descendants under the batch of the gesture. */
  softDelete(entity: string, ids: string[]): { marked: number; counts: Record<string, number> };
  /**
   * Writes a value of the workspace metadata as part of the gesture (the configuration overrides):
   * journaled, undone and rolled back with it. `undefined` removes the key.
   */
  setMeta(key: string, value: unknown): void;
  /** Aborts the transaction with a business refusal. */
  refuse(code: string, message: string, extra?: Omit<Refusal, 'code' | 'message'>): never;
}

export interface Store extends Reader {
  /** Atomic: everything is rolled back when `fn` throws; one undo entry. A refusal throws a RefusalError. */
  tx<R>(gesture: GestureInfo, fn: (w: Writer) => R): R;
  /** As `tx`, a business refusal being returned as a value. */
  tryTx<R>(gesture: GestureInfo, fn: (w: Writer) => R): Result<R>;
  /**
   * Would a transaction that writes this be accepted? Runs `fn` and every rule as `tx` does, then takes everything
   * back: nothing stays written, nothing enters the history, no change is announced. Null when it would be accepted,
   * else the refusal the write would get, word for word (the working copy of a window is checked this way).
   */
  probe(fn: (w: Writer) => void): Refusal | null;
  /**
   * Runs a use case made of several transactions as ONE gesture: one history entry holds what
   * they all wrote. `fn` may return a promise: the group closes when it settles. What was
   * committed before a failure stays written, and stays one entry - unless `atomic`: when `fn`
   * throws, or returns a refused `Result`, everything it wrote is taken back and nothing enters the history.
   */
  group<R>(gesture: GestureInfo, fn: () => R, options?: { atomic?: boolean }): R;
  /** Undoes the last gesture of the user; system entries above it are stepped over when they wrote nothing of it. */
  undo(): UndoResult;
  redo(): UndoResult;
  /**
   * Undoes every gesture down to this one in one atomic step (history panel): the gesture
   * itself too, unless `inclusive` is false ("come back to this point"). All or nothing.
   */
  undoTo(gestureId: string, options?: { inclusive?: boolean }): UndoResult;
  /**
   * Undoes this gesture alone, wherever it is in the list. Refused when later gestures wrote
   * the same fields: they are named (`blockers`), and `cascade` undoes them with it.
   */
  undoOnly(gestureId: string, options?: { cascade?: boolean }): UndoResult;
  /** Redoes this undone gesture alone; `cascade` redoes with it the undone gestures it depends on. */
  redoOnly(gestureId: string, options?: { cascade?: boolean }): UndoResult;
  /** Gestures that can be undone, the most recent last, with who, when and how many records. */
  undoStack(): GestureInfo[];
  redoStack(): GestureInfo[];
  /**
   * Number of gestures kept; `Infinity` keeps them all. The oldest beyond it are folded into a checkpoint.
   * `maxChanges`: the size of the history in record changes kept (0 or `Infinity`: no size limit; absent: as
   * it was). Beyond it the oldest gestures are folded too, the most recent one always staying undoable.
   */
  setUndoLimit(size: number, maxChanges?: number): void;
  /** Rapid edits of the same cell made within this delay become one entry; 0 keeps them apart. */
  setCoalesceWindow(milliseconds: number): void;
  clearUndo(): void;
  /** The undo and redo lists and the checkpoint, to be stored with the workspace and read by the history panel. */
  exportHistory(): History;
  /** Puts back a stored history; entries that cannot be read are left out. */
  loadHistory(history: History | undefined): void;
  softDelete(entity: string, ids: string[], gesture: GestureInfo): DeleteReport;
  deleteImpact(entity: string, ids: string[]): ImpactReport;
  /** Brings back a deleted record (or a whole batch) and what was deleted with it: one history entry, named by `gesture`. */
  restore(target: string | { entity: string; id: string }, gesture?: GestureInfo): RestoreReport;
  restoreCandidates(): RestoreCandidate[];
  readOnly(): { on: boolean; reason?: string };
  /** `null` makes the store writable again. */
  setReadOnly(reason: string | null): void;
  subscribe(fn: (change: ChangeSet) => void): () => void;
  /** Version of a record (0 when it does not exist): optimistic lock. */
  version(entity: string, id: string): number;
  schema(): EntityDef[];
  /** Replaces the schema (custom field added, pack reloaded); the data is kept. */
  setSchema(entities: EntityDef[]): void;
  addRule(rule: StoreRule): () => void;
  registerDerivation(name: string, fn: Derivation): void;
  /** Workspace metadata, stored with the data. Written here it stays outside the history (technical counters). */
  getMeta<T = unknown>(key: string): T | undefined;
  setMeta(key: string, value: unknown): void;
  metaEntries(): Record<string, unknown>;
  /** Every table as stored, deleted records included. */
  exportTables(): Record<string, Rec[]>;
  /** Replaces the whole content (opening a workspace); clears undo. */
  load(tables: Record<string, Rec[]>, meta?: Record<string, unknown>): void;
}

export interface StoreOptions {
  entities: readonly EntityDef[];
  /** ISO timestamp provider. */
  clock: Clock;
  /** Current user for the audit stamps; nobody when absent. */
  user?: UserProvider;
  /** Number of gestures kept for undo; all of them by default (§ 8 bis A, where the Tracker kept 10: R-APP-20). */
  undoLimit?: number;
  /** Delay within which two edits of the same cell become one entry; none by default. */
  coalesceMs?: number;
  /** Generator of the ids of the records and of the gestures. */
  newUuid: IdGenerator;
  /**
   * Words a refusal in the language of the user and the terms of the pack before it is handed back: what a rule
   * of the engine refused reads the same on every screen. As the rule wrote it when absent.
   */
  word?: (refusal: Refusal) => Refusal;
}

/** Builds an empty store for a schema: the adapter the composition root chose. */
export type StoreFactory = (options: StoreOptions) => Store;
