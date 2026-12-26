// § 8 bis D — personalisation per user: every preference is stored under its
// profile, survives a reload and the export/import of the workspace, goes
// back to its default, and travels with the profile when it is duplicated,
// exported or taken from a file.
import { describe, expect, it } from 'vitest';
import { createPreferences } from '../../../src/application/personal/preferences';
import { duplicateProfile, exportProfile, importProfile, profileContent, resetProfile, PROFILE_FILE_FORMAT } from '../../../src/application/personal/profile-file';
import { profileSession } from '../../../src/application/personal/profiles';
import { createSavedViews } from '../../../src/application/personal/saved-views';
import type { DeviceMemory } from '../../../src/application/ports/system';
import { SETTING_ENTITY } from '../../../src/domain/model/kernel';
import { PREFS, preferenceSettings } from '../../../src/domain/model/preferences';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { openWorkspace } from '../../support/workspace';

function listingMemory(): DeviceMemory & { kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return { kept, get: (key) => kept.get(key) ?? null, set: (key, value) => void kept.set(key, value), keys: () => [...kept.keys()] };
}

async function setup(adapter = new MemoryAdapter(), memory = listingMemory()) {
  const session = profileSession(memory);
  const ws = await openWorkspace({ pack: GENERIC_PACK, adapter, user: session.user, userKey: session.userKey });
  const profiles = session.attach(ws.store);
  const me = profiles.ensure();
  const views = createSavedViews({ store: ws.store, settings: ws.settings, userKey: session.userKey, memory, reservedNames: () => [] });
  return { ws, memory, session, profiles, me, views, prefs: createPreferences(ws.settings), deps: { store: ws.store, memory } };
}

/** What a user personalises: one value away from the default for every preference of the profile. */
function personalise(context: Awaited<ReturnType<typeof setup>>): string {
  const { ws, views, memory, me } = context;
  const set = (key: string, value: unknown): void => { const done = ws.settings.set(key, value); if (!done.ok) throw new Error(`${key}: ${done.refusal.message}`); };
  set(PREFS.theme, 'dark');
  set(PREFS.density, 'compact');
  set(PREFS.language, 'en');
  set(PREFS.dateFormat, 'dmy');
  set(PREFS.numberFormat, 'point-comma');
  set(PREFS.weekStart, 'sunday');
  set(PREFS.home, 'dashboard');
  set(PREFS.shortcuts, { 'records.new': 'Alt+J' });
  set(PREFS.projectTabs, { order: ['gantt', 'tasks'], hidden: ['agenda'] });
  set(PREFS.dashboardHome, { widgets: [{ id: 'w1', kind: 'counts' }] });
  // A saved view holds the columns of a grid and its conditional formats; the screen opens with it.
  const view = views.saveAs('grid:project', 'Mes projets', { columns: { order: ['code', 'name'], hidden: ['budget'], widths: { name: 320 } }, formatRules: [{ column: 'status', is: 'ACTIVE', color: '#16a34a' }] });
  if (!view.ok) throw new Error(view.refusal.message);
  const asDefault = views.setPersonalDefault('grid:project', view.value.id);
  if (!asDefault.ok) throw new Error(asDefault.refusal.message);
  // The arrangement a grid keeps without a saved view lives on the device, under the profile.
  memory.set(`jalons.grid.${me.id}.config.views`, JSON.stringify({ columns: { widths: { label: 300 } } }));
  return view.value.id;
}

describe('everything personal is stored under its profile (§ 8 bis D)', () => {
  it('declares every preference as a setting of the user, with a default it goes back to', async () => {
    const context = await setup();
    const declared = new Map(preferenceSettings('en').map((def) => [def.key, def]));
    for (const key of Object.values(PREFS)) expect([key, declared.get(key)?.scope]).toEqual([key, 'user']);
    personalise(context);
    const { ws, me, prefs } = context;
    const rows = ws.store.table(SETTING_ENTITY).all().filter((row) => row.scope === 'user');
    expect(rows.length).toBeGreaterThanOrEqual(11);
    expect(rows.every((row) => row.id.startsWith(`u:${me.id}:`))).toBe(true);
    expect([prefs.theme(), prefs.density(), prefs.language(), prefs.dateFormat(), prefs.weekStart(), prefs.home()]).toEqual(['dark', 'compact', 'en', 'dmy', 'sunday', 'dashboard']);
    // "Reset to default", one preference at a time: the stored value goes, the default reads again.
    expect(ws.settings.reset(PREFS.theme).ok).toBe(true);
    expect(prefs.theme()).toBe('light');
    ws.store.undo();
    expect(prefs.theme()).toBe('dark');
  });

  it('keeps the preferences of each profile apart, across a reload of the workspace', async () => {
    const adapter = new MemoryAdapter();
    const memory = listingMemory();
    const first = await setup(adapter, memory);
    const viewId = personalise(first);
    const other = first.profiles.create({ name: 'Camille' });
    if (!other.ok) throw new Error(other.refusal.message);
    first.profiles.switchTo(other.value.id);
    expect([first.prefs.theme(), first.prefs.language(), first.prefs.tabs().hidden]).toEqual(['light', 'auto', []]);
    expect(first.views.list('grid:project')).toEqual([]);
    first.profiles.switchTo(first.me.id);
    await first.ws.persistence?.flush();
    const again = await setup(adapter, memory);
    expect(again.me.id).toBe(first.me.id);
    expect([again.prefs.theme(), again.prefs.density(), again.prefs.language(), again.prefs.numberFormat(), again.prefs.weekStart()]).toEqual(['dark', 'compact', 'en', 'point-comma', 'sunday']);
    expect(again.prefs.shortcuts()).toEqual({ 'records.new': 'Alt+J' });
    expect(again.prefs.tabs()).toEqual({ order: ['gantt', 'tasks'], hidden: ['agenda'] });
    expect(again.views.get(viewId)?.state).toMatchObject({ columns: { hidden: ['budget'] }, formatRules: [{ column: 'status' }] });
    expect(again.views.personalDefault('grid:project')).toBe(viewId);
    expect(memory.get(`jalons.grid.${again.me.id}.config.views`)).toContain('300');
  });

  it('duplicates a profile with its preferences, its views and what its grids keep: one gesture, undone at once', async () => {
    const context = await setup();
    const viewId = personalise(context);
    const { ws, deps, me, profiles, memory } = context;
    const steps = ws.store.undoStack().length;
    const copy = duplicateProfile({ ...deps, copyName: (name) => `${name} (copie)` }, me.id);
    if (!copy.ok) throw new Error(copy.refusal.message);
    expect(copy.value.name).toBe(`${me.name} (copie)`);
    expect(ws.store.undoStack().length).toBe(steps + 1);
    const held = profileContent(deps, copy.value.id)!;
    const mine = profileContent(deps, me.id)!;
    expect(Object.keys(held.settings).sort()).toEqual(Object.keys(mine.settings).sort());
    expect(held.settings[PREFS.theme]).toBe('dark');
    expect(held.views.map((view) => [view.target, view.name, view.state])).toEqual(mine.views.map((view) => [view.target, view.name, view.state]));
    // The copy opens its screens with ITS copy of the view, not with the view of the first profile.
    const copied = held.views[0]!.id;
    expect(copied).not.toBe(viewId);
    expect(held.settings[PREFS.viewDefaults]).toEqual({ 'grid:project': copied });
    expect(memory.get(`jalons.grid.${copy.value.id}.config.views`)).toBe(memory.get(`jalons.grid.${me.id}.config.views`));
    // A second copy gets a free name; the copies do not touch the first profile.
    expect(duplicateProfile({ ...deps, copyName: (name) => `${name} (copie)` }, me.id)).toMatchObject({ ok: true, value: { name: `${me.name} (copie) (2)` } });
    ws.store.undo();
    ws.store.undo();
    expect(profiles.list().map((profile) => profile.name)).toEqual([me.name]);
    expect(profileContent(deps, me.id)).toEqual(mine);
    expect(duplicateProfile(deps, 'nobody')).toMatchObject({ ok: false, refusal: { code: 'PROFILE_UNKNOWN' } });
  });

  it('exports a profile as a file and takes it into another workspace; a file that is not a profile is refused', async () => {
    const context = await setup();
    personalise(context);
    const file = exportProfile(context.deps, context.me.id);
    if (!file.ok) throw new Error(file.refusal.message);
    expect(file.value.fileName).toMatch(/^profile-.+\.json$/);
    expect(JSON.parse(file.value.text)).toMatchObject({ format: PROFILE_FILE_FORMAT, version: 1, settings: { [PREFS.theme]: 'dark', [PREFS.weekStart]: 'sunday' } });
    const elsewhere = await setup();
    const taken = importProfile(elsewhere.deps, file.value.text);
    if (!taken.ok) throw new Error(taken.refusal.message);
    // The name of the file is taken by the profile of the device: the imported one is numbered.
    expect(taken.value).toMatchObject({ profile: { name: `${context.me.name} (2)` }, views: 1 });
    expect(taken.value.settings).toBeGreaterThanOrEqual(11);
    elsewhere.profiles.switchTo(taken.value.profile.id);
    expect([elsewhere.prefs.theme(), elsewhere.prefs.language(), elsewhere.prefs.dateFormat(), elsewhere.prefs.home()]).toEqual(['dark', 'en', 'dmy', 'dashboard']);
    expect(elsewhere.views.list('grid:project').map((view) => view.name)).toEqual(['Mes projets']);
    expect(elsewhere.views.personalDefault('grid:project')).toBe(elsewhere.views.list('grid:project')[0]!.id);
    expect(elsewhere.memory.get(`jalons.grid.${taken.value.profile.id}.config.views`)).toContain('300');
    elsewhere.ws.store.undo();
    expect(elsewhere.profiles.list()).toHaveLength(1);
    for (const text of ['', 'not json', '{}', JSON.stringify({ format: 'jalons.workspace', version: 1 })]) {
      expect(importProfile(elsewhere.deps, text)).toMatchObject({ ok: false, refusal: { code: 'PROFILE_FILE_UNREADABLE' } });
    }
  });

  it('puts every preference of a profile back to its default in one gesture; its saved views stay', async () => {
    const context = await setup();
    personalise(context);
    const { ws, deps, me, prefs, views, memory } = context;
    const before = profileContent(deps, me.id)!;
    const reset = resetProfile(deps, me.id);
    expect(reset.ok && reset.value).toBe(Object.keys(before.settings).length);
    expect([prefs.theme(), prefs.density(), prefs.language(), prefs.dateFormat(), prefs.numberFormat(), prefs.weekStart(), prefs.home()]).toEqual(['light', 'normal', 'auto', 'iso', 'space-point', 'monday', 'projects']);
    expect(prefs.shortcuts()).toEqual({});
    expect(prefs.tabs()).toEqual({ order: [], hidden: [] });
    expect(views.personalDefault('grid:project')).toBeUndefined();
    expect(views.list('grid:project')).toHaveLength(1);
    expect(memory.get(`jalons.grid.${me.id}.config.views`)).toBe('');
    ws.store.undo();
    expect(profileContent(deps, me.id)!.settings).toEqual(before.settings);
    expect(prefs.theme()).toBe('dark');
  });
});
