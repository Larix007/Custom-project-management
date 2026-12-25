// How the pure rules read the data (architecture § 5.2): tables, the lists
// and the settings as plain interfaces. The domain declares what it needs;
// the store and the services of the outer rings provide it.
import type { Rec } from './records';
import type { EntityDef, ListDef, ListValueDef, SemanticRole } from './schema';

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
  /**
   * Indexed look-up of the records whose `field` holds `value` (references, lists).
   * The records come in the order of the table, the order of `all()`: the order in which
   * they entered it. Updating a record never moves it; a caller that shows them sorts them
   * by its own rule and can rely on this order to break ties.
   */
  find(field: string, value: unknown, opts?: ReadOptions): T[];
  count(opts?: ReadOptions): number;
}

export interface Reader {
  table<T extends Rec = Rec>(entity: string): Table<T>;
  entityDef(entity: string): EntityDef | undefined;
  /** True for a deleted record, or one with a deleted ancestor (R-DAT-37). */
  isHidden(entity: string, id: string): boolean;
}

/** A value of a list as stored in the workspace. */
export interface ListValue extends ListValueDef {
  list: string;
  active: boolean;
  sort: number;
  roles: SemanticRole[];
}

/** What the rules ask the value lists. */
export interface ListLookup {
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

/** What the rules ask the settings: the stored value, else the declared default, else `fallback`. */
export interface SettingReader {
  get<T = unknown>(key: string, fallback?: T): T;
}
