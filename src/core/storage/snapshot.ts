// The versioned snapshot of a workspace: built from the store, written as a
// ".jalons.json" file, read back with a compatibility verdict (R-DAT-13).
import { META } from '../model/kernel';
import type { WorkspaceOverrides } from '../model/pack';
import { ok, refused, type History, type Rec, type Result, type Snapshot, type Verdict } from '../model/records';
import type { Clock, Store } from '../model/services';

/** Version of the storage schema this engine writes. */
export const ENGINE_SCHEMA = 1;
/** Lowest engine schema that may write what this engine writes. */
export const MIN_ENGINE_SCHEMA = 1;
export const SNAPSHOT_FORMAT = 'jalons';
export const SNAPSHOT_EXTENSION = '.jalons.json';

/**
 * The verdict, in this order (R-DAT-13): the workspace asks for a newer
 * engine → TOO_OLD (read-only); written by a newer schema → NEWER (writes
 * allowed, one notice); by an older one → MIGRATE; else CURRENT.
 */
export function compatibility(stored: number, minEngine: number, engine: number = ENGINE_SCHEMA): Verdict {
  if (minEngine > engine) return 'TOO_OLD';
  if (stored > engine) return 'NEWER';
  if (stored < engine) return 'MIGRATE';
  return 'CURRENT';
}

const HEADER_KEYS: readonly string[] = [META.schemaVersion, META.minEngineSchema, META.pack, META.overrides];

/** The whole workspace as it is now. */
export function buildSnapshot(store: Store, clock: Clock): Snapshot {
  const all = store.metaEntries();
  const meta: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(all)) if (!HEADER_KEYS.includes(key)) meta[key] = value;
  const pack = all[META.pack] as { id?: unknown; version?: unknown } | undefined;
  return {
    format: SNAPSHOT_FORMAT,
    schemaVersion: typeof all[META.schemaVersion] === 'number' ? (all[META.schemaVersion] as number) : ENGINE_SCHEMA,
    minEngineSchema:
      typeof all[META.minEngineSchema] === 'number' ? (all[META.minEngineSchema] as number) : MIN_ENGINE_SCHEMA,
    pack: { id: typeof pack?.id === 'string' ? pack.id : '', version: typeof pack?.version === 'number' ? pack.version : 0 },
    meta,
    overrides: (all[META.overrides] as WorkspaceOverrides | undefined) ?? {},
    tables: store.exportTables(),
    history: store.exportHistory(),
    savedOn: clock(),
  };
}

/** Puts a snapshot into the store (tables and metadata); undo is cleared. */
export function applySnapshot(store: Store, snapshot: Snapshot): void {
  store.load(snapshot.tables, {
    ...snapshot.meta,
    [META.schemaVersion]: snapshot.schemaVersion,
    [META.minEngineSchema]: snapshot.minEngineSchema,
    [META.pack]: snapshot.pack,
    [META.overrides]: snapshot.overrides,
  });
  store.loadHistory(snapshot.history);
}

/** The text of a ".jalons.json" file. */
export function serializeSnapshot(snapshot: Snapshot): string {
  return JSON.stringify(snapshot, null, 1);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Reads the text of a ".jalons.json" file; a file that is not one is refused, never half read. */
export function parseSnapshot(text: string): Result<Snapshot> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return refused({ code: 'FILE_NOT_JSON', message: 'This file is not a Jalons workspace: it cannot be read.' });
  }
  if (!isRecord(data) || data.format !== SNAPSHOT_FORMAT) {
    return refused({ code: 'FILE_NOT_JALONS', message: 'This file is not a Jalons workspace.' });
  }
  if (typeof data.schemaVersion !== 'number' || !Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    return refused({ code: 'FILE_NO_VERSION', message: 'This workspace file does not say which version wrote it.' });
  }
  if (!isRecord(data.tables)) {
    return refused({ code: 'FILE_NO_DATA', message: 'This workspace file holds no data.' });
  }
  const tables: Record<string, Rec[]> = {};
  for (const [entity, rows] of Object.entries(data.tables)) {
    if (!Array.isArray(rows)) {
      return refused({ code: 'FILE_BAD_TABLE', message: `This workspace file is damaged: the table '${entity}' cannot be read.` });
    }
    const recs: Rec[] = [];
    for (const row of rows) {
      if (!isRecord(row) || typeof row.id !== 'string' || row.id.length === 0) {
        return refused({
          code: 'FILE_BAD_RECORD', message: `This workspace file is damaged: a record of '${entity}' has no id.`,
        });
      }
      recs.push({ ...row, id: row.id, _v: typeof row._v === 'number' ? row._v : 1 });
    }
    tables[entity] = recs;
  }
  const pack = isRecord(data.pack) ? data.pack : {};
  return ok({
    format: SNAPSHOT_FORMAT,
    schemaVersion: data.schemaVersion,
    minEngineSchema: typeof data.minEngineSchema === 'number' ? data.minEngineSchema : data.schemaVersion,
    pack: { id: typeof pack.id === 'string' ? pack.id : '', version: typeof pack.version === 'number' ? pack.version : 0 },
    meta: isRecord(data.meta) ? data.meta : {},
    overrides: isRecord(data.overrides) ? (data.overrides as WorkspaceOverrides) : {},
    tables,
    ...(isRecord(data.history) && Array.isArray(data.history.undo) && Array.isArray(data.history.redo)
      ? { history: data.history as unknown as History }
      : {}),
    savedOn: typeof data.savedOn === 'string' ? data.savedOn : '',
  });
}

/** A file name for the export: "<name>.jalons.json", the extension never doubled. */
export function snapshotFileName(name: string): string {
  let base = name.trim();
  if (base.toLowerCase().endsWith(SNAPSHOT_EXTENSION)) base = base.slice(0, -SNAPSHOT_EXTENSION.length);
  else if (base.toLowerCase().endsWith('.json')) base = base.slice(0, -'.json'.length);
  base = base.replace(/[\\/:*?"<>|]+/g, '-').trim();
  return (base.length > 0 ? base : 'workspace') + SNAPSHOT_EXTENSION;
}
