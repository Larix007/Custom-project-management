// "Reset" (Tracker Set_Maintenance.Purge): the work data erased, the
// reference lists kept or restored to the delivered values, the settings that
// name work data forgotten. Here it is ONE gesture of the history, undone in
// one step, and the caller takes a restore point first: the Tracker emptied a
// copy and left the working file on disk (R-APP-48 to R-APP-52).
import { LIST_VALUE_ENTITY, SETTING_ENTITY } from '../../domain/model/kernel';
import { ok, type GestureInfo, type Result } from '../../domain/model/records';
import { relationsOf } from '../../domain/maintenance/integrity';
import { normalizeCode } from '../../domain/util/text';
import { resetPlan, type ResetOptions, type ResetPlan } from '../../domain/maintenance/reset';
import { runPackUpdates, type UpdateHandler } from '../config/updates';
import { cleanKey, seedKey } from './rebuild';
import type { GestureNamer, KernelServices } from '../ports/services';
import type { Store } from '../ports/store';

export interface ResetReport {
  plan: ResetPlan;
  /** Rows erased from the work tables. */
  erased: number;
  /** Stored settings removed. */
  forgotten: number;
  /** Reference rows written back from the delivered values. */
  restored: number;
  /** Stored values of the value lists removed: each list reads its delivered values again (R-APP-51). */
  listValues: number;
}

/** Children before parents: a table is emptied after those that cite it. */
export function emptyingOrder(store: Store, entities: readonly string[]): string[] {
  const wanted = new Set(entities);
  const relations = relationsOf(store.schema()).filter((relation) => wanted.has(relation.child) && wanted.has(relation.parent) && relation.child !== relation.parent);
  const order: string[] = [];
  const left = new Set(entities);
  while (left.size > 0) {
    // Ready: no table still to empty cites it.
    const ready = Array.from(left).filter((entity) => !relations.some((relation) => relation.parent === entity && left.has(relation.child)));
    const batch = ready.length > 0 ? ready : Array.from(left);
    for (const entity of batch) {
      order.push(entity);
      left.delete(entity);
    }
  }
  return order;
}

export interface ResetContext {
  services: Pick<KernelServices, 'store' | 'config' | 'settings'>;
  /** True: the reference lists go back to the delivered values. */
  restore: boolean;
  options?: ResetOptions;
  gesture: GestureInfo;
  handlers?: Record<string, UpdateHandler>;
  name?: GestureNamer;
  log?: (level: 'INFO' | 'WARN', message: string) => void;
}

export function previewReset(ctx: Pick<ResetContext, 'services' | 'restore' | 'options'>): ResetPlan {
  const { store, config } = ctx.services;
  const stored = store.entityDef(SETTING_ENTITY)
    ? Array.from(new Set(store.table(SETTING_ENTITY).all().map((row) => String((row as unknown as { key?: unknown }).key ?? ''))))
    : [];
  return resetPlan(store.schema(), config.pack().settings, stored, ctx.restore, ctx.options);
}

export function resetWorkspace(ctx: ResetContext): Result<ResetReport> {
  const { store, config, settings } = ctx.services;
  const plan = previewReset(ctx);
  const report: ResetReport = { plan, erased: 0, forgotten: 0, restored: 0, listValues: 0 };
  const forgotten = new Set(plan.forgotten.map((key) => key.toLowerCase()));
  const pack = config.delivered();
  let failure: Result<ResetReport> | null = null;
  store.group(ctx.gesture, () => {
    const emptied = store.tryTx(ctx.gesture, (w) => {
      for (const entity of emptyingOrder(store, plan.emptied)) {
        if (!w.entityDef(entity)) continue;
        for (const rec of w.table(entity).all({ includeDeleted: true })) {
          w.remove(entity, rec.id, { purge: true });
          report.erased += 1;
        }
      }
      // The settings first: a reference row a setting names (the default currency) can then go.
      if (w.entityDef(SETTING_ENTITY)) {
        for (const row of w.table(SETTING_ENTITY).all()) {
          if (!forgotten.has(String((row as unknown as { key?: unknown }).key ?? '').toLowerCase())) continue;
          w.remove(SETTING_ENTITY, row.id, { purge: true });
          report.forgotten += 1;
        }
      }
      if (!ctx.restore) return;
      // R-APP-51 (Set_Rules.REFERENCE_TABLES: tb_value_lists is emptied with the reference lists, then "written when
      // first opened"): what the team stored for a delivered list goes - values added, deactivated, renamed labels,
      // their order - and the list reads its delivered values again. A list the pack does not deliver is left alone.
      if (w.entityDef(LIST_VALUE_ENTITY)) {
        const lists = new Set(pack.lists.map((list) => normalizeCode(list.id)));
        for (const row of w.table(LIST_VALUE_ENTITY).all({ includeDeleted: true })) {
          if (!lists.has(normalizeCode(String((row as unknown as { list?: unknown }).list ?? '')))) continue;
          w.remove(LIST_VALUE_ENTITY, row.id, { purge: true });
          report.listValues += 1;
        }
      }
      // What the team added goes, children first; a delivered row goes back to its delivered values and keeps its id.
      const delivered = new Map<string, Map<string, Record<string, unknown>>>();
      const keyOf = (entity: string, row: Record<string, unknown>): string | null => {
        const key = seedKey(store, entity, row);
        return key ? key.map((field) => cleanKey(row[field])).join('|') : null;
      };
      for (const entity of plan.restored) {
        const rows = new Map<string, Record<string, unknown>>();
        for (const row of pack.seeds[entity] ?? []) {
          if (typeof row !== 'object' || row === null) continue;
          const key = keyOf(entity, row as Record<string, unknown>);
          if (key !== null) rows.set(key, row as Record<string, unknown>);
        }
        delivered.set(entity, rows);
      }
      const matchOf = (entity: string, rec: Record<string, unknown>): Record<string, unknown> | undefined => {
        const rows = delivered.get(entity)!;
        if (rows.has(cleanKey(rec.id))) return rows.get(cleanKey(rec.id));
        const business = store.entityDef(entity)?.businessKey ?? [];
        return business.length > 0 ? rows.get(business.map((field) => cleanKey(rec[field])).join('|')) : undefined;
      };
      for (const entity of emptyingOrder(store, plan.restored)) {
        if (!w.entityDef(entity)) continue;
        for (const rec of w.table(entity).all({ includeDeleted: true })) {
          if (!matchOf(entity, rec)) w.remove(entity, rec.id, { purge: true });
        }
      }
      for (const entity of [...emptyingOrder(store, plan.restored)].reverse()) {
        const def = w.entityDef(entity);
        if (!def) continue;
        const seen = new Set<Record<string, unknown>>();
        for (const rec of w.table(entity).all({ includeDeleted: true })) {
          const row = matchOf(entity, rec)!;
          seen.add(row);
          const patch: Record<string, unknown> = {};
          for (const field of def.fields) {
            if (typeof field.derived === 'string') continue;
            patch[field.key] = field.key in row ? row[field.key] : field.default ?? null;
          }
          if (rec._deletedBatch !== undefined || rec._deletedOn !== undefined) {
            w.remove(entity, rec.id, { purge: true });
            w.insert(entity, { ...row, id: rec.id });
          } else w.update(entity, rec.id, patch);
          report.restored += 1;
        }
        for (const row of delivered.get(entity)!.values()) {
          if (seen.has(row)) continue;
          w.insert(entity, row);
          report.restored += 1;
        }
      }
    });
    if (!emptied.ok) {
      failure = emptied;
      return;
    }
    if (ctx.restore) runPackUpdates({ store, pack, settings, handlers: ctx.handlers, name: ctx.name, log: ctx.log }, { fromZero: true });
  });
  if (failure) return failure;
  ctx.log?.('INFO', `Reset: ${report.erased} row(s) erased, ${report.forgotten} setting(s) forgotten, ${report.restored} reference row(s) restored`);
  return ok(report);
}
