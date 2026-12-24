// Undo and redo by gesture (R-APP-20..27): one entry per transaction, refused
// when a touched record has changed since, never guessed.
import { SYSTEM_FIELDS, type HistoryEntry, type Rec, type RecChange, type Refusal } from '../model/records';
import { matches } from '../util/conditions';
import { truncate } from '../util/text';
import type { ConstraintHost } from './host';
import { itemName, type EntityInfo } from './schema-index';
import { isDeleted } from './deleted';
import { sameValue } from './values';

/** The history is not capped (architecture § 8 bis A, where the Tracker kept 10 gestures); a setting may cap it. */
export const DEFAULT_UNDO_LIMIT = Number.POSITIVE_INFINITY;
export const MAX_GESTURE_LABEL = 60;

/** A gesture of the history; its changes are those of the journaled entities only (EntityDef.undo). */
export type UndoEntry = HistoryEntry;

const STAMPS = new Set(['id', '_v', 'createdOn', 'createdBy', 'updatedOn', 'updatedBy']);
export const DELETION_MARKS: readonly string[] = SYSTEM_FIELDS.filter((f) => f.startsWith('_deleted'));

/** Fields compared and restored by an undo: everything but stamps and derived fields (R-APP-25). */
function comparedFields(info: EntityInfo, ...recs: (Rec | undefined)[]): string[] {
  const derived = new Set(info.derivedFields.map((f) => f.key));
  const keys = new Set<string>();
  for (const rec of recs) if (rec) for (const key of Object.keys(rec)) keys.add(key);
  return Array.from(keys).filter((key) => !STAMPS.has(key) && !derived.has(key));
}

export function changedFields(info: EntityInfo, a: Rec, b: Rec): string[] {
  return comparedFields(info, a, b).filter((key) => !sameValue(a[key], b[key]));
}

function fieldLabel(info: EntityInfo, key: string): string {
  return info.fields.get(key)?.label ?? key;
}

/** Records that reference a record, the ones created by the same gesture and derived rows aside. */
function linkedRecords(host: ConstraintHost, info: EntityInfo, id: string, sameGesture: Set<string>): { count: number; names: string[] } {
  let count = 0;
  const names: string[] = [];
  for (const referrer of info.referrers) {
    const table = host.tableOf(referrer.entity);
    const referrerInfo = host.schema.info(referrer.entity);
    if (!table || !referrerInfo) continue;
    let found = 0;
    for (const rec of table.find(referrer.field.key, id, { includeDeleted: true })) {
      if (sameGesture.has(`${referrer.entity}\u0000${rec.id}`)) continue;
      if (referrerInfo.def.derivedRows && matches(rec, referrerInfo.def.derivedRows)) continue;
      found += 1;
    }
    if (found > 0) {
      count += found;
      const name = referrerInfo.def.labelPlural;
      if (!names.includes(name)) names.push(name);
    }
  }
  return { count, names };
}

/**
 * Why a gesture cannot be undone (or redone), "" when it can (R-APP-24).
 * `direction` undo: the records must still be as the gesture left them.
 */
export function undoProblem(host: ConstraintHost, entry: UndoEntry, direction: 'undo' | 'redo'): string {
  const created = new Set<string>();
  for (const change of entry.changes) {
    // A record the same gesture re-pointed to what it created goes back where it was in the same step.
    if (change.op === 'insert' || (change.before && change.after)) created.add(`${change.entity}\u0000${change.id}`);
  }
  for (const change of entry.changes) {
    const info = host.schema.info(change.entity);
    const table = host.tableOf(change.entity);
    if (!info || !table) return `the ${change.entity} table no longer exists`;
    const item = itemName(info.def);
    const current = table.get(change.id);
    // The state the record must be in, and whether this step removes it.
    const expected = direction === 'undo' ? change.after : change.before;
    const target = direction === 'undo' ? change.before : change.after;
    if (!expected) {
      if (current) return `this ${item} exists again`;
      continue;
    }
    if (!current) return `this ${item} no longer exists`;
    if (!target) {
      // The step removes a record the gesture created (or removes it again).
      if (changedFields(info, current, expected).length > 0) return `the ${item} it created has changed since`;
      const linked = linkedRecords(host, info, change.id, created);
      if (linked.count > 0) {
        return `the ${item} it created now has ${linked.count} linked record(s) (${linked.names.join(', ')})`;
      }
      continue;
    }
    if (isDeleted(current) && !isDeleted(expected)) return `this ${item} no longer exists`;
    for (const key of changedFields(info, target, expected)) {
      if (sameValue(current[key], expected[key])) continue;
      if (DELETION_MARKS.includes(key)) return `this ${item} has been deleted or restored since`;
      return `the ${fieldLabel(info, key)} of this ${item} has changed since`;
    }
    // A record that comes back among the living needs its parents alive (or coming back with it).
    if (isDeleted(expected) && !isDeleted(target)) {
      const orphan = deadParent(host, info, target, entry, direction);
      if (orphan) return `the ${orphan} of this ${item} is deleted`;
    }
  }
  return '';
}

/** The name of a parent that is missing or deleted and does not come back in the same step; "" when none. */
function deadParent(host: ConstraintHost, info: EntityInfo, rec: Rec, entry: UndoEntry, direction: 'undo' | 'redo'): string {
  for (const link of info.parents) {
    if (link.cascade === false) continue;
    const parentId = rec[link.field];
    if (typeof parentId !== 'string' || parentId.length === 0) continue;
    const parent = host.tableOf(link.entity)?.get(parentId);
    if (parent && !isDeleted(parent)) continue;
    const comesBack = entry.changes.some((change) => {
      const to = direction === 'undo' ? change.before : change.after;
      return change.entity === link.entity && change.id === parentId && to !== undefined && !isDeleted(to);
    });
    if (comesBack) continue;
    const parentInfo = host.schema.info(link.entity);
    return parentInfo ? itemName(parentInfo.def) : link.entity;
  }
  return '';
}

/**
 * The message of a refused undo (Tracker Dom_Undo.RefusalText). `kept`: the
 * gesture stays in the history (a step asked from the history panel).
 */
export function undoRefusal(label: string, problem: string, direction: 'undo' | 'redo' = 'undo', kept = false): Refusal {
  const verb = direction === 'undo' ? 'Undo' : 'Redo';
  const refused = `${verb} ${truncate(label, MAX_GESTURE_LABEL)} refused: ${problem}.\n\nNothing was changed.`;
  return {
    code: direction === 'undo' ? (kept ? 'UNDO_KEPT' : 'UNDO_REFUSED') : (kept ? 'REDO_KEPT' : 'REDO_REFUSED'),
    message: kept ? refused : `${refused} This change has been taken off the ${verb} list.`,
    params: { label, problem },
  };
}

/** The refusal of an undo out of order: later gestures wrote the same fields (they are named). */
export function blockedRefusal(label: string, blockers: readonly string[], direction: 'undo' | 'redo'): Refusal {
  const verb = direction === 'undo' ? 'undone' : 'redone';
  const short = truncate(label, MAX_GESTURE_LABEL);
  return {
    code: direction === 'undo' ? 'UNDO_BLOCKED' : 'REDO_BLOCKED',
    message: `${short} cannot be ${verb} alone: ${blockers.length} other change(s) wrote the same data ` +
      `(${blockers.map((name) => truncate(name, MAX_GESTURE_LABEL)).join(', ')}). Nothing was changed.`,
    params: { label: short, count: blockers.length, blockers: blockers.join(', ') },
  };
}

/**
 * The record to store for one step: the fields the gesture changed are put
 * back, the others keep their current value. Null when the record goes away.
 */
export function steppedRecord(
  host: ConstraintHost, change: RecChange, direction: 'undo' | 'redo', stamp: string, by: string,
): Rec | null {
  const info = host.schema.info(change.entity)!;
  const from = direction === 'undo' ? change.after : change.before;
  const to = direction === 'undo' ? change.before : change.after;
  if (!to) return null;
  const current = host.tableOf(change.entity)?.get(change.id);
  if (!current || !from) return { ...to, _v: to._v + 1, updatedOn: stamp, updatedBy: by };
  const next: Rec = { ...current, _v: current._v + 1, updatedOn: stamp, updatedBy: by };
  for (const key of changedFields(info, from, to)) {
    if (to[key] === undefined) delete next[key];
    else next[key] = to[key];
  }
  return next;
}
