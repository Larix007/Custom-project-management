// The value-list editor of the configuration screens (Tracker F-CFG-11):
// every gesture of the screen is one use case of the list service, written
// in the history and undone in one step (architecture § 8 bis D, item 4).
import { describe, expect, it } from 'vitest';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { open } from '../../support/config';

async function setup() {
  const { ws } = await open(GENERIC_PACK, new MemoryAdapter());
  const list = ws.config.pack().lists.find((def) => !def.locked && def.values.length >= 3)!;
  return { ws, list, values: () => ws.lists.values(list.id) };
}

describe('value-list editor: each gesture is undoable (F-CFG-11)', () => {
  it('adds a value at the end, active, and takes it back with one undo', async () => {
    const { ws, list, values } = await setup();
    const before = values().map((value) => value.value);
    const depth = ws.store.undoStack().length;
    expect(ws.lists.addValue(list.id, 'Ajoutée').ok).toBe(true);
    expect(values().map((value) => value.value)).toEqual([...before, 'Ajoutée']);
    expect(values().at(-1)?.active).toBe(true);
    expect(ws.store.undoStack().length).toBe(depth + 1);
    expect(ws.store.undo().ok).toBe(true);
    expect(values().map((value) => value.value)).toEqual(before);
  });

  it('relabels, colours and gives roles without ever respelling the value', async () => {
    const { ws, list, values } = await setup();
    const target = values()[0]!;
    const depth = ws.store.undoStack().length;
    expect(ws.lists.editValue(list.id, target.value, { label: 'Autre nom', color: '#2563eb', roles: ['open', 'default'] }).ok).toBe(true);
    const edited = values()[0]!;
    expect(edited).toMatchObject({ value: target.value, label: 'Autre nom', color: '#2563eb', roles: ['open', 'default'] });
    expect(ws.lists.label(list.id, target.value)).toBe('Autre nom');
    expect(ws.store.undoStack().length).toBe(depth + 1);
    expect(ws.store.undo().ok).toBe(true);
    expect(values()[0]).toMatchObject({ value: target.value, label: target.label, color: target.color });
  });

  it('reorders in one gesture and switches a value off without removing it', async () => {
    const { ws, list, values } = await setup();
    const order = values().map((value) => value.value);
    const moved = [order[1]!, order[0]!, ...order.slice(2)];
    expect(ws.lists.reorder(list.id, moved).ok).toBe(true);
    expect(values().map((value) => value.value)).toEqual(moved);
    expect(ws.store.undo().ok).toBe(true);
    expect(values().map((value) => value.value)).toEqual(order);

    const last = order.at(-1)!;
    expect(ws.lists.setActive(list.id, last, false).ok).toBe(true);
    // Switched off, never removed: it is still in the list, and no longer offered to a new record.
    expect(values().find((value) => value.value === last)?.active).toBe(false);
    expect(ws.lists.offered(list.id).map((value) => value.value)).not.toContain(last);
    expect(ws.lists.offered(list.id, last).map((value) => value.value)).toContain(last);
    expect(ws.store.undo().ok).toBe(true);
    expect(values().find((value) => value.value === last)?.active).toBe(true);
  });

  it('refuses what would leave the list without an active value, and a list fixed by the pack', async () => {
    const { ws, list, values } = await setup();
    const active = values().filter((value) => value.active);
    for (const value of active.slice(1)) expect(ws.lists.setActive(list.id, value.value, false).ok).toBe(true);
    const refused = ws.lists.setActive(list.id, active[0]!.value, false);
    expect(refused.ok).toBe(false);
    expect(values().find((value) => value.value === active[0]!.value)?.active).toBe(true);
    const locked = ws.config.pack().lists.find((def) => def.locked);
    if (locked) expect(ws.lists.addValue(locked.id, 'Nope').ok).toBe(false);
  });
});
