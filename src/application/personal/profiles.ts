// The profiles of the users of a workspace (architecture § 8 bis D): each has
// a name, initials and a colour; what is personal (preferences, saved views,
// dashboards) is stored under the id of the profile in use. Which profile
// this device uses is kept on the device: a local switch, without a password.
import { SAVED_VIEW_ENTITY, SETTING_ENTITY, USER_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Result } from '../../domain/model/records';
import { cleanInitials, colorOf, initialsOf, profileNameProblem, profileOf, PROFILE_COLORS, type Profile } from '../../domain/personal/profiles';
import { plainGestureNames, type GestureNamer } from '../ports/services';
import type { Store } from '../ports/store';
import type { DeviceMemory, UserProvider } from '../ports/system';

const NAME_KEY = 'jalons.user';
const PROFILE_KEY = 'jalons.profile';
const DRAFT_KEY = 'jalons.profile.draft';
/** The name written in the audit stamps until the user gives one. */
export const DEFAULT_USER_NAME = 'Moi';

export interface ProfileDraft {
  name: string;
  initials?: string;
  color?: string;
}

export interface ProfileService {
  /** Every profile of the workspace, by name. */
  list(): Profile[];
  /** The profile this device uses; before one is stored, a profile made of the name kept on the device. */
  current(): Profile;
  create(draft: ProfileDraft): Result<Profile>;
  edit(id: string, patch: Partial<ProfileDraft>): Result<Profile>;
  /** Removes a profile with what was personal to it; its shared views go to the profile in use. Never the profile in use. */
  remove(id: string): Result<void>;
  /** Makes this device use another profile. */
  switchTo(id: string): Result<Profile>;
  /** Gives this device a profile in this workspace when it has none: the one that bears its name, else a new one. */
  ensure(): Profile;
}

export interface ProfileSession {
  /** The name written in the audit stamps: the name of the profile in use. */
  user: UserProvider;
  /** The key what is personal is stored under: the id of the profile in use. */
  userKey: UserProvider;
  /** Binds the session to the store of the workspace opened. */
  attach(store: Store, name?: GestureNamer): ProfileService;
}

/** Keeps what the first-run screen asked, until the workspace it starts is open. */
export function rememberProfileDraft(memory: DeviceMemory, draft: ProfileDraft): void {
  memory.set(NAME_KEY, draft.name.trim());
  memory.set(PROFILE_KEY, '');
  memory.set(DRAFT_KEY, JSON.stringify({ initials: draft.initials ?? '', color: draft.color ?? '' }));
}

/** The name kept on this device: what a new profile starts from. */
export function deviceUserName(memory: DeviceMemory): string {
  return memory.get(NAME_KEY)?.trim() || DEFAULT_USER_NAME;
}

function readDraft(memory: DeviceMemory): { initials?: string; color?: string } {
  try {
    const raw = JSON.parse(memory.get(DRAFT_KEY) ?? '{}') as { initials?: unknown; color?: unknown };
    return {
      ...(typeof raw.initials === 'string' && raw.initials.length > 0 ? { initials: raw.initials } : {}),
      ...(typeof raw.color === 'string' && raw.color.length > 0 ? { color: raw.color } : {}),
    };
  } catch {
    return {};
  }
}

export function profileSession(memory: DeviceMemory): ProfileSession {
  let store: Store | undefined;
  const records = (): Profile[] => (store?.entityDef(USER_ENTITY) ? store.table(USER_ENTITY).all().map(profileOf) : []);
  const stored = (): Profile | undefined => {
    const id = memory.get(PROFILE_KEY);
    if (!id || !store?.entityDef(USER_ENTITY)) return undefined;
    const rec = store.table(USER_ENTITY).get(id);
    return rec ? profileOf(rec) : undefined;
  };
  const provisional = (): Profile => {
    const name = deviceUserName(memory);
    // Stored under its name until a profile exists (a workspace that cannot be written).
    return { id: name, name, initials: initialsOf(name), color: colorOf(name) };
  };
  const current = (): Profile => stored() ?? provisional();

  return {
    user: () => current().name,
    userKey: () => current().id,
    attach(opened, name = plainGestureNames) {
      store = opened;
      const gesture = (key: string, fallback: string, label: string) => ({ label: name(`gesture.profile.${key}`, `${fallback}: ${label}`, { label }) });
      const use = (profile: Profile): Profile => {
        memory.set(PROFILE_KEY, profile.id);
        memory.set(NAME_KEY, profile.name);
        return profile;
      };
      const service: ProfileService = {
        list: () => records().sort((a, b) => a.name.localeCompare(b.name)),
        current,

        create(draft) {
          const problem = profileNameProblem(draft.name, records());
          if (problem) return refused(problem);
          const profileName = draft.name.trim();
          const values = { name: profileName, initials: cleanInitials(draft.initials, profileName), color: draft.color || colorOf(profileName) };
          const made = opened.tryTx(gesture('create', 'New Profile', profileName), (w) => w.insert(USER_ENTITY, values));
          return made.ok ? ok(profileOf(made.value)) : made;
        },

        edit(id, patch) {
          const before = records().find((profile) => profile.id === id);
          if (!before) return refused({ code: 'PROFILE_UNKNOWN', message: 'This profile no longer exists.' });
          const profileName = (patch.name ?? before.name).trim();
          const problem = profileNameProblem(profileName, records(), id);
          if (problem) return refused(problem);
          const values = {
            name: profileName,
            initials: patch.initials !== undefined ? cleanInitials(patch.initials, profileName) : before.initials,
            color: patch.color || before.color,
          };
          const done = opened.tryTx(gesture('edit', 'Profile', profileName), (w) => w.update(USER_ENTITY, id, values));
          if (!done.ok) return done;
          if (memory.get(PROFILE_KEY) === id) memory.set(NAME_KEY, profileName);
          return ok(profileOf(done.value));
        },

        remove(id) {
          const target = records().find((profile) => profile.id === id);
          if (!target) return ok(undefined);
          if (current().id === id) {
            return refused({ code: 'PROFILE_IN_USE', message: 'The profile in use cannot be removed: switch to another profile first.' });
          }
          const heir = current().id;
          return opened.tryTx(gesture('remove', 'Remove Profile', target.name), (w) => {
            for (const row of w.table(SETTING_ENTITY).all()) {
              if (row.scope === 'user' && row.id.startsWith(`u:${id}:`)) w.remove(SETTING_ENTITY, row.id);
            }
            for (const view of w.table(SAVED_VIEW_ENTITY).find('owner', id)) {
              if (view.scope === 'shared') w.update(SAVED_VIEW_ENTITY, view.id, { owner: heir });
              else w.remove(SAVED_VIEW_ENTITY, view.id);
            }
            w.remove(USER_ENTITY, id);
          });
        },

        switchTo(id) {
          const target = records().find((profile) => profile.id === id);
          if (!target) return refused({ code: 'PROFILE_UNKNOWN', message: 'This profile no longer exists.' });
          return ok(use(target));
        },

        ensure() {
          const known = stored();
          if (known) return known;
          const wanted = deviceUserName(memory);
          const same = records().find((profile) => profile.name.trim().toLowerCase() === wanted.toLowerCase());
          if (same) return use(same);
          if (opened.readOnly().on || !opened.entityDef(USER_ENTITY)) return provisional();
          const draft = readDraft(memory);
          const values = { name: wanted, initials: cleanInitials(draft.initials, wanted), color: draft.color || colorOf(wanted) };
          // Written by the application itself: shown in the history, never undone by Ctrl+Z.
          const made = opened.tryTx({ ...gesture('create', 'New Profile', wanted), system: true }, (w) => w.insert(USER_ENTITY, values));
          return made.ok ? use(profileOf(made.value)) : provisional();
        },
      };
      return service;
    },
  };
}

export { PROFILE_COLORS };
