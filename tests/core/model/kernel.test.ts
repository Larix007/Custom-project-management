import { describe, expect, it } from 'vitest';
import {
  KERNEL_ENTITIES, LIST_VALUE_DEF, LIST_VALUE_ENTITY, META, SETTING_DEF, SETTING_ENTITY,
} from '../../../src/core/model/kernel';
import { isRefusalError, ok, refusal, refused, RefusalError, SYSTEM_FIELDS } from '../../../src/core/model/records';
import { BASE_ROLES, FIELD_KINDS } from '../../../src/core/model/schema';
import { harness } from '../store/fixture';

describe('kernel entities: what the engine needs whatever the pack', () => {
  it('are definitions a store accepts', () => {
    const h = harness({ entities: [...KERNEL_ENTITIES] });
    expect(h.store.schema().map((e) => e.key)).toEqual([LIST_VALUE_ENTITY, SETTING_ENTITY]);
  });

  it('use only field kinds of the schema, and keys that are unique', () => {
    for (const def of KERNEL_ENTITIES) {
      const keys = def.fields.map((f) => f.key);
      expect(new Set(keys).size, def.key).toBe(keys.length);
      for (const field of def.fields) {
        expect(FIELD_KINDS, `${def.key}.${field.key}`).toContain(field.kind);
        expect(SYSTEM_FIELDS, `${def.key}.${field.key}`).not.toContain(field.key);
      }
    }
  });

  it('never remove a list value: it is deactivated, and its key is unique in its list — R-DAT-98', () => {
    expect(LIST_VALUE_DEF.removal).toBe('deactivate');
    expect(LIST_VALUE_DEF.uniques).toEqual([{ name: 'list+value', fields: ['list', 'value'], scope: 'all' }]);
    const h = harness({ entities: [...KERNEL_ENTITIES] });
    h.store.tx({ label: 'Add' }, (w) => w.insert(LIST_VALUE_ENTITY, { list: 'STATUS', value: 'On Hold' }));
    const twin = h.store.tryTx({ label: 'Add' }, (w) => w.insert(LIST_VALUE_ENTITY, { list: 'status', value: 'on  hold' }));
    expect(twin).toMatchObject({ ok: false, refusal: { code: 'DUPLICATE' } });
  });

  it('keep the settings out of the undo list — R-DAT-31', () => {
    expect(SETTING_DEF.undo).toBe(false);
    const h = harness({ entities: [...KERNEL_ENTITIES] });
    h.store.tx({ label: 'Setting' }, (w) => w.insert(SETTING_ENTITY, { id: 'w:theme', key: 'theme', scope: 'workspace', value: 'dark' }));
    expect(h.store.undoStack()).toEqual([]);
    expect(h.store.table(SETTING_ENTITY).get('w:theme')?.value).toBe('dark');
  });

  it('name each metadata key once', () => {
    const keys = Object.values(META);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('list the base roles the engine reads', () => {
    expect(new Set(BASE_ROLES).size).toBe(BASE_ROLES.length);
    expect(BASE_ROLES).toEqual(expect.arrayContaining(['closed', 'reserved']));
  });
});

describe('refusals are values — architecture § 5.2', () => {
  it('builds a result that says yes or carries the refusal', () => {
    expect(ok(3)).toEqual({ ok: true, value: 3 });
    const no = refusal('REQUIRED', 'Name is required.', { entity: 'task', field: 'name' });
    expect(no).toEqual({ code: 'REQUIRED', message: 'Name is required.', entity: 'task', field: 'name' });
    expect(refused(no)).toEqual({ ok: false, refusal: no });
  });

  it('carries a refusal out of a transaction as an error of its own kind', () => {
    const error = new RefusalError(refusal('X', 'No.'));
    expect(error.message).toBe('No.');
    expect(error.refusal.code).toBe('X');
    expect(isRefusalError(error)).toBe(true);
    expect(isRefusalError(new Error('No.'))).toBe(false);
    expect(isRefusalError({ refusal: { code: 'X' } })).toBe(false);
  });
});
