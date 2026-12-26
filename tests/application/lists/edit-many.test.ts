// The values of a list are a table of the shared grid (architecture § 8 bis B,
// Tracker F-CFG-11): a block pasted or filled down changes several values in
// ONE gesture - one history entry, one undo - and a change refused leaves the
// others written.
import { describe, expect, it } from 'vitest';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { open } from '../../support/config';

async function setup() {
  const { ws } = await open(GENERIC_PACK, new MemoryAdapter());
  const list = ws.config.pack().lists.find((def) => !def.locked && def.values.length >= 3)!;
  return { ws, list, values: () => ws.lists.values(list.id) };
}

describe('value-list editor: a gesture of the grid on several values (F-CFG-11, § 8 bis B)', () => {
  it('relabels and colours several values in one history entry, undone in one step', async () => {
    const { ws, list, values } = await setup();
    const [first, second, third] = values();
    const depth = ws.store.undoStack().length;
    const answers = ws.lists.editMany(list.id, [
      { value: first!.value, patch: { label: 'Un' } }, { value: second!.value, patch: { label: 'Deux', color: '#2563eb' } }, { value: third!.value, patch: { color: '#16a34a' } },
    ]);
    expect(answers).toEqual([null, null, null]);
    expect(values().slice(0, 3).map((value) => [value.label, value.color])).toEqual([['Un', first!.color], ['Deux', '#2563eb'], [third!.label, '#16a34a']]);
    expect(ws.store.undoStack().length).toBe(depth + 1);
    expect(ws.store.undo().ok).toBe(true);
    expect(values().slice(0, 3).map((value) => [value.label, value.color])).toEqual([first, second, third].map((value) => [value!.label, value!.color]));
  });

  it('an emptied label or colour is no label, no colour: the value shows as it is spelled', async () => {
    const { ws, list, values } = await setup();
    const target = values()[0]!;
    expect(ws.lists.editMany(list.id, [{ value: target.value, patch: { label: 'Autre', color: '#dc2626' } }])).toEqual([null]);
    expect(values()[0]).toMatchObject({ label: 'Autre', color: '#dc2626' });
    expect(ws.lists.editMany(list.id, [{ value: target.value, patch: { label: '', color: '' } }])).toEqual([null]);
    expect(values()[0]!.label).toBeUndefined();
    expect(values()[0]!.color).toBeUndefined();
    expect(ws.lists.label(list.id, target.value)).toBe(target.value);
  });

  it('a change refused leaves the others written and says why; a single change is its own gesture', async () => {
    const { ws, list, values } = await setup();
    const active = values().filter((value) => value.active);
    const depth = ws.store.undoStack().length;
    // Every active value switched off in one block: the last one is protected (R-CFG-15), the others are switched off.
    const answers = ws.lists.editMany(list.id, active.map((value) => ({ value: value.value, active: false })));
    expect(answers.slice(0, -1).every((answer) => answer === null)).toBe(true);
    expect(answers.at(-1)).toMatchObject({ code: expect.any(String) });
    expect(values().filter((value) => value.active).map((value) => value.value)).toEqual([active.at(-1)!.value]);
    expect(ws.store.undoStack().length).toBe(depth + 1);
    expect(ws.store.undo().ok).toBe(true);
    expect(values().filter((value) => value.active).length).toBe(active.length);
    // An unknown value is refused, nothing is recorded.
    const before = ws.store.undoStack().length;
    expect(ws.lists.editMany(list.id, [{ value: 'Nowhere', patch: { label: 'X' } }])[0]).toMatchObject({ code: 'LIST_VALUE_UNKNOWN' });
    expect(ws.store.undoStack().length).toBe(before);
  });

  it('a state and a description of the same value go in the same gesture', async () => {
    const { ws, list, values } = await setup();
    const target = values()[1]!;
    const depth = ws.store.undoStack().length;
    expect(ws.lists.editMany(list.id, [{ value: target.value, patch: { label: 'Fermée' }, active: false }, { value: values()[0]!.value, patch: { label: 'Ouverte' } }])).toEqual([null, null]);
    expect(values()[1]).toMatchObject({ label: 'Fermée', active: false });
    expect(ws.store.undoStack().length).toBe(depth + 1);
  });
});
