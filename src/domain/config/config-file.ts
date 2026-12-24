// The configuration of a workspace alone, as a file (architecture § 8 bis D):
// what the workspace changed over its pack - names, custom fields, form
// layouts, views, settings of the workspace - and the values of its lists,
// without any record. Another workspace of the same pack takes it as a
// template. Pure: reading and writing the file is the caller's job.
import type { WorkspaceOverrides } from '../model/pack';
import { ok, refused, type Result } from '../model/records';

export const CONFIG_FILE_FORMAT = 'jalons-config';
export const CONFIG_FILE_VERSION = 1;

export interface ConfigListValue {
  value: string;
  label?: string;
  active?: boolean;
  sort?: number;
  roles?: string[];
  color?: string;
  aliases?: string[];
  note?: string;
}

export interface ConfigFile {
  format: typeof CONFIG_FILE_FORMAT;
  version: number;
  pack: { id: string; version: number };
  exportedOn: string;
  overrides: WorkspaceOverrides;
  /** The values of each list, by list id, in their order. */
  lists: Record<string, ConfigListValue[]>;
  /** The settings of scope workspace that hold a value, by key. */
  settings: Record<string, unknown>;
}

/** "Organisation.jalons-config.json": a name any file system accepts. */
export function configFileName(name: string): string {
  const base = name.trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${base.length > 0 ? base : 'configuration'}.jalons-config.json`;
}

export function serializeConfigFile(file: ConfigFile): string {
  return JSON.stringify(file, null, 2);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function readListValue(raw: unknown): ConfigListValue | null {
  if (!isObject(raw) || typeof raw.value !== 'string' || raw.value.trim().length === 0) return null;
  const texts = (list: unknown): string[] | undefined => (Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : undefined);
  return {
    value: raw.value,
    ...(typeof raw.label === 'string' ? { label: raw.label } : {}),
    ...(typeof raw.active === 'boolean' ? { active: raw.active } : {}),
    ...(typeof raw.sort === 'number' && Number.isFinite(raw.sort) ? { sort: raw.sort } : {}),
    ...(texts(raw.roles) ? { roles: texts(raw.roles) } : {}),
    ...(typeof raw.color === 'string' ? { color: raw.color } : {}),
    ...(texts(raw.aliases) ? { aliases: texts(raw.aliases) } : {}),
    ...(typeof raw.note === 'string' ? { note: raw.note } : {}),
  };
}

/** Reads the text of a configuration file; says what is wrong with a file that is not one. */
export function readConfigFile(text: string): Result<ConfigFile> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return refused({ code: 'CONFIG_FILE_UNREADABLE', message: 'This file is not a configuration file: it does not read as JSON.' });
  }
  if (!isObject(raw) || raw.format !== CONFIG_FILE_FORMAT) {
    return refused({ code: 'CONFIG_FILE_UNREADABLE', message: 'This file is not a configuration file.' });
  }
  if (typeof raw.version !== 'number' || raw.version > CONFIG_FILE_VERSION) {
    return refused({ code: 'CONFIG_FILE_NEWER', message: 'This configuration file was written by a newer version of the application.' });
  }
  const pack = raw.pack;
  if (!isObject(pack) || typeof pack.id !== 'string' || !isObject(raw.overrides)) {
    return refused({ code: 'CONFIG_FILE_UNREADABLE', message: 'This configuration file is incomplete.' });
  }
  const lists: Record<string, ConfigListValue[]> = {};
  for (const [id, values] of Object.entries(isObject(raw.lists) ? raw.lists : {})) {
    if (Array.isArray(values)) lists[id] = values.map(readListValue).filter((value): value is ConfigListValue => value !== null);
  }
  return ok({
    format: CONFIG_FILE_FORMAT, version: raw.version,
    pack: { id: pack.id, version: typeof pack.version === 'number' ? pack.version : 0 },
    exportedOn: typeof raw.exportedOn === 'string' ? raw.exportedOn : '',
    overrides: raw.overrides as WorkspaceOverrides, lists,
    settings: isObject(raw.settings) ? raw.settings : {},
  });
}

/** Null when the file can be taken by a workspace of this pack. */
export function configFileProblem(file: ConfigFile, packId: string): string | null {
  return file.pack.id === packId ? null : `This configuration was made for another kind of workspace ('${file.pack.id}'): it cannot be applied to this one.`;
}
