// The import profiles of a workspace: those the pack delivers, as the user
// changed them, plus those the user added. They are written in the overrides
// of the configuration, as one undoable gesture; the mapping chosen for a
// profile is remembered on the device, per user (F-IMP-02, R-IMP-51, C-IMP-24).
import { profileProblem, type ColumnMapping, type ImportProfileSpec } from '../../domain/imports';
import { refused, type Result } from '../../domain/model/records';
import type { KernelServices } from '../ports/services';
import type { DeviceMemory } from '../ports/system';

/** What `features.imports` holds once the overrides of the workspace are merged in. */
interface ImportsOptions {
  profiles?: ImportProfileSpec[];
  /** Profiles changed or added by the user, by id. */
  edited?: Record<string, ImportProfileSpec>;
  /** Delivered profiles the user removed. */
  removed?: string[];
}

type Config = Pick<KernelServices, 'config'>['config'];
const optionsOf = (config: Config): ImportsOptions => config.feature<ImportsOptions>('imports') ?? {};

/** Every profile offered, in the order of the pack, then those of the user. */
export function importProfiles(config: Config): ImportProfileSpec[] {
  const options = optionsOf(config);
  const delivered = options.profiles ?? [];
  const edited = options.edited ?? {};
  const removed = new Set(options.removed ?? []);
  const own = Object.values(edited).filter((profile) => !delivered.some((known) => known.id === profile.id));
  return [...delivered.filter((profile) => !removed.has(profile.id)).map((profile) => edited[profile.id] ?? profile), ...own];
}

export const importProfile = (config: Config, id: string): ImportProfileSpec | undefined => importProfiles(config).find((profile) => profile.id === id);
export const isDeliveredProfile = (config: Config, id: string): boolean => (optionsOf(config).profiles ?? []).some((profile) => profile.id === id);
export const isEditedProfile = (config: Config, id: string): boolean => id in (optionsOf(config).edited ?? {});

function write(services: Pick<KernelServices, 'config' | 'i18n'>, label: string, change: (options: ImportsOptions) => void): Result<void> {
  return services.config.updateOverrides((draft) => {
    const features = (draft.features ??= {});
    const mine = (features.imports ??= {}) as ImportsOptions;
    change(mine);
    return undefined;
  }, { label });
}

/** Keeps a profile typed in the application; a profile that names an unknown entity, field or column is refused. */
export function saveProfile(services: Pick<KernelServices, 'config' | 'i18n'>, profile: ImportProfileSpec): Result<void> {
  const entities = new Map(services.config.pack().entities.map((entity) => [entity.key, (services.config.entity(entity.key) ?? entity).fields.map((field) => field.key)]));
  const problem = profileProblem(profile, entities);
  if (problem) return refused({ code: `IMPORT_${problem.code}`, message: services.i18n.t(`imports.problem.${problem.code}`, problem.params), params: problem.params });
  return write(services, services.i18n.t('imports.gesture.saveProfile', { label: profile.label }), (options) => {
    options.edited = { ...options.edited, [profile.id]: profile };
    options.removed = (options.removed ?? []).filter((id) => id !== profile.id);
  });
}

/** Removes a profile of the user; a delivered profile comes back as delivered when it was changed, and is hidden otherwise. */
export function removeProfile(services: Pick<KernelServices, 'config' | 'i18n'>, id: string): Result<void> {
  const profile = importProfile(services.config, id);
  return write(services, services.i18n.t('imports.gesture.removeProfile', { label: profile?.label ?? id }), (options) => {
    const edited = { ...options.edited };
    const changed = id in edited;
    delete edited[id];
    options.edited = edited;
    if (!changed && isDeliveredProfile(services.config, id)) options.removed = [...(options.removed ?? []), id];
  });
}

const memoryKey = (user: string, profileId: string): string => `imports.mapping.${user}.${profileId}`;

/** The mapping this user chose the last time he ran the profile on this device. */
export function rememberedMapping(memory: DeviceMemory, user: string, profileId: string): ColumnMapping {
  try {
    const parsed: unknown = JSON.parse(memory.get(memoryKey(user, profileId)) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  } catch {
    return {};
  }
}

export function rememberMapping(memory: DeviceMemory, user: string, profileId: string, mapping: ColumnMapping): void {
  memory.set(memoryKey(user, profileId), JSON.stringify(mapping));
}
