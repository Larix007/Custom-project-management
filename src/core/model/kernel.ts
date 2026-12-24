// Entities the engine itself needs, whatever the pack: the values of the
// lists and the settings. They are stored like any other table.
import type { EntityDef } from './schema';

export const LIST_VALUE_ENTITY = '_listValue';
export const SETTING_ENTITY = '_setting';

/** Workspace metadata keys owned by the kernel. */
export const META = {
  schemaVersion: 'schemaVersion',
  minEngineSchema: 'minEngineSchema',
  pack: 'pack',
  overrides: 'overrides',
  packUpdateDone: 'packUpdateDone',
  seeded: 'seeded',
  createdOn: 'createdOn',
  createdBy: 'createdBy',
  newerNoticeShown: 'newerNoticeShown',
} as const;

/** One value of a value list (R-DAT-98): never removed, only deactivated. */
export const LIST_VALUE_DEF: EntityDef = {
  key: LIST_VALUE_ENTITY,
  label: 'List value',
  labelPlural: 'List values',
  class: 'reference',
  removal: 'deactivate',
  activeField: { field: 'active', active: true, inactive: false },
  undo: true,
  businessKey: ['list', 'value'],
  uniques: [{ name: 'list+value', fields: ['list', 'value'], scope: 'all' }],
  fields: [
    { key: 'list', label: 'List', kind: 'code', required: true, normalize: 'code' },
    { key: 'value', label: 'Value', kind: 'text', required: true, normalize: 'listKey' },
    { key: 'label', label: 'Label', kind: 'text' },
    { key: 'active', label: 'Active', kind: 'bool', default: true },
    { key: 'sort', label: 'Sort order', kind: 'integer' },
    { key: 'roles', label: 'Roles', kind: 'json' },
    { key: 'color', label: 'Colour', kind: 'color' },
    { key: 'aliases', label: 'Former spellings', kind: 'json' },
    { key: 'note', label: 'Note', kind: 'text' },
  ],
};

/** One stored setting (R-DAT-32): never journaled for undo (R-DAT-31). */
export const SETTING_DEF: EntityDef = {
  key: SETTING_ENTITY,
  label: 'Setting',
  labelPlural: 'Settings',
  class: 'system',
  removal: 'hard',
  undo: false,
  idSpec: { kind: 'code' },
  fields: [
    { key: 'key', label: 'Key', kind: 'text', required: true, normalize: 'none' },
    { key: 'scope', label: 'Scope', kind: 'text', required: true, normalize: 'none' },
    { key: 'user', label: 'User', kind: 'user' },
    { key: 'value', label: 'Value', kind: 'json' },
  ],
};

export const KERNEL_ENTITIES: readonly EntityDef[] = [LIST_VALUE_DEF, SETTING_DEF];
