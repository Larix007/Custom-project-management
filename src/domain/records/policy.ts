// What a list of records lets the user do, whatever the entity (F-CFG-01,
// R-CFG-21, R-CFG-22): the gestures its removal policy allows, how a record is
// named, the order of a new record, and the report of a gesture applied to a
// whole selection. Pure rules: the gestures themselves are use cases.
import type { Reader } from '../model/reading';
import type { Rec, Refusal } from '../model/records';
import type { EntityDef } from '../model/schema';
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

/**
 * How a record is named in a message: its title field, else its business key, else its id.
 * With a reader, a field the record leaves empty gives what it inherits (the number of the
 * part a line copies): the name the user reads in the lists.
 */
export function recordTitle(def: EntityDef, rec: Rec, reader?: Reader): string {
  const fields = def.titleField ? [def.titleField] : def.businessKey ?? [];
  const read = (name: string): unknown => (reader ? effective(reader, undefined, def.key, rec, name) : rec[name]);
  const title = fields.map((name) => textOf(read(name))).filter((part) => part.length > 0).join(' / ');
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
