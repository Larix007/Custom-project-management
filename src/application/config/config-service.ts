// The configuration at run time: the effective pack, the overrides stored in
// the workspace, and the custom fields the user adds to an entity. A change of
// configuration is a gesture of the history: the overrides are written inside
// a transaction and follow every undo and redo (architecture § 8 bis A).
import { LIST_VALUE_ENTITY, META } from '../../domain/model/kernel';
import type { ConfigPack, WorkspaceOverrides } from '../../domain/model/pack';
import { isRefusalError, ok, refused, type GestureInfo, type Refusal, type Result } from '../../domain/model/records';
import { FIELD_KINDS, type EntityDef, type FieldDef, type ListDef } from '../../domain/model/schema';
import { plainGestureNames, type ConfigService, type GestureNamer } from '../ports/services';
import type { Store, Writer } from '../ports/store';
import { SchemaIndex } from '../../domain/data/schema-index';
import { isEmptyValue } from '../../domain/data/values';
import { makeUniqueCode, normalizeCode, stripAccents } from '../../domain/util/text';
import { applyOverrides, storeEntities } from '../../domain/config/effective-pack';
import { localizePack } from '../../domain/config/pack-labels';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** "cf_part_weight" from "Part weight (kg)": the key of a custom field, unique in its entity. */
export function customFieldKey(label: string, takenKeys: Iterable<string>): string {
  const slug = stripAccents(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return makeUniqueCode(`cf_${slug.length > 0 ? slug : 'field'}`, takenKeys, 40).toLowerCase();
}

/** "CL_RISK_LEVEL" from "Risk level": the id of a list created in the application, unique among the lists. */
export function customListId(label: string, takenIds: Iterable<string>): string {
  const slug = stripAccents(label).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return makeUniqueCode(`CL_${slug.length > 0 ? slug : 'LIST'}`, takenIds, 40).toUpperCase();
}

function fieldProblem(pack: ConfigPack, entity: EntityDef, field: FieldDef): Refusal | null {
  const where = { entity: entity.key, field: field.key };
  if (field.label.trim().length === 0) return { code: 'FIELD_NO_LABEL', message: 'A field needs a name.', ...where };
  if (!FIELD_KINDS.includes(field.kind)) {
    return { code: 'FIELD_BAD_KIND', message: `'${String(field.kind)}' is not a kind of field.`, params: { kind: String(field.kind) }, ...where };
  }
  if ((field.kind === 'list' || field.kind === 'multilist')
    && !pack.lists.some((list) => list.id.toUpperCase() === (field.list ?? '').toUpperCase())) {
    return { code: 'FIELD_NO_LIST', message: `${field.label}: choose the list this field takes its values from.`, params: { label: field.label }, ...where };
  }
  if ((field.kind === 'ref' || field.kind === 'multiref') && !pack.entities.some((e) => e.key === field.ref)) {
    return { code: 'FIELD_NO_ENTITY', message: `${field.label}: choose what this field refers to.`, params: { label: field.label }, ...where };
  }
  if (field.derived) {
    return { code: 'FIELD_DERIVED', message: `${field.label}: a custom field cannot be computed.`, params: { label: field.label }, ...where };
  }
  return null;
}

export function createConfigService(store: Store, reference: ConfigPack, name: GestureNamer = plainGestureNames): ConfigService {
  const listeners = new Set<() => void>();
  // The pack as its user reads it: its reference wording, or its labels in the other language (§ 8 bis D).
  let delivered = reference;
  let overrides: WorkspaceOverrides = clone(store.getMeta<WorkspaceOverrides>(META.overrides) ?? {});
  let effective = applyOverrides(delivered, overrides);

  const entity = (key: string): EntityDef | undefined => effective.entities.find((def) => def.key === key);

  /** Follows the overrides the store holds: after a change, an undo, a redo. */
  const follow = (): void => {
    overrides = clone(store.getMeta<WorkspaceOverrides>(META.overrides) ?? {});
    effective = applyOverrides(delivered, overrides);
    store.setSchema(storeEntities(effective));
    for (const listener of Array.from(listeners)) listener();
  };
  store.subscribe((change) => {
    if (change.meta?.includes(META.overrides)) follow();
  });

  /**
   * Stores changed overrides as ONE gesture (with what `also` writes) and
   * rebinds the schema; nothing changes when they are refused.
   */
  const commit = (next: WorkspaceOverrides, gesture: GestureInfo, also?: (w: Writer) => void): Result<void> => {
    try {
      new SchemaIndex(storeEntities(applyOverrides(delivered, next))); // refuses a field or an entity declared twice
    } catch (error) {
      if (isRefusalError(error)) return refused(error.refusal);
      return refused({ code: 'CONFIG_INVALID', message: error instanceof Error ? error.message : String(error) });
    }
    // The subscription above follows the committed overrides.
    return store.tryTx(gesture, (w) => {
      also?.(w);
      w.setMeta(META.overrides, next);
    });
  };
  const fieldGesture = (kind: 'add' | 'edit' | 'remove', def: EntityDef | undefined, field: string): GestureInfo => {
    const fallback = { add: 'Add Field', edit: 'Edit Field', remove: 'Remove Field' }[kind];
    return { label: name(`gesture.field.${kind}`, `${fallback}: ${field}`, { label: field, entity: def?.label ?? '' }) };
  };

  const customOf = (entityKey: string, key: string): FieldDef | undefined =>
    overrides.entities?.[entityKey]?.customFields?.find((field) => field.key === key);

  const service: ConfigService = {
    pack: () => effective,
    delivered: () => delivered,
    reference: () => reference,
    setLanguage(locale, engineHas) {
      const next = localizePack(reference, locale, engineHas);
      if (next === delivered) return;
      delivered = next;
      effective = applyOverrides(delivered, overrides);
      store.setSchema(storeEntities(effective));
      for (const listener of Array.from(listeners)) listener();
    },
    overrides: () => clone(overrides),
    entity,
    field: (entityKey, key) => entity(entityKey)?.fields.find((field) => field.key === key),
    feature: <T>(name: string) => effective.features[name] as T | undefined,

    updateOverrides(change, gesture) {
      const next = clone(overrides);
      const problem = change(next);
      if (problem) return refused(problem);
      return commit(next, gesture ?? { label: name('gesture.config', 'Configuration') });
    },

    addCustomField(entityKey, field) {
      const def = entity(entityKey);
      if (!def) return refused({ code: 'CONFIG_UNKNOWN_ENTITY', message: `Unknown entity '${entityKey}'.`, params: { entity: entityKey } });
      const label = field.label.trim();
      const keys = def.fields.map((f) => f.key);
      const key = field.key && field.key.trim().length > 0 ? field.key.trim() : customFieldKey(label, keys);
      const added: FieldDef = { ...field, key, label, custom: true };
      const problem = fieldProblem(effective, def, added);
      if (problem) return refused(problem);
      if (keys.some((k) => k.toLowerCase() === key.toLowerCase())
        || def.fields.some((f) => f.label.trim().toLowerCase() === label.toLowerCase())) {
        return refused({
          code: 'FIELD_EXISTS', entity: entityKey, field: key,
          message: `${def.label} already has a field named '${label}'.`, params: { entity: def.label, label },
        });
      }
      const next = clone(overrides);
      const entities = (next.entities ??= {});
      const change = (entities[entityKey] ??= {});
      (change.customFields ??= []).push(added);
      const result = commit(next, fieldGesture('add', def, label));
      return result.ok ? ok(added) : result;
    },

    editCustomField(entityKey, key, patch) {
      const def = entity(entityKey);
      const current = customOf(entityKey, key);
      if (!def || !current) {
        return refused({
          code: 'FIELD_NOT_CUSTOM', entity: entityKey, field: key,
          message: `'${key}' is not a custom field of ${def?.label ?? entityKey}.`, params: { field: key, entity: def?.label ?? entityKey },
        });
      }
      const edited: FieldDef = { ...current, ...patch, key, custom: true };
      edited.label = edited.label.trim();
      const problem = fieldProblem(effective, def, edited);
      if (problem) return refused(problem);
      if (def.fields.some((f) => f.key !== key && f.label.trim().toLowerCase() === edited.label.toLowerCase())) {
        return refused({
          code: 'FIELD_EXISTS', entity: entityKey, field: key,
          message: `${def.label} already has a field named '${edited.label}'.`, params: { entity: def.label, label: edited.label },
        });
      }
      // The kind of a field that holds values does not change: they would no longer read.
      if (edited.kind !== current.kind) {
        const used = store.table(entityKey).all({ includeDeleted: true }).filter((rec) => !isEmptyValue(rec[key])).length;
        if (used > 0) {
          return refused({
            code: 'FIELD_HAS_DATA', entity: entityKey, field: key, params: { count: used, label: current.label },
            message: `${current.label} holds a value on ${used} record(s): its kind cannot change.`,
          });
        }
      }
      const next = clone(overrides);
      const list = next.entities![entityKey]!.customFields!;
      list[list.findIndex((field) => field.key === key)] = edited;
      const result = commit(next, fieldGesture('edit', def, edited.label));
      return result.ok ? ok(edited) : result;
    },

    removeCustomField(entityKey, key, opts = {}) {
      const def = entity(entityKey);
      if (!def || !customOf(entityKey, key)) {
        return refused({
          code: 'FIELD_NOT_CUSTOM', entity: entityKey, field: key,
          message: `'${key}' is not a custom field of ${def?.label ?? entityKey}.`, params: { field: key, entity: def?.label ?? entityKey },
        });
      }
      const removed = customOf(entityKey, key)!;
      const next = clone(overrides);
      const change = next.entities![entityKey]!;
      change.customFields = change.customFields!.filter((field) => field.key !== key);
      // Erased in the same gesture, while the field is still declared: one undo brings the field
      // and its values back. Deleted records keep what they held.
      return commit(next, fieldGesture('remove', def, removed.label), !opts.purge ? undefined : (w) => {
        for (const rec of w.table(entityKey).all()) {
          if (rec[key] !== undefined && rec[key] !== null) w.update(entityKey, rec.id, { [key]: null });
        }
      });
    },

    addCustomList(rawLabel) {
      const label = rawLabel.trim();
      if (label.length === 0) return refused({ code: 'LIST_NO_LABEL', message: 'A list needs a name.' });
      if (effective.lists.some((list) => list.label.trim().toLowerCase() === label.toLowerCase())) {
        return refused({ code: 'LIST_EXISTS', message: `A list named '${label}' already exists.`, params: { label } });
      }
      const added: ListDef = { id: customListId(label, effective.lists.map((list) => list.id)), label, values: [] };
      const next = clone(overrides);
      (next.customLists ??= []).push(added);
      const result = commit(next, { label: name('gesture.list.create', `Add List: ${label}`, { label }) });
      return result.ok ? ok(added) : result;
    },

    removeCustomList(id) {
      const held = overrides.customLists?.find((list) => list.id === id);
      if (!held) return refused({ code: 'LIST_NOT_CUSTOM', message: `'${id}' is not a list created in this workspace.`, params: { id } });
      const users = effective.entities.flatMap((def) => def.fields.filter((field) => (field.list ?? '').toUpperCase() === id.toUpperCase()).map((field) => `${def.label} - ${field.label}`));
      if (users.length > 0) {
        return refused({ code: 'LIST_IN_USE', message: `${held.label} gives its values to ${users.join(', ')}: remove these fields first.`, params: { label: held.label, fields: users.join(', '), count: users.length } });
      }
      const next = clone(overrides);
      next.customLists = next.customLists!.filter((list) => list.id !== id);
      if (next.lists) delete next.lists[id];
      // Its values go in the same gesture: one undo brings the list and its values back.
      return commit(next, { label: name('gesture.list.remove', `Remove List: ${held.label}`, { label: held.label }) }, (w) => {
        for (const rec of w.table(LIST_VALUE_ENTITY).find('list', normalizeCode(id), { includeDeleted: true })) w.remove(LIST_VALUE_ENTITY, rec.id, { purge: true });
      });
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
  return service;
}
