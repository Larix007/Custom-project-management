// Records, gestures, refusals and change sets: the vocabulary shared by the
// store, the storage adapters and every domain (architecture § 5.2).
import type { WorkspaceOverrides } from './pack';

/** A stored record. Underscore fields are owned by the store. */
export interface Rec {
  id: string;
  /** Version, incremented at each write (optimistic lock). */
  _v: number;
  /** Soft deletion: the batch (one per gesture), when and by whom (R-DAT-35, R-DAT-36). */
  _deletedBatch?: string;
  _deletedOn?: string;
  _deletedBy?: string;
  createdOn?: string;
  createdBy?: string;
  updatedOn?: string;
  updatedBy?: string;
  [k: string]: unknown;
}

/** Fields owned by the store: never written through a patch. */
export const SYSTEM_FIELDS: readonly string[] = [
  'id', '_v', '_deletedBatch', '_deletedOn', '_deletedBy', 'createdOn', 'createdBy', 'updatedOn', 'updatedBy',
];

/** One user gesture = one transaction = one undo entry (architecture § 4, principle 6). */
export interface GestureInfo {
  /** Shown as "Undo <label>" (R-APP-22). */
  label: string;
  /** Identifies the gesture; also the deletion batch of what it soft-deletes. Generated when absent. */
  id?: string;
  /** `false`: the gesture never enters the undo stack. Default true, a deletion included (§ 8 bis A). */
  undoable?: boolean;
  /**
   * For a gesture that is not undoable: `bypass` (default) leaves the stack as
   * it is; `clear` empties it (archive, import, reset: nothing before can be undone).
   */
  undoStack?: 'bypass' | 'clear';
  /** Command that produced the gesture. */
  command?: string;
  /** Filled by the store when the gesture enters the history: when, by whom, how many records. */
  at?: string;
  by?: string;
  records?: number;
}

/** A business refusal: a value, never a technical exception (architecture § 5.2). */
export interface Refusal {
  code: string;
  message: string;
  entity?: string;
  id?: string;
  field?: string;
  params?: Record<string, unknown>;
}

/** Carries a Refusal out of a transaction, which is then rolled back entirely. */
export class RefusalError extends Error {
  readonly refusal: Refusal;
  constructor(refusal: Refusal) {
    super(refusal.message);
    this.name = 'RefusalError';
    this.refusal = refusal;
  }
}

export function isRefusalError(e: unknown): e is RefusalError {
  return e instanceof RefusalError;
}

/** Outcome of an operation that may be refused. */
export type Result<T> = { ok: true; value: T } | { ok: false; refusal: Refusal };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}
export function refused<T = never>(refusal: Refusal): Result<T> {
  return { ok: false, refusal };
}
export function refusal(code: string, message: string, extra?: Omit<Refusal, 'code' | 'message'>): Refusal {
  return { code, message, ...extra };
}

/** One record written by a transaction. */
export interface RecChange {
  entity: string;
  id: string;
  op: 'insert' | 'update' | 'remove';
  before?: Rec;
  after?: Rec;
}

export type ChangeKind = 'tx' | 'undo' | 'redo' | 'delete' | 'restore' | 'load' | 'meta' | 'schema';

/** What subscribers receive after each committed change (view and cache invalidation). */
export interface ChangeSet {
  kind: ChangeKind;
  gesture: GestureInfo;
  changes: RecChange[];
  /** Keys of the entities touched. */
  entities: string[];
  /** Keys of the workspace metadata touched. */
  meta?: string[];
}

/** One gesture of the history: what it wrote, record by record (architecture § 8 bis A). */
export interface HistoryEntry {
  gesture: GestureInfo;
  changes: RecChange[];
}

/** The undo and redo lists as stored with the workspace, the most recent gesture last. */
export interface History {
  undo: HistoryEntry[];
  redo: HistoryEntry[];
}

export type UndoResult =
  | { ok: true; gesture: GestureInfo }
  /** `removed`: the refused gesture left the list (R-APP-24). */
  | { ok: false; refusal: Refusal; gesture?: GestureInfo; removed: boolean };

/** What a deletion would mark and hide, before it is confirmed. */
export interface ImpactReport {
  /** Living records that would be marked, by entity (the selected ones included). */
  counts: Record<string, number>;
  /** Dependent records without a mark that would be hidden, by entity (R-DAT-37). */
  hidden: Record<string, number>;
  total: number;
}

export interface DeleteReport {
  ok: boolean;
  batchId: string;
  /** Number of records marked (0 when already deleted, R-DAT-36). */
  marked: number;
  counts: Record<string, number>;
  refusal?: Refusal;
}

export interface RestoreReport {
  ok: boolean;
  restored: number;
  counts: Record<string, number>;
  refusal?: Refusal;
}

/** A deleted record whose parents are alive: it can be offered for restoration (R-DAT-39). */
export interface RestoreCandidate {
  entity: string;
  id: string;
  batchId: string;
  deletedOn: string;
  deletedBy: string;
  rec: Rec;
}

/** Compatibility of a stored workspace with the engine (R-DAT-13). */
export type Verdict = 'TOO_OLD' | 'NEWER' | 'MIGRATE' | 'CURRENT';

/** The whole workspace as stored: one snapshot per workspace (architecture § 6). */
export interface Snapshot {
  format: 'jalons';
  /** Version of the storage schema that wrote the snapshot. */
  schemaVersion: number;
  /** Lowest engine schema allowed to write this workspace. */
  minEngineSchema: number;
  pack: { id: string; version: number };
  /** Workspace metadata: pack update counter, creation stamps… */
  meta: Record<string, unknown>;
  overrides: WorkspaceOverrides;
  /** Records by entity key, deleted ones included. */
  tables: Record<string, Rec[]>;
  /** The gestures that can still be undone or redone: the history survives a reload. */
  history?: History;
  savedOn: string;
}
