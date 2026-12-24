// The snapshot of a workspace: the whole content of the store as one value
// (architecture § 6), built to be stored and put back at the opening.
import { META } from '../../domain/model/kernel';
import type { WorkspaceOverrides } from '../../domain/model/pack';
import type { Snapshot } from '../../domain/model/records';
import { ENGINE_SCHEMA, MIN_ENGINE_SCHEMA, SNAPSHOT_FORMAT } from '../../domain/workspace/format';
import type { Store } from '../ports/store';
import type { Clock } from '../ports/system';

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
