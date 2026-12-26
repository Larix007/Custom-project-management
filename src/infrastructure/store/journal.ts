// The journal of the store (architecture § 8 bis A): the gestures that can be
// undone and redone, kept without a cap unless a limit is set (the oldest then
// go into a checkpoint), rapid edits of one cell merged into one entry, the
// transactions of one use case grouped into one entry. The rules themselves
// are the pure functions of domain/data/history.
import { coalesced, compacted, compactedToWeight, mergedChanges } from '../../domain/data/history';
import { DEFAULT_UNDO_LIMIT, type UndoEntry } from '../../domain/data/undo';
import type { GestureInfo, History, HistoryCheckpoint, MetaChange, RecChange } from '../../domain/model/records';
import type { Core } from './core';

interface OpenGroup {
  gesture: GestureInfo & { id: string };
  entries: UndoEntry[];
  /** Groups opened inside this one: they join it. */
  depth: number;
}

function readableEntries(entries: unknown): UndoEntry[] {
  return (Array.isArray(entries) ? entries : []).filter((entry: UndoEntry | null) =>
    entry !== null && typeof entry === 'object' && typeof entry.gesture?.label === 'string'
    && Array.isArray(entry.changes)
    && entry.changes.every((change) => change && typeof change.entity === 'string' && typeof change.id === 'string')
    && (entry.meta === undefined || (Array.isArray(entry.meta) && entry.meta.every((change) => change && typeof change.key === 'string'))));
}

function readableCheckpoint(value: unknown): HistoryCheckpoint | undefined {
  const point = value as Partial<HistoryCheckpoint> | null | undefined;
  if (!point || typeof point.gestures !== 'number' || typeof point.records !== 'number') return undefined;
  return { gestures: point.gestures, records: point.records, from: String(point.from ?? ''), to: String(point.to ?? '') };
}

export class Journal {
  /** Gestures that can be undone, the most recent last. */
  undo: UndoEntry[] = [];
  /** Gestures that were undone, the next to redo last. */
  redo: UndoEntry[] = [];
  checkpoint: HistoryCheckpoint | undefined;
  private limit: number;
  /** Size of the history in record changes (domain/data/history.entryWeight); Infinity keeps everything. */
  private maxWeight: number;
  private coalesceMs: number;
  private group: OpenGroup | null = null;

  constructor(private readonly core: Core, options: { limit?: number; maxWeight?: number; coalesceMs?: number }) {
    this.limit = Math.max(0, options.limit ?? DEFAULT_UNDO_LIMIT);
    this.maxWeight = options.maxWeight !== undefined && options.maxWeight > 0 ? options.maxWeight : Number.POSITIVE_INFINITY;
    this.coalesceMs = Math.max(0, options.coalesceMs ?? 0);
  }

  /**
   * Takes in a committed gesture. Returns the id of the entry that now holds
   * it; undefined when nothing was journaled, when the gesture waits for the
   * end of its group, or when it is irreversible.
   */
  record(gesture: GestureInfo, changes: RecChange[], meta: MetaChange[], undoable: boolean): string | undefined {
    const journaled = changes.filter((change) => this.core.schema.info(change.entity)?.def.undo !== false);
    if (journaled.length === 0 && meta.length === 0) return undefined;
    if (!undoable) {
      // What was undone before an irreversible gesture can no longer be redone over it.
      this.redo = [];
      return undefined;
    }
    const entry: UndoEntry = { gesture: this.stamped(gesture, journaled), changes: journaled, ...(meta.length > 0 ? { meta } : {}) };
    if (this.group) {
      this.group.entries.push(entry);
      return undefined;
    }
    return this.add(entry);
  }

  /** Who, when, how many records: what the history panel shows. The instant is the one of the last write. */
  private stamped(gesture: GestureInfo, changes: RecChange[]): GestureInfo {
    let at = '';
    for (const change of changes) {
      const stamp = String(change.after?._deletedOn ?? change.after?.updatedOn ?? '');
      if (stamp > at) at = stamp;
    }
    return { ...gesture, at: at || this.core.clock(), by: this.core.user(), records: changes.length };
  }

  private add(entry: UndoEntry): string {
    const top = this.undo[this.undo.length - 1];
    const merged = top ? coalesced(this.core.schema, top, entry, this.coalesceMs) : null;
    if (merged) this.undo[this.undo.length - 1] = merged;
    else this.undo.push(entry);
    this.redo = [];
    this.trim();
    return (merged ?? entry).gesture.id!;
  }

  private trim(): void {
    if (this.undo.length > this.limit) {
      const kept = compacted(this.undo, this.checkpoint, this.limit);
      this.undo = kept.entries;
      this.checkpoint = kept.checkpoint;
    }
    if (this.maxWeight === Number.POSITIVE_INFINITY) return;
    const sized = compactedToWeight(this.undo, this.checkpoint, this.maxWeight);
    if (sized.entries.length === this.undo.length) return;
    this.undo = sized.entries;
    this.checkpoint = sized.checkpoint;
  }

  // ---- gesture groups ------------------------------------------------------

  get grouping(): boolean {
    return this.group !== null;
  }

  openGroup(gesture: GestureInfo & { id: string }): void {
    if (this.group) this.group.depth += 1;
    else this.group = { gesture, entries: [], depth: 0 };
  }

  /** How many transactions the open group holds: what an atomic part of it is taken back from. */
  get grouped(): number {
    return this.group?.entries.length ?? 0;
  }

  /** Takes out of the open group what was written since `from`, as one entry: the caller puts the records back. */
  takeFrom(from: number): UndoEntry | undefined {
    const entries = this.group?.entries.splice(from) ?? [];
    if (entries.length === 0) return undefined;
    const { changes, meta } = mergedChanges(entries);
    return { gesture: entries[0]!.gesture, changes, ...(meta.length > 0 ? { meta } : {}) };
  }

  /** Closes the group; returns the one entry that holds everything it wrote, undefined when it wrote nothing. */
  closeGroup(): UndoEntry | undefined {
    const group = this.group;
    if (!group) return undefined;
    if (group.depth > 0) {
      group.depth -= 1;
      return undefined;
    }
    this.group = null;
    const { changes, meta } = mergedChanges(group.entries);
    if (changes.length === 0 && meta.length === 0) return undefined;
    const last = group.entries[group.entries.length - 1]!.gesture;
    const entry: UndoEntry = {
      gesture: { ...group.gesture, at: last.at, by: last.by, records: changes.length },
      changes, ...(meta.length > 0 ? { meta } : {}),
    };
    this.add(entry);
    return entry;
  }

  // ---- limits, storage ---------------------------------------------------------

  /** Returns true when entries were folded into the checkpoint. `maxWeight`: the size in record changes, left as it is when absent. */
  setLimit(size: number, maxWeight?: number): boolean {
    this.limit = Number.isNaN(size) ? DEFAULT_UNDO_LIMIT : Math.max(0, Math.floor(size));
    if (maxWeight !== undefined) this.maxWeight = maxWeight > 0 ? maxWeight : Number.POSITIVE_INFINITY;
    const before = this.undo.length;
    this.trim();
    return this.undo.length !== before;
  }

  setCoalesceWindow(milliseconds: number): void {
    this.coalesceMs = Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : 0;
  }

  clear(): void {
    this.undo = [];
    this.redo = [];
    this.checkpoint = undefined;
  }

  export(): History {
    return { undo: this.undo.slice(), redo: this.redo.slice(), ...(this.checkpoint ? { checkpoint: { ...this.checkpoint } } : {}) };
  }

  /** Puts back a stored history; entries that cannot be read are left out, never guessed. */
  load(history: History | undefined): void {
    this.undo = readableEntries(history?.undo);
    this.redo = readableEntries(history?.redo);
    this.checkpoint = readableCheckpoint(history?.checkpoint);
    this.trim();
  }
}
