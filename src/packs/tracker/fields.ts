// Small constructors for the Tracker field definitions, and the conventions the
// pack uses to describe the original workbook (docs/architecture.md § 4).
//
// One FieldDef per column of schema/tables.yaml, in the order of the table:
//   - `label` is the original column header and `export.column` repeats it;
//     `export.type` is the type of the schema (text, number, date, bool, id).
//   - A column that the kernel already keeps as a system field uses the NAME of
//     that system field as its key (`id`, `_deletedOn`, `_deletedBy`, `createdOn`,
//     `createdBy`, `updatedOn`, `updatedBy`): the record carries the value, the
//     field definition only gives it its Tracker header. Such a field is read-only
//     and carries `options.system: true` (R-DAT-03, R-DAT-35).
//   - A link by name, number or natural key becomes a `ref` / `multiref` by id;
//     `options.link` keeps how the original column is written (R-DAT-07, R-DAT-09).
//   - A copy of a value of a linked record (Project Number in a child table…)
//     is a read-only field that follows the link (`inherit`), flagged
//     `options.copy: true`: it is never typed, the export recomputes it (R-DAT-85).
import type { FieldDef, FieldKind, InheritStep } from '../../domain/model/schema';

/** Types of schema/tables.yaml. */
export type TrackerType = 'text' | 'number' | 'date' | 'bool' | 'id';

/** How a reference is written in a Tracker column (read by the import and the export). */
export type LinkRecipe =
  /** The id of the target (a UUID or a readable code). */
  | { by: 'id' }
  /** The value of a field of the target ("Activity Type" holds the NAME of the type). */
  | { by: 'field'; field: string }
  /** A natural key built from the target: `PROJECT|PART` or `PROJECT|PART||TYPE` (R-DAT-07). */
  | { by: 'key'; recipe: 'PROJECT|PART' | 'PROJECT|PART||TYPE' }
  /** The id of another record reached through the target (activity "Part ID" = the part of its PN Level). */
  | { by: 'path'; path: string };

export type Extra = Partial<Omit<FieldDef, 'key' | 'label' | 'kind' | 'export'>>;

function make(key: string, header: string, kind: FieldKind, type: TrackerType, extra: Extra = {}): FieldDef {
  return { key, label: header, kind, ...extra, export: { column: header, type } };
}

function withOptions(extra: Extra, options: Record<string, unknown>): Extra {
  return { ...extra, options: { ...options, ...(extra.options ?? {}) } };
}

export const text = (key: string, header: string, extra?: Extra): FieldDef => make(key, header, 'text', 'text', extra);
export const memo = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'longtext', 'text', extra);
/** A code or number of another system: read as text, leading zeros kept (R-DAT-06). */
export const code = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'code', 'text', { normalize: 'code', ...extra });
export const int = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'integer', 'number', extra);
export const num = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'number', 'number', extra);
/** A percentage written as its number: 25 = 25 %. */
export const pct = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'percent', 'number', { min: 0, max: 100, ...extra });
/** An amount, kept in whole cents (architecture § 4, principle 5). */
export const money = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'money', 'number', extra);
export const date = (key: string, header: string, extra?: Extra): FieldDef => make(key, header, 'date', 'date', extra);
/** A month, written by the Tracker as the first day of the month. */
export const month = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'month', 'date', withOptions(extra ?? {}, { exportAs: 'first-day-of-month' }));
export const stamp = (key: string, header: string, extra?: Extra): FieldDef =>
  make(key, header, 'timestamp', 'date', extra);
export const user = (key: string, header: string, extra?: Extra): FieldDef => make(key, header, 'user', 'text', extra);
export const bool = (key: string, header: string, extra?: Extra): FieldDef => make(key, header, 'bool', 'bool', extra);
/** A yes/no kept as text in the Tracker: `Yes` or blank (or `Yes` / `No`). */
export const yesNo = (key: string, header: string, no: '' | 'No', extra?: Extra): FieldDef =>
  make(key, header, 'bool', 'text', withOptions(extra ?? {}, { exportBool: ['Yes', no] }));
export const list = (key: string, header: string, listId: string, extra?: Extra): FieldDef =>
  make(key, header, 'list', 'text', { list: listId, ...extra });

/** A link kept by the Tracker as the id of the target. */
export const ref = (key: string, header: string, entity: string, extra?: Extra): FieldDef =>
  make(key, header, 'ref', 'id', withOptions({ ref: entity, ...extra }, { link: { by: 'id' } satisfies LinkRecipe }));

/** A link kept by the Tracker as a name, a number or a natural key: here a reference by id. */
export const refBy = (
  key: string, header: string, entity: string, link: LinkRecipe, extra?: Extra, columnType?: TrackerType,
): FieldDef => {
  return make(key, header, 'ref', columnType ?? 'text', withOptions({ ref: entity, ...extra }, { link }));
};

/** Several links kept by the Tracker as codes joined by a separator. */
export const refs = (key: string, header: string, entity: string, separator: string, extra?: Extra): FieldDef =>
  make(key, header, 'multiref', 'text', withOptions({ ref: entity, ...extra }, { link: { by: 'id' }, separator }));

/** A read-only copy of a value of a linked record (R-DAT-85). */
export const copy = (
  key: string, header: string, via: string, field: string, kind: FieldKind = 'text', extra?: Extra,
): FieldDef => {
  const inherit: InheritStep[] = [{ via, field }];
  const type: TrackerType = kind === 'money' ? 'number' : 'text';
  return make(key, header, kind, type, withOptions({ readOnly: true, inherit, ...extra }, { copy: true }));
};

type SystemKey = 'id' | '_deletedOn' | '_deletedBy' | 'createdOn' | 'createdBy' | 'updatedOn' | 'updatedBy';

const SYSTEM_KIND: Record<SystemKey, [FieldKind, TrackerType]> = {
  id: ['text', 'id'],
  _deletedOn: ['timestamp', 'date'],
  _deletedBy: ['user', 'text'],
  createdOn: ['timestamp', 'date'],
  createdBy: ['user', 'text'],
  updatedOn: ['timestamp', 'date'],
  updatedBy: ['user', 'text'],
};

/** A column the kernel keeps as a system field of the record (see the header of this file). */
export const sys = (key: SystemKey, header: string, extra?: Extra): FieldDef => {
  const [kind, type] = SYSTEM_KIND[key];
  return make(key, header, kind, type, withOptions({ readOnly: true, ...extra }, { system: true, hidden: true }));
};

/** The readable code that is the id of the record (activity type, reference type, currency…). */
export const codeId = (header: string, extra?: Extra): FieldDef =>
  make('id', header, 'code', 'text', withOptions({ required: true, readOnly: true, ...extra }, { system: true }));

/** The three columns every soft-deleted table of the Tracker ends with or carries (R-DAT-35). */
export const deletionMarks = (): FieldDef[] => [sys('_deletedOn', 'Deleted On'), sys('_deletedBy', 'Deleted By')];
