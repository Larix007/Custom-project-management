// Use cases of "pick many into a working copy" (F-CFG-21, domain/records/pick-many): a pick is CHECKED against
// the working copy by the rules of the store themselves - the picks kept so far and the new one are written in
// a transaction that is always taken back, so the refusal is word for word the one the save would give - and
// the picks kept are then ADDED as one gesture, one history entry.
import type { GestureInfo, Refusal } from '../../domain/model/records';
import type { EntityDef } from '../../domain/model/schema';
import { HELD_JOIN, heldValues, isClosedPick, needsReservation, pickValues, startCopy, type CopyRow, type PickManySpec } from '../../domain/records/pick-many';
import type { Store } from '../ports/store';
import { createRecord } from './actions';
import { createEach, type EachOutcome } from './create-each';

/**
 * Would the store accept `candidate` after the picks already kept? Null when it would; else its refusal.
 * Nothing stays written and nothing enters the history (`Store.probe`).
 */
export function checkPick(store: Store, entity: string, kept: readonly Record<string, unknown>[], candidate: Record<string, unknown>): Refusal | null {
  return store.probe((w) => {
    for (const values of kept) w.insert(entity, { ...values });
    w.insert(entity, { ...candidate });
  });
}

/** Adds the picks kept, in order, as ONE gesture; a pick the store still refuses is reported, the others are kept. */
export function addPicks(store: Store, entity: string, picks: readonly Record<string, unknown>[], gesture: GestureInfo): EachOutcome<Record<string, unknown>> {
  return createEach<Record<string, unknown>>(store, gesture, picks, (values) => createRecord(store, entity, { ...values }, gesture));
}

/** The working copy of a window as its picks go: the records of the parent then the picks kept, and those left out. */
export interface PickSession {
  parentId: string;
  copy: CopyRow[];
  kept: Record<string, unknown>[];
}

export function startPicking(store: Store, def: EntityDef, spec: PickManySpec, parentId: string): PickSession {
  return { parentId, copy: startCopy(store, def, spec, parentId), kept: [] };
}

export type PickStep =
  /** The pick joined the working copy. */
  | { kind: 'kept'; session: PickSession }
  /** The copy already holds it for all: nothing to add (Dom_Phases.TypeOpenToAdd). */
  | { kind: 'closed' }
  /** The copy holds it for some values: its own are asked first (`held`: those taken). */
  | { kind: 'ask'; held: string }
  | { kind: 'refused'; refusal: Refusal };

/**
 * Adds one pick to the working copy. A pick the copy already reserves needs its own values (`reserved`):
 * without them the step asks; with them, or for a pick not there yet, the rules of the store decide.
 */
export function keepPick(store: Store, def: EntityDef, spec: PickManySpec, session: PickSession, pick: string, reserved?: unknown): PickStep {
  if (isClosedPick(session.copy, spec, pick)) return { kind: 'closed' };
  const asked = needsReservation(session.copy, spec, pick);
  if (asked && (reserved === undefined || String(reserved).trim() === '')) return { kind: 'ask', held: heldValues(session.copy, spec, pick).join(HELD_JOIN) };
  const values = pickValues(spec, session.parentId, pick, asked ? reserved : undefined);
  const refusal = checkPick(store, def.key, session.kept, values);
  if (refusal) return { kind: 'refused', refusal };
  return { kind: 'kept', session: { ...session, copy: [...session.copy, values], kept: [...session.kept, values] } };
}
