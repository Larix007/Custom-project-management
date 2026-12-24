// "Rebuild" (Tracker Set_Maintenance.RebuildWorkbook, Set_Catalog.SeedAll):
// the idempotent passes that bring a workspace back to what the pack
// delivers — the data updates not received yet, the delivered records that
// are missing, the derived values computed again. Run twice, the second run
// changes nothing (R-APP-41, R-APP-42).
import type { ConfigPack } from '../../domain/model/pack';
import { ok, type GestureInfo, type Result } from '../../domain/model/records';
import { runPackUpdates, type UpdateHandler } from '../config/updates';
import type { GestureNamer, KernelServices } from '../ports/services';
import type { Derivation } from '../../domain/model/rules';
import type { Store } from '../ports/store';

export const cleanKey = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim().toLowerCase());
const isRow = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The fields a delivered record is recognised by: its id when it gives one, else the business key of its entity. */
export function seedKey(store: Store, entity: string, row: Record<string, unknown>): string[] | null {
  if (typeof row.id === 'string' && row.id.length > 0) return ['id'];
  const business = store.entityDef(entity)?.businessKey ?? [];
  return business.length > 0 && business.every((field) => cleanKey(row[field]).length > 0) ? business : null;
}

/**
 * Adds the delivered records that are missing (compared by id or business key,
 * case aside), deleted ones counting as present; never touches one that exists.
 * `entities` limits it to some tables ("Restore Default Stages").
 */
export function restoreDelivered(store: Store, pack: ConfigPack, gesture: GestureInfo, entities?: readonly string[]): Result<Record<string, number>> {
  const added: Record<string, number> = {};
  const missing: { entity: string; row: Record<string, unknown> }[] = [];
  for (const [entity, rows] of Object.entries(pack.seeds)) {
    if ((entities && !entities.includes(entity)) || !store.entityDef(entity)) continue;
    const existing = store.table(entity).all({ includeDeleted: true }) as unknown as Record<string, unknown>[];
    for (const row of rows) {
      if (!isRow(row)) continue;
      const key = seedKey(store, entity, row);
      if (!key) continue;
      const wanted = key.map((field) => cleanKey(row[field])).join('|');
      if (!existing.some((rec) => key.map((field) => cleanKey(rec[field])).join('|') === wanted)) missing.push({ entity, row });
    }
  }
  if (missing.length === 0) return ok(added);
  const written = store.tryTx(gesture, (w) => {
    for (const { entity, row } of missing) {
      w.insert(entity, row);
      added[entity] = (added[entity] ?? 0) + 1;
    }
  });
  return written.ok ? ok(added) : written;
}

/** The registered calculations of the derived fields, by name (what the features plugged in). */
export type Derivations = ReadonlyMap<string, Derivation> | Iterable<readonly [string, Derivation]>;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Computes the derived fields again (R-APP-30, F-APP-17: a view is rebuilt from the
 * data); only the records whose stored value is stale are written, in one
 * gesture. Resolves with their number: 0 writes nothing and leaves no entry.
 */
export function recomputeDerived(store: Store, derivations: Derivations, gesture: GestureInfo, entities?: readonly string[]): Result<number> {
  const known = derivations instanceof Map ? derivations as ReadonlyMap<string, Derivation> : new Map(derivations as Iterable<readonly [string, Derivation]>);
  const stale: { entity: string; id: string; patch: Record<string, unknown> }[] = [];
  for (const def of store.schema()) {
    if (entities && !entities.includes(def.key)) continue;
    const derived = def.fields.filter((field) => typeof field.derived === 'string' && known.has(field.derived));
    if (derived.length === 0) continue;
    for (const rec of store.table(def.key).all()) {
      const patch: Record<string, unknown> = {};
      for (const field of derived) {
        const value = known.get(field.derived!)!(rec, store, def, field);
        if (!same(rec[field.key], value)) patch[field.key] = value;
      }
      if (Object.keys(patch).length > 0) stale.push({ entity: def.key, id: rec.id, patch });
    }
  }
  if (stale.length === 0) return ok(0);
  const run = store.tryTx(gesture, (w) => {
    for (const item of stale) w.update(item.entity, item.id, item.patch);
  });
  return run.ok ? ok(stale.length) : run;
}

export interface RebuildTexts {
  updates: string;
  delivered: string;
  derived: string;
  kept: string;
  failed: string;
  nothing: string;
  readOnly: string;
}

export const DEFAULT_REBUILD_TEXTS: RebuildTexts = {
  updates: 'Data updates received: {labels}.',
  delivered: 'Delivered records put back: {count} ({tables}).',
  derived: 'Computed values corrected: {count} record(s).',
  kept: 'Left as the team changed it: {line}',
  failed: 'NOT done: {problem}',
  nothing: 'Data: nothing to repair.',
  readOnly: 'The workspace is read-only: nothing was rebuilt.',
};

export interface RebuildContext {
  services: Pick<KernelServices, 'store' | 'config' | 'settings'>;
  handlers?: Record<string, UpdateHandler>;
  /** The calculations of the derived fields; none: the computed values are left as they are. */
  derivations?: Derivations;
  name?: GestureNamer;
  log?: (level: 'INFO' | 'WARN', message: string) => void;
  gesture: GestureInfo;
  texts?: RebuildTexts;
}

export interface RebuildReport {
  lines: string[];
  /** False when every pass found the workspace as it should be. */
  changed: boolean;
}

const fill = (text: string, params: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => (params[name] === undefined ? whole : String(params[name])));

/** Every pass as ONE gesture of the history: undone in one step. */
export function rebuildWorkspace(ctx: RebuildContext): RebuildReport {
  const { store, config, settings } = ctx.services;
  const texts = ctx.texts ?? DEFAULT_REBUILD_TEXTS;
  // A read-only workspace is neither migrated nor written (R-APP-41).
  if (store.readOnly().on) return { lines: [texts.readOnly], changed: false };
  const lines: string[] = [];
  store.group(ctx.gesture, () => {
    const updates = runPackUpdates({ store, pack: config.delivered(), settings, handlers: ctx.handlers, name: ctx.name, log: ctx.log });
    if (updates.labels.length > 0) lines.push(fill(texts.updates, { labels: updates.labels.join(', ') }));
    for (const line of updates.kept) lines.push(fill(texts.kept, { line }));
    if (updates.failed) lines.push(fill(texts.failed, { problem: updates.failed.problem }));
    const delivered = restoreDelivered(store, config.delivered(), ctx.gesture);
    if (!delivered.ok) lines.push(fill(texts.failed, { problem: delivered.refusal.message }));
    else {
      const tables = Object.keys(delivered.value);
      const count = tables.reduce((sum, table) => sum + delivered.value[table]!, 0);
      if (count > 0) lines.push(fill(texts.delivered, { count, tables: tables.join(', ') }));
    }
    const derived = recomputeDerived(store, ctx.derivations ?? [], ctx.gesture);
    if (!derived.ok) lines.push(fill(texts.failed, { problem: derived.refusal.message }));
    else if (derived.value > 0) lines.push(fill(texts.derived, { count: derived.value }));
  });
  for (const line of lines) ctx.log?.('INFO', `Rebuild: ${line}`);
  return lines.length === 0 ? { lines: [texts.nothing], changed: false } : { lines, changed: true };
}
