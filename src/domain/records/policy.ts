// What a list of records lets the user do, whatever the entity (F-CFG-01,
// R-CFG-21, R-CFG-22): the gestures its removal policy allows, how a record is
// named, the order of a new record, and the report of a gesture applied to a
// whole selection. Pure rules: the gestures themselves are use cases.
import type { Reader } from '../model/reading';
import type { Rec, Refusal } from '../model/records';
import type { EntityDef, FieldDef } from '../model/schema';
import { effective } from '../data/effective';
import { itemName } from '../data/schema-index';
import { sameValue } from '../data/values';
import { textOf } from '../util/text';
import { sortFieldOf } from './listing';

/** Step between two orders written by a renumbering (R-CFG-21). */
export const SORT_STEP = 10;

/** What a list of this entity lets the user do. */
export interface ListPolicy {
  /** Records are deleted (marked or erased); else the list only deactivates. */
  canDelete: boolean;
  /** Deletion is a mark that Restore Deleted brings back. */
  restorable: boolean;
  canActivate: boolean;
  canMove: boolean;
}

export function listPolicy(def: EntityDef): ListPolicy {
  return {
    canDelete: def.removal === 'soft' || def.removal === 'hard',
    restorable: def.removal === 'soft',
    canActivate: def.activeField !== undefined,
    canMove: sortFieldOf(def) !== undefined,
  };
}

/** How far a title follows references: the type of an activity, then no further. */
const TITLE_DEPTH = 2;
/** How many values describe a record that has neither a title nor a key. */
const DESCRIBED_BY = 3;
const UNTITLED_KINDS: ReadonlySet<string> = new Set(['json', 'color', 'timestamp', 'bool', 'longtext', 'user']);

/**
 * What one field gives to the title of a record. With a reader, a reference reads as the title of the
 * record it points to (the name of the type of an activity, not its identifier), and a field the record
 * leaves empty gives what it inherits (the number of the part a line copies).
 */
function titlePart(def: EntityDef, rec: Rec, name: string, reader: Reader | undefined, depth: number): string {
  if (!reader) return textOf(rec[name]);
  const value = effective(reader, undefined, def.key, rec, name);
  const field = def.fields.find((candidate) => candidate.key === name);
  if (!field || (field.kind !== 'ref' && field.kind !== 'multiref') || field.ref === undefined) return textOf(value);
  const target = reader.entityDef(field.ref);
  if (!target || depth >= TITLE_DEPTH) return '';
  const titles: string[] = [];
  for (const id of Array.isArray(value) ? value : [value]) {
    const pointed = typeof id === 'string' && id !== '' ? reader.table(target.key).get(id) : undefined;
    const title = pointed ? titleAt(target, pointed, reader, depth + 1) : '';
    if (title !== '') titles.push(title);
  }
  return titles.join(', ');
}

const TYPED_TITLES = new Set(['text', 'longtext', 'code']);

/** The title of a record, "" when nothing it holds names it. */
function titleAt(def: EntityDef, rec: Rec, reader: Reader | undefined, depth: number): string {
  const named = (def.titleField ? [def.titleField] : def.businessKey ?? []).map((name) => titlePart(def, rec, name, reader, depth)).filter((part) => part.length > 0);
  if (named.length > 0 || !reader) return named.join(' / ');
  // An id that IS the code the user typed (a currency "USD", a key) names the record: never its first value (F-SCH-02: a rate "1").
  if (def.idSpec?.kind === 'code') return rec.id;
  // Neither title nor key (the line of an order, an assignment): its first values say which one it is.
  const described: string[] = [];
  for (const field of def.fields) {
    if (described.length >= DESCRIBED_BY) break;
    // Not what the user knows the record by: its technical columns, a colour, a yes/no, a long text, a zero.
    if (field.options?.hidden === true || field.options?.system === true || UNTITLED_KINDS.has(field.kind)) continue;
    const part = titlePart(def, rec, field.key, reader, depth).trim();
    if (part !== '' && part !== '0') described.push(part);
  }
  return described.join(' / ');
}

/**
 * The field a name typed in a list fills: the title of the entity (or its first field) when it is a text
 * the user types. An entry of a ledger, a quote named by its order, a line inside its parent, a record made by a gesture of its own have none:
 * asking for "a name" there would always be refused.
 */
export function typedTitle(def: EntityDef, given: readonly string[] = []): FieldDef | undefined {
  if (def.options?.addCommand !== undefined) return undefined;
  const key = def.titleField ?? def.fields[0]?.key;
  const field = def.fields.find((candidate) => candidate.key === key);
  return field && TYPED_TITLES.has(field.kind) && !field.derived && !field.readOnly && !given.includes(field.key) ? field : undefined;
}

/**
 * How a record is named in a message: its title field, else its business key. With a reader the name is
 * the one the user reads in the lists: a reference gives the title of the record it points to, a field
 * left empty gives what it inherits, and a record that has neither title nor key is described by its
 * first values ("PO-1 / X1 / 600" for the line of an order). Its id only when it holds nothing readable.
 */
export function recordTitle(def: EntityDef, rec: Rec, reader?: Reader): string {
  const title = titleAt(def, rec, reader, 0);
  return title.length > 0 ? title : rec.id;
}

/** True when the record counts as active (an entity without an active field is always active). */
export function isActiveRecord(def: EntityDef, rec: Rec): boolean {
  if (!def.activeField) return true;
  const value = rec[def.activeField.field];
  // An empty active state reads as active (R-CFG-01, ToBool default).
  return value === undefined || value === null || value === '' || sameValue(value, def.activeField.active);
}

export function unknownEntity(entity: string): Refusal {
  return { code: 'ENTITY_UNKNOWN', message: `Unknown entity '${entity}'.`, params: { entity } };
}

/**
 * R-CFG-03, R-CFG-12: a key typed at creation (`options.lockOnEdit` of the field: a number the other records and
 * the files carry) is never changed afterwards by a gesture of the user, from a form, a grid or a pasted block.
 * Null when the patch leaves these fields as they are (a repair or an import that rewrites a key is not a gesture
 * on the record: it goes through the store).
 */
export function lockedProblem(def: EntityDef, before: Rec, patch: Record<string, unknown>): Refusal | null {
  for (const field of def.fields) {
    if (field.options?.lockOnEdit !== true || !(field.key in patch)) continue;
    const held = before[field.key];
    if (held === undefined || held === null || held === '' || sameValue(held, patch[field.key])) continue;
    const item = itemName(def);
    return {
      code: 'LOCKED_ON_EDIT', message: `${field.label} cannot be changed once the ${item} exists.`, entity: def.key, id: before.id, field: field.key,
      params: { label: field.label, item, value: textOf(held), variant: `${def.key}.${field.key}` },
    };
  }
  return null;
}

/** Edit takes exactly one row (R-CFG-22); null when the selection is one record. */
export function editTargetProblem(def: EntityDef, ids: readonly string[]): Refusal | null {
  if (ids.length === 1) return null;
  const item = itemName(def);
  return { code: 'SELECT_ONE', message: `Select exactly one ${item}.`, entity: def.key, params: { item } };
}

/** The order a new record takes to come last among its siblings. */
export function nextSortValue(siblings: readonly Rec[], sortField: string): number {
  let highest = 0;
  for (const rec of siblings) {
    const value = rec[sortField];
    if (typeof value === 'number' && value > highest) highest = value;
  }
  return Math.floor(highest / SORT_STEP) * SORT_STEP + SORT_STEP;
}

export interface MassFailure {
  id: string;
  label: string;
  refusal: Refusal;
}

/** Outcome of a gesture applied to a whole selection (R-CFG-22). */
export interface MassReport {
  /** Records actually changed. */
  done: number;
  total: number;
  failures: MassFailure[];
  /** The gesture as it entered the history; absent when nothing was written. */
  gestureId?: string;
}

/** "2 of 3 selected row(s) changed. Not changed:" and one line per record left as it was; "" when all went through. */
export function massReportText(report: MassReport, verb: 'changed' | 'deleted'): string {
  if (report.failures.length === 0) return '';
  const lines = report.failures.map((failure) => `- ${failure.label}: ${failure.refusal.message}`).join('\n');
  return verb === 'deleted'
    ? `${report.done} deleted; failures:\n${lines}`
    : `${report.done} of ${report.total} selected row(s) changed. Not changed:\n${lines}`;
}
