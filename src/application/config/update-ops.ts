// The operations of a pack update (R-APP-57..61), one record at a time: what
// each one writes, what it leaves because the team chose it, and which records
// of it can be left out when the rules of the store refuse them (R-IMP-75).
import { LIST_VALUE_ENTITY } from '../../domain/model/kernel';
import type { PackUpdateOp } from '../../domain/model/pack';
import { RefusalError, type Rec, type Refusal } from '../../domain/model/records';
import type { EntityDef, ListDef } from '../../domain/model/schema';
import { matchValue } from '../../domain/lists/rules';
import { sameValue } from '../../domain/data/values';
import { clean, normalizeCode, textOf } from '../../domain/util/text';
import { readListValues, seedList } from '../lists/service';
import { plainGestureNames } from '../ports/services';
import type { Writer } from '../ports/store';
import type { UpdateContext } from './updates';

/** What an operation did. A label that holds `{count}` is said once for all the operations that share it. */
export interface OpOutcome {
  labels: { text: string; one?: string; count: number }[];
  kept: string[];
}

/** One record of one operation: what is left out alone when it is refused. */
export interface UpdateStep { op: PackUpdateOp; record?: Record<string, unknown> }

export const stepsOf = (op: PackUpdateOp): UpdateStep[] => (op.op === 'addMissing' && op.records.length > 0 ? op.records.map((record) => ({ op, record })) : [{ op }]);

/** Compared as the Tracker compares a delivered value (Dom_ESyncList.RenameStep): a text by its code, case and spaces aside; another value as it is. */
function asDelivered(stored: unknown, delivered: unknown): boolean {
  if (typeof stored === 'string' && typeof delivered === 'string') return normalizeCode(stored) === normalizeCode(delivered);
  if (Array.isArray(stored) && Array.isArray(delivered)) return stored.length === delivered.length && stored.every((item, index) => asDelivered(item, delivered[index]));
  return sameValue(stored, delivered);
}

const isAlready = (stored: unknown, wanted: unknown): boolean => (typeof stored === 'string' && typeof wanted === 'string' ? clean(stored) === wanted : sameValue(stored, wanted));

const nameOf = (match: Record<string, unknown>): string => Object.values(match).join(' / ');
const fieldLabel = (def: EntityDef, key: string): string => def.fields.find((field) => field.key === key)?.label ?? key;

function required(w: Writer, entity: string): EntityDef {
  const def = w.entityDef(entity);
  if (!def) throw new Error(`unknown entity '${entity}'`);
  return def;
}

/** Runs one step; what it did is added to `out`. */
export function runStep(w: Writer, { op, record }: UpdateStep, ctx: UpdateContext, out: OpOutcome, custom: (name: string) => ((w: Writer, args: Record<string, unknown>) => string[]) | undefined): void {
  const say = ctx.name ?? plainGestureNames;
  const did = (text: string | undefined, key: string, fallback: string, params: Record<string, unknown>, one?: string): void => {
    const said = text ?? say(key, fallback, params);
    const same = out.labels.find((label) => label.text === said);
    if (same) same.count += 1;
    else out.labels.push({ text: said, ...(text === undefined && one !== undefined ? { one } : {}), count: 1 });
  };
  const leftAsIs = (def: EntityDef, match: Record<string, unknown>, field: string, rec: Rec): void => {
    if (op.op === 'fixDelivered' && op.wording && ctx.name) {
      out.kept.push(say(`${op.wording}.kept`, '', { label: def.label, name: nameOf(match), field: fieldLabel(def, field), from: clean(rec[field]), to: textOf(op.to) }));
      return;
    }
    const [label, name, of] = [def.label, nameOf(match), field === '' ? '' : `: ${fieldLabel(def, field)}`];
    out.kept.push(say('update.kept', `${label} ${name}${of} was changed, left as it is`, { label, name, field: of }));
  };
  switch (op.op) {
    case 'addMissing': {
      const def = required(w, op.entity);
      if (!record) return;
      const key: Record<string, unknown> = {};
      for (const field of op.match) key[field] = record[field];
      // Recognised by code or name, case aside; a deleted record still holds its place.
      if (w.table(op.entity).byKey(key, { includeDeleted: true })) return;
      w.insert(op.entity, record);
      did(op.label, `update.added`, `{count} ${def.labelPlural} added`, { labels: def.labelPlural, count: '{count}' },
        say('update.addedOne', `1 ${def.label} added`, { label: def.label }));
      return;
    }
    case 'addListValues': {
      const def: ListDef | undefined = ctx.pack.lists.find((l) => normalizeCode(l.id) === normalizeCode(op.list));
      if (!def) throw new Error(`unknown list '${op.list}'`);
      seedList(w, def);
      const current = readListValues(w, def, def.id);
      let sort = current.reduce((highest, item) => Math.max(highest, item.sort), 0);
      for (const value of op.values) {
        if (matchValue(value.value, current)) continue;
        sort += 10;
        w.insert(LIST_VALUE_ENTITY, {
          list: def.id, value: value.value, label: value.label ?? null, active: value.active !== false, sort,
          roles: value.roles ?? [], color: value.color ?? null, aliases: value.aliases ?? null, note: value.note ?? null,
        });
        did(op.label, 'update.valuesAdded', `${def.label}: {count} values added`, { label: def.label, count: '{count}' },
          say('update.valueAdded', `${def.label}: 1 value added`, { label: def.label }));
      }
      return;
    }
    case 'fixDelivered': {
      const def = required(w, op.entity);
      const rec = w.table(op.entity).byKey(op.match);
      if (!rec || isAlready(rec[op.field], op.to)) return;
      if (!op.from.some((delivered) => asDelivered(rec[op.field], delivered))) return leftAsIs(def, op.match, op.field, rec);
      w.update(op.entity, rec.id, { [op.field]: op.to });
      const params = { label: def.label, name: nameOf(op.match), field: fieldLabel(def, op.field) };
      if (op.wording && ctx.name) did(undefined, `${op.wording}.done`, '', { ...params, count: '{count}' });
      else did(op.label, 'update.corrected', `${params.label} ${params.name}: ${params.field} corrected`, params);
      return;
    }
    case 'removeDelivered': {
      const def = required(w, op.entity);
      const rec = w.table(op.entity).byKey(op.match);
      if (!rec) return;
      if (!Object.entries(op.asDelivered).every(([field, value]) => asDelivered(rec[field], value))) return leftAsIs(def, op.match, '', rec);
      w.remove(op.entity, rec.id, { purge: true });
      did(op.label, 'update.removed', `${def.label} ${nameOf(op.match)} removed`, { label: def.label, name: nameOf(op.match) });
      return;
    }
    case 'setSettingIfUnset': {
      if (ctx.settings.isStored(op.key)) return;
      // Joins the transaction of the update: rolled back with it.
      const written = ctx.settings.set(op.key, op.value);
      if (!written.ok) throw new RefusalError(written.refusal);
      if (op.label) did(op.label, '', '', {});
      return;
    }
    case 'custom': {
      const handler = custom(op.handler);
      if (!handler) throw new Error(`unknown procedure '${op.handler}'`);
      for (const text of handler(w, op.args ?? {})) out.labels.push({ text, count: 1 });
    }
  }
}

/** The labels as they are read: `{count}` filled, or the number of times something was done. */
export const labelsOf = (outcome: OpOutcome): string[] => outcome.labels.map((label) => (label.count === 1 && label.one !== undefined ? label.one : label.text).split('{count}').join(String(label.count)));

/**
 * Whether a refusal leaves one record out of its update, the rest going on (R-IMP-75, Set_ESyncUpdate.RenameTypes,
 * Set_DataUpdates.AddMissingTypes): a correction refused, or a delivered record whose place is taken. A record the pack
 * describes wrongly fails the update: nothing of it is kept.
 */
export const isLeftAlone = (step: UpdateStep, refusal: Refusal): boolean =>
  step.op.op === 'fixDelivered' || step.op.op === 'removeDelivered' || (step.op.op === 'addMissing' && (refusal.code === 'DUPLICATE' || refusal.code === 'DUPLICATE_ID'));

/** "Activity Type NNPO Placed: Activity Type Name not changed to 'Gate B': the name is taken." */
export function leftAloneText(w: { entityDef(entity: string): EntityDef | undefined; table(entity: string): { byKey(key: Record<string, unknown>): Rec | undefined; all(): Rec[] } }, step: UpdateStep, refusal: Refusal, ctx: UpdateContext): string {
  const say = ctx.name ?? plainGestureNames;
  const reason = refusal.message.replace(/\.$/, '');
  const { op, record } = step;
  if (op.op !== 'fixDelivered' && op.op !== 'removeDelivered' && op.op !== 'addMissing') return reason;
  const def = w.entityDef(op.entity);
  const label = def?.label ?? op.entity;
  if (op.op === 'fixDelivered') {
    const rec = w.table(op.entity).byKey(op.match);
    const params = { label, name: nameOf(op.match), field: def ? fieldLabel(def, op.field) : op.field, from: clean(rec?.[op.field]), to: textOf(op.to), reason };
    if (op.wording && ctx.name) {
      const holder = refusal.code === 'DUPLICATE' ? w.table(op.entity).all().find((other) => other.id !== rec?.id && normalizeCode(other[op.field]) === normalizeCode(op.to)) : undefined;
      return say(`${op.wording}.refused`, '', { ...params, reason: holder ? say(`${op.wording}.taken`, reason, { ...params, holder: clean(holder[op.field]) }) : reason });
    }
    return say('update.notCorrected', `${params.label} ${params.name}: ${params.field} '${params.from}' not changed to '${params.to}' (${reason})`, params);
  }
  const name = op.op === 'addMissing' ? op.match.map((field) => textOf(record?.[field])).join(' / ') : nameOf(op.match);
  return op.op === 'addMissing' ? say('update.notAdded', `${label} ${name} not added (${reason})`, { label, name, reason }) : say('update.notRemoved', `${label} ${name} not removed (${reason})`, { label, name, reason });
}
