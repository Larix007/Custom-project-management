import { describe, expect, it } from 'vitest';
import { LIST_VALUE_ENTITY, KERNEL_ENTITIES } from '../../../src/domain/model/kernel';
import type { EntityDef, ListDef } from '../../../src/domain/model/schema';
import { createListService, listFieldRule, seedList } from '../../../src/application/lists/service';
import { createStore } from '../../../src/infrastructure/store/store';

const LISTS: ListDef[] = [
  {
    id: 'STATUS', label: 'Status',
    values: [
      { value: 'ACTIVE', roles: ['open', 'default'] },
      { value: 'ON_HOLD', label: 'On hold', roles: ['open', 'blocked'] },
      { value: 'COMPLETED', roles: ['closed', 'done'], aliases: ['DONE'] },
      { value: 'ARCHIVED', roles: ['closed', 'reserved'] },
    ],
  },
  { id: 'SOURCE', label: 'Source', strict: false, values: [{ value: 'CR' }, { value: 'MD-CRAM' }] },
  { id: 'PHASE', label: 'Phase', locked: true, values: [{ value: 'PLANNING' }, { value: 'EXECUTION' }] },
  { id: 'TAG', label: 'Tag', values: [{ value: 'red' }, { value: 'blue' }] },
];

const ITEM: EntityDef = {
  key: 'item', label: 'Item', labelPlural: 'Items', removal: 'hard', undo: true,
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'status', label: 'Status', kind: 'list', list: 'STATUS' },
    { key: 'source', label: 'Source', kind: 'list', list: 'source' },
    { key: 'tags', label: 'Tags', kind: 'multilist', list: 'TAG' },
    { key: 'other', label: 'Other', kind: 'list', list: 'NOT_DECLARED' },
  ],
};

function setup() {
  const store = createStore({ entities: [...KERNEL_ENTITIES, ITEM], clock: () => '2026-01-01T00:00:00Z', user: () => 'alex' });
  const lists = createListService(store, () => LISTS);
  store.addRule(listFieldRule(() => LISTS));
  return { store, lists };
}

const names = (values: { value: string }[]) => values.map((v) => v.value);

describe('reading lists', () => {
  it('reads the delivered values while the workspace stores none', () => {
    const { store, lists } = setup();
    expect(names(lists.values('STATUS'))).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']);
    expect(lists.values('status')[1]).toMatchObject({ list: 'STATUS', value: 'ON_HOLD', label: 'On hold', active: true, sort: 20 });
    expect(store.table(LIST_VALUE_ENTITY).count()).toBe(0);
    expect(lists.values('NOPE')).toEqual([]);
    expect(lists.def('source')?.label).toBe('Source');
    expect(lists.def('NOPE')).toBeUndefined();
  });

  it('resolves values, labels and roles', () => {
    const { lists } = setup();
    expect(lists.resolve('STATUS', 'on hold')).toBe('ON_HOLD');
    expect(lists.resolve('STATUS', 'done')).toBe('COMPLETED');
    expect(lists.resolve('STATUS', 'x')).toBeUndefined();
    expect(lists.label('STATUS', 'on_hold')).toBe('On hold');
    expect(lists.label('STATUS', 'active')).toBe('ACTIVE');
    expect(lists.label('STATUS', ' unknown ')).toBe('unknown');
    expect(lists.hasRole('STATUS', 'completed', 'closed')).toBe(true);
    expect(lists.hasRole('STATUS', 'active', 'closed')).toBe(false);
    expect(names(lists.withRole('STATUS', 'open'))).toEqual(['ACTIVE', 'ON_HOLD']);
  });

  it('offers the selectable values, plus the one a record still carries', () => {
    const { lists } = setup();
    expect(names(lists.offered('STATUS'))).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED']);
    expect(names(lists.offered('STATUS', 'archived'))).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']);
    expect(names(lists.offered('STATUS', 'Legacy'))).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'Legacy']);
  });
});

describe('seeding — R-DAT-98', () => {
  it('writes the delivered values once, into an empty list only', () => {
    const { store, lists } = setup();
    const written = store.tx({ label: 'seed', undoable: false }, (w) => seedList(w, LISTS[0]!));
    expect(written).toBe(4);
    expect(store.tx({ label: 'seed', undoable: false }, (w) => seedList(w, LISTS[0]!))).toBe(0);
    expect(store.table(LIST_VALUE_ENTITY).count()).toBe(4);
    expect(lists.values('STATUS')[2]).toMatchObject({ value: 'COMPLETED', roles: ['closed', 'done'], aliases: ['DONE'], sort: 30 });
    // A list whose only value was deactivated is not refilled either.
    lists.setActive('SOURCE', 'CR', false);
    expect(store.tx({ label: 'seed', undoable: false }, (w) => seedList(w, LISTS[1]!))).toBe(0);
  });
});

describe('editing — R-SCH-02, R-CFG-15', () => {
  it('adds a value at the end, active, after materialising the delivered ones', () => {
    const { store, lists } = setup();
    const added = lists.addValue('source', ' Web ', { label: 'Website', roles: ['open'] });
    expect(added.ok && added.value).toMatchObject({ list: 'SOURCE', value: 'Web', label: 'Website', active: true, sort: 30 });
    expect(names(lists.values('SOURCE'))).toEqual(['CR', 'MD-CRAM', 'Web']);
    expect(store.table(LIST_VALUE_ENTITY).count()).toBe(3);
    expect(lists.addValue('SOURCE', 'web')).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_EXISTS' } });
    expect(lists.addValue('SOURCE', '  ')).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_BLANK' } });
    expect(lists.addValue('NOPE', 'x')).toMatchObject({ ok: false, refusal: { code: 'LIST_UNKNOWN' } });
    // One gesture, one undo entry.
    expect(store.undoStack().map((g) => g.label)).toEqual(['Add List Value']);
    store.undo();
    expect(names(lists.values('SOURCE'))).toEqual(['CR', 'MD-CRAM']);
  });

  it('deactivates instead of removing, protects the last active value, and reactivates', () => {
    const { store, lists } = setup();
    expect(lists.setActive('SOURCE', 'cr', false).ok).toBe(true);
    expect(lists.values('SOURCE')[0]).toMatchObject({ value: 'CR', active: false });
    expect(names(lists.offered('SOURCE'))).toEqual(['MD-CRAM']);
    expect(lists.setActive('SOURCE', 'mdcram', false)).toMatchObject({ ok: false, refusal: { code: 'LIST_LAST_ACTIVE' } });
    expect(lists.addValue('SOURCE', 'CR')).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_INACTIVE' } });
    expect(lists.setActive('SOURCE', 'CR', true).ok).toBe(true);
    expect(names(lists.offered('SOURCE'))).toEqual(['CR', 'MD-CRAM']);
    expect(lists.setActive('SOURCE', 'ghost', false)).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_UNKNOWN' } });
    // A list value is never physically removed.
    const row = store.table(LIST_VALUE_ENTITY).all()[0]!;
    expect(store.tryTx({ label: 'x' }, (w) => w.remove(LIST_VALUE_ENTITY, row.id))).toMatchObject({
      ok: false, refusal: { code: 'REMOVAL_POLICY' },
    });
  });

  it('edits label, roles and colour, never the value itself', () => {
    const { lists } = setup();
    const patch = { label: 'Paused', roles: ['open'], color: '#ff0000', value: 'RENAMED', active: false, sort: 1 } as never;
    expect(lists.editValue('STATUS', 'on hold', patch).ok).toBe(true);
    expect(lists.values('STATUS')[1]).toMatchObject({
      value: 'ON_HOLD', label: 'Paused', roles: ['open'], color: '#ff0000', active: true, sort: 20,
    });
    expect(lists.editValue('STATUS', 'ghost', {})).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_UNKNOWN' } });
  });

  it('reorders and renumbers 10, 20, 30', () => {
    const { lists } = setup();
    expect(lists.reorder('STATUS', ['completed', 'ACTIVE']).ok).toBe(true);
    expect(lists.values('STATUS').map((v) => [v.value, v.sort])).toEqual([
      ['COMPLETED', 10], ['ACTIVE', 20], ['ON_HOLD', 30], ['ARCHIVED', 40],
    ]);
  });

  it('saves a whole list after its checks; what the edit leaves out stays, inactive', () => {
    const { store, lists } = setup();
    expect(lists.save('SOURCE', [{ value: 'A' }, { value: 'a' }])).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_TWICE' } });
    expect(lists.save('SOURCE', [])).toMatchObject({ ok: false, refusal: { code: 'LIST_EMPTY' } });
    expect(store.table(LIST_VALUE_ENTITY).count()).toBe(0); // nothing written by a refused edit
    expect(lists.save('SOURCE', [{ value: 'Web', label: 'Website' }, { value: 'md cram', label: 'MD' }]).ok).toBe(true);
    expect(lists.values('SOURCE').map((v) => [v.value, v.active, v.sort, v.label])).toEqual([
      ['Web', true, 10, 'Website'], ['MD-CRAM', true, 20, 'MD'], ['CR', false, 30, undefined],
    ]);
  });

  it('refuses any change to a locked list', () => {
    const { lists } = setup();
    for (const result of [
      lists.addValue('PHASE', 'CLOSING'), lists.setActive('PHASE', 'PLANNING', false), lists.editValue('PHASE', 'PLANNING', { label: 'x' }),
      lists.reorder('PHASE', ['EXECUTION']), lists.save('PHASE', [{ value: 'X' }]),
    ]) {
      expect(result).toMatchObject({ ok: false, refusal: { code: 'LIST_LOCKED', message: 'Phase: this list cannot be changed.' } });
    }
  });
});

describe('list fields in the store — R-SCH-03, R-DAT-08, R-CFG-46', () => {
  type TestStore = ReturnType<typeof setup>['store'];
  // The rule runs at commit: the record is read again once the gesture is done.
  const add = (store: TestStore, values: Record<string, unknown>) => {
    const result = store.tryTx({ label: 'Add' }, (w) => w.insert('item', values).id);
    return result.ok ? { ok: true as const, value: store.table('item').get(result.value)! } : result;
  };
  const edit = (store: TestStore, id: string, patch: Record<string, unknown>) => {
    const result = store.tryTx({ label: 'Edit' }, (w) => w.update('item', id, patch).id);
    return result.ok ? { ok: true as const, value: store.table('item').get(result.value)! } : result;
  };

  it('stores a known value in the spelling of the list', () => {
    const { store } = setup();
    const result = add(store, { status: ' on hold ', source: 'mdcram', tags: ['RED', 'Blue'] });
    expect(result.ok && result.value).toMatchObject({ status: 'ON_HOLD', source: 'MD-CRAM', tags: ['red', 'blue'] });
    // A former spelling is rewritten to the value that replaced it.
    const done = add(store, { status: 'done' });
    expect(done.ok && done.value.status).toBe('COMPLETED');
  });

  it('refuses a value outside a strict list, naming what is accepted', () => {
    const { store } = setup();
    const result = add(store, { status: 'Paused' });
    expect(result).toMatchObject({
      ok: false,
      refusal: {
        code: 'LIST_VALUE_UNKNOWN', entity: 'item', field: 'status',
        message: "Unknown Status: 'Paused' (accepted: ACTIVE, ON_HOLD, COMPLETED, ARCHIVED).",
      },
    });
    expect(add(store, { tags: ['red', 'green'] })).toMatchObject({ ok: false, refusal: { field: 'tags' } });
    expect(store.table('item').count()).toBe(0);
  });

  it('accepts anything for an open list, an empty value, and a field whose list is not declared', () => {
    const { store } = setup();
    const result = add(store, { source: 'Trade show', status: '', other: 'whatever' });
    expect(result.ok && result.value).toMatchObject({ source: 'Trade show', status: '', other: 'whatever' });
  });

  it('refuses a deactivated value for a new choice but keeps it where it was', () => {
    const { store, lists } = setup();
    const created = add(store, { name: 'old', status: 'on hold' });
    const id = created.ok ? created.value.id : '';
    lists.setActive('STATUS', 'ON_HOLD', false);
    expect(add(store, { status: 'ON_HOLD' })).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_UNKNOWN' } });
    // The record that carries it can still be edited and saved with it.
    const edited = edit(store, id, { name: 'renamed', status: 'on_hold' });
    expect(edited.ok && edited.value).toMatchObject({ name: 'renamed', status: 'ON_HOLD' });
    const moved = edit(store, id, { status: 'active' });
    expect(moved.ok && moved.value.status).toBe('ACTIVE');
    expect(edit(store, id, { status: 'ON_HOLD' }).ok).toBe(false);
  });

  it('lets the engine write a reserved value', () => {
    const { store } = setup();
    const result = add(store, { status: 'archived' });
    expect(result.ok && result.value.status).toBe('ARCHIVED');
  });
});
