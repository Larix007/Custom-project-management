// Seeding: the delivered content is written once, into an empty table only
// (F-DAT-27, R-DAT-98). A table the team emptied on purpose is not refilled.
import { META } from '../../domain/model/kernel';
import type { ConfigPack } from '../../domain/model/pack';
import type { Result } from '../../domain/model/records';
import { plainGestureNames, type GestureNamer } from '../ports/services';
import type { Store } from '../ports/store';
import { seedList } from '../lists/service';

export interface SeedReport {
  /** Values written, by list id. */
  lists: Record<string, number>;
  /** Records written, by entity key. */
  records: Record<string, number>;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Writes the delivered lists and records that this workspace never received.
 * A register in the metadata remembers what was seeded: each list and each
 * table is seeded at most once, and only while it is empty. The seeding is a
 * system entry of the history: listed, undone from the panel only; the
 * register stays, so what was undone is not seeded again.
 */
export function seedWorkspace(store: Store, pack: ConfigPack, name: GestureNamer = plainGestureNames): Result<SeedReport> {
  const done = new Set(store.getMeta<string[]>(META.seeded) ?? []);
  const report: SeedReport = { lists: {}, records: {} };
  const seededNow: string[] = [];
  const result = store.tryTx({ label: name('gesture.seed', 'Delivered data'), system: true }, (w) => {
    for (const list of pack.lists) {
      const mark = `list:${list.id}`;
      if (done.has(mark)) continue;
      seededNow.push(mark);
      const written = seedList(w, list);
      if (written > 0) report.lists[list.id] = written;
    }
    for (const [entity, rows] of Object.entries(pack.seeds)) {
      const mark = `entity:${entity}`;
      if (done.has(mark) || !w.entityDef(entity)) continue;
      seededNow.push(mark);
      if (w.table(entity).count({ includeDeleted: true }) > 0) continue;
      let written = 0;
      for (const row of rows) {
        if (!isRecord(row)) continue;
        w.insert(entity, row);
        written += 1;
      }
      if (written > 0) report.records[entity] = written;
    }
  });
  if (!result.ok) return result;
  if (seededNow.length > 0) store.setMeta(META.seeded, [...done, ...seededNow]);
  return { ok: true, value: report };
}
