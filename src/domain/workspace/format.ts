// The storage format of a workspace: its versions, the compatibility verdict
// of a stored workspace with the engine (R-DAT-13) and the name of its file.
import type { Verdict } from '../model/records';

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

/** A file name for the export: "<name>.jalons.json", the extension never doubled. */
export function snapshotFileName(name: string): string {
  let base = name.trim();
  if (base.toLowerCase().endsWith(SNAPSHOT_EXTENSION)) base = base.slice(0, -SNAPSHOT_EXTENSION.length);
  else if (base.toLowerCase().endsWith('.json')) base = base.slice(0, -'.json'.length);
  base = base.replace(/[\\/:*?"<>|]+/g, '-').trim();
  return (base.length > 0 ? base : 'workspace') + SNAPSHOT_EXTENSION;
}
