// Settings: typed key-value pairs in two scopes, read with a default and
// written at once (R-DAT-32). A value equal to its default is stored empty
// (R-CFG-33, R-CFG-34). A change of setting is a gesture like any other: it
// enters the history and can be undone (architecture § 8 bis A).
import { SETTING_ENTITY } from '../../domain/model/kernel';
import { fitsChoices } from '../../domain/model/preferences';
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import type { ListLookup } from '../../domain/model/reading';
import type { FieldDef, SettingDef } from '../../domain/model/schema';
import { plainGestureNames, type GestureNamer, type SettingsService } from '../ports/services';
import type { Store } from '../ports/store';
import type { UserProvider } from '../ports/system';
import { isEmptyValue, kindProblem, kindProblemParams, sameValue } from '../../domain/data/values';
import { parseNumber } from '../../domain/util/numbers';
import { normalizeCode, parseBool, textOf } from '../../domain/util/text';

function rowId(def: SettingDef | undefined, key: string, user: string): string {
  return def?.scope === 'user' ? `u:${user}:${key}` : `w:${key}`;
}

/**
 * C-DAT-settings (R-DAT-32): an enumerated setting takes one of its values only, whoever writes it (the settings page, a
 * configuration file, a command). A setting of a value list (`list`, kind list or multilist) names values of the list; a setting
 * that names records (`options.entity`, several joined by `options.separator`) names records the workspace holds, by their id.
 * A value of a list is kept as it was written (every reader takes the spellings the list tolerates, "FORECAST_ACTUAL"); a record comes
 * back under its own id; `null` when a part names nothing.
 */
export function namedSettingValue(store: Store, lists: ListLookup | undefined, def: SettingDef, value: unknown): { value: unknown } | null {
  if ((def.kind === 'list' || def.kind === 'multilist') && def.list && lists?.def(def.list)) {
    const known = (Array.isArray(value) ? value : [value]).every((part) => lists.resolve(def.list!, part) !== undefined);
    return known ? { value } : null;
  }
  const entity = def.options?.entity;
  if (typeof entity !== 'string' || !store.entityDef(entity) || (typeof value !== 'string' && !Array.isArray(value))) return { value };
  const separator = typeof def.options?.separator === 'string' && def.options.separator !== '' ? def.options.separator : undefined;
  const parts = (Array.isArray(value) ? value.map(String) : separator ? value.split(separator) : [value]).map((part) => part.trim()).filter((part) => part !== '');
  const ids = new Map(store.table(entity).all({ includeDeleted: true }).map((rec) => [normalizeCode(rec.id), rec.id]));
  const named = parts.map((part) => ids.get(normalizeCode(part)));
  if (named.some((id) => id === undefined)) return null;
  return { value: Array.isArray(value) ? named : named.join(separator ?? '') };
}

export function createSettingsService(
  store: Store, settingDefs: () => readonly SettingDef[], user: UserProvider, name: GestureNamer = plainGestureNames, lists?: ListLookup,
): SettingsService {
  const def = (key: string): SettingDef | undefined => settingDefs().find((setting) => setting.key === key);
  const gesture = (key: string): GestureInfo => {
    const label = def(key)?.label ?? key;
    return { label: name('gesture.setting', `Setting: ${label}`, { label }) };
  };

  const stored = (key: string): unknown => {
    if (!store.entityDef(SETTING_ENTITY)) return undefined;
    return store.table(SETTING_ENTITY).get(rowId(def(key), key, user()))?.value;
  };

  const erase = (key: string): Result<void> => {
    const id = rowId(def(key), key, user());
    if (!store.table(SETTING_ENTITY).get(id)) return ok(undefined);
    return store.tryTx(gesture(key), (w) => w.remove(SETTING_ENTITY, id));
  };

  const service: SettingsService = {
    def,

    get<T = unknown>(key: string, fallback?: T): T {
      const value = stored(key);
      if (!isEmptyValue(value)) return value as T;
      const declared = def(key)?.default;
      return (declared !== undefined ? declared : fallback) as T;
    },

    getText(key, fallback = '') {
      const value = service.get<unknown>(key);
      const text = typeof value === 'string' ? value : textOf(value);
      return text.length > 0 ? text : fallback;
    },

    getNumber(key, fallback = 0) {
      // An unreadable value reads as the default (R-DAT-32).
      const read = (v: unknown): number | null => parseNumber(v);
      return read(stored(key)) ?? read(def(key)?.default) ?? fallback;
    },

    getBool(key, fallback = false) {
      const declared = def(key)?.default;
      const base = typeof declared === 'boolean' ? declared : fallback;
      const value = stored(key);
      return isEmptyValue(value) ? base : parseBool(value, base);
    },

    set(key, value) {
      if (key.trim().length === 0) return refused({ code: 'SETTING_NO_KEY', message: 'A setting needs a key.' });
      const declared = def(key);
      if (declared && !isEmptyValue(value)) {
        const asField: FieldDef = {
          key, label: declared.label, kind: declared.kind, min: declared.min, max: declared.max,
        };
        const problem = kindProblem(asField, value);
        if (problem) {
          return refused({
            code: 'INVALID_VALUE', field: key, message: `${declared.label}: ${problem}.`,
            params: { label: declared.label, ...kindProblemParams(asField, value) },
          });
        }
        // A setting picked among a few values takes one of them only: its own choices, the values of its list, the records it names.
        const named = fitsChoices(declared, value) ? namedSettingValue(store, lists, declared, value) : null;
        if (!named) {
          const problem = 'this value is not one of the choices';
          return refused({
            code: 'INVALID_VALUE', field: key, message: `${declared.label}: ${problem}.`, params: { label: declared.label, problem, problemKey: 'problem.notAChoice' },
          });
        }
        value = named.value;
      }
      // Equal to the default, or empty: nothing is stored, the setting follows its default.
      if (isEmptyValue(value) || (declared && sameValue(value, declared.default))) return erase(key);
      const id = rowId(declared, key, user());
      return store.tryTx(gesture(key), (w) => {
        if (w.table(SETTING_ENTITY).get(id)) {
          w.update(SETTING_ENTITY, id, { value });
        } else {
          w.insert(SETTING_ENTITY, {
            id, key, scope: declared?.scope ?? 'workspace',
            user: declared?.scope === 'user' ? user() : null, value,
          });
        }
      });
    },

    reset: erase,

    isStored(key) {
      return !isEmptyValue(stored(key));
    },
  };
  return service;
}
