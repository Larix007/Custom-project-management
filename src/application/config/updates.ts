// Numbered, idempotent updates of the delivered data (R-APP-57..61). An
// update ADDS what is missing and corrects a delivered value only while it is
// still as delivered: what the team changed is never rewritten.
import { LIST_VALUE_ENTITY, META } from '../../domain/model/kernel';
import type { ConfigPack, PackUpdate, PackUpdateOp } from '../../domain/model/pack';
import { isRefusalError, RefusalError, type GestureInfo } from '../../domain/model/records';
import type { ListDef } from '../../domain/model/schema';
import type { GestureNamer, SettingsService } from '../ports/services';
import type { Store, Writer } from '../ports/store';
import { matchValue } from '../../domain/lists/rules';
import { readListValues, seedList } from '../lists/service';
import { sameValue } from '../../domain/data/values';
import { normalizeCode } from '../../domain/util/text';
import { updateRegistryProblem } from '../../domain/config/effective-pack';

/** A procedure registered by the pack's code for a `custom` operation; returns what it did, as labels. */
export type UpdateHandler = (w: Writer, args: Record<string, unknown>) => string[];

const installed = new WeakMap<object, Map<string, UpdateHandler>>();

/**
 * A feature installs, for one workspace, a procedure the packs may name in a `custom` operation (F-CFG-41):
 * it runs wherever the updates of that workspace run, the handlers handed by the caller coming first.
 */
export function installUpdateHandler(store: Store, name: string, handler: UpdateHandler): void {
  const known = installed.get(store) ?? new Map<string, UpdateHandler>();
  known.set(name, handler);
  installed.set(store, known);
}

export interface UpdateContext {
  store: Store;
  pack: ConfigPack;
  settings: SettingsService;
  handlers?: Record<string, UpdateHandler>;
  /** How the updates are named in the history. */
  name?: GestureNamer;
  /** Application log (R-APP-60). */
  log?: (level: 'INFO' | 'WARN', message: string) => void;
}

export interface UpdateOptions {
  /** Runs every update whatever the counter: creation of a workspace, reset with restoration (R-APP-59). */
  fromZero?: boolean;
  /** False when the workspace is not at the schema of the engine: the updates wait. */
  schemaCurrent?: boolean;
}

export interface UpdateReport {
  /** Numbers of the updates done by this run. */
  done: number[];
  /** What the updates did; empty when there was nothing to do. */
  labels: string[];
  /** Labels starting with "WARNING": shown to the user (R-APP-61). */
  warnings: string[];
  /** Delivered values the team changed, left as they are. */
  kept: string[];
  /** Why nothing ran (read-only, schema), when it is so. */
  deferred?: string;
  failed?: { number: number; problem: string };
  /** "Workspace data updated: a, b." or "" when nothing was done. */
  summary: string;
}

interface OpOutcome {
  labels: string[];
  kept: string[];
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function runOp(w: Writer, op: PackUpdateOp, ctx: UpdateContext): OpOutcome {
  const out: OpOutcome = { labels: [], kept: [] };
  switch (op.op) {
    case 'addMissing': {
      const def = w.entityDef(op.entity);
      if (!def) throw new Error(`unknown entity '${op.entity}'`);
      let added = 0;
      for (const record of op.records) {
        const key: Record<string, unknown> = {};
        for (const field of op.match) key[field] = record[field];
        // Recognised by code or name, case aside; a deleted record still holds its place.
        if (w.table(op.entity).byKey(key, { includeDeleted: true })) continue;
        w.insert(op.entity, record);
        added += 1;
      }
      if (added > 0) out.labels.push(op.label ?? `${plural(added, def.label, def.labelPlural)} added`);
      break;
    }
    case 'addListValues': {
      const def: ListDef | undefined = ctx.pack.lists.find((l) => normalizeCode(l.id) === normalizeCode(op.list));
      if (!def) throw new Error(`unknown list '${op.list}'`);
      seedList(w, def);
      const current = readListValues(w, def, def.id);
      let sort = current.reduce((highest, item) => Math.max(highest, item.sort), 0);
      let added = 0;
      for (const value of op.values) {
        if (matchValue(value.value, current)) continue;
        sort += 10;
        w.insert(LIST_VALUE_ENTITY, {
          list: def.id, value: value.value, label: value.label ?? null, active: value.active !== false, sort,
          roles: value.roles ?? [], color: value.color ?? null, aliases: value.aliases ?? null, note: value.note ?? null,
        });
        added += 1;
      }
      if (added > 0) out.labels.push(op.label ?? `${def.label}: ${plural(added, 'value', 'values')} added`);
      break;
    }
    case 'fixDelivered': {
      const def = w.entityDef(op.entity);
      if (!def) throw new Error(`unknown entity '${op.entity}'`);
      const rec = w.table(op.entity).byKey(op.match);
      if (!rec || sameValue(rec[op.field], op.to)) break;
      const fieldLabel = def.fields.find((f) => f.key === op.field)?.label ?? op.field;
      if (op.from.some((delivered) => sameValue(rec[op.field], delivered))) {
        w.update(op.entity, rec.id, { [op.field]: op.to });
        out.labels.push(op.label ?? `${def.label} ${Object.values(op.match).join(' / ')}: ${fieldLabel} corrected`);
      } else {
        out.kept.push(`${def.label} ${Object.values(op.match).join(' / ')}: ${fieldLabel} was changed, left as it is`);
      }
      break;
    }
    case 'removeDelivered': {
      const def = w.entityDef(op.entity);
      if (!def) throw new Error(`unknown entity '${op.entity}'`);
      const rec = w.table(op.entity).byKey(op.match);
      if (!rec) break;
      const untouched = Object.entries(op.asDelivered).every(([field, value]) => sameValue(rec[field], value));
      if (untouched) {
        w.remove(op.entity, rec.id, { purge: true });
        out.labels.push(op.label ?? `${def.label} ${Object.values(op.match).join(' / ')} removed`);
      } else {
        out.kept.push(`${def.label} ${Object.values(op.match).join(' / ')} was changed, left as it is`);
      }
      break;
    }
    case 'setSettingIfUnset': {
      if (!ctx.settings.isStored(op.key)) {
        // Joins the transaction of the update: rolled back with it.
        const written = ctx.settings.set(op.key, op.value);
        if (!written.ok) throw new RefusalError(written.refusal);
        if (op.label) out.labels.push(op.label);
      }
      break;
    }
    case 'custom': {
      const handler = ctx.handlers?.[op.handler] ?? installed.get(ctx.store)?.get(op.handler);
      if (!handler) throw new Error(`unknown procedure '${op.handler}'`);
      out.labels.push(...handler(w, op.args ?? {}));
      break;
    }
  }
  return out;
}

function summaryOf(labels: readonly string[]): string {
  return labels.length === 0 ? '' : `Workspace data updated: ${labels.join(', ')}.`;
}

/**
 * Runs the updates this workspace has not received yet, in order. Each one
 * is atomic: its rows are committed, THEN its counter; a failure rolls its
 * rows back, leaves the counter, and the next ones wait (R-APP-60).
 */
export function runPackUpdates(ctx: UpdateContext, options: UpdateOptions = {}): UpdateReport {
  const report: UpdateReport = { done: [], labels: [], warnings: [], kept: [], summary: '' };
  const log = ctx.log ?? (() => undefined);
  const registry = updateRegistryProblem(ctx.pack);
  if (registry) {
    report.deferred = `wrong registry (${registry})`;
    log('WARN', `Pack updates not run: wrong registry (${registry})`);
    return report;
  }
  const readOnly = ctx.store.readOnly();
  const refusal = readOnly.on
    ? 'the workspace is read-only'
    : options.schemaCurrent === false ? 'the workspace schema is not the schema of this application' : '';
  const stored = ctx.store.getMeta<number>(META.packUpdateDone);
  const counter = options.fromZero ? 0 : typeof stored === 'number' ? stored : 0;
  const pending: PackUpdate[] = ctx.pack.updates.filter((update) => update.number > counter);
  if (pending.length === 0) return report;
  if (refusal) {
    report.deferred = refusal;
    log('INFO', `Pack updates left for the next opening: ${refusal}`);
    return report;
  }
  for (const update of pending) {
    // A system entry of the history: listed, undone from the panel only (§ 8 bis A).
    const fallback = `Pack update ${update.number}`;
    const gesture: GestureInfo = {
      label: ctx.name?.('gesture.packUpdate', fallback, { number: update.number, description: update.description }) ?? fallback,
      system: true,
    };
    const labels: string[] = [];
    const kept: string[] = [];
    let problem = '';
    try {
      ctx.store.tx(gesture, (w) => {
        for (const op of update.ops) {
          const outcome = runOp(w, op, ctx);
          labels.push(...outcome.labels);
          kept.push(...outcome.kept);
        }
      });
    } catch (error) {
      problem = isRefusalError(error) ? error.refusal.message : error instanceof Error ? error.message : String(error);
    }
    if (problem) {
      report.failed = { number: update.number, problem };
      log('WARN', `Pack update ${update.number} (${update.description}) not done: ${problem.replace(/\.$/, '')}. ` +
        'It and the next ones wait for the next opening.');
      break;
    }
    // The counter is committed after the rows: a cut between the two only replays the update.
    ctx.store.setMeta(META.packUpdateDone, Math.max(update.number, typeof stored === 'number' ? stored : 0));
    report.done.push(update.number);
    report.labels.push(...labels);
    report.kept.push(...kept);
    for (const line of kept) log('INFO', `Pack update ${update.number}: ${line}`);
    log('INFO', `Pack update ${update.number} done (${update.description}): ` +
      (labels.length > 0 ? labels.join(', ') : 'nothing to do'));
  }
  report.warnings = report.labels.filter((label) => label.startsWith('WARNING'));
  report.summary = summaryOf(report.labels);
  return report;
}
