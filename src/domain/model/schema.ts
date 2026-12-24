// Declarative schema: everything the engine knows about the data is declared
// here and delivered by a configuration pack (architecture § 4, § 5.1).
// All these definitions are plain serialisable JSON.

/** The value kinds a field may hold (architecture § 5.1). */
export type FieldKind =
  | 'text'
  | 'longtext'
  | 'code'
  | 'integer'
  | 'number'
  | 'money'
  | 'percent'
  | 'date'
  | 'month'
  | 'bool'
  | 'list'
  | 'multilist'
  | 'ref'
  | 'multiref'
  | 'color'
  | 'timestamp'
  | 'user'
  | 'json';

export const FIELD_KINDS: readonly FieldKind[] = [
  'text', 'longtext', 'code', 'integer', 'number', 'money', 'percent', 'date', 'month', 'bool',
  'list', 'multilist', 'ref', 'multiref', 'color', 'timestamp', 'user', 'json',
];

/**
 * How two values of a field are compared for uniqueness and key look-ups
 * (R-DAT-07, R-DAT-08, R-DAT-94, R-SCH-01):
 * - `code`    upper case, every whitespace removed ("ab 12" = "AB12");
 * - `listKey` as `code`, hyphens and underscores ignored too;
 * - `text`    trimmed, case ignored;
 * - `none`    exact text.
 */
export type Normalize = 'code' | 'listKey' | 'text' | 'none';

/** A serialisable test on one field of a record; a list of conditions is a conjunction. */
export interface Condition {
  field: string;
  op: 'eq' | 'ne' | 'in' | 'notIn' | 'empty' | 'notEmpty' | 'gt' | 'gte' | 'lt' | 'lte';
  value?: unknown;
  /** Comparison of texts; defaults to `text` (trimmed, case ignored). */
  normalize?: Normalize;
}

/**
 * One step of "empty = follows the default" (architecture § 4, principle 3):
 * the effective value of an empty field is looked up along these steps, in order.
 */
export type InheritStep =
  /** Follow the reference held by `via` and read `field` of the target (its effective value). */
  | { via: string; field: string }
  /** Read a setting. */
  | { setting: string }
  /** A constant. */
  | { value: unknown };

/** What happens to a record that references a target being physically removed. */
export type OnTargetRemoved = 'restrict' | 'clear' | 'cascade';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** For `list` / `multilist`: the id of the value list. */
  list?: string;
  /** For `ref` / `multiref`: the key of the referenced entity. */
  ref?: string;
  required?: boolean;
  /** Unique among the living records, or deleted ones included. */
  unique?: 'live' | 'all';
  /** Comparison form; the default depends on the kind (code → `code`, list → `listKey`, text → `text`). */
  normalize?: Normalize;
  /** Value written at creation when none is given. */
  default?: unknown;
  /** What an empty stored value stands for when nothing is inherited (R-DAT-08). */
  emptyMeans?: unknown;
  /** Where the effective value of an empty field comes from, before `emptyMeans`. */
  inherit?: InheritStep[];
  readOnly?: boolean;
  /** Name of a registered calculation: the value is recomputed at each write (materialised). */
  derived?: string;
  /** Form section / column family. */
  group?: string;
  /** Added by the user at run time (stored in the workspace overrides). */
  custom?: boolean;
  help?: string;
  /** Bounds for numeric kinds. */
  min?: number;
  max?: number;
  /** For `ref` / `multiref`: behaviour when the target is physically removed (default `restrict`). */
  onTargetRemoved?: OnTargetRemoved;
  /** Reporting export contract (R-DAT-87..93). */
  export?: { column: string; type: string };
  /** Free options read by a feature or a view (width, format, family colour…). */
  options?: Record<string, unknown>;
}

/** A link to a parent record: deletion cascades and hiding follow it (R-DAT-36, R-DAT-37). */
export interface ParentLink {
  entity: string;
  /** The `ref` field of the child that holds the parent id. */
  field: string;
  /**
   * `false`: the child is neither soft-deleted with nor hidden by this parent
   * (immutable snapshots are never hidden by a deletion, R-DAT-37).
   */
  cascade?: boolean;
}

/** A uniqueness rule over one or several fields (R-DAT-94). */
export interface UniqueConstraint {
  /** Name used in refusals; defaults to the joined field keys. */
  name?: string;
  fields: string[];
  /** `live`: among the living records; `all`: deleted ones included. */
  scope: 'live' | 'all';
  /** Records where one of the fields is empty are not compared (default true). */
  ignoreEmpty?: boolean;
  /** Only records matching these conditions are compared. */
  where?: Condition[];
  /**
   * With scope `live`: what creating (or re-keying) a record does when a DELETED
   * record holds the key. `refuse` (default): "… deleted on … by …: restore it"
   * (R-DAT-38); `allow`: the twin is created.
   */
  deletedTwin?: 'refuse' | 'allow';
  /** Message of the refusal; placeholders `{label}`, `{value}`. */
  message?: string;
}

/** How record ids are formed (R-DAT-03..05). */
export type IdSpec =
  | { kind: 'uuid' }
  /** Prefix + highest existing number + 1, zero padded; never below `floor`. */
  | { kind: 'sequence'; prefix: string; pad?: number; floor?: number }
  /** `<parent id>-NN`, numbered within the parent. */
  | { kind: 'derived'; parentField: string; pad?: number }
  /**
   * The id is a readable code supplied by the caller; with `from`, a record created without one
   * forms it from that field (upper case, plain letters, "_" between words, `max` characters,
   * made unique by _2, _3…) and keeps it for good (R-CFG-16).
   */
  | { kind: 'code'; from?: string; max?: number };

/** Class of an entity for maintenance commands such as "reset" (R-APP-51). */
export type EntityClass = 'work' | 'reference' | 'system';

export interface EntityDef {
  key: string;
  label: string;
  labelPlural: string;
  fields: FieldDef[];
  /** Fields forming the business key: unique among the living records. */
  businessKey?: string[];
  /** Other uniqueness rules. */
  uniques?: UniqueConstraint[];
  /** Parent link(s) followed by cascades (architecture: `parent`; several are allowed). */
  parent?: ParentLink | ParentLink[];
  /** `soft`: marked deleted, restorable; `deactivate`: never removed; `hard`: physically removed. */
  removal: 'soft' | 'deactivate' | 'hard';
  /** For `deactivate`: the field that carries the active state and its two values. */
  activeField?: { field: string; active: unknown; inactive: unknown };
  /** Whether writes to this entity enter the undo journal (R-DAT-31). */
  undo: boolean;
  /** Archive perimeter this entity belongs to (R-DAT-44..46). */
  archiveScope?: string;
  /** Table name of the reporting export contract. */
  exportTable?: string;
  idSpec?: IdSpec;
  class?: EntityClass;
  /** Field shown as the title of a record; defaults to the business key. */
  titleField?: string;
  /**
   * Rows matching these conditions are materialised copies of a computation:
   * they never count as linked records (R-APP-25, stored forecast rows).
   */
  derivedRows?: Condition[];
  /** Free options read by a feature (restore rules, level, role in the planning…). */
  options?: Record<string, unknown>;
}

/** A level of containers that carry work items (architecture § 4). */
export interface LevelDef {
  key: string;
  label: string;
  labelPlural?: string;
  /** Entity whose records are the containers ("lines") of this level. */
  entity: string;
  /** Parent level, when the containers are nested (PN Level under Project). */
  parent?: string;
  /** Field of the container that references its parent-level container. */
  parentField?: string;
  /** Field of the work-item entity that references a container of this level. */
  workItemField?: string;
  options?: Record<string, unknown>;
}

/**
 * Base semantic roles (architecture § 4, principle 2). A rule tests a role,
 * never a literal value; a pack may declare further roles of its own.
 */
export type BaseRole =
  | 'open'
  | 'closed'
  | 'done'
  | 'cancelled'
  | 'blocked'
  | 'reopen-target'
  | 'default'
  | 'archivable'
  | 'out-of-budget'
  | 'reserved';
export type SemanticRole = BaseRole | (string & {});

export const BASE_ROLES: readonly BaseRole[] = [
  'open', 'closed', 'done', 'cancelled', 'blocked', 'reopen-target', 'default', 'archivable',
  'out-of-budget', 'reserved',
];

export interface ListValueDef {
  /** The stored spelling of the value. */
  value: string;
  /** Display label when it differs from the value ("Even" for EQUAL). */
  label?: string;
  /** Absent = active (R-SCH-84). */
  active?: boolean;
  sort?: number;
  roles?: SemanticRole[];
  color?: string;
  /** Former spellings still read ("CANCELED"). */
  aliases?: string[];
  note?: string;
}

export interface ListDef {
  id: string;
  label: string;
  /** Delivered values: written once into the workspace, only while the list is empty (R-DAT-98). */
  values: ListValueDef[];
  /** `false`: a value outside the list is never refused (provenance lists). Default true. */
  strict?: boolean;
  /** `true`: the user cannot add, deactivate or reorder values. Default false. */
  locked?: boolean;
  /** `true`: an empty entry resolves to the first value (closed vocabulary, R-SCH-01). */
  emptyIsFirst?: boolean;
  options?: Record<string, unknown>;
}

/** A typed key-value setting declared by the pack (R-DAT-32). */
export interface SettingDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** `workspace`: shared by the team; `user`: one value per user. */
  scope: 'workspace' | 'user';
  default?: unknown;
  list?: string;
  group?: string;
  help?: string;
  min?: number;
  max?: number;
  /** Forgotten when the workspace is duplicated as an empty template (R-APP-51, C-APP-54). */
  forgetOnReset?: boolean;
  options?: Record<string, unknown>;
}

export type ViewKind =
  | 'grid'
  | 'tree'
  | 'matrix'
  | 'gantt'
  | 'board'
  | 'agenda'
  | 'report'
  | 'form'
  | (string & {});

export interface ViewColumn {
  /** Field key, or a path through references ("typeId.stage"). */
  field: string;
  label?: string;
  width?: number;
  pinned?: boolean;
  hidden?: boolean;
  editable?: boolean;
  /** Column family, used for header colours and grouped show/hide. */
  family?: string;
  format?: string;
  options?: Record<string, unknown>;
}

export interface SortSpec {
  field: string;
  dir?: 'asc' | 'desc';
}

/** A view defined by configuration (architecture § 4). */
export interface ViewDef {
  id: string;
  label: string;
  kind: ViewKind;
  /** `project`: shown in the tabs of a project; `workspace`: global. */
  scope?: 'project' | 'workspace';
  entity?: string;
  level?: string;
  columns?: ViewColumn[];
  filters?: Condition[];
  sort?: SortSpec[];
  groupBy?: string[];
  /** Command ids, `'-'` for a separator (architecture § 5.3). */
  toolbar?: string[];
  contextMenu?: string[];
  /** Position among the views. */
  order?: number;
  options?: Record<string, unknown>;
}

/** The display state a user saves under a name for a view. */
export interface SavedViewState {
  columns?: ViewColumn[];
  filters?: Condition[];
  sort?: SortSpec[];
  groupBy?: string[];
  options?: Record<string, unknown>;
}
