// The value lists as stored in the workspace: read with the pack's values as
// a fallback, seeded once, edited by deactivation only (R-DAT-98, R-CFG-15).
import { LIST_VALUE_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type GestureInfo, type Rec, type Refusal, type Result } from '../../domain/model/records';
import type { ListDef, ListValueDef, SemanticRole } from '../../domain/model/schema';
import { plainGestureNames, type GestureNamer, type ListService } from '../ports/services';
import type { ListValue, Reader } from '../../domain/model/reading';
import type { Store, Writer } from '../ports/store';
import type { StoreRule } from '../../domain/model/rules';
import { clean, listKey, normalizeCode } from '../../domain/util/text';
import {
  activeValues, checkAddValue, checkDeactivateValue, displayLabel, hasRole, listValueProblem, matchValue,
  offeredValues, renumber, resolveValue, sortValues, validateList, valuesWithRole,
} from '../../domain/lists/rules';

function fromDef(listId: string, def: ListValueDef, index: number): ListValue {
  return {
    ...def, list: listId, active: def.active !== false, sort: def.sort ?? (index + 1) * 10, roles: def.roles ?? [],
  };
}

function fromRec(rec: Rec): ListValue & { id: string } {
  return {
    id: rec.id,
    list: String(rec.list ?? ''),
    value: String(rec.value ?? ''),
    ...(typeof rec.label === 'string' && rec.label.length > 0 ? { label: rec.label } : {}),
    active: rec.active !== false,
    sort: typeof rec.sort === 'number' ? rec.sort : Number.MAX_SAFE_INTEGER,
    roles: Array.isArray(rec.roles) ? (rec.roles as SemanticRole[]) : [],
    ...(typeof rec.color === 'string' && rec.color.length > 0 ? { color: rec.color } : {}),
    ...(Array.isArray(rec.aliases) ? { aliases: rec.aliases as string[] } : {}),
    ...(typeof rec.note === 'string' && rec.note.length > 0 ? { note: rec.note } : {}),
  };
}

function toValues(def: ListValueDef, listId: string, sort: number): Record<string, unknown> {
  return {
    list: listId, value: def.value.trim(), label: def.label ?? null, active: def.active !== false, sort,
    roles: def.roles ?? [], color: def.color ?? null, aliases: def.aliases ?? null, note: def.note ?? null,
  };
}

/**
 * The values of a list: the stored ones; while the workspace holds none for
 * the list, the delivered ones (R-SCH-84, R-CFG-15).
 */
export function readListValues(reader: Reader, def: ListDef | undefined, listId: string): (ListValue & { id?: string })[] {
  const key = normalizeCode(def?.id ?? listId);
  const stored = reader.entityDef(LIST_VALUE_ENTITY)
    ? reader.table(LIST_VALUE_ENTITY).find('list', key, { includeDeleted: true }).map(fromRec)
    : [];
  if (stored.length > 0) return sortValues(stored);
  return sortValues((def?.values ?? []).map((value, index) => fromDef(def?.id ?? listId, value, index)));
}

/** Writes the delivered values of a list, only while the list is empty (R-DAT-98). Returns the number written. */
export function seedList(w: Writer, def: ListDef): number {
  const key = normalizeCode(def.id);
  if (w.table(LIST_VALUE_ENTITY).find('list', key, { includeDeleted: true }).length > 0) return 0;
  def.values.forEach((value, index) => {
    w.insert(LIST_VALUE_ENTITY, toValues(value, def.id, value.sort ?? (index + 1) * 10));
  });
  return def.values.length;
}

export interface ListEditor extends ListService {
  /** Adds a value at the end of the list, active. */
  addValue(listId: string, value: string, extra?: Partial<ListValueDef>): Result<ListValue>;
  /** Activates or deactivates a value; the last active one is protected. A value is never removed. */
  setActive(listId: string, value: string, active: boolean): Result<void>;
  /** Changes label, roles, colour, note or former spellings; the value itself is never renamed. */
  editValue(listId: string, value: string, patch: Partial<Omit<ListValueDef, 'value'>>): Result<void>;
  /** The values in their new order; sort orders are rewritten 10, 20, 30… */
  reorder(listId: string, orderedValues: string[]): Result<void>;
  /** Replaces the whole list after the checks of R-CFG-15; nothing is written when one fails. */
  save(listId: string, values: ListValueDef[]): Result<void>;
}

export function createListService(
  store: Store, listDefs: () => readonly ListDef[], name: GestureNamer = plainGestureNames,
): ListEditor {
  const findDef = (listId: string): ListDef | undefined =>
    listDefs().find((def) => normalizeCode(def.id) === normalizeCode(listId));
  const values = (listId: string): (ListValue & { id?: string })[] => readListValues(store, findDef(listId), listId);
  const gesture = (label: string): GestureInfo =>
    ({ label: name(`gesture.list.${label.replace(/\s+/g, '')}`, label) });

  const lockedRefusal = (listId: string): Refusal | null => {
    const def = findDef(listId);
    if (!def) return { code: 'LIST_UNKNOWN', message: `Unknown list '${listId}'.` };
    if (def.locked) return { code: 'LIST_LOCKED', message: `${def.label}: this list cannot be changed.` };
    return null;
  };

  /** The stored rows of a list, written from the delivered values when the list was never stored. */
  const materialise = (w: Writer, listId: string): (ListValue & { id: string })[] => {
    const def = findDef(listId);
    if (def) seedList(w, def);
    return sortValues(
      w.table(LIST_VALUE_ENTITY).find('list', normalizeCode(def?.id ?? listId), { includeDeleted: true }).map(fromRec),
    );
  };

  const service: ListEditor = {
    def: findDef,
    values,
    offered(listId, held) {
      return offeredValues(values(listId), held, (value) => ({
        list: listId, value, active: false, sort: Number.MAX_SAFE_INTEGER, roles: [],
      })).map((entry) => entry.item);
    },
    resolve(listId, candidate) {
      return resolveValue(candidate, values(listId));
    },
    hasRole(listId, value, role) {
      return hasRole(values(listId), value, role);
    },
    withRole(listId, role) {
      return valuesWithRole(values(listId), role);
    },
    label(listId, value) {
      const item = matchValue(value, values(listId));
      return item ? displayLabel(item, '') : clean(value);
    },

    addValue(listId, value, extra = {}) {
      const locked = lockedRefusal(listId);
      if (locked) return refused(locked);
      const problem = checkAddValue(values(listId), value);
      if (problem) return refused(problem);
      return store.tryTx(gesture('Add List Value'), (w) => {
        const rows = materialise(w, listId);
        const sort = rows.reduce((highest, row) => Math.max(highest, row.sort), 0) + 10;
        const rec = w.insert(LIST_VALUE_ENTITY, toValues({ ...extra, value, active: true }, findDef(listId)!.id, sort));
        return fromRec(rec);
      });
    },

    setActive(listId, value, active) {
      const locked = lockedRefusal(listId);
      if (locked) return refused(locked);
      const current = values(listId);
      const item = matchValue(value, current);
      if (!item) return refused({ code: 'LIST_VALUE_UNKNOWN', message: `'${clean(value)}' is not in the list.` });
      if (!active) {
        const problem = checkDeactivateValue(current, item.value);
        if (problem) return refused(problem);
      }
      return store.tryTx(gesture(active ? 'Activate List Value' : 'Deactivate List Value'), (w) => {
        const row = materialise(w, listId).find((r) => listKey(r.value) === listKey(item.value));
        if (row) w.update(LIST_VALUE_ENTITY, row.id, { active });
      });
    },

    editValue(listId, value, patch) {
      const locked = lockedRefusal(listId);
      if (locked) return refused(locked);
      const item = matchValue(value, values(listId));
      if (!item) return refused({ code: 'LIST_VALUE_UNKNOWN', message: `'${clean(value)}' is not in the list.` });
      // Only what describes the value: its spelling, state and order have their own gestures.
      const changes: Record<string, unknown> = {};
      for (const key of ['label', 'roles', 'color', 'aliases', 'note'] as const) {
        if (patch[key] !== undefined) changes[key] = patch[key];
      }
      return store.tryTx(gesture('Edit List Value'), (w) => {
        const row = materialise(w, listId).find((r) => listKey(r.value) === listKey(item.value));
        if (row) w.update(LIST_VALUE_ENTITY, row.id, changes);
      });
    },

    reorder(listId, orderedValues) {
      const locked = lockedRefusal(listId);
      if (locked) return refused(locked);
      return store.tryTx(gesture('Reorder List'), (w) => {
        const rows = materialise(w, listId);
        const wanted = orderedValues.map((v) => listKey(v));
        const ordered = [
          ...wanted.map((key) => rows.find((row) => listKey(row.value) === key)).filter((row) => row !== undefined),
          ...rows.filter((row) => !wanted.includes(listKey(row.value))),
        ];
        renumber(ordered).forEach((row) => w.update(LIST_VALUE_ENTITY, row.id, { sort: row.sort }));
      });
    },

    save(listId, edited) {
      const locked = lockedRefusal(listId);
      if (locked) return refused(locked);
      const def = findDef(listId)!;
      const problem = validateList(def.label, edited);
      if (problem) return refused(problem);
      const current = values(listId);
      // A value is never renamed nor removed: what the edit leaves out stays, inactive.
      const dropped = current.filter((item) => !matchValue(item.value, edited));
      const all = renumber([...edited, ...dropped.map((item) => ({ ...item, active: false }))]);
      return store.tryTx(gesture('Edit List'), (w) => {
        const rows = materialise(w, listId);
        for (const item of all) {
          const row = rows.find((r) => listKey(r.value) === listKey(item.value));
          const fields = toValues(item, def.id, item.sort ?? 0);
          if (!row) w.insert(LIST_VALUE_ENTITY, fields);
          else w.update(LIST_VALUE_ENTITY, row.id, { ...fields, value: row.value });
        }
      });
    },
  };
  return service;
}

/**
 * The store rule of list fields: a known value is written with the list's
 * spelling; a value outside a strict list is refused (R-SCH-03, R-DAT-08),
 * except the one the record already carried (R-CFG-46).
 */
export function listFieldRule(listDefs: () => readonly ListDef[]): StoreRule {
  return {
    name: 'list-fields',
    onWrite(ctx) {
      for (const field of ctx.def.fields) {
        if ((field.kind !== 'list' && field.kind !== 'multilist') || !field.list) continue;
        const raw = ctx.after[field.key];
        const before = ctx.before?.[field.key];
        const def = listDefs().find((d) => normalizeCode(d.id) === normalizeCode(field.list));
        if (!def) continue;
        const all = readListValues(ctx.reader, def, def.id);
        // Reserved values are written by the engine; inactive ones only stay where they were.
        const active = activeValues(all);
        const accepted = [...active, ...all.filter((item) => item.roles.includes('reserved') && !active.includes(item))];
        const carried = (Array.isArray(before) ? before : [before]).map((v) => listKey(v));
        const resolveOne = (candidate: unknown): { value: unknown; refusal?: Refusal } => {
          if (listKey(candidate).length === 0) return { value: candidate };
          const known = matchValue(candidate, all);
          if (known && carried.includes(listKey(known.value))) return { value: known.value };
          if (carried.includes(listKey(candidate))) return { value: candidate };
          const outcome = listValueProblem(field.label, candidate, accepted);
          if (outcome.resolved !== undefined) return { value: outcome.resolved };
          if (def.strict === false) return { value: candidate };
          return { value: candidate, refusal: { ...outcome.refusal!, entity: ctx.entity, id: ctx.after.id, field: field.key } };
        };
        if (Array.isArray(raw)) {
          const resolved: unknown[] = [];
          for (const item of raw) {
            const outcome = resolveOne(item);
            if (outcome.refusal) return outcome.refusal;
            resolved.push(outcome.value);
          }
          ctx.set(field.key, resolved);
        } else {
          const outcome = resolveOne(raw);
          if (outcome.refusal) return outcome.refusal;
          ctx.set(field.key, outcome.value);
        }
      }
      return undefined;
    },
  };
}
