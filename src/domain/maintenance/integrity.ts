// The integrity check of a workspace (Tracker Set_Verify, "Verify"): the
// structure against the schema, the keys, the references, the markers. Pure:
// it reads tables handed over and returns the problems, the notes and what a
// repair may write. The relations checked are read from the schema (every
// reference field), not listed by hand (R-APP-46, C-APP-56); the bounds of the
// report are those of the Tracker unless the pack gives others (C-APP-57).
import type { EntityDef, FieldDef } from '../model/schema';
import { SYSTEM_FIELDS } from '../model/records';
import { matches } from '../util/conditions';
import { joinLimited } from './report';

export interface VerifyBounds {
  /** Examples named per problem. */
  examples: number;
  /** Problems listed. */
  problems: number;
  /** Notes listed. */
  notes: number;
}

export const DEFAULT_VERIFY_BOUNDS: VerifyBounds = { examples: 5, problems: 25, notes: 10 };

/** One reference checked: the rows of `child` cite a row of `parent` through `field`. */
export interface Relation {
  child: string;
  field: string;
  parent: string;
  many: boolean;
  required: boolean;
}

/** Every reference field of the schema, in the order of the entities (C-APP-56). */
export function relationsOf(schema: readonly EntityDef[]): Relation[] {
  const known = new Set(schema.map((def) => def.key));
  const relations: Relation[] = [];
  for (const def of schema) {
    for (const field of def.fields) {
      if ((field.kind !== 'ref' && field.kind !== 'multiref') || !field.ref || !known.has(field.ref)) continue;
      relations.push({ child: def.key, field: field.key, parent: field.ref, many: field.kind === 'multiref', required: field.required === true });
    }
  }
  return relations;
}

export type TableClass = 'work' | 'reference' | 'system';

/** The class of every entity (C-APP-51 to C-APP-53): each one is classified exactly once; `work` when the pack says nothing. */
export function tableClasses(schema: readonly EntityDef[]): Record<TableClass, string[]> {
  const classes: Record<TableClass, string[]> = { work: [], reference: [], system: [] };
  for (const def of schema) classes[def.key.startsWith('_') ? 'system' : def.class ?? 'work'].push(def.key);
  return classes;
}

export type Row = Record<string, unknown> & { id?: unknown };

export interface VerifyInput {
  schema: readonly EntityDef[];
  /** Rows by entity, deleted rows included. */
  tables: Readonly<Record<string, readonly Row[]>>;
  /** Markers of the workspace: the schema it was written with, the one the application knows, its pack. */
  markers: { storedSchema: unknown; engineSchema: number; storedPack: unknown; packId: string; pendingUpdates: number; lastUpdate?: number };
  bounds?: VerifyBounds;
}

/** What a repair writes: a reference to nothing emptied, a marker written. */
export interface RepairAction {
  kind: 'clearReference' | 'dropFromList' | 'writeSchemaMarker';
  entity?: string;
  id?: string;
  field?: string;
  /** The value(s) that cite nothing. */
  missing?: string[];
}

export interface Finding {
  code: 'unknownTable' | 'unknownFields' | 'duplicateId' | 'blankId' | 'duplicateKey' | 'orphans' | 'noSchema' | 'schemaDiffers' | 'packDiffers' | 'pendingUpdates';
  params: Record<string, string | number>;
}

export interface VerifyResult {
  problems: Finding[];
  notes: Finding[];
  repairs: RepairAction[];
}

/** What the store owns in every record: never outside the schema. */
const OWNED = new Set(SYSTEM_FIELDS);
const clean = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());
const isDeleted = (row: Row): boolean => clean(row._deletedOn).length > 0 || clean(row._deletedBatch).length > 0;
const labelOf = (def: EntityDef, key: string): string => def.fields.find((field: FieldDef) => field.key === key)?.label ?? key;

/** A table and its columns as the exports and the documentation name them (R-DAT-06, R-APP-41); the key of the schema when the pack gives no other name. */
const tableName = (def: EntityDef | undefined, key: string): string => def?.exportTable ?? key;
const columnName = (def: EntityDef, key: string): string => def.fields.find((field) => field.key === key)?.export?.column ?? key;
const keyName = (def: EntityDef): string => (typeof def.options?.keyColumn === 'string' ? def.options.keyColumn : 'id');

/** Structure, keys, references and markers, in that order (R-APP-44 to R-APP-47). */
export function verify(input: VerifyInput): VerifyResult {
  const bounds = input.bounds ?? DEFAULT_VERIFY_BOUNDS;
  const problems: Finding[] = [];
  const notes: Finding[] = [];
  const repairs: RepairAction[] = [];
  const defs = new Map(input.schema.map((def) => [def.key, def]));

  // Structure: a table the schema does not know, fields the schema does not know: named, kept, ignored.
  for (const name of Object.keys(input.tables)) {
    if (!defs.has(name) && (input.tables[name]?.length ?? 0) > 0) notes.push({ code: 'unknownTable', params: { table: name, count: input.tables[name]!.length } });
  }
  for (const def of input.schema) {
    const wanted = new Set(def.fields.map((field) => field.key));
    const extra = new Set<string>();
    for (const row of input.tables[def.key] ?? []) {
      for (const key of Object.keys(row)) if (!OWNED.has(key) && !key.startsWith('_') && !wanted.has(key)) extra.add(key);
    }
    if (extra.size > 0) notes.push({ code: 'unknownFields', params: { table: tableName(def, def.key), fields: joinLimited(Array.from(extra), bounds.examples) } });
  }

  // Keys: no identifier twice, none blank; the business key once among the living rows.
  for (const def of input.schema) {
    const rows = input.tables[def.key] ?? [];
    const seen = new Map<string, number>();
    const duplicates: string[] = [];
    let blanks = 0;
    for (const row of rows) {
      const id = clean(row.id).toLowerCase();
      if (id.length === 0) blanks += 1;
      else {
        const count = (seen.get(id) ?? 0) + 1;
        seen.set(id, count);
        if (count === 2) duplicates.push(clean(row.id));
      }
    }
    if (duplicates.length > 0) problems.push({ code: 'duplicateId', params: { table: tableName(def, def.key), count: duplicates.length, key: keyName(def), examples: joinLimited(duplicates, bounds.examples) } });
    if (blanks > 0) problems.push({ code: 'blankId', params: { table: tableName(def, def.key), count: blanks, key: keyName(def) } });
    const business = def.businessKey ?? [];
    if (business.length === 0) continue;
    const keys = new Map<string, number>();
    const twice: string[] = [];
    for (const row of rows) {
      if (isDeleted(row)) continue;
      const parts = business.map((field) => clean(row[field]));
      if (parts.some((part) => part.length === 0)) continue;
      const key = parts.join('|').toLowerCase();
      const count = (keys.get(key) ?? 0) + 1;
      keys.set(key, count);
      if (count === 2) twice.push(parts.join(' | '));
    }
    if (twice.length > 0) {
      problems.push({ code: 'duplicateKey', params: { table: tableName(def, def.key), count: twice.length, key: business.map((field) => labelOf(def, field)).join(' + '), examples: joinLimited(twice, bounds.examples) } });
    }
  }

  // References: a blank one is skipped; a deleted row cites nothing; a deleted parent is still there for its children.
  for (const relation of relationsOf(input.schema)) {
    const child = defs.get(relation.child)!;
    const parents = new Set((input.tables[relation.parent] ?? []).map((row) => clean(row.id)));
    const orphans: string[] = [];
    let count = 0;
    for (const row of input.tables[relation.child] ?? []) {
      if (isDeleted(row) || (child.derivedRows && matches(row, child.derivedRows))) continue;
      const raw = row[relation.field];
      const cited = (Array.isArray(raw) ? raw : [raw]).map(clean).filter((value) => value.length > 0);
      const missing = cited.filter((value) => !parents.has(value));
      if (missing.length === 0) continue;
      count += 1;
      for (const value of missing) if (orphans.length < bounds.examples && !orphans.includes(value)) orphans.push(value);
      if (clean(row.id).length > 0 && (relation.many || !relation.required)) {
        repairs.push({ kind: relation.many ? 'dropFromList' : 'clearReference', entity: relation.child, id: clean(row.id), field: relation.field, missing });
      }
    }
    if (count > 0) {
      problems.push({ code: 'orphans', params: { table: tableName(child, relation.child), field: columnName(child, relation.field), count, parent: tableName(defs.get(relation.parent), relation.parent), examples: joinLimited(orphans, bounds.examples) } });
    }
  }

  // Markers: the schema the workspace was written with, its pack, the delivered updates not received yet.
  const { markers } = input;
  if (clean(markers.storedSchema).length === 0) {
    problems.push({ code: 'noSchema', params: {} });
    repairs.push({ kind: 'writeSchemaMarker' });
  } else if (clean(markers.storedSchema) !== String(markers.engineSchema)) {
    problems.push({ code: 'schemaDiffers', params: { stored: clean(markers.storedSchema), engine: markers.engineSchema } });
  }
  if (clean(markers.storedPack).length > 0 && clean(markers.storedPack) !== markers.packId) {
    problems.push({ code: 'packDiffers', params: { stored: clean(markers.storedPack), pack: markers.packId } });
  }
  if (markers.pendingUpdates > 0) {
    const last = markers.lastUpdate ?? markers.pendingUpdates;
    problems.push({ code: 'pendingUpdates', params: { count: markers.pendingUpdates, done: last - markers.pendingUpdates, last } });
  }
  return { problems, notes, repairs };
}

/** The wording of the report: the Tracker's own unless the pack or the language gives another. */
export interface VerifyTexts {
  complete: string;
  found: string;
  findings: Record<Finding['code'], string>;
  readOnly: string;
  more: string;
}

export const DEFAULT_VERIFY_TEXTS: VerifyTexts = {
  complete: 'Verification complete. All the expected tables and fields are in place, no key is duplicated and no reference is orphaned.',
  found: 'Verification found {count} problem(s):',
  findings: {
    unknownTable: '{table}: {count} row(s) of a table outside the schema, kept and ignored.',
    unknownFields: '{table}: field(s) outside the schema, kept and ignored: {fields}.',
    duplicateId: '{table}: {count} duplicated {key} ({examples}).',
    blankId: '{table}: {count} row(s) without {key}.',
    duplicateKey: '{table}: {count} duplicated {key} ({examples}).',
    orphans: '{table}.{field}: {count} row(s) cite a missing {parent} ({examples}).',
    noSchema: 'The workspace has no schema version.',
    schemaDiffers: 'Schema version {stored} in the workspace, {engine} in the application.',
    packDiffers: 'The workspace was made for the pack {stored}, the application runs {pack}.',
    pendingUpdates: '{count} delivered data update(s) not received yet: run Rebuild.',
  },
  readOnly: 'The workspace is read-only: it is checked, not upgraded.',
  more: '... and {count} more',
};

export const fillText = (text: string, params: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => (params[name] === undefined ? whole : String(params[name])));

/** The report (Set_Verify.BuildReport): everything in place, or the problems bounded, then the notes bounded. */
export function verifyReport(
  result: VerifyResult, extraNotes: readonly string[] = [], texts: VerifyTexts = DEFAULT_VERIFY_TEXTS, bounds: VerifyBounds = DEFAULT_VERIFY_BOUNDS,
): string {
  const say = (finding: Finding): string => fillText(texts.findings[finding.code], finding.params);
  const more = (count: number): string => fillText(texts.more, { count });
  let report = result.problems.length === 0
    ? texts.complete
    : `${fillText(texts.found, { count: result.problems.length })}\n- ${joinLimited(result.problems.map(say), bounds.problems, '\n- ', more)}`;
  const notes = [...extraNotes, ...result.notes.map(say)];
  if (notes.length > 0) report += `\n\n${joinLimited(notes, bounds.notes, '\n', more)}`;
  return report;
}
