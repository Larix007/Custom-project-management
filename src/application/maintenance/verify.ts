// "Verify" (Tracker Set_Verify): the integrity check of the workspace, its
// report, and the repair of what can be repaired without guessing — a
// reference to a record that no longer exists is emptied, in one gesture the
// user can undo.
import { META } from '../../domain/model/kernel';
import { ok, type GestureInfo, type Result } from '../../domain/model/records';
import {
  DEFAULT_VERIFY_BOUNDS, verify, verifyReport,
  type VerifyBounds, type VerifyResult, type VerifyTexts,
} from '../../domain/maintenance/integrity';
import type { KernelServices } from '../ports/services';

export interface VerifyOptions {
  engineSchema: number;
  bounds?: VerifyBounds;
  texts?: VerifyTexts;
}

export interface VerifyOutcome {
  result: VerifyResult;
  report: string;
}

/** Number of delivered data updates this workspace has not received yet. */
export function pendingUpdates(services: Pick<KernelServices, 'store' | 'config'>): number {
  const stored = services.store.getMeta<number>(META.packUpdateDone);
  const counter = typeof stored === 'number' ? stored : 0;
  return services.config.delivered().updates.filter((update) => update.number > counter).length;
}

export function checkWorkspace(services: Pick<KernelServices, 'store' | 'config'>, options: VerifyOptions): VerifyOutcome {
  const { store } = services;
  const bounds = options.bounds ?? DEFAULT_VERIFY_BOUNDS;
  const pack = store.getMeta<{ id?: string } | string>(META.pack);
  const result = verify({
    schema: store.schema(),
    tables: store.exportTables(),
    markers: {
      storedSchema: store.getMeta(META.schemaVersion), engineSchema: options.engineSchema,
      storedPack: typeof pack === 'string' ? pack : pack?.id ?? '', packId: services.config.delivered().id,
      pendingUpdates: pendingUpdates(services), lastUpdate: services.config.delivered().updates.length,
    },
    bounds,
  });
  const notes = store.readOnly().on && options.texts ? [options.texts.readOnly] : [];
  return { result, report: verifyReport(result, notes, options.texts, bounds) };
}

/** Writes what the check says can be repaired; resolves with the number of repairs made. One history entry. */
export function repairWorkspace(services: Pick<KernelServices, 'store'>, result: VerifyResult, engineSchema: number, gesture: GestureInfo): Result<number> {
  const { store } = services;
  const actions = result.repairs.filter((action) => action.kind !== 'writeSchemaMarker');
  let done = 0;
  if (result.repairs.some((action) => action.kind === 'writeSchemaMarker')) {
    // A technical counter: outside the history, like the one written at the opening.
    store.setMeta(META.schemaVersion, engineSchema);
    done += 1;
  }
  if (actions.length === 0) return ok(done);
  const written = store.tryTx(gesture, (w) => {
    let count = 0;
    for (const action of actions) {
      const rec = w.table(action.entity!).get(action.id!);
      if (!rec) continue;
      const missing = new Set(action.missing ?? []);
      const current = (rec as Record<string, unknown>)[action.field!];
      const next = action.kind === 'dropFromList' && Array.isArray(current) ? current.filter((value) => !missing.has(String(value))) : null;
      w.update(action.entity!, action.id!, { [action.field!]: next });
      count += 1;
    }
    return count;
  });
  return written.ok ? ok(done + written.value) : written;
}
