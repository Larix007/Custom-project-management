// The rules of the history (architecture § 8 bis A): which gestures wrote the
// same fields (an undo out of order is safe only without such a conflict),
// how rapid edits of one cell merge into one entry, how the transactions of
// one use case become one entry, and how a capped history lets its oldest
// entries go into a checkpoint. Pure functions over history entries.
import type { HistoryCheckpoint, HistoryEntry, GestureInfo, MetaChange, Rec, RecChange } from '../model/records';
import type { ConstraintHost } from './host';
import { DELETION_MARKS, changedFields } from './undo';
import { sameValue } from './values';

type Schema = ConstraintHost['schema'];

/** What a gesture wrote on one record: the whole of it (created, removed, deleted, restored) or some fields. */
interface Touch {
  whole: boolean;
  fields: Set<string>;
}

/** What an entry wrote: records by "entity\0id", metadata keys, and the records it created. */
export interface Footprint {
  records: Map<string, Touch>;
  meta: Set<string>;
  created: Map<string, { entity: string; id: string }>;
}

const recordKey = (entity: string, id: string): string => `${entity}\u0000${id}`;

export function footprint(schema: Schema, entry: HistoryEntry): Footprint {
  const print: Footprint = { records: new Map(), meta: new Set((entry.meta ?? []).map((change) => change.key)), created: new Map() };
  for (const change of entry.changes) {
    const key = recordKey(change.entity, change.id);
    const touch = print.records.get(key) ?? { whole: false, fields: new Set<string>() };
    const info = schema.info(change.entity);
    if (!change.before || !change.after || !info) {
      touch.whole = true;
      if (!change.before) print.created.set(key, { entity: change.entity, id: change.id });
    } else {
      for (const field of changedFields(info, change.before, change.after)) {
        // A deletion or a restoration concerns every field of the record.
        if (DELETION_MARKS.includes(field)) touch.whole = true;
        touch.fields.add(field);
      }
    }
    print.records.set(key, touch);
  }
  return print;
}

function refersTo(value: unknown, id: string): boolean {
  return value === id || (Array.isArray(value) && value.includes(id));
}

/** True when `other` points at a record `print` created: removing that record would orphan the link. */
function linksToCreated(schema: Schema, print: Footprint, other: HistoryEntry): boolean {
  for (const created of print.created.values()) {
    const referrers = schema.info(created.entity)?.referrers ?? [];
    for (const change of other.changes) {
      if (!change.after) continue;
      for (const referrer of referrers) {
        if (referrer.entity !== change.entity) continue;
        const field = referrer.field.key;
        if (refersTo(change.after[field], created.id) && !refersTo(change.before?.[field], created.id)) return true;
      }
    }
  }
  return false;
}

interface Printed {
  entry: HistoryEntry;
  print: Footprint;
}

/**
 * True when the two gestures wrote a same field (or record, or configuration
 * key), or when one links to a record the other created: neither can be
 * stepped without the other.
 */
export function conflicts(schema: Schema, a: HistoryEntry, b: HistoryEntry): boolean {
  return printsConflict(schema, { entry: a, print: footprint(schema, a) }, { entry: b, print: footprint(schema, b) });
}

function printsConflict(schema: Schema, a: Printed, b: Printed): boolean {
  for (const key of b.print.meta) if (a.print.meta.has(key)) return true;
  for (const [key, touch] of b.print.records) {
    const mine = a.print.records.get(key);
    if (!mine) continue;
    if (mine.whole || touch.whole) return true;
    for (const field of touch.fields) if (mine.fields.has(field)) return true;
  }
  return linksToCreated(schema, a.print, b.entry) || linksToCreated(schema, b.print, a.entry);
}

/**
 * The positions of the entries that must be undone (or redone) with the one at
 * `index`, itself aside: every entry after it in the list that conflicts with
 * it, or with one of those in turn. In the undo list "after" means made later;
 * in the redo list, undone later.
 */
export function blockersOf(schema: Schema, entries: readonly HistoryEntry[], index: number): number[] {
  const target = entries[index];
  if (!target) return [];
  const chain: Printed[] = [{ entry: target, print: footprint(schema, target) }];
  const blockers: number[] = [];
  for (let position = index + 1; position < entries.length; position++) {
    const candidate: Printed = { entry: entries[position]!, print: footprint(schema, entries[position]!) };
    if (chain.some((member) => printsConflict(schema, member, candidate))) {
      chain.push(candidate);
      blockers.push(position);
    }
  }
  return blockers;
}

// ---- coalescing --------------------------------------------------------------

function instant(gesture: GestureInfo): number {
  return gesture.at ? Date.parse(gesture.at) : Number.NaN;
}

function cellEdit(schema: Schema, entry: HistoryEntry): { change: RecChange; fields: string[] } | null {
  if (entry.gesture.system || entry.gesture.coalesce === false || (entry.meta?.length ?? 0) > 0) return null;
  const change = entry.changes.length === 1 ? entry.changes[0]! : null;
  const info = change ? schema.info(change.entity) : undefined;
  if (!change || !info || !change.before || !change.after) return null;
  const fields = changedFields(info, change.before, change.after);
  if (fields.length === 0 || fields.some((field) => DELETION_MARKS.includes(field))) return null;
  return { change, fields: fields.sort() };
}

/**
 * The two entries as one when `next` edits again, within `windowMs`, the very
 * cell `previous` edited (same record, same fields, same user, same command,
 * nothing written in between); null when they stay two entries. Two commands
 * are two gestures however quick (a file attached, then detached: F-IMP-15).
 */
export function coalesced(schema: Schema, previous: HistoryEntry, next: HistoryEntry, windowMs: number): HistoryEntry | null {
  if (!(windowMs > 0) || previous.gesture.by !== next.gesture.by || previous.gesture.command !== next.gesture.command) return null;
  const elapsed = instant(next.gesture) - instant(previous.gesture);
  if (!(elapsed >= 0 && elapsed <= windowMs)) return null;
  const first = cellEdit(schema, previous);
  const second = cellEdit(schema, next);
  if (!first || !second) return null;
  if (first.change.entity !== second.change.entity || first.change.id !== second.change.id) return null;
  if (first.fields.join('\u0000') !== second.fields.join('\u0000')) return null;
  if (first.change.after!._v !== second.change.before!._v) return null;
  return {
    gesture: { ...next.gesture, id: previous.gesture.id, records: 1, merged: (previous.gesture.merged ?? 1) + 1 },
    changes: [{ ...first.change, after: second.change.after }],
  };
}

// ---- gesture groups ----------------------------------------------------------

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** The entries of the transactions of one use case as the changes of ONE entry: first "before", last "after". */
export function mergedChanges(entries: readonly HistoryEntry[]): { changes: RecChange[]; meta: MetaChange[] } {
  const records = new Map<string, { entity: string; id: string; before?: Rec; after?: Rec }>();
  const meta = new Map<string, MetaChange>();
  for (const entry of entries) {
    for (const change of entry.changes) {
      const key = recordKey(change.entity, change.id);
      const known = records.get(key);
      if (known) known.after = change.after;
      else records.set(key, { entity: change.entity, id: change.id, before: change.before, after: change.after });
    }
    for (const change of entry.meta ?? []) {
      const known = meta.get(change.key);
      if (known) known.after = change.after;
      else meta.set(change.key, { ...change });
    }
  }
  const changes: RecChange[] = [];
  for (const record of records.values()) {
    // Created then removed inside the group: nothing is left to undo.
    if (!record.before && !record.after) continue;
    const op = !record.before ? 'insert' : !record.after ? 'remove' : 'update';
    changes.push({ entity: record.entity, id: record.id, op, before: record.before, after: record.after });
  }
  return { changes, meta: Array.from(meta.values()).filter((change) => !sameJson(change.before, change.after)) };
}

// ---- compaction ----------------------------------------------------------------

/**
 * The entries a history capped at `limit` keeps, and the checkpoint that now
 * stands for the oldest ones: how many gestures and records, from when to when.
 */
export function compacted(
  entries: readonly HistoryEntry[], checkpoint: HistoryCheckpoint | undefined, limit: number,
): { entries: HistoryEntry[]; checkpoint: HistoryCheckpoint | undefined } {
  const excess = entries.length - Math.max(0, limit);
  if (!(excess > 0)) return { entries: entries.slice(), checkpoint };
  const gone = entries.slice(0, excess);
  const first = gone[0]!.gesture.at ?? '';
  const last = gone[gone.length - 1]!.gesture.at ?? '';
  return {
    entries: entries.slice(excess),
    checkpoint: {
      gestures: (checkpoint?.gestures ?? 0) + gone.reduce((sum, entry) => sum + (entry.gesture.merged ?? 1), 0),
      records: (checkpoint?.records ?? 0) + gone.reduce((sum, entry) => sum + (entry.gesture.records ?? entry.changes.length), 0),
      from: checkpoint?.from || first,
      to: last || checkpoint?.to || '',
    },
  };
}

/** What an entry weighs in the history: the record changes and the configuration values it keeps, 1 at least. */
export function entryWeight(entry: HistoryEntry): number {
  return Math.max(1, entry.changes.length + (entry.meta?.length ?? 0));
}

/** Once the size is passed, the history is folded down to this share of it: a compaction is not paid at every gesture. */
export const COMPACT_TO = 0.8;

/**
 * The entries a history capped at `maxWeight` record changes keeps. Nothing moves while the size is
 * respected; once it is passed, the oldest entries are folded into the checkpoint until the rest weighs
 * `COMPACT_TO` of the size at most. The most recent entry is always kept, whatever it weighs: the gesture
 * just made can be undone.
 */
export function compactedToWeight(
  entries: readonly HistoryEntry[], checkpoint: HistoryCheckpoint | undefined, maxWeight: number,
): { entries: HistoryEntry[]; checkpoint: HistoryCheckpoint | undefined } {
  if (!(maxWeight > 0) || !Number.isFinite(maxWeight)) return { entries: entries.slice(), checkpoint };
  let weight = entries.reduce((sum, entry) => sum + entryWeight(entry), 0);
  if (weight <= maxWeight) return { entries: entries.slice(), checkpoint };
  let gone = 0;
  while (gone < entries.length - 1 && weight > maxWeight * COMPACT_TO) weight -= entryWeight(entries[gone++]!);
  return compacted(entries, checkpoint, entries.length - gone);
}

/** Why the journaled metadata of an entry cannot be stepped, "" when it can: the value must be as the gesture left it. */
export function metaProblem(current: Record<string, unknown>, entry: HistoryEntry, direction: 'undo' | 'redo'): string {
  for (const change of entry.meta ?? []) {
    const expected = direction === 'undo' ? change.after : change.before;
    if (!sameJson(current[change.key], expected) && !sameValue(current[change.key], expected)) {
      return 'the configuration has changed since';
    }
  }
  return '';
}
