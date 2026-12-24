// "Verify configuration": what the data says against its own schema, with the
// fix the engine can propose for each finding. The relations are those of the
// schema (every reference field), not a fixed list of tables: the generic
// form of Set_Rules.Relations (R-CFG-35) and of the order checks (R-CFG-21, R-CFG-32).
import { isEmptyValue } from '../data/values';
import type { Reader, ListLookup } from '../model/reading';
import type { EntityDef } from '../model/schema';
import { needsRenumbering, orderBySort, sortFieldOf } from '../records/listing';
import { normalizeWith, textOf } from '../util/text';

export type CheckFix =
  /** Empty the field of the record (a reference to nothing). */
  | { kind: 'clear'; entity: string; id: string; field: string }
  /** Give the ordered list clean orders 10, 20, 30… in its present order. */
  | { kind: 'renumber'; entity: string; field: string }
  /** Offer the first value of the list again. */
  | { kind: 'activate'; list: string; value: string };

export type CheckCode = 'BROKEN_REFERENCE' | 'UNKNOWN_VALUE' | 'TIED_ORDER' | 'NO_ACTIVE_VALUE' | 'DUPLICATE_KEY' | 'MISSING_REQUIRED';

export interface CheckIssue {
  code: CheckCode;
  entity?: string;
  id?: string;
  field?: string;
  list?: string;
  /** What the sentence of the finding names. */
  params: Record<string, unknown>;
  fix?: CheckFix;
}

export interface CheckReport { issues: CheckIssue[]; /** Records read, by entity. */ checked: number }

const living = (reader: Reader, def: EntityDef) => reader.table(def.key).all().filter((rec) => !reader.isHidden(def.key, rec.id));

/** Child -> parent: a reference that names a record that does not exist (a deleted one still exists). */
export function referenceIssues(reader: Reader, schema: readonly EntityDef[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const def of schema) {
    const fields = def.fields.filter((field) => (field.kind === 'ref' || field.kind === 'multiref') && field.ref !== undefined);
    if (fields.length === 0) continue;
    for (const rec of living(reader, def)) {
      for (const field of fields) {
        const value = rec[field.key];
        if (isEmptyValue(value)) continue;
        const missing = (Array.isArray(value) ? value : [value]).filter((id) => typeof id !== 'string' || reader.table(field.ref!).get(id) === undefined);
        if (missing.length === 0) continue;
        issues.push({
          code: 'BROKEN_REFERENCE', entity: def.key, id: rec.id, field: field.key,
          params: { entity: def.label, field: field.label, value: missing.map(textOf).join(', '), target: reader.entityDef(field.ref!)?.label ?? field.ref },
          fix: field.required ? undefined : { kind: 'clear', entity: def.key, id: rec.id, field: field.key },
        });
      }
    }
  }
  return issues;
}

/** A value a closed list does not hold, and a list that offers nothing. */
export function listIssues(reader: Reader, schema: readonly EntityDef[], lists: ListLookup, listIds: readonly string[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const listId of listIds) {
    const values = lists.values(listId);
    if (values.length > 0 && !values.some((value) => value.active)) {
      issues.push({ code: 'NO_ACTIVE_VALUE', list: listId, params: { list: lists.def(listId)?.label ?? listId }, fix: { kind: 'activate', list: listId, value: values[0]!.value } });
    }
  }
  for (const def of schema) {
    const fields = def.fields.filter((field) => (field.kind === 'list' || field.kind === 'multilist') && field.list !== undefined && lists.def(field.list)?.strict !== false);
    if (fields.length === 0) continue;
    for (const rec of living(reader, def)) {
      for (const field of fields) {
        const value = rec[field.key];
        if (isEmptyValue(value)) continue;
        const unknown = (Array.isArray(value) ? value : [value]).filter((item) => lists.resolve(field.list!, item) === undefined);
        if (unknown.length === 0) continue;
        issues.push({
          code: 'UNKNOWN_VALUE', entity: def.key, id: rec.id, field: field.key, list: field.list,
          params: { entity: def.label, field: field.label, value: unknown.map(textOf).join(', '), list: lists.def(field.list!)?.label ?? field.list },
          fix: field.required ? undefined : { kind: 'clear', entity: def.key, id: rec.id, field: field.key },
        });
      }
    }
  }
  return issues;
}

/** An ordered list where an order is empty or shared (renumbered 10, 20, 30… by the fix). */
export function orderIssues(reader: Reader, schema: readonly EntityDef[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const def of schema) {
    const sort = sortFieldOf(def);
    // A list ordered inside a parent keeps one sequence per parent: only flat lists are judged here.
    if (!sort || def.parent !== undefined || def.class === 'system' || def.key.startsWith('_')) continue;
    const recs = living(reader, def);
    if (recs.length > 1 && needsRenumbering(recs, sort.key)) {
      issues.push({ code: 'TIED_ORDER', entity: def.key, field: sort.key, params: { entity: def.label, field: sort.label }, fix: { kind: 'renumber', entity: def.key, field: sort.key } });
    }
  }
  return issues;
}

/** Two living records that share a business key, and a required value that is missing. */
export function keyIssues(reader: Reader, schema: readonly EntityDef[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const def of schema) {
    const recs = living(reader, def);
    const key = def.businessKey ?? [];
    if (key.length > 0) {
      const seen = new Map<string, string>();
      for (const rec of recs) {
        const parts = key.map((name) => normalizeWith(rec[name], def.fields.find((field) => field.key === name)?.normalize ?? 'code'));
        if (parts.every((part) => part === '')) continue;
        const text = parts.join('|');
        if (seen.has(text)) issues.push({ code: 'DUPLICATE_KEY', entity: def.key, id: rec.id, params: { entity: def.label, value: key.map((name) => textOf(rec[name])).join(' | ') } });
        else seen.set(text, rec.id);
      }
    }
    for (const field of def.fields.filter((candidate) => candidate.required && !candidate.readOnly && candidate.derived === undefined && candidate.default === undefined)) {
      for (const rec of recs) {
        if (isEmptyValue(rec[field.key])) issues.push({ code: 'MISSING_REQUIRED', entity: def.key, id: rec.id, field: field.key, params: { entity: def.label, field: field.label } });
      }
    }
  }
  return issues;
}

/** The whole verification, in a stable order: relations, lists, orders, keys. */
export function verifyConfiguration(reader: Reader, schema: readonly EntityDef[], lists: ListLookup, listIds: readonly string[]): CheckReport {
  const issues = [...referenceIssues(reader, schema), ...listIssues(reader, schema, lists, listIds), ...orderIssues(reader, schema), ...keyIssues(reader, schema)];
  return { issues, checked: schema.reduce((sum, def) => sum + reader.table(def.key).count(), 0) };
}

/** The clean orders a renumbering gives, in the present order of the list. */
export function renumbered(reader: Reader, def: EntityDef, field: string, step = 10): { id: string; order: number }[] {
  return orderBySort(living(reader, def), field).map((rec, index) => ({ id: rec.id, order: (index + 1) * step })).filter((row) => reader.table(def.key).get(row.id)?.[field] !== row.order);
}
