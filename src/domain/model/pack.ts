// The configuration pack: a serialisable description of everything that is
// specific to one way of managing projects (architecture § 5.1), and the
// workspace overrides that record what the user changed in the application.
import type {
  EntityDef, FieldDef, LevelDef, ListDef, ListValueDef, SettingDef, ViewDef,
} from './schema';

/** A change of label, shortcut or visibility of a registered command. */
export interface CommandOverride {
  id: string;
  label?: string;
  shortcut?: string | null;
  group?: string;
  hidden?: boolean;
}

/** How one column of a source file feeds one field. */
export interface ImportColumn {
  /** Accepted headers, compared trimmed and case-insensitively. */
  source: string[];
  field: string;
  required?: boolean;
  /** Reading applied to the cell; defaults to the kind of the field. */
  parse?: 'text' | 'code' | 'date' | 'date-strict' | 'number' | 'money' | 'integer' | 'bool' | 'list';
  /** For a reference: the field of the target entity the cell is matched against. */
  matchOn?: string;
  /** Value used for an empty cell. */
  default?: unknown;
}

/** How one table (sheet, CSV file, JSON array) feeds one entity. */
export interface ImportTable {
  entity: string;
  /** Sheet or table names accepted for this entity. */
  source: string[];
  /** Fields that identify an existing record (update instead of create). */
  key: string[];
  columns: ImportColumn[];
  /** Values written on every imported record. */
  constants?: Record<string, unknown>;
  mode?: 'upsert' | 'insert-only' | 'update-only';
}

/** A way of reading a tabular file into entities, with a plan preview (architecture § 4). */
export interface ImportProfile {
  id: string;
  label: string;
  format: 'csv' | 'xlsx' | 'json' | (string & {});
  tables: ImportTable[];
  /** Name of a registered reader, when declarative columns are not enough. */
  handler?: string;
  options?: Record<string, unknown>;
}

/** One declarative operation of a pack update (R-APP-58). */
export type PackUpdateOp =
  /**
   * Adds the records that are missing, recognised by `match` fields (case and
   * spaces aside); never touches a record that exists.
   */
  | { op: 'addMissing'; entity: string; match: string[]; records: Record<string, unknown>[]; label?: string }
  /** Adds the values a list does not hold yet (compared by list key). */
  | { op: 'addListValues'; list: string; values: ListValueDef[]; label?: string }
  /**
   * Corrects a delivered value only where it is still as delivered: a value
   * the team changed is never rewritten (the case is reported).
   */
  | {
      op: 'fixDelivered';
      entity: string;
      match: Record<string, unknown>;
      field: string;
      /** The value(s) that were delivered; an empty stored value matches `null`. */
      from: unknown[];
      to: unknown;
      label?: string;
      /**
       * Prefix of the pack labels that word this correction: `<wording>.done` ({count}, said once for all the
       * corrections that share it), `.kept`, `.refused` ({reason}), `.taken` ({holder}: the record that has the value).
       * They receive {name}, {label}, {field}, {from} (what is stored) and {to}.
       */
      wording?: string;
    }
  /** Removes delivered records that are still exactly as delivered. */
  | { op: 'removeDelivered'; entity: string; match: Record<string, unknown>; asDelivered: Record<string, unknown>; label?: string }
  /** Writes a workspace setting that has no stored value yet. */
  | { op: 'setSettingIfUnset'; key: string; value: unknown; label?: string }
  /** Runs a procedure registered by the pack's code (must be idempotent). */
  | { op: 'custom'; handler: string; args?: Record<string, unknown> };

/** A numbered, idempotent revision of the delivered data (R-APP-57). */
export interface PackUpdate {
  /** 1, 2, 3… without a gap; a delivered update never changes. */
  number: number;
  description: string;
  ops: PackUpdateOp[];
}

export type PackLocale = 'fr' | 'en';

/** The words of a pack in another language: by source text, and by label key where one place wants its own. */
export interface PackTranslation {
  texts: Record<string, string>;
  keys?: Record<string, string>;
}

export interface ConfigPack {
  id: string;
  version: number;
  locale: 'fr' | 'en';
  /** Label overrides: i18n keys and pack-specific labels. */
  labels: Record<string, string>;
  /**
   * The labels of the pack in the other language (§ 8 bis D): the pack is
   * written in `locale`, its reference wording; a user who reads the other
   * language gets these words instead (`domain/config/pack-labels`).
   */
  translations?: Partial<Record<PackLocale, PackTranslation>>;
  entities: EntityDef[];
  levels: LevelDef[];
  lists: ListDef[];
  settings: SettingDef[];
  /** Delivered records by entity key, written once into an empty table. */
  seeds: Record<string, unknown[]>;
  views: ViewDef[];
  commands?: CommandOverride[];
  importProfiles: ImportProfile[];
  updates: PackUpdate[];
  /** Options by feature: planning, budget, gates… */
  features: Record<string, unknown>;
}

/** What the user changed on one entity. */
export interface EntityOverride {
  label?: string;
  labelPlural?: string;
  /** Changed properties of delivered fields, by field key. */
  fields?: Record<string, Partial<Omit<FieldDef, 'key'>>>;
  /** Fields added at run time, in their order. */
  customFields?: FieldDef[];
  /** Delivered fields the user hid; the data is kept. */
  hiddenFields?: string[];
  /** How the form of the entity is arranged for everyone: order of the fields, groups, fields left out. */
  formLayout?: FormLayout;
}

/**
 * The arrangement of a generated form (architecture § 8 bis D): the workspace
 * gives one per entity, a user may have his own when the workspace allows it.
 */
export interface FormLayout {
  /** Keys of the fields in the wanted order; a field that is not named keeps its rank after them. */
  order?: string[];
  /** Group of a field, by key ("" for none); a field that is not named keeps its delivered group. */
  groups?: Record<string, string>;
  /** Fields the form leaves out; their data and their rules are kept. */
  hidden?: string[];
}

/**
 * Everything the user changed in the configuration, stored in the workspace.
 * It is applied over the delivered pack at each load and always wins: a pack
 * update never overwrites it (architecture § 5.1, R-APP-58).
 */
export interface WorkspaceOverrides {
  labels?: Record<string, string>;
  entities?: Record<string, EntityOverride>;
  /** Changed list properties (label, strict…), by list id; the values live in the store. */
  lists?: Record<string, Partial<Omit<ListDef, 'id' | 'values'>>>;
  /** Entities the user created in the application (§ 8 bis D): whole definitions, appended to those of the pack; `entities[key]` changes them like any other. */
  customEntities?: EntityDef[];
  /** Value lists the user created in the application (CONFIGURATION-GAPS): a custom field takes its values from one. */
  customLists?: ListDef[];
  /** Changed setting properties (label, default…), by key. */
  settings?: Record<string, Partial<Omit<SettingDef, 'key'>>>;
  /** Views changed or added by the user, by id (whole definition). */
  views?: Record<string, ViewDef>;
  /** Delivered views the user removed. */
  removedViews?: string[];
  commands?: Record<string, Omit<CommandOverride, 'id'>>;
  /** Feature options changed by the user, merged key by key (one level deep per feature). */
  features?: Record<string, Record<string, unknown>>;
}
