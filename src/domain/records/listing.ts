// What a list of records shows: text filter, "N / M item(s)" counter, manual
// order, tree order of recursive records, the derived "Used" count
// (F-CFG-01, R-CFG-21, R-CFG-22).
import type { Rec } from '../model/records';
import type { EntityDef, FieldDef } from '../model/schema';
import type { Reader } from '../model/reading';
import { isEmptyValue } from '../data/values';
import { stripAccents } from '../util/text';

/** Case and accents aside: how a filter text is compared. */
export function foldText(text: string): string {
  return stripAccents(text).toLowerCase().trim();
}

/** The rows whose shown texts contain every word of the filter. */
export function filterByText<T>(rows: readonly T[], filter: string, textsOf: (row: T) => readonly string[]): T[] {
  const words = foldText(filter).split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return rows.slice();
  return rows.filter((row) => {
    const hay = foldText(textsOf(row).join('\u0001'));
    return words.every((word) => hay.includes(word));
  });
}

/** "12 item(s)" when everything is shown, "5 / 12 item(s)" under a filter (F-CFG-01). */
export function counterText(shown: number, total: number, noun = 'item(s)'): string {
  return shown === total ? `${total} ${noun}` : `${shown} / ${total} ${noun}`;
}

/** The field that carries the manual order of an entity, if it has one. */
export function sortFieldOf(def: EntityDef): FieldDef | undefined {
  const named = def.options?.sortField;
  const key = typeof named === 'string' ? named : 'sort';
  const field = def.fields.find((f) => f.key === key);
  return field && (field.kind === 'integer' || field.kind === 'number') ? field : undefined;
}

/** The field through which a record points to a parent of its own entity (recursive sub-items). */
export function selfParentField(def: EntityDef): string | undefined {
  const links = !def.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
  return links.find((link) => link.entity === def.key)?.field;
}

/**
 * R-CFG-31: the order a list shows its rows in. An entity may name a chain of references in
 * `options.rankBy` (the type of an item, then the stage of that type): its rows are shown by the rank
 * the record at the end of the chain has in its own list, then in their own order; a row whose chain
 * ends nowhere comes last. Without the option: the manual order alone.
 */
export function displayOrder<T extends Rec>(reader: Reader, def: EntityDef, recs: readonly T[]): T[] {
  const own = orderBySort(recs, sortFieldOf(def)?.key);
  const path = Array.isArray(def.options?.rankBy) ? (def.options.rankBy as unknown[]).filter((key): key is string => typeof key === 'string') : [];
  if (path.length === 0) return own;
  const ranks = new Map<string, Map<string, number>>();
  const ranksOf = (entity: string): Map<string, number> => {
    let found = ranks.get(entity);
    if (!found) {
      const target = reader.entityDef(entity);
      const listed = target ? orderBySort(reader.table(entity).all().filter((rec) => !reader.isHidden(entity, rec.id)), sortFieldOf(target)?.key) : [];
      found = new Map(listed.map((rec, index) => [rec.id, index + 1]));
      ranks.set(entity, found);
    }
    return found;
  };
  const rankOf = (rec: Rec): number => {
    let current: Rec | undefined = rec;
    let currentDef: EntityDef | undefined = def;
    let entity = def.key;
    for (const key of path) {
      const field: FieldDef | undefined = currentDef?.fields.find((candidate) => candidate.key === key);
      const id: unknown = current?.[key];
      if (!field?.ref || typeof id !== 'string' || id === '') return Number.POSITIVE_INFINITY;
      entity = field.ref;
      currentDef = reader.entityDef(entity);
      current = reader.table(entity).get(id);
      if (!current) return Number.POSITIVE_INFINITY;
    }
    return ranksOf(entity).get(current!.id) ?? Number.POSITIVE_INFINITY;
  };
  const compare = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);
  return own.map((rec, index) => ({ rec, index, rank: rankOf(rec) }))
    .sort((a, b) => compare(a.rank, b.rank) || a.index - b.index)
    .map((item) => item.rec);
}

/** Stable numeric order, records without an order last (R-CFG-21). */
export function orderBySort<T extends Rec>(recs: readonly T[], sortField: string | undefined): T[] {
  if (!sortField) return recs.slice();
  const rank = (rec: T): number => (typeof rec[sortField] === 'number' ? (rec[sortField] as number) : Number.POSITIVE_INFINITY);
  return recs.map((rec, index) => ({ rec, index }))
    .sort((a, b) => (rank(a.rec) - rank(b.rec) || a.index - b.index))
    .map((item) => item.rec);
}

/** True when an order is empty or shared by two records: the list is renumbered before a move (R-CFG-21). */
export function needsRenumbering(recs: readonly Rec[], sortField: string): boolean {
  const seen = new Set<number>();
  for (const rec of recs) {
    const value = rec[sortField];
    if (typeof value !== 'number' || seen.has(value)) return true;
    seen.add(value);
  }
  return false;
}

export interface TreeRow<T extends Rec = Rec> {
  rec: T;
  depth: number;
  hasChildren: boolean;
}

/**
 * Parents first, each followed by its descendants, in the order given.
 * A record whose parent is not in the list (filtered out, deleted) is shown
 * at the root; a loop of parents never hangs the listing.
 */
export function treeRows<T extends Rec>(recs: readonly T[], parentField: string | undefined): TreeRow<T>[] {
  if (!parentField) return recs.map((rec) => ({ rec, depth: 0, hasChildren: false }));
  const ids = new Set(recs.map((rec) => rec.id));
  const children = new Map<string, T[]>();
  const roots: T[] = [];
  for (const rec of recs) {
    const parent = rec[parentField];
    if (typeof parent === 'string' && parent !== rec.id && ids.has(parent)) {
      const list = children.get(parent);
      if (list) list.push(rec);
      else children.set(parent, [rec]);
    } else {
      roots.push(rec);
    }
  }
  const rows: TreeRow<T>[] = [];
  const seen = new Set<string>();
  const visit = (rec: T, depth: number): void => {
    if (seen.has(rec.id)) return;
    seen.add(rec.id);
    const own = children.get(rec.id) ?? [];
    rows.push({ rec, depth, hasChildren: own.length > 0 });
    for (const child of own) visit(child, depth + 1);
  };
  for (const root of roots) visit(root, 0);
  // Records caught in a loop of parents are still listed.
  for (const rec of recs) if (!seen.has(rec.id)) visit(rec, 0);
  return rows;
}

/** Depth of a record under its ancestors of the same entity (0 at the root). */
export function depthOf(reader: Reader, def: EntityDef, id: string): number {
  const parentField = selfParentField(def);
  if (!parentField) return 0;
  const table = reader.table(def.key);
  const seen = new Set<string>([id]);
  let depth = 0;
  let current = table.get(id);
  while (current) {
    const parent = current[parentField];
    if (typeof parent !== 'string' || parent.length === 0 || seen.has(parent)) break;
    seen.add(parent);
    depth += 1;
    current = table.get(parent);
  }
  return depth;
}

/**
 * The derived "Used" column (R-CFG-22): for each record of `entity`, the
 * number of LIVING records of other entities that reference it.
 */
export function usageCounts(reader: Reader, schema: readonly EntityDef[], entity: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const def of schema) {
    const fields = def.fields.filter((field) => (field.kind === 'ref' || field.kind === 'multiref') && field.ref === entity);
    if (fields.length === 0) continue;
    for (const rec of reader.table(def.key).all()) {
      if (reader.isHidden(def.key, rec.id)) continue;
      const targets = new Set<string>();
      for (const field of fields) {
        const value = rec[field.key];
        if (isEmptyValue(value)) continue;
        for (const id of Array.isArray(value) ? value : [value]) if (typeof id === 'string') targets.add(id);
      }
      if (def.key === entity) targets.delete(rec.id);
      for (const id of targets) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}
