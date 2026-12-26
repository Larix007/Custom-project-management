// An import profile: what a pack (or the user, in the application) says of a
// file it imports. Columns and their accepted headers, the records each row
// names (several per row when a file describes a graph), how each is matched,
// created and completed, and the wording of the report. Plain data
// (F-IMP-01, F-IMP-02, C-IMP-01, C-IMP-02).
import type { ImportChoices } from './diff';
import type { EstimateImportSpec } from './estimate-spec';

/** How a cell is read: by the entry rule of the field it feeds (the same as a form, a grid, a paste), or by a stricter reading. */
export type ColumnRead = 'entry' | 'text' | 'code' | 'date' | 'quantity';

export interface ImportColumnSpec {
  key: string;
  /** How the report names the column: its header in the file. */
  label: string;
  /** Other headers that name it (compared without case, spaces and line breaks). */
  headers?: string[];
  /** The file must carry the column; without it the layout is refused (R-IMP-01). */
  required?: boolean;
  /** A row without a value here is refused with this sentence. */
  requiredValue?: string;
  read?: ColumnRead;
  /** Values of the file replaced before they are read ("Y" -> "Yes"); keys compare without case. */
  map?: Record<string, string>;
  /** The sentence of a value that cannot be read; `{value}` and `{column}` are filled. */
  refusal?: string;
  /** A file without this column is about ONE record of this entity: the wizard asks which, the open project first (R-IMP-24: the table of a project exported from inside it). */
  single?: string;
}

/** The column that numbers the lines of a file ("1.2.1"): it says which line each one stands under. R-IMP-24 */
export interface ImportNumbering {
  column: string;
  /** Columns a line that has lines under it computes from them: not read on such a line. */
  summed?: string[];
  /** A line whose title is the group (`column`) of the lines under it names that group and is no record of its own. */
  group?: { title: string; column: string };
}

/** How a record is looked up by something other than its key: the name of a person in either order. */
export interface PersonLookup {
  entity: string;
  first: string;
  last: string;
}

/** One segment of the key that matches a row to a record. */
export interface ImportKeyPart {
  field: string;
  /** The value of a column, compared as a code (case and spaces ignored). */
  column?: string;
  /** Other fields that name the record when no key matches: a project by its name, as the tables show it. R-IMP-24 */
  also?: string[];
  /** A blank of the column is a value of the key (a category left empty), not an incomplete key. */
  optional?: boolean;
  /** The record of another target of the same row (a reference). */
  target?: string;
  /** A constant. */
  value?: string | number | boolean | null;
  /** The part matches the record without being named in its label. */
  silent?: boolean;
  /** The year the import is run for (a choice of the wizard, the current year by default). */
  period?: 'year';
  /** A record of another entity found by a code it carries (a role by its code, a type by its code); `active` names the field that must be true. */
  lookup?: { entity: string; field: string; code: string; active?: string };
}

export interface ListReconciliation {
  /** When the file names no value of the list at creation, the record receives this value if the list has it, else its first value. */
  fallback?: string;
  /** A record created without a value receives the first value the list offers. */
  whenBlank?: 'first';
}

export interface ImportFieldSpec {
  field: string;
  column?: string;
  /** The value is the record another target of the same row names (the phase of a task). */
  target?: string;
  /** The cell names one or several records of the SAME target: other lines of the file by their number or their name, or records of the workspace (a parent task, the predecessors). R-IMP-24 */
  names?: 'one' | 'many';
  /** How the report names the field; the label of the column by default. */
  label?: string;
  /** A blank of the file may empty the field (when "clear" is chosen). C-IMP-05 */
  clearable?: boolean;
  /** Said when the record does not hold the value once written, a rule of the store deciding the field (`{field}`, `{value}`, `{label}`). R-IMP-20 */
  notTaken?: string;
  /** The value is one of the list of the field, matched as lists are (R-DAT-61); an unknown value is refused, or replaced at creation. */
  list?: ListReconciliation;
  /** The file writes the field at creation only: an existing record is compared, never changed. */
  createOnly?: boolean;
  /** The column names a person; the field receives the record of the one person it matches. */
  person?: PersonLookup;
  /** A value written here also sets another field (a completion date closes the step), unless that field already holds one of `unless`. */
  sets?: { field: string; value: string; unless?: string[] };
}

/** A group of sibling records the file is compared against and never changes ("the import never changes the supplier of an existing line"). */
export interface HeldComparison {
  /** The key parts that say which siblings are held (the line and the role), by field. */
  group: string[];
  /** The field of the sibling that carries the compared code (a reference: the business key of its record). */
  field: string;
  /** How the report names what is compared. */
  label: string;
  /** "Future supplier differs, not changed: ...". */
  head: string;
  lead: string;
}

export interface ImportTargetSpec {
  key: string;
  entity: string;
  /** How a record is named in the report ("Project 'P1'"). */
  label: string;
  labelPlural?: string;
  match: ImportKeyPart[];
  fields: ImportFieldSpec[];
  /** Values a created record receives. */
  constants?: Record<string, unknown>;
  /** Columns a row must fill for a record to be created, each with the sentence of its refusal (`{key}`); without a sentence the record is simply not created. */
  createNeeds?: { column: string; message?: string }[];
  /** Fields of a created record that receive the instant of the import. */
  stamps?: string[];
  /** The target concerns only the rows that fill one of these columns. */
  when?: string[];
  /** This target names the same records as another one (two columns of supplier codes): they share what is created and counted. */
  sameAs?: string;
  /** The record is created only together with this other target (a line of detail with its parent). */
  createWith?: string;
  /** `false`: the import never creates this record; rows that name an unknown one are refused. */
  create?: boolean;
  /** `false`: an existing record is never changed. */
  update?: boolean;
  /** Rows of the same key are as many records (two invoices of one month): the nth row is the nth record of the key. R-IMP-24 */
  repeats?: boolean;
  /** One record per key: once the import wrote one, the other records of the same key leave; one that already says what the file says is kept as it is (R-IMP-16). */
  sole?: boolean;
  /** A row whose key is incomplete is refused (`true`), or simply does not name this record. */
  required?: boolean;
  /** A problem of this record refuses the row (its other records are not written). `true` by default for a required target. */
  blocking?: boolean;
  /** When the record is not created: the file is compared to the siblings held, and a difference is a warning. */
  held?: HeldComparison;
  /** The line of the report for this target; `{created}`, `{completed}`, `{unchanged}`. */
  summary?: string;
  /** Creating this record is filling a value of its owner: it follows the "fill" choice and is reported as this field (`{year}`). */
  fillsAs?: string;
  /** The comment a created record receives, `{location}` filled, and the field that receives it. */
  createNote?: { field: string; text: string };
}

/** A file that is a matrix: rows of lines, columns of measures under two rows of headings; each filled cell becomes a row. */
export interface MatrixShape {
  /** Number of leading columns that describe the row (their headers are in the last heading row). */
  keyColumns: number;
  /** The names given to the two heading rows and to the value, as columns of the profile. */
  group: string;
  measure: string;
  value: string;
}

export type ImportFormat = 'csv' | 'tsv' | 'xlsx' | 'json' | 'paste';

export interface ImportProfileSpec {
  id: string;
  label: string;
  description?: string;
  /** The sources it accepts; all of them when absent. */
  formats?: ImportFormat[];
  /** Names of the sheet to read in a workbook; the first sheet that carries the headers otherwise. */
  sheets?: string[];
  /** How many leading rows are searched for the headers (50 by default). */
  headerScanRows?: number;
  matrix?: MatrixShape;
  numbering?: ImportNumbering;
  columns: ImportColumnSpec[];
  targets: ImportTargetSpec[];
  /** What is checked when the wizard opens, and the choices it offers; a choice absent here is not offered and counts as its default. */
  choices?: Partial<ImportChoices>;
  offered?: (keyof ImportChoices)[];
  /** How the choices are named in the report. */
  choiceNames?: Partial<Record<keyof ImportChoices, string>>;
  /** Sentences of the engine said in the words of the pack, by code. */
  messages?: Record<string, string>;
  /** The title of the gesture in the history. */
  gesture?: string;
  /** A handler registered by a feature reads or completes this profile (`importReaders`). */
  handler?: string;
  options?: Record<string, unknown>;
}

/** What a pack delivers under `features.imports`. */
export interface ImportsFeature {
  profiles: ImportProfileSpec[];
  /** The structured imports: a sheet read by its layout, then imported step by step (F-IMP-04). */
  estimates?: EstimateImportSpec[];
}

/** What the user chose for one profile: the header of the file that feeds each column ("" for none). */
export type ColumnMapping = Record<string, string>;

export const DEFAULT_CHOICES: ImportChoices = { create: true, fill: true, replace: false, clear: false };
export const DEFAULT_HEADER_SCAN = 50;

/** The choices a profile starts with. */
export function initialChoices(profile: Pick<ImportProfileSpec, 'choices'>): ImportChoices {
  return { ...DEFAULT_CHOICES, ...profile.choices };
}

/** The first problem of a profile typed by the user, as a code and its parameters; null when it is sound. */
export function profileProblem(
  profile: ImportProfileSpec, entities: ReadonlyMap<string, readonly string[]>,
): { code: string; params: Record<string, string> } | null {
  if (profile.id.trim() === '' || profile.label.trim() === '') return { code: 'PROFILE_NAME', params: {} };
  const columns = new Set<string>();
  for (const column of profile.columns) {
    if (column.key.trim() === '' || columns.has(column.key)) return { code: 'PROFILE_COLUMN', params: { column: column.key } };
    columns.add(column.key);
  }
  if (profile.targets.length === 0) return { code: 'PROFILE_TARGET', params: {} };
  const targets = new Set<string>();
  for (const target of profile.targets) {
    const fields = entities.get(target.entity);
    if (!fields) return { code: 'PROFILE_ENTITY', params: { entity: target.entity } };
    if (target.match.length === 0) return { code: 'PROFILE_KEY', params: { target: target.label } };
    for (const part of target.match) {
      if (!fields.includes(part.field)) return { code: 'PROFILE_FIELD', params: { field: part.field, entity: target.entity } };
      if (part.column !== undefined && !columns.has(part.column)) return { code: 'PROFILE_COLUMN', params: { column: part.column } };
      if (part.target !== undefined && !targets.has(part.target)) return { code: 'PROFILE_ORDER', params: { target: part.target } };
    }
    for (const field of target.fields) {
      if (!fields.includes(field.field)) return { code: 'PROFILE_FIELD', params: { field: field.field, entity: target.entity } };
      if (field.target !== undefined && !targets.has(field.target)) return { code: 'PROFILE_ORDER', params: { target: field.target } };
      if (field.column !== undefined && !columns.has(field.column)) return { code: 'PROFILE_COLUMN', params: { column: field.column } };
    }
    targets.add(target.key);
  }
  return null;
}
