// The delivered pack with the workspace overrides applied. The overrides are
// what the user changed in the application: they always win and a new version
// of the pack never overwrites them (architecture § 5.1, R-APP-58).
import { KERNEL_ENTITIES, kernelSettings } from '../model/kernel';
import { preferenceSettings, settingChoices } from '../model/preferences';
import type { CommandOverride, ConfigPack, WorkspaceOverrides } from '../model/pack';
import { FIELD_KINDS, type EntityDef, type FieldDef, type ListDef, type SettingDef, type ViewDef } from '../model/schema';

function mergeEntity(def: EntityDef, overrides: WorkspaceOverrides): EntityDef {
  const change = overrides.entities?.[def.key];
  if (!change) return def;
  const hidden = new Set(change.hiddenFields ?? []);
  const fields: FieldDef[] = def.fields.map((field) => {
    const patch = change.fields?.[field.key];
    const merged: FieldDef = patch ? { ...field, ...patch, key: field.key } : field;
    // A hidden field keeps its data and its rules; only the screens leave it out.
    return hidden.has(field.key) ? { ...merged, options: { ...merged.options, hidden: true } } : merged;
  });
  const taken = new Set(fields.map((field) => field.key.toLowerCase()));
  for (const custom of change.customFields ?? []) {
    if (taken.has(custom.key.toLowerCase())) continue; // the pack now delivers this key
    taken.add(custom.key.toLowerCase());
    fields.push({ ...custom, custom: true });
  }
  return {
    ...def,
    ...(change.label ? { label: change.label } : {}),
    ...(change.labelPlural ? { labelPlural: change.labelPlural } : {}),
    ...(change.formLayout ? { options: { ...def.options, formLayout: change.formLayout } } : {}),
    fields,
  };
}

function mergeViews(delivered: readonly ViewDef[], overrides: WorkspaceOverrides): ViewDef[] {
  const removed = new Set(overrides.removedViews ?? []);
  const changed = overrides.views ?? {};
  const views = delivered.filter((view) => !removed.has(view.id)).map((view) => changed[view.id] ?? view);
  const known = new Set(delivered.map((view) => view.id));
  for (const [id, view] of Object.entries(changed)) {
    if (!known.has(id)) views.push({ ...view, id });
  }
  return views;
}

/** The entities of the pack, then those the workspace created (one the pack now delivers under the same key gives way). */
function withCustomEntities(delivered: readonly EntityDef[], overrides: WorkspaceOverrides): EntityDef[] {
  const taken = new Set(delivered.map((def) => def.key.toLowerCase()));
  const added = (overrides.customEntities ?? []).filter((def) => !def.key.startsWith('_') && !taken.has(def.key.toLowerCase()) && taken.add(def.key.toLowerCase()));
  return [...delivered, ...added.map((def) => ({ ...def, options: { ...def.options, custom: true } }))];
}

/** The delivered lists with what the user changed, then the lists he created (one the pack now delivers gives way). */
function mergeLists(delivered: readonly ListDef[], overrides: WorkspaceOverrides): ListDef[] {
  const lists: ListDef[] = delivered.map((list) => ({ ...list, ...overrides.lists?.[list.id], id: list.id, values: list.values }));
  const taken = new Set(lists.map((list) => list.id.toUpperCase()));
  for (const custom of overrides.customLists ?? []) {
    if (taken.has(custom.id.toUpperCase())) continue;
    taken.add(custom.id.toUpperCase());
    lists.push({ ...custom, ...overrides.lists?.[custom.id], id: custom.id, values: [], options: { ...custom.options, ...overrides.lists?.[custom.id]?.options, custom: true } });
  }
  return lists;
}

/** True for a value list the user created in the application. */
export const isCustomList = (list: ListDef): boolean => list.options?.custom === true;

function mergeCommands(delivered: readonly CommandOverride[] | undefined, overrides: WorkspaceOverrides): CommandOverride[] {
  const byId = new Map<string, CommandOverride>();
  for (const command of delivered ?? []) byId.set(command.id, command);
  for (const [id, change] of Object.entries(overrides.commands ?? {})) byId.set(id, { ...byId.get(id), ...change, id });
  return Array.from(byId.values());
}

/**
 * The settings of the pack, then those of the kernel (history, preferences of
 * the users) the pack does not declare itself: a pack that declares one of
 * them gives its own default.
 */
function withKernelSettings(pack: ConfigPack): SettingDef[] {
  const declared = new Set(pack.settings.map((setting) => setting.key));
  const kernel = [...kernelSettings(pack.locale), ...preferenceSettings(pack.locale)];
  return [...pack.settings, ...kernel.filter((setting) => !declared.has(setting.key))];
}

/**
 * The settings with those of the application itself (history, preferences of
 * the users) worded in the language of the interface: the effective pack
 * words them in the language of the pack, and a user may read another one.
 * What the pack declares itself or the workspace renamed keeps its wording.
 */
export function settingsWordedIn(settings: readonly SettingDef[], from: 'fr' | 'en', to: 'fr' | 'en'): SettingDef[] {
  if (from === to) return [...settings];
  const own = (locale: 'fr' | 'en'): Map<string, SettingDef> =>
    new Map([...kernelSettings(locale), ...preferenceSettings(locale)].map((setting) => [setting.key, setting]));
  const source = own(from);
  const target = own(to);
  const swap = <T,>(now: T, was: T, next: T): T => (now === was ? next : now);
  return settings.map((def) => {
    const was = source.get(def.key);
    const next = target.get(def.key);
    if (!was || !next) return def;
    const choices = settingChoices(def);
    const labelIn = (of: SettingDef, value: string): string | undefined => settingChoices(of)?.find((choice) => choice.value === value)?.label;
    return {
      ...def,
      label: swap(def.label, was.label, next.label),
      ...(def.group !== undefined ? { group: swap(def.group, was.group, next.group) } : {}),
      ...(def.help !== undefined ? { help: swap(def.help, was.help, next.help) } : {}),
      ...(choices ? { options: { ...def.options, choices: choices.map((choice) => ({ ...choice, label: swap(choice.label, labelIn(was, choice.value), labelIn(next, choice.value)) ?? choice.label })) } } : {}),
    };
  });
}

/** The pack the application runs with: delivered content, then the user's changes over it. */
export function applyOverrides(pack: ConfigPack, overrides: WorkspaceOverrides = {}): ConfigPack {
  const features: Record<string, unknown> = { ...pack.features };
  for (const [name, change] of Object.entries(overrides.features ?? {})) {
    const delivered = features[name];
    features[name] = typeof delivered === 'object' && delivered !== null && !Array.isArray(delivered)
      ? { ...(delivered as Record<string, unknown>), ...change }
      : { ...change };
  }
  return {
    ...pack,
    labels: { ...pack.labels, ...overrides.labels },
    entities: withCustomEntities(pack.entities, overrides).map((def) => mergeEntity(def, overrides)),
    lists: mergeLists(pack.lists, overrides),
    settings: withKernelSettings(pack).map((setting) => ({ ...setting, ...overrides.settings?.[setting.key], key: setting.key })),
    views: mergeViews(pack.views, overrides),
    commands: mergeCommands(pack.commands, overrides),
    features,
  };
}

/** The entities the store runs with: the kernel's own, then the pack's. */
export function storeEntities(pack: ConfigPack): EntityDef[] {
  return [...KERNEL_ENTITIES, ...pack.entities];
}

/**
 * What is wrong with a pack, as a list of sentences (empty when it is sound):
 * duplicated keys, a field pointing to an unknown list or entity, a parent
 * link through a field that does not exist, a wrong update registry.
 */
export function packProblems(pack: ConfigPack): string[] {
  const problems: string[] = [];
  const entityKeys = new Set<string>();
  const listIds = new Set(pack.lists.map((list) => list.id.toUpperCase()));
  for (const def of pack.entities) {
    if (def.key.startsWith('_')) problems.push(`Entity '${def.key}': keys starting with '_' belong to the engine.`);
    if (entityKeys.has(def.key)) problems.push(`Entity '${def.key}' is declared twice.`);
    entityKeys.add(def.key);
  }
  for (const def of pack.entities) {
    const fieldKeys = new Set<string>();
    for (const field of def.fields) {
      const where = `Field '${def.key}.${field.key}'`;
      if (fieldKeys.has(field.key)) problems.push(`${where} is declared twice.`);
      fieldKeys.add(field.key);
      if (!FIELD_KINDS.includes(field.kind)) problems.push(`${where}: unknown kind '${String(field.kind)}'.`);
      if ((field.kind === 'list' || field.kind === 'multilist') && !listIds.has((field.list ?? '').toUpperCase())) {
        problems.push(`${where}: unknown list '${field.list ?? ''}'.`);
      }
      if ((field.kind === 'ref' || field.kind === 'multiref') && !entityKeys.has(field.ref ?? '')) {
        problems.push(`${where}: unknown entity '${field.ref ?? ''}'.`);
      }
    }
    const links = !def.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
    for (const link of links) {
      if (!entityKeys.has(link.entity)) problems.push(`Entity '${def.key}': unknown parent entity '${link.entity}'.`);
      if (!fieldKeys.has(link.field)) problems.push(`Entity '${def.key}': the parent field '${link.field}' does not exist.`);
    }
    for (const name of [...(def.businessKey ?? []), ...(def.uniques ?? []).flatMap((u) => u.fields)]) {
      if (!fieldKeys.has(name)) problems.push(`Entity '${def.key}': the key field '${name}' does not exist.`);
    }
    if (def.removal === 'deactivate' && def.activeField && !fieldKeys.has(def.activeField.field)) {
      problems.push(`Entity '${def.key}': the active field '${def.activeField.field}' does not exist.`);
    }
  }
  const ids = new Set<string>();
  for (const list of pack.lists) {
    if (ids.has(list.id.toUpperCase())) problems.push(`List '${list.id}' is declared twice.`);
    ids.add(list.id.toUpperCase());
  }
  for (const entity of Object.keys(pack.seeds)) {
    if (!entityKeys.has(entity)) problems.push(`Seeds: unknown entity '${entity}'.`);
  }
  const registry = updateRegistryProblem(pack);
  if (registry) problems.push(`Updates: ${registry}.`);
  return problems;
}

/** "" when the updates are numbered 1, 2, 3… without a gap, in order (R-APP-57). */
export function updateRegistryProblem(pack: Pick<ConfigPack, 'updates'>): string {
  for (let i = 0; i < pack.updates.length; i++) {
    const number = pack.updates[i]!.number;
    if (number !== i + 1) return `update ${i + 1} is numbered ${number}`;
  }
  return '';
}
