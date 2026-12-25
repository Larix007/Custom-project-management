// The gestures of a list of records, whatever the entity (F-CFG-01, R-CFG-21,
// R-CFG-22): create, edit, delete or deactivate following the removal policy
// of the entity, move up and down, with the partial reports of mass gestures.
// Each gesture is one use case and one transaction, hence one history entry.
import { itemName } from '../../domain/data/schema-index';
import { ok, refused, type GestureInfo, type Rec, type Refusal, type RestoreReport, type Result } from '../../domain/model/records';
import type { EntityDef } from '../../domain/model/schema';
import { needsRenumbering, orderBySort, sortFieldOf } from '../../domain/records/listing';
import {
  isActiveRecord, lockedProblem, recordTitle, SORT_STEP, unknownEntity, type MassFailure, type MassReport,
} from '../../domain/records/policy';
import type { Store, Writer } from '../ports/store';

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
  const held = store.table(entity).get(id);
  const locked = held ? lockedProblem(def, held, patch) : null;
  if (locked) return refused(locked);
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
  // R-CFG-03: a key locked after creation refuses the whole gesture, as any other refusal does.
  for (const [id, patch] of byId) {
    const held = store.table(entity).get(id);
    const locked = held ? lockedProblem(def, held, patch) : null;
    if (locked) return refused(locked);
  }
  return store.tryTx(gesture ?? { label: `Edit ${def.label}` }, (w) => {
    for (const [id, patch] of byId) w.update(entity, id, patch);
    return byId.size;
  });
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
  return { id, label: rec ? recordTitle(def, rec, store) : id, refusal };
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
      // The pack may word it for one list (R-CFG-10: `refusal.LIST_NO_DELETE.supplier`).
      code: 'LIST_NO_DELETE', entity, message: 'This list does not delete: deactivate the item instead.', params: { variant: entity },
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

/**
 * Brings a deleted record back with everything that was deleted with it
 * (R-APP-53..56): one gesture, one history entry, undone like any other.
 */
export function restoreDeleted(store: Store, target: { entity: string; id: string }, gesture?: GestureInfo): RestoreReport {
  return store.restore(target, gesture);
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
