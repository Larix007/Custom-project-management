import { describe, expect, it } from 'vitest';
import { createCommandRegistry, type Ctx } from '../../../src/application/commands';
import { undoCommands } from '../../../src/application/history/commands';
import type { Services } from '../../../src/application/ports/services';
import { harness } from '../../support/store';

function setup() {
  const h = harness();
  const services = { store: h.store } as unknown as Services;
  const ctx = (extra: Partial<Ctx> = {}): Ctx => ({ services, ...extra });
  const registry = createCommandRegistry();
  registry.registerAll(undoCommands());
  return { h, registry, ctx };
}

describe('undo and redo as commands — R-APP-22', () => {
  it('names the gesture, greys out when there is nothing, and runs', async () => {
    const { h, registry, ctx } = setup();
    expect(registry.label('core.undo', ctx())).toBe('Undo');
    expect(registry.state('core.undo', ctx())).toEqual({ enabled: false, reason: 'Undo: nothing to undo' });
    const id = h.project('P1');
    expect(registry.label('core.undo', ctx())).toBe('Undo Add P1');
    expect(registry.commandForKey({ key: 'z', ctrlKey: true }, ctx())).toBe('core.undo');
    expect((await registry.run('core.undo', ctx())).ok).toBe(true);
    expect(h.store.table('project').get(id)).toBeUndefined();
    expect(registry.label('core.redo', ctx())).toBe('Redo Add P1');
    expect((await registry.run('core.redo', ctx())).ok).toBe(true);
    expect(h.store.table('project').get(id)).toBeDefined();
    expect(registry.state('core.redo', ctx())).toEqual({ enabled: false, reason: 'Redo: nothing to redo' });
  });

  it('undoes the last gesture of the user: the entries of the application are neither named nor undone by the key', async () => {
    const { h, registry, ctx } = setup();
    h.store.tx({ label: 'Delivered data', system: true }, (w) => w.insert('taskType', { code: 'DEV' }));
    expect(registry.label('core.undo', ctx())).toBe('Undo');
    expect(registry.state('core.undo', ctx())).toEqual({ enabled: false, reason: 'Undo: nothing to undo' });
    const id = h.project('P1');
    h.store.tx({ label: 'Pack update 1', system: true }, (w) => w.insert('taskType', { code: 'OPS' }));
    expect(registry.label('core.undo', ctx())).toBe('Undo Add P1');
    expect((await registry.run('core.undo', ctx())).ok).toBe(true);
    expect(h.store.table('project').get(id)).toBeUndefined();
    expect(h.store.table('taskType').count()).toBe(2);
    expect(registry.state('core.undo', ctx()).enabled).toBe(false);
  });

  it('returns the refusal of an undo that no longer applies', async () => {
    const { h, registry, ctx } = setup();
    const id = h.project('P1');
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { name: 'Changed' }));
    const result = await registry.run('core.undo', ctx());
    expect(result).toMatchObject({ ok: false, refusal: { code: 'UNDO_REFUSED' } });
    h.store.setReadOnly('archive');
    expect(registry.state('core.undo', ctx()).reason).toBe('Read-only: archive');
  });
});
