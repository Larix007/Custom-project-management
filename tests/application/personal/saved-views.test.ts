import { describe, expect, it } from 'vitest';
import { createSavedViews, type SavedViewService } from '../../../src/application/personal/saved-views';
import { profileSession } from '../../../src/application/personal/profiles';
import { SAVED_VIEW_ENTITY } from '../../../src/domain/model/kernel';
import { DELIVERED_VIEW } from '../../../src/domain/personal/saved-views';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { demoPack, open } from '../../support/config';
import { refusalText } from '../../../src/application/i18n/i18n';
import { trackerFixture } from '../work/support';
import { memoryOfTest } from '../../support/workspace';

const TARGET = 'grid:project';

async function setup(): Promise<{ views: SavedViewService; as(user: string): void; ws: Awaited<ReturnType<typeof open>>['ws'] }> {
  let user = 'alex';
  const { ws } = await open(demoPack(), new MemoryAdapter(), { user: () => user });
  const views = createSavedViews({ store: ws.store, settings: ws.settings, userKey: () => user, memory: memoryOfTest(), reservedNames: () => ['Vue standard'] });
  return { views, ws, as: (next) => void (user = next) };
}

describe('saved views: use cases (F-SMX-14..17)', () => {
  it('saves what a screen shows under a name, as one gesture that can be undone — F-SMX-14', async () => {
    const { views, ws } = await setup();
    const saved = views.saveAs(TARGET, '  Late first ', { sort: [{ column: 'due', direction: 'asc' }] });
    expect(saved).toMatchObject({ ok: true, value: { name: 'Late first', owner: 'alex', scope: 'personal', target: TARGET } });
    expect(views.list(TARGET).map((v) => v.name)).toEqual(['Late first']);
    expect(ws.store.undoStack().map((g) => g.label)).toContain('Save View As: Late first');
    ws.store.undo();
    expect(views.list(TARGET)).toEqual([]);
    ws.store.redo();
    expect(views.list(TARGET)).toHaveLength(1);
  });

  it('refuses a name that is empty, reserved, too long or already taken on the screen — R-SMX-77', async () => {
    const { views } = await setup();
    views.saveAs(TARGET, 'Plan', {});
    expect(views.saveAs(TARGET, ' ', {})).toMatchObject({ ok: false, refusal: { code: 'VIEW_NO_NAME' } });
    expect(views.saveAs(TARGET, 'standard', {})).toMatchObject({ ok: false, refusal: { code: 'VIEW_RESERVED_NAME' } });
    expect(views.saveAs(TARGET, 'vue standard', {})).toMatchObject({ ok: false, refusal: { code: 'VIEW_RESERVED_NAME' } });
    expect(views.saveAs(TARGET, 'x'.repeat(61), {})).toMatchObject({ ok: false, refusal: { code: 'VIEW_NAME_LONG' } });
    expect(views.saveAs(TARGET, 'PLAN', {})).toMatchObject({ ok: false, refusal: { code: 'VIEW_NAME_TAKEN' } });
    // The same name on another screen is another view.
    expect(views.saveAs('grid:activityType', 'Plan', {}).ok).toBe(true);
    expect(views.list(TARGET)).toHaveLength(1);
  });

  it('R-SMX-77, C-SMX-19 refuses in the Tracker the character its views cannot hold, for a new name and a rename alike', async () => {
    const { ws } = await trackerFixture();
    const signs = (ws.config.pack().features.views as { refusedSigns: string[] }).refusedSigns;
    const views = createSavedViews({ store: ws.store, settings: ws.settings, userKey: () => 'alex', memory: memoryOfTest(), refusedSigns: () => signs });
    const refused = views.saveAs(TARGET, 'a|b', {});
    expect(refused.ok ? '' : refusalText(ws.i18n, refused.refusal)).toBe("A view name cannot hold the character '|'.");
    const view = views.saveAs(TARGET, 'ab', {});
    expect(view.ok && views.rename(view.value.id, 'a|b')).toMatchObject({ ok: false, refusal: { code: 'VIEW_NAME_SIGN' } });
  });

  it('replaces what a view holds, never the delivered view — F-SMX-15, R-SMX-76, R-SMX-82', async () => {
    const { views } = await setup();
    const view = views.saveAs(TARGET, 'Plan', { density: 'normal' });
    if (!view.ok) throw new Error('not saved');
    expect(views.save(view.value.id, { density: 'compact' })).toMatchObject({ ok: true, value: { state: { density: 'compact' } } });
    expect(views.get(view.value.id)?.state).toEqual({ density: 'compact' });
    expect(views.save(DELIVERED_VIEW, { density: 'compact' })).toMatchObject({ ok: false, refusal: { code: 'VIEW_DELIVERED' } });
    expect(views.rename(DELIVERED_VIEW, 'Mine')).toMatchObject({ ok: false, refusal: { code: 'VIEW_DELIVERED' } });
    expect(views.save('gone', {})).toMatchObject({ ok: false, refusal: { code: 'VIEW_UNKNOWN' } });
  });

  it('keeps a personal view from the other users until it is shared, and lets only its owner change it', async () => {
    const { views, as } = await setup();
    const view = views.saveAs(TARGET, 'Mine', { a: 1 });
    if (!view.ok) throw new Error('not saved');
    as('sam');
    expect(views.list(TARGET)).toEqual([]);
    as('alex');
    expect(views.share(view.value.id, true)).toMatchObject({ ok: true, value: { scope: 'shared' } });
    as('sam');
    expect(views.list(TARGET).map((v) => v.name)).toEqual(['Mine']);
    expect(views.save(view.value.id, { a: 2 })).toMatchObject({ ok: false, refusal: { code: 'VIEW_NOT_OWNER' } });
    expect(views.rename(view.value.id, 'Theirs')).toMatchObject({ ok: false, refusal: { code: 'VIEW_NOT_OWNER' } });
    expect(views.remove([view.value.id])).toMatchObject({ ok: false, refusal: { code: 'VIEW_NOT_OWNER' } });
    expect(views.share(view.value.id, false)).toMatchObject({ ok: false, refusal: { code: 'VIEW_NOT_OWNER' } });
    // He duplicates it to have his own copy, which he then changes.
    const copy = views.duplicate(view.value.id);
    expect(copy).toMatchObject({ ok: true, value: { name: 'Mine (copy)', owner: 'sam', scope: 'personal', state: { a: 1 } } });
    as('alex');
    expect(views.share(view.value.id, false).ok).toBe(true);
    as('sam');
    expect(views.list(TARGET).map((v) => v.name)).toEqual(['Mine (copy)']);
  });

  it('refuses to share a view under a name another shared view of the screen already bears', async () => {
    const { views, as } = await setup();
    const mine = views.saveAs(TARGET, 'Plan', {});
    as('sam');
    const theirs = views.saveAs(TARGET, 'plan', {});
    if (!mine.ok || !theirs.ok) throw new Error('not saved');
    expect(views.share(theirs.value.id, true).ok).toBe(true);
    as('alex');
    expect(views.share(mine.value.id, true)).toMatchObject({ ok: false, refusal: { code: 'VIEW_NAME_TAKEN' } });
  });

  it('renames, and deletes several views in one gesture — F-SMX-17, R-SMX-83', async () => {
    const { views, ws } = await setup();
    const a = views.saveAs(TARGET, 'A', {});
    const b = views.saveAs(TARGET, 'B', {});
    if (!a.ok || !b.ok) throw new Error('not saved');
    expect(views.rename(a.value.id, 'B')).toMatchObject({ ok: false, refusal: { code: 'VIEW_NAME_TAKEN' } });
    expect(views.rename(a.value.id, 'Alpha')).toMatchObject({ ok: true, value: { name: 'Alpha' } });
    expect(views.remove([])).toMatchObject({ ok: false, refusal: { message: 'Select at least one view.' } });
    expect(views.remove([a.value.id, DELIVERED_VIEW])).toMatchObject({ ok: false, refusal: { code: 'VIEW_DELIVERED' } });
    expect(views.remove([a.value.id, b.value.id])).toEqual({ ok: true, value: 2 });
    expect(ws.store.table(SAVED_VIEW_ENTITY).count()).toBe(0);
    ws.store.undo();
    expect(views.list(TARGET).map((v) => v.name)).toEqual(['Alpha', 'B']);
  });

  it('opens a screen with the default of the user, else the one of the workspace, else the delivered view — C-SMX-14, C-SMX-15', async () => {
    const { views, as } = await setup();
    const mine = views.saveAs(TARGET, 'Mine', {});
    const team = views.saveAs(TARGET, 'Team', {});
    if (!mine.ok || !team.ok) throw new Error('not saved');
    expect(views.starting(TARGET)).toBe(DELIVERED_VIEW);
    // Making a view the default of the workspace shares it.
    expect(views.setWorkspaceDefault(TARGET, team.value.id).ok).toBe(true);
    expect(views.get(team.value.id)).toMatchObject({ scope: 'shared', workspaceDefault: true });
    expect(views.starting(TARGET)).toBe(team.value.id);
    as('sam');
    expect(views.starting(TARGET)).toBe(team.value.id);
    expect(views.setPersonalDefault(TARGET, DELIVERED_VIEW).ok).toBe(true);
    expect(views.starting(TARGET)).toBe(DELIVERED_VIEW);
    as('alex');
    expect(views.setPersonalDefault(TARGET, mine.value.id).ok).toBe(true);
    expect(views.starting(TARGET)).toBe(mine.value.id);
    expect(views.setPersonalDefault(TARGET, 'gone')).toMatchObject({ ok: false, refusal: { code: 'VIEW_UNKNOWN' } });
    // Only one view is the default of the workspace; the delivered view takes it back.
    expect(views.setWorkspaceDefault(TARGET, mine.value.id).ok).toBe(true);
    expect(views.get(team.value.id)?.workspaceDefault).toBe(false);
    expect(views.setWorkspaceDefault(TARGET, DELIVERED_VIEW).ok).toBe(true);
    expect(views.workspaceDefault(TARGET)).toBe(DELIVERED_VIEW);
    // A view that stops being shared stops being the default of everybody.
    views.setWorkspaceDefault(TARGET, team.value.id);
    views.share(team.value.id, false);
    expect(views.get(team.value.id)?.workspaceDefault).toBe(false);
  });

  it('remembers the view a screen shows; a deleted one falls back to the delivered view — R-SMX-83', async () => {
    const { views } = await setup();
    const view = views.saveAs(TARGET, 'Mine', {});
    if (!view.ok) throw new Error('not saved');
    expect(views.active(TARGET)).toBe(DELIVERED_VIEW);
    views.setActive(TARGET, view.value.id);
    expect(views.active(TARGET)).toBe(view.value.id);
    views.remove([view.value.id]);
    expect(views.active(TARGET)).toBe(DELIVERED_VIEW);
  });

  it('resets a screen to what the workspace delivers', async () => {
    const { views } = await setup();
    const view = views.saveAs(TARGET, 'Mine', {});
    if (!view.ok) throw new Error('not saved');
    views.setPersonalDefault(TARGET, view.value.id);
    views.setActive(TARGET, view.value.id);
    expect(views.resetToDelivered(TARGET).ok).toBe(true);
    expect(views.personalDefault(TARGET)).toBeUndefined();
    expect(views.active(TARGET)).toBe(DELIVERED_VIEW);
    expect(views.list(TARGET)).toHaveLength(1);
  });

  it('refuses to save in a read-only workspace, applying staying possible — R-SMX-82', async () => {
    const { views, ws } = await setup();
    const view = views.saveAs(TARGET, 'Mine', { a: 1 });
    if (!view.ok) throw new Error('not saved');
    ws.store.setReadOnly('archived');
    expect(views.saveAs(TARGET, 'Other', {}).ok).toBe(false);
    expect(views.save(view.value.id, { a: 2 }).ok).toBe(false);
    views.setActive(TARGET, view.value.id);
    expect(views.active(TARGET)).toBe(view.value.id);
    expect(views.get(view.value.id)?.state).toEqual({ a: 1 });
  });
});

describe('profiles: who uses this device', () => {
  it('gives the device a profile at first, stores what is personal under its id, and switches', async () => {
    const memory = memoryOfTest();
    const session = profileSession(memory);
    expect(session.user()).toBe('Moi');
    const { ws } = await open(demoPack(), new MemoryAdapter(), { user: session.user, userKey: session.userKey });
    const profiles = session.attach(ws.store);
    const me = profiles.ensure();
    expect(me).toMatchObject({ name: 'Moi', initials: 'MO' });
    expect(profiles.ensure().id).toBe(me.id);
    expect(session.userKey()).toBe(me.id);
    // The profile made at the opening is written by the application: Ctrl+Z never removes it.
    expect(ws.store.undo().ok).toBe(false);
    ws.settings.set('zoom', 'week');
    const sam = profiles.create({ name: 'Sam Lee', color: '#112233' });
    if (!sam.ok) throw new Error('not created');
    expect(sam.value).toMatchObject({ initials: 'SL', color: '#112233' });
    expect(profiles.create({ name: 'sam lee' })).toMatchObject({ ok: false, refusal: { code: 'PROFILE_NAME_TAKEN' } });
    expect(profiles.switchTo(sam.value.id).ok).toBe(true);
    expect(session.user()).toBe('Sam Lee');
    expect(ws.settings.get('zoom')).toBe('month');
    ws.settings.set('zoom', 'day');
    profiles.switchTo(me.id);
    expect(ws.settings.get('zoom')).toBe('week');
    // Renaming keeps what was personal: it is stored under the id, not the name.
    expect(profiles.edit(me.id, { name: 'Alex', initials: 'ax' })).toMatchObject({ ok: true, value: { name: 'Alex', initials: 'AX' } });
    expect(session.user()).toBe('Alex');
    expect(ws.settings.get('zoom')).toBe('week');
    expect(profiles.list().map((p) => p.name)).toEqual(['Alex', 'Sam Lee']);
  });

  it('removes a profile with what was personal to it, its shared views going to the profile in use', async () => {
    const memory = memoryOfTest({ 'jalons.user': 'Alex' });
    const session = profileSession(memory);
    const { ws } = await open(demoPack(), new MemoryAdapter(), { user: session.user, userKey: session.userKey });
    const profiles = session.attach(ws.store);
    const me = profiles.ensure();
    const views = createSavedViews({ store: ws.store, settings: ws.settings, userKey: session.userKey });
    const sam = profiles.create({ name: 'Sam' });
    if (!sam.ok) throw new Error('not created');
    expect(profiles.remove(me.id)).toMatchObject({ ok: false, refusal: { code: 'PROFILE_IN_USE' } });
    profiles.switchTo(sam.value.id);
    ws.settings.set('zoom', 'day');
    views.saveAs(TARGET, 'Private', {});
    const shared = views.saveAs(TARGET, 'Shared', {}, 'shared');
    profiles.switchTo(me.id);
    expect(profiles.remove(sam.value.id).ok).toBe(true);
    expect(views.list(TARGET).map((v) => [v.name, v.owner])).toEqual([['Shared', me.id]]);
    expect(shared.ok && views.rename(shared.value.id, 'Ours').ok).toBe(true);
    expect(profiles.list().map((p) => p.name)).toEqual(['Alex']);
    // One undo brings the profile, its preferences and its views back.
    ws.store.undo();
    ws.store.undo();
    expect(profiles.list().map((p) => p.name)).toEqual(['Alex', 'Sam']);
    profiles.switchTo(sam.value.id);
    expect(ws.settings.get('zoom')).toBe('day');
    expect(views.list(TARGET).map((v) => v.name)).toEqual(['Private', 'Shared']);
  });

  it('takes the profile that bears the name of the device, and what the first run asked', async () => {
    const adapter = new MemoryAdapter();
    const first = profileSession(memoryOfTest({ 'jalons.user': 'Alex', 'jalons.profile.draft': JSON.stringify({ initials: 'ax', color: '#445566' }) }));
    const opened = await open(demoPack(), adapter, { user: first.user, userKey: first.userKey });
    const made = first.attach(opened.ws.store).ensure();
    expect(made).toMatchObject({ name: 'Alex', initials: 'AX', color: '#445566' });
    await opened.ws.persistence?.flush();
    // Another device, the same name: the same profile.
    const second = profileSession(memoryOfTest({ 'jalons.user': 'alex' }));
    const again = await open(demoPack(), adapter, { user: second.user, userKey: second.userKey });
    expect(second.attach(again.ws.store).ensure().id).toBe(made.id);
    // A workspace that cannot be written gets no profile: what is personal reads under the name.
    const third = profileSession(memoryOfTest({ 'jalons.user': 'Zoe' }));
    again.ws.store.setReadOnly('archived');
    expect(third.attach(again.ws.store).ensure()).toMatchObject({ id: 'Zoe', name: 'Zoe' });
  });
});
