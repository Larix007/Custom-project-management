// "Where used": which living records point to a record of a referential, and
// what replacing it everywhere would rewrite (merge of two values). Pure
// reading of the schema: every reference field of every entity is walked.
import { isEmptyValue } from '../data/values';
import type { Rec } from '../model/records';
import type { Reader } from '../model/reading';
import type { EntityDef, FieldDef } from '../model/schema';
import { listKey } from '../util/text';

/** The records of one entity that cite the target through one field. */
export interface UsageLine {
  entity: string;
  field: string;
  /** Ids of the living records that cite it. */
  ids: string[];
  /** How many soft-deleted records cite it too (they follow a replacement, R-CFG-03 keeps their keys). */
  hidden: number;
}

const cites = (value: unknown, id: string): boolean => (Array.isArray(value) ? value.includes(id) : value === id);

function refFields(def: EntityDef, target: string): FieldDef[] {
  // A derived reference (a facade recomputed at each write) follows its source: it is neither a use nor rewritten.
  return def.fields.filter((field) => (field.kind === 'ref' || field.kind === 'multiref') && field.ref === target && field.derived === undefined);
}

/** Every reference to the record `id` of `entity`, by citing entity and field, in schema order. */
export function whereUsed(reader: Reader, schema: readonly EntityDef[], entity: string, id: string): UsageLine[] {
  const lines: UsageLine[] = [];
  for (const def of schema) {
    for (const field of refFields(def, entity)) {
      const line: UsageLine = { entity: def.key, field: field.key, ids: [], hidden: 0 };
      for (const rec of reader.table(def.key).all({ includeDeleted: true })) {
        if (!cites(rec[field.key], id) || (def.key === entity && rec.id === id)) continue;
        if (reader.isHidden(def.key, rec.id)) line.hidden += 1;
        else line.ids.push(rec.id);
      }
      if (line.ids.length > 0 || line.hidden > 0) lines.push(line);
    }
  }
  return lines;
}

/** Every record that carries the value of a list, by entity and field (list and multi-list fields). */
export function whereValueUsed(reader: Reader, schema: readonly EntityDef[], listId: string, value: unknown): UsageLine[] {
  const wanted = listKey(value);
  const lines: UsageLine[] = [];
  if (wanted === '') return lines;
  for (const def of schema) {
    for (const field of def.fields.filter((candidate) => (candidate.kind === 'list' || candidate.kind === 'multilist') && candidate.list === listId)) {
      const line: UsageLine = { entity: def.key, field: field.key, ids: [], hidden: 0 };
      for (const rec of reader.table(def.key).all({ includeDeleted: true })) {
        const held = rec[field.key];
        if (isEmptyValue(held) || !(Array.isArray(held) ? held : [held]).some((item) => listKey(item) === wanted)) continue;
        if (reader.isHidden(def.key, rec.id)) line.hidden += 1;
        else line.ids.push(rec.id);
      }
      if (line.ids.length > 0 || line.hidden > 0) lines.push(line);
    }
  }
  return lines;
}

export const usageTotal = (lines: readonly UsageLine[]): number => lines.reduce((sum, line) => sum + line.ids.length, 0);

/** The value of a field once `from` is replaced by `to` (a multiple field keeps each target once). */
export function replacedValue(value: unknown, from: string, to: string, same: (a: unknown, b: unknown) => boolean = (a, b) => a === b): unknown {
  if (!Array.isArray(value)) return same(value, from) ? to : value;
  const next: unknown[] = [];
  for (const item of value) {
    const kept = same(item, from) ? to : item;
    if (!next.some((seen) => same(seen, kept))) next.push(kept);
  }
  return next;
}

/** One write of a replacement: the record and the fields that change. */
export interface ReplacementPatch { entity: string; id: string; patch: Record<string, unknown> }

/** What replacing record `from` by record `to` rewrites, deleted citing records included. */
export function replacementPatches(reader: Reader, schema: readonly EntityDef[], entity: string, from: string, to: string): ReplacementPatch[] {
  const patches = new Map<string, ReplacementPatch>();
  for (const def of schema) {
    for (const field of refFields(def, entity)) {
      for (const rec of reader.table(def.key).all({ includeDeleted: true }) as Rec[]) {
        if (!cites(rec[field.key], from) || (def.key === entity && (rec.id === from || rec.id === to))) continue;
        const key = `${def.key}|${rec.id}`;
        const entry = patches.get(key) ?? { entity: def.key, id: rec.id, patch: {} };
        entry.patch[field.key] = replacedValue(rec[field.key], from, to);
        patches.set(key, entry);
      }
    }
  }
  return [...patches.values()];
}
