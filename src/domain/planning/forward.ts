// The forward and backward passes of one line (port of Dom_CpmPlan, pure):
// a step ends its lead time after the LATEST end of its predecessors
// (R-PLN-06); backward, it ends at the latest when the FIRST of its successors
// starts. Nodes are positions in the network of the line (0-based); a date is
// a whole day serial, 0 = none. A node is PRESENT when the line carries an
// open item of it; any other node is passed through (no duration) unless a
// date FIXES it: the date of the other level, HELD when it is a completed one.
import { CALENDAR_DAYS, type PlanCalendar } from './calendar';
import { msg, type PlanMessage } from './messages';

/** The network a line is dated on: predecessors, successors, topological order (Kahn, display order). */
export interface Net {
  preds: readonly (readonly number[])[];
  succs: readonly (readonly number[])[];
  order: readonly number[];
}

/** What a pass reads of each node. */
export interface Steps {
  present: readonly boolean[];
  /** Lead time in days of the calendar. */
  duration: readonly number[];
  /** Why the lead time of a present node cannot be used, or null. */
  fail: readonly (PlanMessage | null)[];
  names: readonly string[];
  calendar?: PlanCalendar;
}

export interface PlanResult {
  /** Null, or why the line cannot be dated. */
  reason: PlanMessage | null;
  end: number[];
  hasEnd: boolean[];
  /** Dated from the anchor or from a predecessor: the only nodes whose date may be written. */
  linked: boolean[];
  /** Present nodes that kept their own date for want of a dated predecessor. */
  keptOwn: number;
  /** Present nodes left without a date. */
  undated: number;
  /** Present nodes dated after the first item of the project (R-PLN-16). */
  inherited: number;
}

/** The serials of the valid dates: 1900-01-01 to 9999-12-31. */
const MIN_SERIAL = 1;
const MAX_SERIAL = 2958466;
export const NO_DATE = -1;

export const dateAt = (dates: readonly number[] | null | undefined, node: number): number => {
  const value = dates?.[node];
  return value !== undefined && value > 0 ? Math.floor(value) : 0;
};
export const flagAt = (flags: readonly boolean[] | null | undefined, node: number): boolean => flags?.[node] === true;

/** Carries the reason of the last step that could not be shifted. */
export interface StepFailure { reason: PlanMessage | null }

/**
 * R-PLN-05: the date a step gives when it lasts from `from` in `direction`: a passed-through node
 * lasts nothing; NO_DATE when its lead time cannot be used or pushes outside the valid dates.
 */
export function shiftStep(steps: Steps, node: number, from: number, direction: 1 | -1, failure: StepFailure): number {
  if (!steps.present[node]) return from;
  const fail = steps.fail[node];
  if (fail) { failure.reason = fail; return NO_DATE; }
  const out = (steps.calendar ?? CALENDAR_DAYS).add(from, (steps.duration[node] ?? 0) * direction);
  if (!(out >= MIN_SERIAL && out < MAX_SERIAL)) {
    failure.reason = msg('OUT_OF_RANGE', { type: steps.names[node] ?? '' });
    return NO_DATE;
  }
  return out;
}

/** R-PLN-12: the date a type the line does not plan is held at: the later of its own completed date and of the held date of the other level. */
export const heldDateOf = (otherHeld: number, ownDone: number): number => (ownDone > otherHeld ? ownDone : otherHeld);
/** R-PLN-12: the date of a fixed node: the one it is held at, else the date the other level gives. */
export const fixedDateOf = (otherDate: number, heldDate: number): number => (heldDate > 0 ? heldDate : otherDate);
/** R-PLN-08: a fixed node ends on its date or, when it is not held, on the later end of its predecessors. */
export const fixedEndOf = (fixedDate: number, isHeld: boolean, baseKnown: boolean, base: number): number =>
  (baseKnown && !isHeld && base > fixedDate ? base : fixedDate);

/** The date each upper step gives the lines below: the one the same calculation plans, else the stored one. */
export function effectiveDates(stored: readonly number[], planned?: readonly number[] | null): number[] {
  return stored.map((date, node) => ((planned?.[node] ?? 0) > 0 ? planned![node]! : date));
}

/** The fixed nodes (0 = not fixed) and which of them are held; never a present node. */
export function fixedArray(n: number, present: readonly boolean[], fixed?: readonly number[] | null, heldDates?: readonly number[] | null): { fx: number[]; held: boolean[] } {
  const fx = new Array<number>(n).fill(0);
  const held = new Array<boolean>(n).fill(false);
  for (let node = 0; node < n; node++) {
    if (present[node]) continue;
    fx[node] = fixedDateOf(dateAt(fixed, node), dateAt(heldDates, node));
    held[node] = dateAt(heldDates, node) > 0;
  }
  return { fx, held };
}

export interface ForwardOptions {
  fixed?: readonly number[] | null;
  held?: readonly number[] | null;
  /** Only the present nodes this node reaches are dated (-1 or absent: none). */
  fromNode?: number;
  /** Several start nodes; given (even all false), only what they reach moves. */
  starts?: readonly boolean[] | null;
  /** A present node without a dated predecessor nor a date of its own starts that day. */
  bound?: number;
  /** The end of the first item of the project: a present node without any predecessor ends its lead time after it. */
  orphanDate?: number;
  orphanBlocked?: readonly boolean[] | null;
}

const emptyResult = (n: number): PlanResult => ({
  reason: null, end: new Array<number>(n).fill(0), hasEnd: new Array<boolean>(n).fill(false), linked: new Array<boolean>(n).fill(false),
  keptOwn: 0, undated: 0, inherited: 0,
});

/** R-PLN-08: the forward pass of one line. `known`: the stored date of each open item (0 = none). */
export function planForward(net: Net, steps: Steps, known: readonly number[], options: ForwardOptions = {}): PlanResult {
  const n = steps.present.length;
  const out = emptyResult(n);
  const { fx, held } = fixedArray(n, steps.present, options.fixed, options.held);
  const isStart = new Array<boolean>(n).fill(false);
  let restricted = false;
  if (options.fromNode !== undefined && options.fromNode >= 0 && options.fromNode < n) { isStart[options.fromNode] = true; restricted = true; }
  if (options.starts) {
    restricted = true;
    for (let node = 0; node < n; node++) if (options.starts[node]) isStart[node] = true;
  }
  const reached = new Array<boolean>(n).fill(false);
  const orphanDate = options.orphanDate ?? 0;
  const bound = options.bound ?? 0;
  const failure: StepFailure = { reason: null };
  for (const node of net.order) {
    let baseKnown = false;
    let base = 0;
    for (const p of net.preds[node]!) {
      if (isStart[p] || (reached[p] && !held[p])) reached[node] = true;
      if (out.hasEnd[p] && (!baseKnown || out.end[p]! > base)) { base = out.end[p]!; baseKnown = true; }
    }
    if (fx[node]! > 0) {
      out.end[node] = fixedEndOf(fx[node]!, held[node]!, baseKnown, base);
      out.hasEnd[node] = true;
    } else if (steps.present[node]) {
      let inheritDate = NO_DATE;
      if (orphanDate > 0 && net.preds[node]!.length === 0 && !flagAt(options.orphanBlocked, node)) {
        inheritDate = shiftStep(steps, node, Math.floor(orphanDate), 1, failure);
      }
      if (baseKnown && (reached[node] || !restricted)) {
        const candidate = shiftStep(steps, node, base, 1, failure);
        if (candidate === NO_DATE) { out.reason = failure.reason; return out; }
        out.end[node] = candidate; out.hasEnd[node] = true; out.linked[node] = true;
      } else if (inheritDate !== NO_DATE) {
        out.end[node] = inheritDate; out.hasEnd[node] = true; out.linked[node] = true; reached[node] = true;
        out.inherited++;
      } else if (known[node]! > 0) {
        out.end[node] = known[node]!; out.hasEnd[node] = true;
        out.keptOwn++;
      } else if (bound > 0) {
        const candidate = shiftStep(steps, node, Math.floor(bound), 1, failure);
        if (candidate !== NO_DATE) { out.end[node] = candidate; out.hasEnd[node] = true; out.linked[node] = true; }
      }
    } else if (baseKnown) {
      out.end[node] = base; out.hasEnd[node] = true;
    }
  }
  for (let node = 0; node < n; node++) if (steps.present[node] && !out.hasEnd[node]) out.undated++;
  return out;
}

export interface LateDates { lateEnd: number[]; lateStart: number[]; hasLate: boolean[] }

/**
 * R-PLN-09: the backward pass of From First Date. A node of `fixedEnds` (an open dated item) ends
 * on its date; any other ends at the latest when the first of its successors starts, never after
 * its deadline. A start that cannot be read leaves every node before it without a latest date.
 */
export function planLate(net: Pick<Net, 'succs' | 'order'>, steps: Steps, fixedEnds: readonly number[], deadlines: readonly number[]): LateDates {
  const n = steps.present.length;
  const lateEnd = new Array<number>(n).fill(0);
  const lateStart = new Array<number>(n).fill(0);
  const hasLate = new Array<boolean>(n).fill(false);
  const pendingFail = new Array<boolean>(n).fill(false);
  const failure: StepFailure = { reason: null };
  for (let position = net.order.length - 1; position >= 0; position--) {
    const node = net.order[position]!;
    let found = false;
    let poisoned = false;
    let best = 0;
    if (dateAt(fixedEnds, node) > 0) {
      best = dateAt(fixedEnds, node); found = true;
    } else {
      if (dateAt(deadlines, node) > 0) { best = dateAt(deadlines, node); found = true; }
      for (const next of net.succs[node]!) {
        if (pendingFail[next]) poisoned = true;
        else if (hasLate[next] && (!found || lateStart[next]! < best)) { best = lateStart[next]!; found = true; }
      }
    }
    if (poisoned) {
      pendingFail[node] = true;
    } else if (found) {
      let candidate = shiftStep(steps, node, best, -1, failure);
      if (candidate === NO_DATE) { pendingFail[node] = true; candidate = best; }
      lateEnd[node] = best; lateStart[node] = candidate; hasLate[node] = true;
    }
  }
  return { lateEnd, lateStart, hasLate };
}

/** Every node that must be finished before `start` (over `preds`), or that follows it (over `succs`). */
export function reachable(links: readonly (readonly number[])[], start: number): boolean[] {
  const marks = links.map(() => false);
  if (start < 0 || start >= links.length) return marks;
  const pending = [start];
  while (pending.length > 0) {
    const node = pending.pop()!;
    for (const other of links[node] ?? []) if (!marks[other] && other !== start) { marks[other] = true; pending.push(other); }
  }
  return marks;
}

/** True when a present node follows `startNode`, directly or not. */
export function leadsToPresent(succs: readonly (readonly number[])[], startNode: number, present: readonly boolean[]): boolean {
  return reachable(succs, startNode).some((below, node) => below && present[node]);
}
