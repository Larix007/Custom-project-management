import { describe, expect, it } from 'vitest';
import { createCommandRegistry, type Command, type Ctx } from '../../../src/application/commands';
import { createDashboards, KERNEL_LAYOUTS, type WidgetInfo } from '../../../src/application/personal/dashboard';
import { createPreferences } from '../../../src/application/personal/preferences';
import { createShortcutEditor, isUsableShortcut } from '../../../src/application/personal/shortcuts';
import { PREFS, WORKSPACE_PREFS, preferenceSettings, settingChoices } from '../../../src/domain/model/preferences';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { demoPack, open } from '../../support/config';

async function setup() {
  let user = 'alex';
  const { ws } = await open(demoPack(), new MemoryAdapter(), { user: () => user });
  return { ws, prefs: createPreferences(ws.settings), as: (next: string) => void (user = next) };
}

describe('preferences of a user (architecture § 8 bis D)', () => {
  it('declares every preference as a setting with a delivered default, in both languages', () => {
    const en = preferenceSettings('en');
    const fr = preferenceSettings('fr');
    expect(en.map((s) => s.key)).toEqual(fr.map((s) => s.key));
    expect(new Set(en.map((s) => s.key)).size).toBe(en.length);
    for (const key of [PREFS.theme, PREFS.density, PREFS.language, PREFS.dateFormat, PREFS.numberFormat, PREFS.weekStart, PREFS.home, PREFS.noteSeconds, PREFS.notePosition, PREFS.noteSuccess]) {
      const def = en.find((s) => s.key === key)!;
      expect(def.scope, key).toBe('user');
      expect(def.default, key).toBeDefined();
      expect(def.group, key).toBeTruthy();
    }
    expect(en.find((s) => s.key === WORKSPACE_PREFS.userFormLayouts)).toMatchObject({ scope: 'workspace', default: true });
    expect(settingChoices(fr.find((s) => s.key === PREFS.theme))).toEqual([
      { value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }, { value: 'system', label: 'Comme le système' },
    ]);
    expect(settingChoices(en.find((s) => s.key === PREFS.noteSeconds))).toBeUndefined();
  });

  it('reads each preference with its default, keeps one value per user and goes back to the default', async () => {
    const { ws, prefs, as } = await setup();
    expect([prefs.theme(), prefs.density(), prefs.language(), prefs.dateFormat(), prefs.numberFormat(), prefs.weekStart(), prefs.home()])
      .toEqual(['light', 'normal', 'auto', 'iso', 'space-point', 'monday', 'projects']);
    expect(prefs.notes()).toEqual({ duration: 5000, position: 'bottom', success: true });
    expect(ws.settings.set(PREFS.theme, 'dark').ok).toBe(true);
    expect(ws.settings.set(PREFS.noteSeconds, 9).ok).toBe(true);
    expect(prefs.theme()).toBe('dark');
    expect(prefs.notes().duration).toBe(9000);
    as('sam');
    expect(prefs.theme()).toBe('light');
    as('alex');
    expect(ws.settings.isStored(PREFS.theme)).toBe(true);
    expect(ws.settings.reset(PREFS.theme).ok).toBe(true);
    expect(prefs.theme()).toBe('light');
    // A preference picked among a few values takes one of them only; the time of a note stays within its bounds.
    expect(ws.settings.set(PREFS.theme, 'pink')).toMatchObject({ ok: false, refusal: { code: 'INVALID_VALUE' } });
    expect(ws.settings.set(PREFS.noteSeconds, 1)).toMatchObject({ ok: false, refusal: { code: 'INVALID_VALUE' } });
    // A change of preference is a gesture: it is undone like any other.
    ws.settings.set(PREFS.density, 'compact');
    ws.store.undo();
    expect(prefs.density()).toBe('normal');
  });

  it('lets the workspace change the delivered default of a preference', async () => {
    const { ws, prefs } = await setup();
    expect(ws.config.updateOverrides((draft) => {
      draft.settings = { [PREFS.dateFormat]: { default: 'dmy' } };
    }).ok).toBe(true);
    expect(prefs.dateFormat()).toBe('dmy');
    ws.settings.set(PREFS.dateFormat, 'mdy');
    expect(prefs.dateFormat()).toBe('mdy');
    ws.settings.reset(PREFS.dateFormat);
    expect(prefs.dateFormat()).toBe('dmy');
    expect(prefs.numberSigns()).toEqual({ group: ' ', decimal: '.' });
  });

  it('keeps the tabs, the favourites and the form layouts of each user', async () => {
    const { ws, prefs, as } = await setup();
    prefs.setTabs({ order: ['gantt', 'grid'], hidden: ['grid'] });
    prefs.toggleFavourite('project', 'P1');
    prefs.togglePinned('project', 'P2');
    expect(prefs.tabs()).toEqual({ order: ['gantt', 'grid'], hidden: ['grid'] });
    expect(prefs.favourites()).toEqual([{ entity: 'project', id: 'P1' }, { entity: 'project', id: 'P2', pinned: true }]);
    as('sam');
    expect(prefs.tabs()).toEqual({ order: [], hidden: [] });
    expect(prefs.favourites()).toEqual([]);
    as('alex');
    prefs.toggleFavourite('project', 'P1');
    prefs.togglePinned('project', 'P2');
    prefs.toggleFavourite('project', 'P2');
    expect(ws.settings.isStored(PREFS.favourites)).toBe(false);
    prefs.setTabs({ order: [], hidden: [] });
    expect(ws.settings.isStored(PREFS.projectTabs)).toBe(false);

    const project = ws.config.entity('project')!;
    expect(prefs.formLayout(project)).toEqual({});
    ws.config.updateOverrides((draft) => {
      draft.entities = { project: { formLayout: { order: ['name', 'code'], hidden: ['budget'] } } };
    });
    const arranged = ws.config.entity('project')!;
    expect(prefs.formLayout(arranged)).toEqual({ order: ['name', 'code'], hidden: ['budget'] });
    expect(prefs.setUserLayout(arranged, { order: ['status'], hidden: ['code', 'name'], groups: { budget: 'Money' } }).ok).toBe(true);
    // A required field is never left out; the user's order wins, what either hides is hidden.
    expect(prefs.userLayout(arranged)).toEqual({ order: ['status'], groups: { budget: 'Money' } });
    expect(prefs.formLayout(arranged)).toEqual({ order: ['status'], groups: { budget: 'Money' }, hidden: ['budget'] });
    // The workspace may forbid personal layouts: the one stored is then ignored, not lost.
    ws.settings.set(WORKSPACE_PREFS.userFormLayouts, false);
    expect(prefs.userLayoutsAllowed()).toBe(false);
    expect(prefs.formLayout(arranged)).toEqual({ order: ['name', 'code'], hidden: ['budget'] });
    ws.settings.reset(WORKSPACE_PREFS.userFormLayouts);
    expect(prefs.setUserLayout(arranged, undefined).ok).toBe(true);
    expect(ws.settings.isStored(PREFS.formLayouts)).toBe(false);
  });
});

describe('keyboard shortcuts of a user, over the map of the command registry', () => {
  const command = (id: string, extra: Partial<Command> = {}): Command => ({ id, label: id.toUpperCase(), writes: false, run: () => undefined, ...extra });

  async function editorSetup() {
    const { ws, prefs, as } = await setup();
    const registry = createCommandRegistry();
    registry.registerAll([
      command('project.add'), command('shell.palette', { shortcut: 'Ctrl+K' }), command('history.open', { shortcut: 'Ctrl+Shift+H' }),
      command('grid.find', { shortcut: 'Ctrl+F', views: ['grid'] }), command('gantt.zoom', { views: ['gantt'] }),
    ]);
    const editor = createShortcutEditor(registry, prefs, () => ws.config.pack().commands ?? []);
    editor.apply();
    const ctx: Ctx = { services: ws };
    return { ws, prefs, as, registry, editor, ctx };
  }

  it('lists every command with the shortcut delivered (the pack over the application) and the current one', async () => {
    const { editor, ctx } = await editorSetup();
    const rows = editor.rows(ctx);
    expect(rows.find((r) => r.id === 'project.add')).toMatchObject({ label: 'PROJECT.ADD', delivered: 'Ctrl+N', current: 'Ctrl+N', changed: false });
    expect(rows.find((r) => r.id === 'gantt.zoom')).toMatchObject({ delivered: '', current: '', changed: false });
  });

  it('gives a command another key, runs it, and goes back to the delivered one', async () => {
    const { editor, registry, ctx, ws, prefs } = await editorSetup();
    expect(editor.set('history.open', 'alt+h').ok).toBe(true);
    expect(registry.commandForKey({ key: 'h', altKey: true }, ctx)).toBe('history.open');
    expect(registry.commandForKey({ key: 'H', ctrlKey: true, shiftKey: true }, ctx)).toBeUndefined();
    expect(editor.rows(ctx).find((r) => r.id === 'history.open')).toMatchObject({ delivered: 'Ctrl+Shift+H', current: 'Alt+H', changed: true });
    expect(prefs.shortcuts()).toEqual({ 'history.open': 'Alt+H' });
    // No shortcut at all is a choice too.
    expect(editor.set('shell.palette', null).ok).toBe(true);
    expect(registry.commandForKey({ key: 'k', ctrlKey: true }, ctx)).toBeUndefined();
    expect(editor.reset('shell.palette').ok).toBe(true);
    expect(registry.commandForKey({ key: 'k', ctrlKey: true }, ctx)).toBe('shell.palette');
    // Setting the delivered key again stores nothing.
    expect(editor.set('history.open', 'Ctrl+Shift+H').ok).toBe(true);
    expect(ws.settings.isStored(PREFS.shortcuts)).toBe(false);
  });

  it('detects a key two commands of the same screen would share; the user may take it from the other', async () => {
    const { editor, registry, ctx } = await editorSetup();
    expect(editor.clashes('history.open', 'ctrl+k')).toEqual(['shell.palette']);
    expect(editor.set('history.open', 'Ctrl+K')).toMatchObject({
      ok: false, refusal: { code: 'SHORTCUT_TAKEN', message: "Ctrl+K already runs 'SHELL.PALETTE'.", params: { shortcut: 'Ctrl+K' } },
    });
    expect(registry.commandForKey({ key: 'k', ctrlKey: true }, ctx)).toBe('shell.palette');
    expect(editor.set('history.open', 'Ctrl+K', { take: true }).ok).toBe(true);
    expect(registry.commandForKey({ key: 'k', ctrlKey: true }, ctx)).toBe('history.open');
    expect(editor.rows(ctx).find((r) => r.id === 'shell.palette')).toMatchObject({ current: '', changed: true });
    expect(registry.shortcutConflicts()).toEqual([]);
    // Two commands of screens that are never shown together may share a key.
    expect(editor.clashes('gantt.zoom', 'Ctrl+F')).toEqual([]);
    expect(editor.set('gantt.zoom', 'Ctrl+F').ok).toBe(true);
    expect(editor.resetAll().ok).toBe(true);
    expect(registry.commandForKey({ key: 'k', ctrlKey: true }, ctx)).toBe('shell.palette');
  });

  it('refuses a key that would fire while typing, and an unknown command', async () => {
    const { editor } = await editorSetup();
    expect(isUsableShortcut('K')).toBe(false);
    expect(isUsableShortcut('Shift+K')).toBe(false);
    expect(isUsableShortcut('F2')).toBe(true);
    expect(isUsableShortcut('Alt+1')).toBe(true);
    expect(editor.set('history.open', 'k')).toMatchObject({ ok: false, refusal: { code: 'SHORTCUT_PLAIN' } });
    expect(editor.set('nope', 'Alt+1')).toMatchObject({ ok: false, refusal: { code: 'COMMAND_UNKNOWN' } });
  });

  it('keeps the shortcuts of each user apart, and follows an undo', async () => {
    const { editor, registry, ctx, as, ws } = await editorSetup();
    editor.set('history.open', 'Alt+H');
    as('sam');
    editor.apply();
    expect(registry.commandForKey({ key: 'h', altKey: true }, ctx)).toBeUndefined();
    expect(registry.commandForKey({ key: 'H', ctrlKey: true, shiftKey: true }, ctx)).toBe('history.open');
    as('alex');
    editor.apply();
    expect(registry.commandForKey({ key: 'h', altKey: true }, ctx)).toBe('history.open');
    ws.store.undo();
    editor.apply();
    expect(registry.commandForKey({ key: 'h', altKey: true }, ctx)).toBeUndefined();
  });
});

describe('dashboards: a layout per user over the one the workspace delivers', () => {
  const widgets = new Map<string, WidgetInfo>([
    ['counts', { size: { columns: 4, rows: 2 } }], ['upcoming', {}], ['late', {}], ['mine', { scopes: ['home'] }], ['recent', { scopes: ['home'] }],
    ['note', { size: { columns: 3, rows: 1 } }],
  ]);

  async function dashSetup() {
    const base = await setup();
    return { ...base, dash: createDashboards(base.ws.settings, base.ws.config, () => widgets) };
  }

  it('starts from the delivered layout, with only the widgets a dashboard may hold', async () => {
    const { dash } = await dashSetup();
    expect(dash.state('home')).toMatchObject({ personal: false, dropped: [] });
    expect(dash.state('home').layout.widgets.map((w) => w.type)).toEqual(KERNEL_LAYOUTS.home.map((w) => w.type));
    expect(dash.available('project')).toEqual(['counts', 'upcoming', 'late', 'note']);
    expect(dash.add('project', 'mine')).toMatchObject({ ok: false, refusal: { code: 'WIDGET_UNKNOWN' } });
  });

  it('adds, moves, resizes and removes for one user only, and resets', async () => {
    const { dash, as, ws } = await dashSetup();
    expect(dash.add('home', 'note').ok).toBe(true);
    const layout = () => dash.state('home').layout.widgets;
    expect(layout().map((w) => w.id)).toEqual(['counts', 'upcoming', 'late', 'mine', 'recent', 'note']);
    expect(layout()[5]).toMatchObject({ columns: 3, rows: 1 });
    dash.move('home', 'note', -5);
    expect(layout()[0]!.id).toBe('note');
    dash.resize('home', 'note', { columns: 2, rows: 1 });
    expect(layout()[0]).toMatchObject({ columns: 5, rows: 2 });
    dash.setOptions('home', 'note', { text: 'Call the supplier' });
    expect(layout()[0]!.options).toEqual({ text: 'Call the supplier' });
    dash.remove('home', 'late');
    expect(layout().map((w) => w.id)).not.toContain('late');
    expect(dash.state('home').personal).toBe(true);
    // A move that changes nothing writes nothing.
    const gestures = ws.store.undoStack().length;
    dash.move('home', 'note', -1);
    expect(ws.store.undoStack().length).toBe(gestures);
    as('sam');
    expect(dash.state('home').personal).toBe(false);
    as('alex');
    expect(dash.reset('home').ok).toBe(true);
    expect(dash.state('home')).toMatchObject({ personal: false });
  });

  it('lets a user make his layout the one everybody starts with, as a change of configuration', async () => {
    const { dash, as, ws } = await dashSetup();
    dash.add('project', 'note');
    expect(dash.deliver('project').ok).toBe(true);
    expect(ws.config.overrides().features?.dashboard?.project).toBeDefined();
    as('sam');
    expect(dash.state('project')).toMatchObject({ personal: false });
    expect(dash.state('project').layout.widgets.map((w) => w.type)).toEqual(['counts', 'upcoming', 'late', 'note']);
    ws.store.undo();
    expect(dash.delivered('project').widgets.map((w) => w.type)).toEqual(['counts', 'upcoming', 'late']);
  });

  it('leaves out and reports a stored widget that no longer exists', async () => {
    const { dash, ws } = await dashSetup();
    ws.settings.set(PREFS.dashboardHome, { version: 1, widgets: [{ id: 'a', type: 'counts', columns: 4, rows: 2 }, { id: 'b', type: 'gone', columns: 4, rows: 2 }] });
    expect(dash.state('home')).toMatchObject({ personal: true, dropped: ['gone'] });
    expect(dash.state('home').layout.widgets.map((w) => w.id)).toEqual(['a']);
  });
});
