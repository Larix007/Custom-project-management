// Interfaces of the core services (architecture § 5.2 to § 5.4). A domain
// never imports another domain: it depends on the interfaces declared here.
import type { ConfigPack, WorkspaceOverrides } from './pack';
import type {
  ChangeSet, DeleteReport, GestureInfo, History, ImpactReport, Rec, Refusal, RestoreCandidate, RestoreReport,
  Result, Snapshot, UndoResult,
} from './records';
import type { EntityDef, FieldDef, ListDef, ListValueDef, SemanticRole, SettingDef } from './schema';

/** Current instant as an ISO-8601 UTC timestamp ("2026-11-07T14:05:09Z"). Injectable for tests. */
export type Clock = () => string;
/** Name of the current user, written in the audit stamps. */
export type UserProvider = () => string;

export interface ReadOptions {
  /** Soft-deleted records are left out unless asked for. */
  includeDeleted?: boolean;
}

/** Read access to the records of one entity. */
export interface Table<T extends Rec = Rec> {
  readonly entity: string;
  /** By id, deleted records included. */
  get(id: string): T | undefined;
  all(opts?: ReadOptions): T[];
  where(pred: (rec: T) => boolean, opts?: ReadOptions): T[];
  /**
   * By field values compared in the normal form of each field (R-DAT-08);
   * a living record wins over a deleted one (R-DAT-09).
   */
  byKey(values: Record<string, unknown>, opts?: ReadOptions): T | undefined;
  /** Indexed look-up of the records whose `field` holds `value` (references, lists). */
  find(field: string, value: unknown, opts?: ReadOptions): T[];
  count(opts?: ReadOptions): number;
}

export interface Reader {
  table<T extends Rec = Rec>(entity: string): Table<T>;
  entityDef(entity: string): EntityDef | undefined;
  /** True for a deleted record, or one with a deleted ancestor (R-DAT-37). */
  isHidden(entity: string, id: string): boolean;
}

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
  /** Aborts the transaction with a business refusal. */
  refuse(code: string, message: string, extra?: Omit<Refusal, 'code' | 'message'>): never;
}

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
 * may refuse (architecture § 5.2). Domains register their own.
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

export interface Store extends Reader {
  /** Atomic: everything is rolled back when `fn` throws; one undo entry. A refusal throws a RefusalError. */
  tx<R>(gesture: GestureInfo, fn: (w: Writer) => R): R;
  /** As `tx`, a business refusal being returned as a value. */
  tryTx<R>(gesture: GestureInfo, fn: (w: Writer) => R): Result<R>;
  undo(): UndoResult;
  redo(): UndoResult;
  /** Undoes every gesture down to this one, included (history panel); stops at the first refusal. */
  undoTo(gestureId: string): UndoResult;
  /** Gestures that can be undone, the most recent last, with who, when and how many records. */
  undoStack(): GestureInfo[];
  redoStack(): GestureInfo[];
  /** Number of gestures kept; `Infinity` keeps them all. */
  setUndoLimit(size: number): void;
  clearUndo(): void;
  /** The undo and redo lists, to be stored with the workspace. */
  exportHistory(): History;
  /** Puts back a stored history; entries that cannot be read are left out. */
  loadHistory(history: History | undefined): void;
  softDelete(entity: string, ids: string[], gesture: GestureInfo): DeleteReport;
  deleteImpact(entity: string, ids: string[]): ImpactReport;
  restore(target: string | { entity: string; id: string }): RestoreReport;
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
  /** Workspace metadata, stored with the data, outside undo. */
  getMeta<T = unknown>(key: string): T | undefined;
  setMeta(key: string, value: unknown): void;
  metaEntries(): Record<string, unknown>;
  /** Every table as stored, deleted records included. */
  exportTables(): Record<string, Rec[]>;
  /** Replaces the whole content (opening a workspace); clears undo. */
  load(tables: Record<string, Rec[]>, meta?: Record<string, unknown>): void;
}

/** All persistence goes through this interface (architecture § 1, § 5.2). */
export interface StorageAdapter {
  load(): Promise<Snapshot | null>;
  save(snapshot: Snapshot, changes: ChangeSet): Promise<void>;
}

export interface SettingsService {
  /** The declared definition of a setting, if any. */
  def(key: string): SettingDef | undefined;
  /** Stored value, else the declared default, else `fallback`. */
  get<T = unknown>(key: string, fallback?: T): T;
  getText(key: string, fallback?: string): string;
  getNumber(key: string, fallback?: number): number;
  getBool(key: string, fallback?: boolean): boolean;
  /** Written at once, outside any gesture (R-DAT-32); a value equal to the default is stored empty. */
  set(key: string, value: unknown): Result<void>;
  reset(key: string): Result<void>;
  /** True when a value is stored (differs from the default). */
  isStored(key: string): boolean;
}

/** A value of a list as stored in the workspace. */
export interface ListValue extends ListValueDef {
  list: string;
  active: boolean;
  sort: number;
  roles: SemanticRole[];
}

export interface ListService {
  def(listId: string): ListDef | undefined;
  /** Every value, active or not, in order. */
  values(listId: string): ListValue[];
  /** What a form offers: the active values, plus the held value when it is no longer offered. */
  offered(listId: string, held?: unknown): ListValue[];
  /** The list's own spelling of a value, or undefined when it is not in the list. */
  resolve(listId: string, candidate: unknown): string | undefined;
  hasRole(listId: string, value: unknown, role: SemanticRole): boolean;
  /** Values of the list that carry the role, in order. */
  withRole(listId: string, role: SemanticRole): ListValue[];
  /** Display label of a value ("(inactive)" is added by the caller when needed). */
  label(listId: string, value: unknown): string;
}

export interface ConfigService {
  /** The delivered pack with the workspace overrides applied. */
  pack(): ConfigPack;
  delivered(): ConfigPack;
  overrides(): WorkspaceOverrides;
  entity(key: string): EntityDef | undefined;
  field(entity: string, key: string): FieldDef | undefined;
  feature<T = Record<string, unknown>>(name: string): T | undefined;
  /** Applies a change of the overrides, stores it and refreshes the schema. */
  updateOverrides(change: (draft: WorkspaceOverrides) => void): Result<void>;
  addCustomField(entity: string, field: FieldDef): Result<FieldDef>;
  editCustomField(entity: string, key: string, patch: Partial<Omit<FieldDef, 'key'>>): Result<FieldDef>;
  /** `purge`: the values held by the records are erased too. */
  removeCustomField(entity: string, key: string, opts?: { purge?: boolean }): Result<void>;
  subscribe(fn: () => void): () => void;
}

export interface I18n {
  readonly locale: 'fr' | 'en';
  /** Translated text with `{name}` placeholders; `count` selects a plural form. */
  t(key: string, params?: Record<string, unknown>): string;
  has(key: string): boolean;
}

/** The kernel services every feature receives. */
export interface KernelServices {
  store: Store;
  config: ConfigService;
  settings: SettingsService;
  lists: ListService;
  i18n: I18n;
  clock: Clock;
  user: UserProvider;
}

/**
 * Interfaces a domain offers to the others (planning, budget, gates…). Each
 * domain declares its own here so that no domain imports another one
 * (architecture § 3).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DomainServices {}

export type Services = KernelServices & Partial<DomainServices>;
