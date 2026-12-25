// The demonstration data of the pack (Tracker Set_Demo): loaded in one
// gesture, removed in one gesture, never mixed with the records of the team
// (other ids at each load).
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import { buildDemo, demoIds, type BuiltRecord, type DemoDef } from '../../domain/maintenance/demo';
import { createRecords } from '../records/actions';
import type { Store, Writer } from '../ports/store';
import type { EntityDef } from '../../domain/model/schema';
import type { IsoDate } from '../../domain/util/dates';

export const MAX_DEMO_LOADS = 50;

/** Builds the records of one load; `suffix` sets a second load apart from the first. */
export type DemoBuilder = (today: string, suffix: string) => BuiltRecord[];

/** The builder of a declared demonstration: delivered records are found in the store (a role by its code). */
export function demoBuilder(store: Store, demo: DemoDef): DemoBuilder {
  const find = (entity: string, field: string, value: unknown): string | undefined =>
    (store.entityDef(entity) ? store.table(entity).byKey({ [field]: value })?.id : undefined);
  return (today, suffix) => buildDemo(demo, today as IsoDate, suffix, demo.suffixed ?? {}, find);
}

const taken = (store: Store, records: readonly BuiltRecord[]): boolean =>
  records.some((record) => typeof record.values.id === 'string' && store.table(record.entity).get(record.values.id) !== undefined);

/** Loads the demonstration; a second load takes other ids and names, nothing is overwritten. */
export function loadDemo(store: Store, build: DemoBuilder, today: string, gesture: GestureInfo): Result<number> {
  const loaded = loadDemoRecords(store, build, today, gesture);
  return loaded.ok ? ok(loaded.value.count) : loaded;
}

/** As `loadDemo`, with the records the load created: what the steps of the demonstration work on (F-APP-04). */
export function loadDemoRecords(store: Store, build: DemoBuilder, today: string, gesture: GestureInfo): Result<{ count: number; records: { entity: string; id: string }[] }> {
  let load = 1;
  let records = build(today, '');
  while (taken(store, records) && load < MAX_DEMO_LOADS) {
    load += 1;
    records = build(today, ` ${load}`);
  }
  const created = createRecords(store, records, gesture);
  if (!created.ok) return created;
  const written = records.filter((record) => typeof record.values.id === 'string' && store.table(record.entity).get(record.values.id) !== undefined);
  return ok({ count: created.value, records: written.map((record) => ({ entity: record.entity, id: record.values.id as string })) });
}

/**
 * F-APP-04: the load and what the features do of its records (`steps`, which returns the lines they add to
 * the report) as ONE gesture: one entry of the history holds the records and, say, the drafts taken from them.
 */
export function loadDemoWithSteps(
  store: Store, build: DemoBuilder, today: string, gesture: GestureInfo, steps: (records: readonly { entity: string; id: string }[]) => string[],
): Result<{ count: number; lines: string[] }> {
  return store.group(gesture, () => {
    const loaded = loadDemoRecords(store, build, today, gesture);
    return loaded.ok ? ok({ count: loaded.value.count, lines: steps(loaded.value.records) }) : loaded;
  });
}

/** The records every load of the demonstration wrote and that are still there. */
export function loadedDemo(store: Store, build: DemoBuilder, today: string): { entity: string; id: string }[] {
  const found: { entity: string; id: string }[] = [];
  for (let load = 1; load <= MAX_DEMO_LOADS; load += 1) {
    const records = build(today, load === 1 ? '' : ` ${load}`);
    const here = records.filter((record) => typeof record.values.id === 'string' && store.table(record.entity).get(record.values.id as string) !== undefined);
    if (here.length === 0) break;
    for (const record of here) found.push({ entity: record.entity, id: record.values.id as string });
  }
  return found;
}

/**
 * Removes a record for good with what cites it and cannot stand without it (a
 * reference the store would refuse to leave dangling): rows written under a
 * demonstration record go with it, a list of references merely loses it.
 */
export function purgeWithDependents(w: Writer, schema: readonly EntityDef[], entity: string, id: string, seen: Set<string> = new Set()): number {
  const mark = `${entity}\u0000${id}`;
  if (seen.has(mark) || !w.table(entity).get(id)) return 0;
  seen.add(mark);
  let count = 0;
  for (const def of schema) {
    for (const field of def.fields) {
      if ((field.kind !== 'ref' && field.kind !== 'multiref') || field.ref !== entity) continue;
      if ((field.onTargetRemoved ?? 'restrict') !== 'restrict') continue;
      for (const rec of w.table(def.key).all({ includeDeleted: true })) {
        const held = rec[field.key];
        if ((def.key === entity && rec.id === id) || !(Array.isArray(held) ? held.includes(id) : held === id)) continue;
        if (Array.isArray(held)) w.update(def.key, rec.id, { [field.key]: held.filter((item) => item !== id) });
        else count += purgeWithDependents(w, schema, def.key, rec.id, seen);
      }
    }
  }
  if (w.table(entity).get(id)) {
    w.remove(entity, id, { purge: true });
    count += 1;
  }
  return count;
}

/** Removes what the demonstration loaded, for good, in one gesture; what was written under it goes with it. */
export function removeDemo(store: Store, build: DemoBuilder, today: string, gesture: GestureInfo): Result<number> {
  const targets = loadedDemo(store, build, today);
  if (targets.length === 0) return refused({ code: 'DEMO_ABSENT', message: 'No demonstration data is loaded.' });
  const removed = store.tryTx(gesture, (w) => {
    const seen = new Set<string>();
    const schema = store.schema();
    let count = 0;
    for (const target of [...targets].reverse()) count += purgeWithDependents(w, schema, target.entity, target.id, seen);
    return count;
  });
  return removed.ok ? ok(removed.value) : removed;
}

export { demoIds };
