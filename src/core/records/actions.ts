// The gestures of a list of records, whatever the entity (F-CFG-01, R-CFG-21,
// R-CFG-22): create, edit, delete or deactivate following the removal policy
// of the entity, move up and down, with the partial reports of mass gestures.
// Each gesture is one transaction, hence one history entry.
import { ok, refused, type GestureInfo, type Rec, type Refusal, type Result } from '../model/records';
import type { EntityDef } from '../model/schema';
import type { Store, Writer } from '../model/services';
import { itemName } from '../store/schema-index';
import { sameValue } from '../store/values';
import { textOf } from '../util/text';
import { needsRenumbering, orderBySort, sortFieldOf } from './listing';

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

/** How a record is named in a message: its title field, else its business key, else its id. */
export function recordTitle(def: EntityDef, rec: Rec): string {
  const fields = def.titleField ? [def.titleField] : def.businessKey ?? [];
  const title = fields.map((name) => textOf(rec[name])).filter((part) => part.length > 0).join(' / ');
  return title.length > 0 ? title : rec.id;
}

/** True when the record counts as active (an entity without an active field is always active). */
export function isActiveRecord(def: EntityDef, rec: Rec): boolean {
  if (!def.activeField) return true;
  const value = rec[def.activeField.field];
  // An empty active state reads as active (R-CFG-01, ToBool default).
  return value === undefined || value === null || value === '' || sameValue(value, def.activeField.active);
}

function unknownEntity(entity: string): Refusal {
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

export function createRecord(store: Store, entity: string, values: Record<string, unknown>, gesture?: GestureInfo): Result<Rec> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  const created = store.tryTx(gesture ?? { label: `New ${def.label}` }, (w) => w.insert(entity, values).id);
  if (!created.ok) return created;
  return ok(store.table(entity).get(created.value)!);
}

/**
 * Creates several records in ONE gesture (a pasted block of new rows, a set
 * of delivered examples): all of them, or none when one is refused.
 */
export function createRecords(
  store: Store, records: readonly { entity: string; values: Record<string, unknown> }[], gesture: GestureInfo,
): Result<number> {
  return store.tryTx(gesture, (w) => {
    for (const record of records) w.insert(record.entity, record.values);
    return records.length;
  });
}

export function updateRecord(
  store: Store, entity: string, id: string, patch: Record<string, unknown>,
  opts: { expectedVersion?: number; gesture?: GestureInfo } = {},
): Result<Rec> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  const updated = store.tryTx(opts.gesture ?? { label: `Edit ${def.label}` }, (w) => {
    w.update(entity, id, patch, { expectedVersion: opts.expectedVersion });
  });
  if (!updated.ok) return updated;
  return ok(store.table(entity).get(id)!);
}

/** One record and the fields to write on it. */
export interface RecordPatch {
  id: string;
  patch: Record<string, unknown>;
}

/**
 * Writes several records in ONE gesture (cells edited or pasted in a grid):
 * all of them, or none when one is refused; one history entry.
 */
export function updateRecords(store: Store, entity: string, patches: readonly RecordPatch[], gesture?: GestureInfo): Result<number> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  const byId = new Map<string, Record<string, unknown>>();
  for (const { id, patch } of patches) byId.set(id, { ...byId.get(id), ...patch });
  return store.tryTx(gesture ?? { label: `Edit ${def.label}` }, (w) => {
    for (const [id, patch] of byId) w.update(entity, id, patch);
    return byId.size;
  });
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

/**
 * Applies `apply` to each record in ONE transaction. A record whose change is
 * refused is left out and named in the report; the others are still written.
 */
function massGesture(
  store: Store, def: EntityDef, ids: readonly string[], gesture: GestureInfo,
  apply: (w: Writer, id: string) => boolean,
): MassReport {
  const failures: MassFailure[] = [];
  let remaining = Array.from(new Set(ids));
  const total = remaining.length;
  // Each refusal names its record: the gesture is tried again without it.
  for (let attempt = 0; attempt <= total; attempt++) {
    if (remaining.length === 0) break;
    let current = '';
    const result = store.tryTx(gesture, (w) => {
      let changed = 0;
      for (const id of remaining) {
        current = id;
        if (apply(w, id)) changed += 1;
      }
      return { changed, gestureId: w.gesture.id };
    });
    if (result.ok) return { done: result.value.changed, total, failures, gestureId: result.value.gestureId };
    const culprit = result.refusal.entity === def.key && result.refusal.id && remaining.includes(result.refusal.id)
      ? result.refusal.id
      : current;
    if (!remaining.includes(culprit)) {
      // The refusal names no record of the selection: nothing can be written.
      for (const id of remaining) failures.push(failureOf(store, def, id, result.refusal));
      remaining = [];
      break;
    }
    failures.push(failureOf(store, def, culprit, result.refusal));
    remaining = remaining.filter((id) => id !== culprit);
  }
  return { done: 0, total, failures };
}

function failureOf(store: Store, def: EntityDef, id: string, refusal: Refusal): MassFailure {
  const rec = store.table(def.key).get(id);
  return { id, label: rec ? recordTitle(def, rec) : id, refusal };
}

/**
 * Deletes the selection following the removal policy: marked (restorable) for
 * `soft`, erased for `hard`; a list that only deactivates refuses (R-CFG-22).
 */
export function deleteRecords(store: Store, entity: string, ids: readonly string[], gesture?: GestureInfo): Result<MassReport> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  if (def.removal === 'deactivate') {
    return refused({
      code: 'LIST_NO_DELETE', entity, message: 'This list does not delete: deactivate the item instead.',
    });
  }
  const item = itemName(def);
  if (ids.length === 0) {
    return refused({ code: 'SELECT_SOME', entity, message: `Select at least one ${item}.`, params: { item } });
  }
  const label = gesture ?? { label: `Delete ${def.label}` };
  if (def.removal === 'soft') {
    return ok(massGesture(store, def, ids, label, (w, id) => w.softDelete(entity, [id]).marked > 0));
  }
  return ok(massGesture(store, def, ids, label, (w, id) => {
    if (!w.table(entity).get(id)) return false;
    w.remove(entity, id);
    return true;
  }));
}

/** Activates or deactivates the whole selection, without a question (R-CFG-22). */
export function setRecordsActive(
  store: Store, entity: string, ids: readonly string[], active: boolean, label?: GestureInfo,
): Result<MassReport> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  const state = def.activeField;
  if (!state) {
    return refused({ code: 'LIST_NO_ACTIVE', entity, message: 'The items of this list are not activated or deactivated.' });
  }
  const gesture = label ?? { label: `${active ? 'Activate' : 'Deactivate'} ${def.label}` };
  return ok(massGesture(store, def, ids, gesture, (w, id) => {
    const rec = w.table(entity).get(id);
    if (!rec || isActiveRecord(def, rec) === active) return false;
    w.update(entity, id, { [state.field]: active ? state.active : state.inactive });
    return true;
  }));
}

/** "2 of 3 selected row(s) changed. Not changed:" and one line per record left as it was; "" when all went through. */
export function massReportText(report: MassReport, verb: 'changed' | 'deleted'): string {
  if (report.failures.length === 0) return '';
  const lines = report.failures.map((failure) => `- ${failure.label}: ${failure.refusal.message}`).join('\n');
  return verb === 'deleted'
    ? `${report.done} deleted; failures:\n${lines}`
    : `${report.done} of ${report.total} selected row(s) changed. Not changed:\n${lines}`;
}

/**
 * Moves a record one place up (-1) or down (+1) among its siblings by
 * exchanging the two orders; orders that are empty or shared are first
 * renumbered 10, 20, 30… in the order shown (R-CFG-21).
 * `siblings`: the living records the record is ordered among, itself included.
 */
export function moveRecord(
  store: Store, entity: string, id: string, direction: -1 | 1, siblings: readonly Rec[], gesture?: GestureInfo,
): Result<void> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  const sortField = sortFieldOf(def)?.key;
  if (!sortField) return refused({ code: 'LIST_NO_ORDER', entity, message: 'This list keeps its own order.' });
  const ordered = orderBySort(siblings, sortField);
  const index = ordered.findIndex((rec) => rec.id === id);
  if (index < 0) return refused({ code: 'NOT_FOUND', entity, id, message: `This ${itemName(def)} no longer exists.` });
  const neighbour = ordered[index + direction];
  if (!neighbour) {
    const label = recordTitle(def, ordered[index]!);
    const end = direction < 0 ? 'top' : 'bottom';
    return refused({
      code: direction < 0 ? 'LIST_AT_TOP' : 'LIST_AT_BOTTOM', entity, id, params: { label },
      message: `'${label}' is already at the ${end} of the list.`,
    });
  }
  return store.tryTx(gesture ?? { label: direction < 0 ? 'Move Up' : 'Move Down' }, (w) => {
    const orders = new Map<string, number>();
    if (needsRenumbering(ordered, sortField)) {
      ordered.forEach((rec, position) => orders.set(rec.id, (position + 1) * SORT_STEP));
    } else {
      for (const rec of ordered) orders.set(rec.id, rec[sortField] as number);
    }
    const mine = orders.get(id)!;
    orders.set(id, orders.get(neighbour.id)!);
    orders.set(neighbour.id, mine);
    for (const rec of ordered) {
      const order = orders.get(rec.id)!;
      if (rec[sortField] !== order) w.update(entity, rec.id, { [sortField]: order });
    }
  });
}
