// Everything personal travels with its profile (architecture § 8 bis D): a
// profile is duplicated, exported as a file, taken from a file, and put back
// to the defaults — its preferences (theme, density, language, formats,
// first day of the week, home, shortcuts, dashboards, order of the tabs, the
// view each screen opens with, form layouts), its saved views (columns,
// filters, sorts, conditional formats) and the arrangements its grids keep
// on this device. Each use case is ONE gesture of the history.
import { PREFS } from '../../domain/model/preferences';
import { SAVED_VIEW_ENTITY, SETTING_ENTITY, USER_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Refusal, type Result } from '../../domain/model/records';
import { cleanInitials, colorOf, profileNameProblem, type Profile } from '../../domain/personal';
import { plainGestureNames, type GestureNamer } from '../ports/services';
import type { Store } from '../ports/store';
import type { DeviceMemory } from '../ports/system';

export const PROFILE_FILE_FORMAT = 'jalons.profile';

interface ViewCopy { id: string; scope: string; target: string; name: string; state: unknown }

export interface ProfileFile {
  format: typeof PROFILE_FILE_FORMAT;
  version: 1;
  profile: { name: string; initials: string; color: string };
  /** The preferences that differ from their default, by key. */
  settings: Record<string, unknown>;
  /** The saved views of the profile that are its own (a shared view belongs to the workspace). */
  views: ViewCopy[];
  /** What the grids and the screens keep on the device for the profile: key (without the profile) → text. */
  device: Record<string, string>;
}

export interface ProfileFileDeps {
  store: Store;
  memory?: DeviceMemory;
  name?: GestureNamer;
  /** The name a copy gets: "{name} (copy)" in the language of the user. */
  copyName?: (name: string) => string;
}

const DEVICE_SPACES = ['jalons.grid.', 'jalons.view.'];
const unreadable: Refusal = { code: 'PROFILE_FILE_UNREADABLE', message: 'This file is not a profile of this application.' };
const unknown: Refusal = { code: 'PROFILE_UNKNOWN', message: 'This profile does not exist.' };

const profilesOf = (store: Store): Profile[] => (store.entityDef(USER_ENTITY) ? store.table(USER_ENTITY).all().map((rec) => ({ id: rec.id, name: String(rec.name ?? ''), initials: String(rec.initials ?? ''), color: String(rec.color ?? '') })) : []);
const settingPrefix = (id: string): string => `u:${id}:`;

function deviceOf(memory: DeviceMemory | undefined, id: string): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const key of memory?.keys?.() ?? []) {
    const space = DEVICE_SPACES.find((prefix) => key.startsWith(`${prefix}${id}.`));
    const text = space ? memory!.get(key) : null;
    if (space && text !== null && text !== '') kept[`${space}${key.slice(space.length + id.length + 1)}`] = text;
  }
  return kept;
}

/** What a profile holds, as a file carries it; undefined for a profile that does not exist. */
export function profileContent(deps: ProfileFileDeps, id: string): ProfileFile | undefined {
  const profile = profilesOf(deps.store).find((held) => held.id === id);
  if (!profile) return undefined;
  const settings: Record<string, unknown> = {};
  for (const row of deps.store.table(SETTING_ENTITY).all()) {
    if (row.scope === 'user' && row.id.startsWith(settingPrefix(id))) settings[row.id.slice(settingPrefix(id).length)] = row.value;
  }
  const views = deps.store.table(SAVED_VIEW_ENTITY).find('owner', id).filter((view) => view.scope !== 'shared')
    .map((view) => ({ id: view.id, scope: String(view.scope), target: String(view.target), name: String(view.name), state: view.state ?? null }));
  return { format: PROFILE_FILE_FORMAT, version: 1, profile: { name: profile.name, initials: profile.initials, color: profile.color }, settings, views, device: deviceOf(deps.memory, id) };
}

/** The file of a profile: its name and its text. */
export function exportProfile(deps: ProfileFileDeps, id: string): Result<{ fileName: string; text: string }> {
  const content = profileContent(deps, id);
  if (!content) return refused(unknown);
  const slug = content.profile.name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'profile';
  return ok({ fileName: `profile-${slug}.json`, text: JSON.stringify(content, null, 2) });
}

function freeName(wanted: string, taken: readonly Profile[]): string {
  const base = wanted.trim().slice(0, 50) || 'Profile';
  let name = base;
  for (let turn = 2; profileNameProblem(name, taken) !== null && turn < 1000; turn++) name = `${base} (${turn})`;
  return name;
}

/** Creates a profile from what a file or another profile holds: one gesture. */
function createFrom(deps: ProfileFileDeps, content: ProfileFile, wanted: string, gestureKey: 'duplicate' | 'import'): Result<Profile> {
  const name = freeName(wanted, profilesOf(deps.store));
  const namer = deps.name ?? plainGestureNames;
  const label = namer(`gesture.profile.${gestureKey}`, `${gestureKey === 'import' ? 'Import' : 'Duplicate'} Profile: ${name}`, { name });
  const made = deps.store.tryTx({ label }, (w) => {
    const rec = w.insert(USER_ENTITY, { name, initials: cleanInitials(content.profile.initials, name), color: content.profile.color || colorOf(name) });
    // The views first: the view each screen opens with names them by id.
    const viewIds = new Map<string, string>();
    for (const view of content.views) {
      const copy = w.insert(SAVED_VIEW_ENTITY, { owner: rec.id, scope: view.scope, target: view.target, name: view.name, state: view.state, workspaceDefault: false });
      viewIds.set(view.id, copy.id);
    }
    for (const [key, raw] of Object.entries(content.settings)) {
      const value = key === PREFS.viewDefaults && raw !== null && typeof raw === 'object'
        ? Object.fromEntries(Object.entries(raw as Record<string, unknown>).map(([screen, view]) => [screen, typeof view === 'string' ? viewIds.get(view) ?? view : view]))
        : raw;
      w.insert(SETTING_ENTITY, { id: `${settingPrefix(rec.id)}${key}`, key, scope: 'user', user: rec.id, value });
    }
    return rec;
  });
  if (!made.ok) return made;
  for (const [key, text] of Object.entries(content.device)) {
    const space = DEVICE_SPACES.find((prefix) => key.startsWith(prefix));
    if (space) deps.memory?.set(`${space}${made.value.id}.${key.slice(space.length)}`, text);
  }
  return ok({ id: made.value.id, name, initials: String(made.value.initials ?? ''), color: String(made.value.color ?? '') });
}

/** A second profile with everything the first one holds; `name` empty: "{name} (copy)". */
export function duplicateProfile(deps: ProfileFileDeps, id: string, name = ''): Result<Profile> {
  const content = profileContent(deps, id);
  if (!content) return refused(unknown);
  return createFrom(deps, content, name.trim() || (deps.copyName?.(content.profile.name) ?? `${content.profile.name} (copy)`), 'duplicate');
}

function readFile(text: string): ProfileFile | undefined {
  try {
    const raw = JSON.parse(text) as Partial<ProfileFile> | null;
    if (!raw || raw.format !== PROFILE_FILE_FORMAT || raw.version !== 1 || typeof raw.profile?.name !== 'string') return undefined;
    const record = (node: unknown): Record<string, unknown> => (node !== null && typeof node === 'object' && !Array.isArray(node) ? node as Record<string, unknown> : {});
    const views = (Array.isArray(raw.views) ? raw.views : []).filter((view): view is ViewCopy => view !== null && typeof view === 'object' && typeof view.target === 'string' && typeof view.name === 'string')
      .map((view) => ({ id: String(view.id ?? ''), scope: view.scope === 'shared' ? 'personal' : String(view.scope ?? 'personal'), target: view.target, name: view.name, state: view.state ?? null }));
    const device = Object.fromEntries(Object.entries(record(raw.device)).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && DEVICE_SPACES.some((prefix) => entry[0].startsWith(prefix))));
    return { format: PROFILE_FILE_FORMAT, version: 1, profile: { name: raw.profile.name, initials: String(raw.profile.initials ?? ''), color: String(raw.profile.color ?? '') }, settings: record(raw.settings), views, device };
  } catch {
    return undefined;
  }
}

/** Takes a profile from a file: a new profile, named as in the file (numbered when the name is taken). */
export function importProfile(deps: ProfileFileDeps, text: string): Result<{ profile: Profile; settings: number; views: number }> {
  const content = readFile(text);
  if (!content) return refused(unreadable);
  const made = createFrom(deps, content, content.profile.name, 'import');
  return made.ok ? ok({ profile: made.value, settings: Object.keys(content.settings).length, views: content.views.length }) : made;
}

/**
 * Puts every preference of a profile back to its default: one gesture, which
 * Undo takes back. Its saved views stay (they are things it made, not
 * preferences); the arrangements its grids keep on this device are forgotten.
 */
export function resetProfile(deps: ProfileFileDeps, id: string): Result<number> {
  const profile = profilesOf(deps.store).find((held) => held.id === id);
  if (!profile) return refused(unknown);
  const rows = deps.store.table(SETTING_ENTITY).all().filter((row) => row.scope === 'user' && row.id.startsWith(settingPrefix(id)));
  const namer = deps.name ?? plainGestureNames;
  if (rows.length > 0) {
    const done = deps.store.tryTx({ label: namer('gesture.profile.reset', `Reset Preferences: ${profile.name}`, { name: profile.name }) }, (w) => {
      for (const row of rows) w.remove(SETTING_ENTITY, row.id);
    });
    if (!done.ok) return done;
  }
  for (const key of deps.memory?.keys?.() ?? []) {
    if (DEVICE_SPACES.some((prefix) => key.startsWith(`${prefix}${id}.`))) deps.memory!.set(key, '');
  }
  return ok(rows.length);
}
