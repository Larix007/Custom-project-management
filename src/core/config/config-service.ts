// The configuration at run time: the effective pack, the overrides stored in
// the workspace, and the custom fields the user adds to an entity.
import { META } from '../model/kernel';
import type { ConfigPack, WorkspaceOverrides } from '../model/pack';
import { isRefusalError, ok, refused, type Refusal, type Result } from '../model/records';
import { FIELD_KINDS, type EntityDef, type FieldDef } from '../model/schema';
import type { ConfigService, Store } from '../model/services';
import { SchemaIndex } from '../store/schema-index';
import { isEmptyValue } from '../store/values';
import { makeUniqueCode, stripAccents } from '../util/text';
import { applyOverrides, storeEntities } from './effective-pack';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** "cf_part_weight" from "Part weight (kg)": the key of a custom field, unique in its entity. */
export function customFieldKey(label: string, takenKeys: Iterable<string>): string {
  const slug = stripAccents(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return makeUniqueCode(`cf_${slug.length > 0 ? slug : 'field'}`, takenKeys, 40).toLowerCase();
}

function fieldProblem(pack: ConfigPack, entity: EntityDef, field: FieldDef): Refusal | null {
  const where = { entity: entity.key, field: field.key };
  if (field.label.trim().length === 0) return { code: 'FIELD_NO_LABEL', message: 'A field needs a name.', ...where };
  if (!FIELD_KINDS.includes(field.kind)) {
    return { code: 'FIELD_BAD_KIND', message: `'${String(field.kind)}' is not a kind of field.`, ...where };
  }
  if ((field.kind === 'list' || field.kind === 'multilist')
    && !pack.lists.some((list) => list.id.toUpperCase() === (field.list ?? '').toUpperCase())) {
    return { code: 'FIELD_NO_LIST', message: `${field.label}: choose the list this field takes its values from.`, ...where };
  }
  if ((field.kind === 'ref' || field.kind === 'multiref') && !pack.entities.some((e) => e.key === field.ref)) {
    return { code: 'FIELD_NO_ENTITY', message: `${field.label}: choose what this field refers to.`, ...where };
  }
  if (field.derived) {
    return { code: 'FIELD_DERIVED', message: `${field.label}: a custom field cannot be computed.`, ...where };
  }
  return null;
}

export function createConfigService(store: Store, delivered: ConfigPack): ConfigService {
  const listeners = new Set<() => void>();
  let overrides: WorkspaceOverrides = clone(store.getMeta<WorkspaceOverrides>(META.overrides) ?? {});
  let effective = applyOverrides(delivered, overrides);

  const entity = (key: string): EntityDef | undefined => effective.entities.find((def) => def.key === key);

  /** Stores changed overrides and rebinds the schema; nothing changes when they are refused. */
  const commit = (next: WorkspaceOverrides): Result<void> => {
    const candidate = applyOverrides(delivered, next);
    try {
      new SchemaIndex(storeEntities(candidate)); // refuses a field or an entity declared twice
      store.setMeta(META.overrides, next);
    } catch (error) {
      if (isRefusalError(error)) return refused(error.refusal);
      return refused({ code: 'CONFIG_INVALID', message: error instanceof Error ? error.message : String(error) });
    }
    overrides = next;
    effective = candidate;
    store.setSchema(storeEntities(effective));
    for (const listener of Array.from(listeners)) listener();
    return ok(undefined);
  };

  const customOf = (entityKey: string, key: string): FieldDef | undefined =>
    overrides.entities?.[entityKey]?.customFields?.find((field) => field.key === key);

  const service: ConfigService = {
    pack: () => effective,
    delivered: () => delivered,
    overrides: () => clone(overrides),
    entity,
    field: (entityKey, key) => entity(entityKey)?.fields.find((field) => field.key === key),
    feature: <T>(name: string) => effective.features[name] as T | undefined,

    updateOverrides(change) {
      const next = clone(overrides);
      change(next);
      return commit(next);
    },

    addCustomField(entityKey, field) {
      const def = entity(entityKey);
      if (!def) return refused({ code: 'CONFIG_UNKNOWN_ENTITY', message: `Unknown entity '${entityKey}'.` });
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
          message: `${def.label} already has a field named '${label}'.`,
        });
      }
      const next = clone(overrides);
      const entities = (next.entities ??= {});
      const change = (entities[entityKey] ??= {});
      (change.customFields ??= []).push(added);
      const result = commit(next);
      return result.ok ? ok(added) : result;
    },

    editCustomField(entityKey, key, patch) {
      const def = entity(entityKey);
      const current = customOf(entityKey, key);
      if (!def || !current) {
        return refused({
          code: 'FIELD_NOT_CUSTOM', entity: entityKey, field: key,
          message: `'${key}' is not a custom field of ${def?.label ?? entityKey}.`,
        });
      }
      const edited: FieldDef = { ...current, ...patch, key, custom: true };
      edited.label = edited.label.trim();
      const problem = fieldProblem(effective, def, edited);
      if (problem) return refused(problem);
      if (def.fields.some((f) => f.key !== key && f.label.trim().toLowerCase() === edited.label.toLowerCase())) {
        return refused({
          code: 'FIELD_EXISTS', entity: entityKey, field: key,
          message: `${def.label} already has a field named '${edited.label}'.`,
        });
      }
      // The kind of a field that holds values does not change: they would no longer read.
      if (edited.kind !== current.kind) {
        const used = store.table(entityKey).all({ includeDeleted: true }).filter((rec) => !isEmptyValue(rec[key])).length;
        if (used > 0) {
          return refused({
            code: 'FIELD_HAS_DATA', entity: entityKey, field: key, params: { count: used },
            message: `${current.label} holds a value on ${used} record(s): its kind cannot change.`,
          });
        }
      }
      const next = clone(overrides);
      const list = next.entities![entityKey]!.customFields!;
      list[list.findIndex((field) => field.key === key)] = edited;
      const result = commit(next);
      return result.ok ? ok(edited) : result;
    },

    removeCustomField(entityKey, key, opts = {}) {
      const def = entity(entityKey);
      if (!def || !customOf(entityKey, key)) {
        return refused({
          code: 'FIELD_NOT_CUSTOM', entity: entityKey, field: key,
          message: `'${key}' is not a custom field of ${def?.label ?? entityKey}.`,
        });
      }
      if (opts.purge) {
        // Erased while the field is still declared; deleted records keep what they held.
        const erased = store.tryTx({ label: 'Remove Field', undoable: false, undoStack: 'clear' }, (w) => {
          for (const rec of w.table(entityKey).all()) {
            if (rec[key] !== undefined && rec[key] !== null) w.update(entityKey, rec.id, { [key]: null });
          }
        });
        if (!erased.ok) return erased;
      }
      const next = clone(overrides);
      const change = next.entities![entityKey]!;
      change.customFields = change.customFields!.filter((field) => field.key !== key);
      return commit(next);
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
