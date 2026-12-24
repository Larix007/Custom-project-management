// "Where used" and "Replace everywhere": a record of a referential is merged
// into another one — every reference is rewritten, then the record replaced is
// retired following the removal policy of its entity. ONE gesture, undone as one.
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import { recordTitle } from '../../domain/records/policy';
import { replacedValue, replacementPatches, whereUsed, whereValueUsed, type UsageLine } from '../../domain/referentials/usage';
import { listKey } from '../../domain/util/text';
import type { ListEditor } from '../lists/service';
import type { Store } from '../ports/store';
import { referentialOptions, type ReferentialServices } from './context';

export interface UsageView extends UsageLine { entityLabel: string; fieldLabel: string; titles: string[] }

const TITLES_SHOWN = 5;

function viewOf(services: Pick<ReferentialServices, 'store'>, lines: readonly UsageLine[]): UsageView[] {
  const { store } = services;
  return lines.map((line) => {
    const def = store.entityDef(line.entity)!;
    return {
      ...line, entityLabel: def.labelPlural ?? def.label, fieldLabel: def.fields.find((field) => field.key === line.field)?.label ?? line.field,
      titles: line.ids.slice(0, TITLES_SHOWN).map((id) => recordTitle(def, store.table(line.entity).get(id)!, store)),
    };
  });
}

/** Where a record is cited: by entity and field, with the first records named. */
export function recordUsage(services: Pick<ReferentialServices, 'store'>, entity: string, id: string): UsageView[] {
  return viewOf(services, whereUsed(services.store, services.store.schema(), entity, id));
}

/** Where a value of a list is carried. */
export function valueUsage(services: Pick<ReferentialServices, 'store'>, listId: string, value: string): UsageView[] {
  return viewOf(services, whereValueUsed(services.store, services.store.schema(), listId, value));
}

export function canMerge(services: Pick<ReferentialServices, 'config' | 'store'>, entity: string): boolean {
  const allowed = referentialOptions(services).merge;
  const def = services.store.entityDef(entity);
  return def !== undefined && (allowed ? allowed.includes(entity) : def.class === 'reference');
}

export interface MergeOutcome { rewritten: number; retired: 'deactivated' | 'deleted' | 'kept' }

/** Replaces the record `from` by `to` everywhere, then retires `from` (deactivated, else deleted). */
export function mergeRecords(services: ReferentialServices, entity: string, from: string, to: string, gesture?: GestureInfo): Result<MergeOutcome> {
  const { store } = services;
  const def = store.entityDef(entity);
  if (!def || !canMerge(services, entity)) return refused({ code: 'MERGE_NOT_OFFERED', entity, message: 'The records of this list are not merged.' });
  const source = store.table(entity).get(from);
  const target = store.table(entity).get(to);
  if (!source || !target || store.isHidden(entity, to)) return refused({ code: 'NOT_FOUND', entity, message: `This ${def.label} no longer exists.` });
  if (from === to) return refused({ code: 'MERGE_SAME', entity, message: 'Choose another record: a record is not replaced by itself.' });
  const patches = replacementPatches(store, store.schema(), entity, from, to);
  const title = recordTitle(def, source, store);
  return store.tryTx(gesture ?? { label: `Replace ${title}` }, (w) => {
    for (const patch of patches) w.update(patch.entity, patch.id, patch.patch);
    if (def.activeField) {
      w.update(entity, from, { [def.activeField.field]: def.activeField.inactive });
      return { rewritten: patches.length, retired: 'deactivated' as const };
    }
    if (def.removal === 'soft') w.softDelete(entity, [from]);
    else if (def.removal === 'hard') w.remove(entity, from);
    else return { rewritten: patches.length, retired: 'kept' as const };
    return { rewritten: patches.length, retired: 'deleted' as const };
  });
}

/** Replaces a value of a list by another one in every record that carries it, then stops offering it. One gesture. */
export function replaceListValue(
  services: { store: Store; lists: ListEditor },
  listId: string, from: string, to: string, gesture?: GestureInfo,
): Result<{ rewritten: number }> {
  const { store, lists } = services;
  const kept = lists.resolve(listId, to);
  if (kept === undefined) return refused({ code: 'VALUE_UNKNOWN', message: `'${to}' is not a value of the list.`, params: { value: to } });
  if (listKey(from) === listKey(kept)) return refused({ code: 'MERGE_SAME', message: 'Choose another value: a value is not replaced by itself.' });
  const lines = whereValueUsed(store, store.schema(), listId, from);
  const same = (a: unknown, b: unknown): boolean => listKey(a) === listKey(b);
  return store.group(gesture ?? { label: `Replace ${from}` }, () => {
    const written = store.tryTx(gesture ?? { label: `Replace ${from}` }, (w) => {
      let count = 0;
      for (const line of lines) {
        for (const id of line.ids) {
          const rec = w.table(line.entity).get(id);
          if (!rec) continue;
          w.update(line.entity, id, { [line.field]: replacedValue(rec[line.field], from, kept, same) });
          count += 1;
        }
      }
      return count;
    });
    if (!written.ok) return written;
    const spelled = lists.resolve(listId, from);
    if (spelled !== undefined) lists.setActive(listId, spelled, false);
    return ok({ rewritten: written.value });
  });
}
