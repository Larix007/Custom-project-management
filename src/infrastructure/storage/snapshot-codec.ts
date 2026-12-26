// The text of a ".jalons.json" file: a snapshot written as JSON and read
// back, a file that is not a workspace being refused whole (R-DAT-13).
import type { SnapshotCodec } from '../../application/ports/storage';
import type { WorkspaceOverrides } from '../../domain/model/pack';
import { ok, refused, type History, type Rec, type Result, type Snapshot } from '../../domain/model/records';
import { SNAPSHOT_FORMAT } from '../../domain/workspace/format';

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
      return refused({ code: 'FILE_BAD_TABLE', message: `This workspace file is damaged: the table '${entity}' cannot be read.`, params: { entity } });
    }
    const recs: Rec[] = [];
    for (const row of rows) {
      if (!isRecord(row) || typeof row.id !== 'string' || row.id.length === 0) {
        return refused({
          code: 'FILE_BAD_RECORD', message: `This workspace file is damaged: a record of '${entity}' has no id.`, params: { entity },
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

/** The codec the composition root hands to the application. */
export const snapshotCodec: SnapshotCodec = { serialize: serializeSnapshot, parse: parseSnapshot };
