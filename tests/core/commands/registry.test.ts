import { describe, expect, it } from 'vitest';
import {
  createCommandRegistry, normalizeShortcut, shortcutOfKey, undoCommands, type Command, type Ctx,
} from '../../../src/core/commands';
import type { Services } from '../../../src/core/model/services';
import { harness } from '../store/fixture';

function setup() {
  const h = harness();
  const services = { store: h.store } as unknown as Services;
  const ctx = (extra: Partial<Ctx> = {}): Ctx => ({ services, ...extra });
  const ran: string[] = [];
  const commands: Command[] = [
    {
      id: 'project.add', label: 'Add Project', writes: true, shortcut: 'ctrl+n', group: 'project',
      run: (c) => {
        c.services.store.tx({ label: 'Add Project', command: 'project.add' }, (w) =>
          w.insert('project', { code: String(c.args?.code ?? 'P1'), name: 'New' }));
        ran.push('project.add');
      },
    },
    {
      id: 'project.delete', writes: true, shortcut: 'Delete', group: 'project', views: ['grid', 'tree'],
      label: (c) => `Delete ${c.selection?.ids.length ?? 0} project(s)`,
      enabled: (c) => ((c.selection?.ids.length ?? 0) > 0 ? true : 'Select a project first.'),
      run: () => void ran.push('project.delete'),
    },
    { id: 'view.refresh', label: 'Refresh', writes: false, shortcut: 'F5', group: 'view', run: () => void ran.push('view.refresh') },
    { id: 'gantt.zoom', label: 'Zoom In', writes: false, shortcut: 'Ctrl++', views: ['gantt'], run: () => void ran.push('gantt.zoom') },
    { id: 'export.json', label: 'Export', writes: false, hidden: true, run: async () => {
      await Promise.resolve();
      ran.push('export.json');
    } },
  ];
  const registry = createCommandRegistry();
  registry.registerAll(commands);
  return { h, registry, ctx, ran };
}

describe('command registry — architecture § 5.3', () => {
  it('registers commands once and finds them by id', () => {
    const { registry } = setup();
    expect(registry.get('project.add')?.label).toBe('Add Project');
    expect(registry.get('nope')).toBeUndefined();
    expect(() => registry.register({ id: 'project.add', label: 'x', writes: false, run: () => undefined })).toThrow(
      "Command 'project.add' is registered twice.",
    );
    const remove = registry.register({ id: 'temp', label: 'Temp', writes: false, run: () => undefined });
    expect(registry.get('temp')).toBeDefined();
    remove();
    expect(registry.get('temp')).toBeUndefined();
  });

  it('lists the commands of a view, hidden ones aside', () => {
    const { registry } = setup();
    const ids = (filter?: Parameters<typeof registry.list>[0]) => registry.list(filter).map((c) => c.id);
    expect(ids()).toEqual(['project.add', 'project.delete', 'view.refresh', 'gantt.zoom']);
    expect(ids({ view: 'grid' })).toEqual(['project.add', 'project.delete', 'view.refresh']);
    expect(ids({ view: 'gantt' })).toEqual(['project.add', 'view.refresh', 'gantt.zoom']);
    expect(ids({ group: 'project' })).toEqual(['project.add', 'project.delete']);
    expect(ids({ includeHidden: true })).toContain('export.json');
  });

  it('gives a label that may depend on the context', () => {
    const { registry, ctx } = setup();
    expect(registry.label('project.add', ctx())).toBe('Add Project');
    expect(registry.label('project.delete', ctx({ selection: { entity: 'project', ids: ['a', 'b'] } }))).toBe('Delete 2 project(s)');
    expect(registry.label('nope', ctx())).toBe('nope');
  });

  it('says whether a command is enabled, or why not', () => {
    const { registry, ctx } = setup();
    expect(registry.state('project.add', ctx())).toEqual({ enabled: true });
    expect(registry.state('project.delete', ctx())).toEqual({ enabled: false, reason: 'Select a project first.' });
    expect(registry.state('project.delete', ctx({ selection: { entity: 'project', ids: ['a'] } }))).toEqual({ enabled: true });
    expect(registry.state('nope', ctx())).toEqual({ enabled: false, reason: "Unknown command 'nope'." });
  });

  it('greys out every writing command in read-only mode, with the reason — R-APP-13..17', () => {
    const { h, registry, ctx } = setup();
    h.store.setReadOnly('this workspace was written by a newer version');
    const selected = ctx({ selection: { entity: 'project', ids: ['a'] } });
    const reason = 'Read-only: this workspace was written by a newer version';
    expect(registry.state('project.add', selected)).toEqual({ enabled: false, reason });
    // Read-only comes before the command's own condition.
    expect(registry.state('project.delete', ctx())).toEqual({ enabled: false, reason });
    expect(registry.state('view.refresh', selected)).toEqual({ enabled: true });
    expect(registry.state('export.json', selected)).toEqual({ enabled: true });
  });

  it('runs an enabled command and refuses the others without running them', async () => {
    const { h, registry, ctx, ran } = setup();
    expect(await registry.run('project.add', ctx({ args: { code: 'P9' } }))).toEqual({ ok: true, value: undefined });
    expect(h.store.table('project').byKey({ code: 'P9' })).toBeDefined();
    expect(h.store.undoStack().map((g) => [g.label, g.command])).toEqual([['Add Project', 'project.add']]);
    expect(await registry.run('export.json', ctx())).toEqual({ ok: true, value: undefined }); // a hidden command still runs
    expect(await registry.run('project.delete', ctx())).toEqual({
      ok: false, refusal: { code: 'COMMAND_DISABLED', message: 'Select a project first.', params: { id: 'project.delete' } },
    });
    expect(await registry.run('nope', ctx())).toMatchObject({ ok: false, refusal: { code: 'COMMAND_UNKNOWN', message: "Unknown command 'nope'." } });
    h.store.setReadOnly('archive');
    expect(await registry.run('project.add', ctx())).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY', message: 'Read-only: archive' } });
    expect(ran).toEqual(['project.add', 'export.json']);
  });

  it('returns a business refusal as an answer and lets a bug through', async () => {
    const { registry, ctx } = setup();
    await registry.run('project.add', ctx());
    const twin = await registry.run('project.add', ctx());
    expect(twin).toMatchObject({ ok: false, refusal: { code: 'DUPLICATE' } });
    registry.register({ id: 'bug', label: 'Bug', writes: false, run: () => { throw new TypeError('oops'); } });
    await expect(registry.run('bug', ctx())).rejects.toThrow('oops');
  });

  it('applies the labels, shortcuts and visibility changed by the pack or the user', () => {
    const { registry, ctx } = setup();
    registry.applyOverrides([
      { id: 'project.add', label: 'New Dossier', shortcut: 'Ctrl+Shift+D' },
      { id: 'view.refresh', hidden: true, shortcut: null },
      { id: 'export.json', hidden: false, group: 'file' },
      { id: 'ghost', label: 'Nothing' },
    ]);
    expect(registry.label('project.add', ctx())).toBe('New Dossier');
    expect(registry.get('project.add')?.shortcut).toBe('Ctrl+Shift+D');
    expect(registry.get('project.add')?.writes).toBe(true);
    expect(registry.list().map((c) => c.id)).toEqual(['project.add', 'project.delete', 'gantt.zoom', 'export.json']);
    expect(registry.get('export.json')?.group).toBe('file');
    expect(registry.shortcuts().has('F5')).toBe(false);
    registry.applyOverrides([]);
    expect(registry.label('project.add', ctx())).toBe('Add Project');
    expect(registry.shortcuts().get('F5')).toEqual(['view.refresh']);
  });
});

describe('shortcuts', () => {
  it('writes a shortcut one way', () => {
    expect(normalizeShortcut('ctrl+k')).toBe('Ctrl+K');
    expect(normalizeShortcut('Shift + Ctrl + k')).toBe('Ctrl+Shift+K');
    expect(normalizeShortcut('cmd+alt+del')).toBe('Ctrl+Alt+Delete');
    expect(normalizeShortcut('Mod+Enter')).toBe('Ctrl+Enter');
    expect(normalizeShortcut('esc')).toBe('Escape');
    expect(normalizeShortcut('f2')).toBe('F2');
    expect(normalizeShortcut('Ctrl++')).toBe('Ctrl++');
    expect(normalizeShortcut('ctrl+plus')).toBe('Ctrl++');
    expect(normalizeShortcut('Alt+Up')).toBe('Alt+ArrowUp');
    expect(normalizeShortcut('Ctrl+Shift')).toBe('');
    expect(normalizeShortcut('')).toBe('');
  });

  it('reads a key stroke the same way', () => {
    expect(shortcutOfKey({ key: 'k', ctrlKey: true })).toBe('Ctrl+K');
    expect(shortcutOfKey({ key: 'K', metaKey: true, shiftKey: true })).toBe('Ctrl+Shift+K');
    expect(shortcutOfKey({ key: 'Delete' })).toBe('Delete');
    expect(shortcutOfKey({ key: 'F5' })).toBe('F5');
    expect(shortcutOfKey({ key: ' ', altKey: true })).toBe('Alt+Space');
    expect(shortcutOfKey({ key: '+', ctrlKey: true })).toBe('Ctrl++');
    expect(shortcutOfKey({ key: 'Control', ctrlKey: true })).toBe('');
    expect(shortcutOfKey({ key: 'Shift', shiftKey: true })).toBe('');
  });

  it('maps shortcuts to commands and finds the one a key runs in a view', () => {
    const { registry, ctx } = setup();
    expect(Object.fromEntries(registry.shortcuts())).toEqual({
      'Ctrl+N': ['project.add'], Delete: ['project.delete'], F5: ['view.refresh'], 'Ctrl++': ['gantt.zoom'],
    });
    expect(registry.commandForKey({ key: 'n', ctrlKey: true }, ctx())).toBe('project.add');
    expect(registry.commandForKey({ key: 'Delete' }, ctx({ view: 'grid' }))).toBe('project.delete');
    expect(registry.commandForKey({ key: 'Delete' }, ctx({ view: 'gantt' }))).toBeUndefined();
    expect(registry.commandForKey({ key: 'Delete' }, ctx())).toBeUndefined();
    expect(registry.commandForKey({ key: 'x', ctrlKey: true }, ctx())).toBeUndefined();
    expect(registry.commandForKey({ key: 'Control', ctrlKey: true }, ctx())).toBeUndefined();
  });

  it('prefers the command of the view shown and reports real conflicts only', () => {
    const { registry, ctx } = setup();
    registry.register({ id: 'gantt.refresh', label: 'Redraw', writes: false, shortcut: 'F5', views: ['gantt'], run: () => undefined });
    registry.register({ id: 'grid.delete-row', label: 'Delete Row', writes: true, shortcut: 'del', views: ['grid'], run: () => undefined });
    registry.register({ id: 'board.delete', label: 'Delete Card', writes: true, shortcut: 'Delete', views: ['board'], run: () => undefined });
    expect(registry.commandForKey({ key: 'F5' }, ctx({ view: 'gantt' }))).toBe('gantt.refresh');
    expect(registry.commandForKey({ key: 'F5' }, ctx({ view: 'grid' }))).toBe('view.refresh');
    expect(registry.shortcutConflicts()).toEqual([
      // Both can be offered in the grid; the board command lives elsewhere.
      { shortcut: 'Delete', ids: ['project.delete', 'grid.delete-row'] },
      // A global command and a view command share F5: the view wins, and it is reported.
      { shortcut: 'F5', ids: ['view.refresh', 'gantt.refresh'] },
    ]);
  });
});

describe('toolbars and menus from lists of command ids', () => {
  it('resolves ids and separators, leaving out what does not belong', () => {
    const { registry, ctx } = setup();
    const items = registry.menu(
      ['-', 'project.add', 'project.delete', '-', '-', 'ghost', 'gantt.zoom', 'export.json', '-', 'view.refresh', '-'],
      ctx({ view: 'grid' }),
    );
    expect(items).toEqual([
      { kind: 'command', id: 'project.add', label: 'Add Project', enabled: true, shortcut: 'Ctrl+N', group: 'project' },
      {
        kind: 'command', id: 'project.delete', label: 'Delete 0 project(s)', enabled: false, shortcut: 'Delete',
        group: 'project', reason: 'Select a project first.',
      },
      { kind: 'separator' },
      { kind: 'command', id: 'view.refresh', label: 'Refresh', enabled: true, shortcut: 'F5', group: 'view' },
    ]);
    expect(registry.menu(['-', '-'], ctx())).toEqual([]);
    expect(registry.menu([], ctx())).toEqual([]);
  });
});

describe('undo and redo as commands — R-APP-22', () => {
  it('names the gesture, greys out when there is nothing, and runs', async () => {
    const { h, registry, ctx } = setup();
    registry.registerAll(undoCommands());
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

  it('returns the refusal of an undo that no longer applies', async () => {
    const { h, registry, ctx } = setup();
    registry.registerAll(undoCommands());
    const id = h.project('P1');
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { name: 'Changed' }));
    const result = await registry.run('core.undo', ctx());
    expect(result).toMatchObject({ ok: false, refusal: { code: 'UNDO_REFUSED' } });
    h.store.setReadOnly('archive');
    expect(registry.state('core.undo', ctx()).reason).toBe('Read-only: archive');
  });
});
