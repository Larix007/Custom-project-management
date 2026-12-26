// The configuration of a workspace alone, exported and imported as a file
// (architecture § 8 bis D): what the workspace changed over its pack, the
// values of its lists and its workspace settings - no record. Importing it
// into another workspace of the same pack is ONE gesture of the history.
import {
  CONFIG_FILE_FORMAT, CONFIG_FILE_VERSION, configFileName, configFileProblem, readConfigFile, serializeConfigFile,
  type ConfigFile, type ConfigListValue,
} from '../../domain/config/config-file';
import { applyOverrides } from '../../domain/config/effective-pack';
import { SETTING_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Refusal, type Result } from '../../domain/model/records';
import type { ListDef, ListValueDef } from '../../domain/model/schema';
import { plainGestureNames, type ConfigService, type GestureNamer, type SettingsService } from '../ports/services';
import type { Store } from '../ports/store';
import type { Clock } from '../ports/system';
import type { ListEditor } from '../lists/service';

export interface ConfigFileDeps {
  store: Store;
  config: ConfigService;
  lists: Pick<ListEditor, 'values' | 'save'>;
  settings: SettingsService;
  clock: Clock;
  name?: GestureNamer;
}

export interface ConfigImportReport {
  /** Lists of the file this workspace does not have: left out. */
  unknownLists: string[];
  /** Lists whose values were replaced. */
  lists: number;
  settings: number;
  /** Settings of the file this workspace refuses, each with its reason: left as they were (a default currency it has no rate for). */
  refusedSettings: { label: string; refusal: Refusal }[];
}

/** The configuration of the workspace as a file. */
export function buildConfigFile(deps: ConfigFileDeps): ConfigFile {
  const pack = deps.config.pack();
  const lists: Record<string, ConfigListValue[]> = {};
  for (const list of pack.lists) {
    lists[list.id] = deps.lists.values(list.id).map((value): ConfigListValue => ({
      value: value.value, ...(value.label ? { label: value.label } : {}), active: value.active, sort: value.sort,
      ...(value.roles.length > 0 ? { roles: [...value.roles] } : {}), ...(value.color ? { color: value.color } : {}),
      ...(value.aliases?.length ? { aliases: [...value.aliases] } : {}), ...(value.note ? { note: value.note } : {}),
    }));
  }
  const settings: Record<string, unknown> = {};
  for (const row of deps.store.table(SETTING_ENTITY).all()) {
    if (row.scope === 'workspace' && typeof row.key === 'string') settings[row.key] = row.value;
  }
  return {
    format: CONFIG_FILE_FORMAT, version: CONFIG_FILE_VERSION, pack: { id: pack.id, version: pack.version },
    exportedOn: deps.clock(), overrides: deps.config.overrides(), lists, settings,
  };
}

/** The text of the file and the name it is saved under. */
export function exportConfiguration(deps: ConfigFileDeps, name: string): { fileName: string; text: string } {
  return { fileName: configFileName(name), text: serializeConfigFile(buildConfigFile(deps)) };
}

/**
 * Applies a configuration file to the workspace: its overrides replace those
 * of the workspace, its list values and workspace settings are taken. Nothing
 * is written when the file is for another pack or does not make a sound
 * configuration; one undo brings the former configuration back.
 */
export function importConfiguration(deps: ConfigFileDeps, text: string): Result<ConfigImportReport> {
  const read = readConfigFile(text);
  if (!read.ok) return read;
  const file = read.value;
  const delivered = deps.config.delivered();
  const mismatch = configFileProblem(file, delivered.id);
  if (mismatch) return refused({ code: 'CONFIG_FILE_OTHER_PACK', message: mismatch, params: { pack: file.pack.id } });
  let effectiveLists: readonly ListDef[];
  try {
    effectiveLists = applyOverrides(delivered, file.overrides).lists;
  } catch {
    return refused({ code: 'CONFIG_FILE_UNREADABLE', message: 'This configuration file is incomplete.' });
  }
  const name = deps.name ?? plainGestureNames;
  const report: ConfigImportReport = { unknownLists: [], lists: 0, settings: 0, refusedSettings: [] };
  let failure: Result<never> | null = null;
  deps.store.group({ label: name('gesture.config.import', 'Import Configuration') }, () => {
    const applied = deps.config.updateOverrides((draft) => {
      for (const key of Object.keys(draft)) delete (draft as Record<string, unknown>)[key];
      Object.assign(draft, JSON.parse(JSON.stringify(file.overrides)));
    });
    if (!applied.ok) {
      failure = applied;
      return;
    }
    for (const [id, values] of Object.entries(file.lists)) {
      const def = effectiveLists.find((list) => list.id.toUpperCase() === id.toUpperCase());
      if (!def) {
        report.unknownLists.push(id);
        continue;
      }
      if (def.locked || values.length === 0) continue;
      const saved = deps.lists.save(def.id, values as ListValueDef[]);
      if (saved.ok) report.lists += 1;
    }
    for (const [key, value] of Object.entries(file.settings)) {
      if (deps.settings.def(key)?.scope === 'user') continue;
      const written = deps.settings.set(key, value);
      if (written.ok) report.settings += 1;
      else report.refusedSettings.push({ label: deps.settings.def(key)?.label ?? key, refusal: written.refusal });
    }
  });
  return failure ?? ok(report);
}
