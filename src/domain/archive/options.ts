// What a pack says of its project archives and of the workbooks it takes over
// (features.archive): the format of the file, where the number, the name and
// the status of a project are, which statuses close a project, the names the
// tables and columns had under older schemas. Data only: the engine names
// no table, no column and no status.
import type { EntityDef } from '../model/schema';
import type { ArchiveShape, Rename } from './format';
import type { WorkbookRepair } from './repairs';

export const ARCHIVE_FEATURE = 'archive';

/** A reference rewritten from the number its row carries (an archive keeps the ids of where it came from). */
export interface RelinkDef {
  entity: string;
  numberField: string;
  /** A living row that names a deleted target refuses the import (the parts of the PN Levels). */
  refuseDeleted?: boolean;
  /**
   * R-DAT-49: a row that cannot come back without a target the workspace does not hold brings it along — the target is
   * created in the gesture of the import, under the number the file names, with these other values (`{number}` is replaced).
   * Without it, such a file is refused and names what to create first.
   */
  create?: Record<string, string>;
}

/** A value an older file does not carry, taken from another column (schema < `below`). */
export interface UpgradeDef {
  below: number;
  entity: string;
  field: string;
  from: string;
  /** The smallest value taken: below it (or without value) this one is written. */
  floor?: number;
}

/**
 * A duration an older file (schema < `below`) did not need: its rows held a start typed by hand, which the
 * application now derives from their end and this duration. An open row that holds both dates and no duration
 * receives the days between them, so that it keeps its start; one whose duration disagrees keeps it, and is counted.
 */
export interface SpanUpgradeDef {
  below: number;
  entity: string;
  field: string;
  start: string;
  end: string;
  /** The duration of a row that has none: this field of the record its `via` names. */
  fallback?: { via: string; field: string };
  /** The rows left as they are: those whose status has this role. */
  closed?: { field: string; role: string };
  /** The longest duration written. */
  max?: number;
}

/** The workbook of the former application, read table by table (F-IMP-24). */
export interface WorkbookDef {
  /** Tables one of which a former-version workbook must hold. */
  markers: string[];
  /** Prefix of the hidden names that carry the settings of the former version. */
  settingPrefix?: string;
  /** A setting cut in numbered chunks: `<name>`, `<name>_2`… joined back. */
  chunked?: string[];
  /** Prefix of the keys generated for the rows without key, by table. */
  keyPrefixes?: Record<string, string>;
  /** Tables never read from a workbook, with the reason shown. */
  refused?: Record<string, string>;
  /** R-IMP-93: a line of the report when a table of the file holds rows, or its column a value (an old file never rebuilt). */
  warnings?: { table: string; column?: string; text: string }[];
  /** Where a workbook says the schema it was written under: the table, and the key of the row. */
  schema?: { table: string; key: string };
  /** R-IMP-94: the one-off repairs an older file may still need, replayed on its rows in this order. */
  repairs?: WorkbookRepair[];
}

export interface ArchiveFeature {
  format?: string;
  formatLabel?: string;
  product?: string;
  schemaVersion?: number;
  appVersion?: string;
  numberField: string;
  nameField?: string;
  statusField?: string;
  /** The statuses that close a project, as stored (R-IMP-81)… */
  statuses?: string[];
  /** …or the role of the values of the status list that do. */
  statusRole?: string;
  /** A filter box appears beyond this many candidates (C-IMP-51). */
  filterBeyond?: number;
  renames?: Rename[];
  /** The natural keys of the links kept as a key: recipe → paths joined by `|`. */
  keys?: Record<string, string[]>;
  relink?: RelinkDef[];
  upgrades?: UpgradeDef[];
  spans?: SpanUpgradeDef[];
  /** Former values of a field read as their current one, per entity (a type renamed since the file was written). */
  aliases?: Record<string, Record<string, string>>;
  /** Text fields that keep a natural key whose last segment is such a value: `entity.field` → the entity of the value. */
  aliasKeys?: Record<string, string>;
  workbook?: WorkbookDef;
}

export interface ArchiveOptions extends Required<Pick<ArchiveFeature, 'numberField' | 'filterBeyond' | 'schemaVersion' | 'appVersion'>> {
  shape: ArchiveShape;
  nameField?: string;
  statusField?: string;
  statuses: string[];
  statusRole?: string;
  renames: Rename[];
  keys: Record<string, string[]>;
  relink: RelinkDef[];
  upgrades: UpgradeDef[];
  spans: SpanUpgradeDef[];
  aliases: Record<string, Record<string, string>>;
  aliasKeys: Record<string, string>;
  workbook?: WorkbookDef;
}

export const DEFAULT_FORMAT = 'jalons-project-archive';
export const DEFAULT_FILTER_BEYOND = 15;

export const tableNameOf = (def: EntityDef): string => def.exportTable ?? def.key;

/** The options of the archive, completed: null when the pack has no project to archive. */
export function readArchiveOptions(raw: unknown, project: EntityDef | undefined, schemaVersion: number): ArchiveOptions | null {
  if (!project) return null;
  const feature = (raw ?? {}) as Partial<ArchiveFeature>;
  const numberField = feature.numberField ?? project.businessKey?.[0] ?? project.titleField;
  if (!numberField) return null;
  const numberColumn = project.fields.find((field) => field.key === numberField);
  return {
    numberField,
    nameField: feature.nameField ?? (project.titleField !== numberField ? project.titleField : undefined),
    statusField: feature.statusField,
    statuses: feature.statuses ?? [],
    statusRole: feature.statusRole,
    filterBeyond: feature.filterBeyond ?? DEFAULT_FILTER_BEYOND,
    schemaVersion: feature.schemaVersion ?? schemaVersion,
    appVersion: feature.appVersion ?? '',
    renames: feature.renames ?? [],
    keys: feature.keys ?? {},
    relink: feature.relink ?? [],
    upgrades: feature.upgrades ?? [],
    spans: feature.spans ?? [],
    aliases: feature.aliases ?? {},
    aliasKeys: feature.aliasKeys ?? {},
    workbook: feature.workbook,
    shape: {
      format: feature.format ?? DEFAULT_FORMAT,
      formatLabel: feature.formatLabel ?? 'a project archive of this application',
      product: feature.product ?? 'application',
      projectTable: tableNameOf(project),
      numberColumn: numberColumn?.export?.column ?? numberField,
    },
  };
}
