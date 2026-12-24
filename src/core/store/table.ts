// One in-memory table: records by id, with indexes maintained at each write.
import type { Rec } from '../model/records';
import type { ReadOptions, Table } from '../model/services';
import { defaultNormalize, keyOfFields, type EntityInfo } from './schema-index';
import { normalizeWith } from '../util/text';

type KeyOf = (rec: Rec) => string | string[] | null;

interface Index {
  keyOf: KeyOf;
  map: Map<string, Set<string>>;
}

function keysOf(index: Index, rec: Rec): string[] {
  const key = index.keyOf(rec);
  if (key === null) return [];
  return Array.isArray(key) ? key : [key];
}

export function isDeleted(rec: Rec | undefined): boolean {
  return !!rec && typeof rec._deletedOn === 'string' && rec._deletedOn.length > 0;
}

export class TableImpl<T extends Rec = Rec> implements Table<T> {
  readonly entity: string;
  /** Undefined for a table the schema does not declare: kept and stored as it is. */
  info: EntityInfo | undefined;
  private readonly rows = new Map<string, Rec>();
  private readonly indexes = new Map<string, Index>();

  constructor(entity: string, info: EntityInfo | undefined) {
    this.entity = entity;
    this.info = info;
  }

  // ---- reads ---------------------------------------------------------------

  get(id: string): T | undefined {
    return this.rows.get(id) as T | undefined;
  }

  all(opts: ReadOptions = {}): T[] {
    const result: T[] = [];
    for (const rec of this.rows.values()) {
      if (opts.includeDeleted || !isDeleted(rec)) result.push(rec as T);
    }
    return result;
  }

  where(pred: (rec: T) => boolean, opts: ReadOptions = {}): T[] {
    return this.all(opts).filter(pred);
  }

  count(opts: ReadOptions = {}): number {
    if (opts.includeDeleted) return this.rows.size;
    let n = 0;
    for (const rec of this.rows.values()) if (!isDeleted(rec)) n += 1;
    return n;
  }

  find(field: string, value: unknown, opts: ReadOptions = {}): T[] {
    const def = this.info?.fields.get(field);
    const mode = def && (def.kind === 'ref' || def.kind === 'multiref') ? 'none' : defaultNormalize(def);
    const ids = this.lookup(`f:${field}`, (rec) => {
      const held = rec[field];
      if (held === null || held === undefined || held === '') return null;
      return Array.isArray(held) ? held.map((item) => normalizeWith(item, mode)) : normalizeWith(held, mode);
    }, normalizeWith(value, mode));
    return this.pick(ids, opts);
  }

  byKey(values: Record<string, unknown>, opts: ReadOptions = {}): T | undefined {
    const fields = Object.keys(values).sort();
    const info = this.info;
    const ids = this.lookup(`k:${fields.join(',')}`, (rec) => keyOfFields(info, fields, rec),
      keyOfFields(info, fields, values));
    const found = this.pick(ids, { includeDeleted: true });
    // A living record wins over a deleted one that holds the same key (R-DAT-09).
    return found.find((rec) => !isDeleted(rec)) ?? (opts.includeDeleted ? found[0] : undefined);
  }

  /** Ids of the records whose key under a named index is `key`. */
  lookup(name: string, keyOf: KeyOf, key: string): string[] {
    let index = this.indexes.get(name);
    if (!index) {
      index = { keyOf, map: new Map() };
      for (const rec of this.rows.values()) this.addTo(index, rec);
      this.indexes.set(name, index);
    }
    const ids = index.map.get(key);
    return ids ? Array.from(ids) : [];
  }

  private pick(ids: string[], opts: ReadOptions): T[] {
    const result: T[] = [];
    for (const id of ids) {
      const rec = this.rows.get(id);
      if (rec && (opts.includeDeleted || !isDeleted(rec))) result.push(rec as T);
    }
    return result;
  }

  // ---- writes (store only) ---------------------------------------------------

  put(rec: Rec): void {
    const previous = this.rows.get(rec.id);
    if (previous) for (const index of this.indexes.values()) this.removeFrom(index, previous);
    this.rows.set(rec.id, Object.freeze(rec));
    for (const index of this.indexes.values()) this.addTo(index, rec);
  }

  delete(id: string): void {
    const previous = this.rows.get(id);
    if (!previous) return;
    for (const index of this.indexes.values()) this.removeFrom(index, previous);
    this.rows.delete(id);
  }

  clear(): void {
    this.rows.clear();
    this.indexes.clear();
  }

  /** The schema changed: comparison forms may have changed with it. */
  rebind(info: EntityInfo | undefined): void {
    this.info = info;
    this.indexes.clear();
  }

  private addTo(index: Index, rec: Rec): void {
    for (const key of keysOf(index, rec)) {
      let ids = index.map.get(key);
      if (!ids) index.map.set(key, (ids = new Set()));
      ids.add(rec.id);
    }
  }

  private removeFrom(index: Index, rec: Rec): void {
    for (const key of keysOf(index, rec)) {
      const ids = index.map.get(key);
      if (!ids) continue;
      ids.delete(rec.id);
      if (ids.size === 0) index.map.delete(key);
    }
  }
}
