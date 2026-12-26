// Undo and redo as steps over the journal (R-APP-23, R-APP-24, architecture
// § 8 bis A): the last gesture, everything down to a chosen point, or one
// gesture alone when no later gesture wrote the same fields. Every step is
// atomic and refused, with the reason, when the data changed underneath.
import { blockersOf, metaProblem } from '../../domain/data/history';
import { blockedRefusal, stepProblem, steppedRecord, undoProblem, undoRefusal, type StepProblem, type UndoEntry } from '../../domain/data/undo';
import { isRefusalError, type GestureInfo, type RecChange, type Refusal, type UndoResult } from '../../domain/model/records';
import { logWrite, type Core, type TxState } from './core';
import type { Journal } from './journal';

export type Direction = 'undo' | 'redo';

/** What the steps need from the store: a raw transaction and the announcement of a change. */
export interface StepHost {
  core: Core;
  journal: Journal;
  /** Runs `fn` atomically without rules nor derivations; everything is rolled back when it throws. */
  runRaw(gesture: GestureInfo, fn: (tx: TxState) => void): { changes: RecChange[]; meta: string[] };
  announce(direction: Direction, gesture: GestureInfo, changes: RecChange[], meta: string[]): void;
  /** The lists of the history changed without the data (a refused gesture left them). */
  historyChanged(label: string): void;
}

/** A gesture of the step no longer applies: the whole step is rolled back. */
class StepRefused extends Error {
  constructor(readonly entry: UndoEntry, readonly problem: StepProblem) {
    super(problem.text);
  }
}

function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

export class Steps {
  constructor(private readonly host: StepHost) {}

  private list(direction: Direction): UndoEntry[] {
    return direction === 'undo' ? this.host.journal.undo : this.host.journal.redo;
  }

  private nothing(direction: Direction, message = `Nothing to ${direction}.`): UndoResult {
    return { ok: false, removed: false, refusal: { code: 'NOTHING_TO_UNDO', message } };
  }

  /** The last gesture of the user; entries of the application above it are stepped over when they wrote nothing of it. */
  undo(): UndoResult {
    const entries = this.list('undo');
    let index = entries.length - 1;
    while (index >= 0 && entries[index]!.gesture.system) index -= 1;
    if (index < 0) return this.nothing('undo');
    return index === entries.length - 1 ? this.apply('undo', [index], false) : this.only('undo', index, false);
  }

  redo(): UndoResult {
    const top = this.list('redo').length - 1;
    return top < 0 ? this.nothing('redo') : this.apply('redo', [top], false);
  }

  undoTo(gestureId: string, inclusive: boolean): UndoResult {
    const entries = this.list('undo');
    const index = entries.findIndex((entry) => entry.gesture.id === gestureId);
    if (index < 0) return this.nothing('undo', 'This change is no longer in the history.');
    const positions: number[] = [];
    for (let position = entries.length - 1; position >= (inclusive ? index : index + 1); position--) positions.push(position);
    const target = entries[index]!.gesture;
    if (positions.length === 0) return { ok: true, gesture: target, gestures: [] };
    const result = this.apply('undo', positions, true);
    return result.ok ? { ...result, gesture: target } : result;
  }

  only(direction: Direction, target: string | number, cascade: boolean): UndoResult {
    const entries = this.list(direction);
    const index = typeof target === 'number' ? target : entries.findIndex((entry) => entry.gesture.id === target);
    const entry = entries[index];
    if (!entry) return this.nothing(direction, 'This change is no longer in the history.');
    const blockers = blockersOf(this.host.core.schema, entries, index);
    if (blockers.length > 0 && !cascade) {
      const gestures = blockers.map((position) => entries[position]!.gesture);
      return {
        ok: false, removed: false, gesture: entry.gesture, blockers: gestures,
        refusal: blockedRefusal(entry.gesture.label, gestures.map((gesture) => gesture.label), direction),
      };
    }
    // The most recent first, the gesture asked for last.
    return this.apply(direction, [...blockers.reverse(), index], true);
  }

  /**
   * Steps the entries at these positions, in this order, in ONE transaction.
   * `kept`: a refused gesture stays in the history (a step asked from the
   * panel); otherwise it leaves the list, as it will never apply (R-APP-24).
   */
  private apply(direction: Direction, positions: number[], kept: boolean): UndoResult {
    const { core, journal } = this.host;
    const from = this.list(direction);
    const entries = positions.map((position) => from[position]!);
    const last = entries[entries.length - 1]!;
    if (journal.grouping) {
      return { ok: false, removed: false, gesture: last.gesture, refusal: { code: 'GESTURE_OPEN', message: 'A gesture is still running.' } };
    }
    if (core.readOnlyReason !== null) {
      const verb = direction === 'undo' ? 'undone' : 'redone';
      return {
        ok: false, removed: false, gesture: last.gesture,
        refusal: { code: 'READ_ONLY', message: `Nothing can be ${verb}: ${core.readOnlyReason}`, params: { reason: core.readOnlyReason } },
      };
    }
    const refuse = (entry: UndoEntry, problem: string, detail?: StepProblem): UndoResult => {
      if (!kept) {
        from.splice(from.indexOf(entry), 1);
        this.host.historyChanged(entry.gesture.label);
      }
      const refusal: Refusal = undoRefusal(entry.gesture.label, problem, direction, kept, detail);
      return { ok: false, removed: !kept, gesture: entry.gesture, refusal };
    };
    const gesture: GestureInfo = { label: last.gesture.label, undoable: false };
    let outcome: { changes: RecChange[]; meta: string[] };
    try {
      outcome = this.host.runRaw(gesture, (tx) => {
        for (const entry of entries) {
          const problem = undoProblem(core, entry, direction) ?? (metaProblem(core.meta, entry, direction) ? stepProblem('config') : undefined);
          if (problem) throw new StepRefused(entry, problem);
          this.write(entry, direction, tx);
        }
      });
    } catch (error) {
      if (error instanceof StepRefused) return refuse(error.entry, error.problem.text, error.problem);
      if (isRefusalError(error)) return refuse(last, error.refusal.message.replace(/\.$/, ''));
      throw error;
    }
    const to = direction === 'undo' ? journal.redo : journal.undo;
    for (const entry of entries) {
      from.splice(from.indexOf(entry), 1);
      to.push(entry);
    }
    this.host.announce(direction, gesture, outcome.changes, outcome.meta);
    return { ok: true, gesture: last.gesture, gestures: entries.map((entry) => entry.gesture) };
  }

  /** Puts back what an atomic group wrote before it failed: no history on either side, the screens are told. */
  takeBack(entry: UndoEntry): void {
    const gesture: GestureInfo = { label: entry.gesture.label, undoable: false };
    const outcome = this.host.runRaw(gesture, (tx) => this.write(entry, 'undo', tx));
    this.host.announce('undo', gesture, outcome.changes, outcome.meta);
  }

  private write(entry: UndoEntry, direction: Direction, tx: TxState): void {
    const { core } = this.host;
    const stamp = core.clock();
    const by = core.user();
    const ordered = direction === 'undo' ? entry.changes.slice().reverse() : entry.changes;
    for (const change of ordered) {
      const table = core.requireTable(change.entity);
      const next = steppedRecord(core, change, direction, stamp, by);
      logWrite(core, tx, change.entity, change.id, true);
      if (next) table.put(next);
      else {
        // The version of a record never goes down (R-DAT-31): the picture that would bring it back takes the version it leaves with.
        const leaving = table.get(change.id)?._v ?? 0;
        const picture = direction === 'undo' ? change.after : change.before;
        if (picture && picture._v < leaving) change[direction === 'undo' ? 'after' : 'before'] = { ...picture, _v: leaving };
        table.delete(change.id);
      }
    }
    for (const change of entry.meta ?? []) {
      core.writeMeta(tx, change.key, clone(direction === 'undo' ? change.before : change.after));
    }
  }
}
