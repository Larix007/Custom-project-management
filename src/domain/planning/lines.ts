// The lines of a project as the rounds read them (Dom_CpmLevels: a line is
// the steps of one level of the project). Line 0 is the UPPER line (the steps
// of the project itself, maybe empty); the others are the lines below it (the
// PN Levels of the Tracker). Everything is arrays over the nodes of the
// network: pure, proved without a workspace.
import type { Net } from './forward';
import type { PlanMessage } from './messages';

export interface PlanLine {
  label: string;
  /** The date each node is read at: the end of its open item, the completion date of a completed one; 0 = none. */
  stored: number[];
  /** The stored date is the one of a completed item (held). */
  done: boolean[];
  /** The line carries an open item of the node, which the calculation may date. */
  open: boolean[];
  duration: number[];
  fail: (PlanMessage | null)[];
  /** Index of its network in the nets of the project (0: the catalogue's). */
  net: number;
  /** Why the line cannot be calculated at all (R-PLN-07), or null. */
  problem: PlanMessage | null;
}

/** R-PLN-13..15: the modes of a calculation. */
export type PlanMode = 'selected' | 'forward' | 'first' | 'last';

/** C-PLN-17: a line (`line`), a project without a date to start from (`noDate`) or whose levels loop (`loop`) that a calculation leaves out, and why. */
export interface PlanSkip {
  label: string;
  reason: PlanMessage;
  kind: 'line' | 'noDate' | 'loop';
  /** The line concerned; -1: the project as a whole. */
  line: number;
}

export type { Net };

export const zeros = (n: number): number[] => new Array<number>(n).fill(0);
export const flags = (n: number): boolean[] => new Array<boolean>(n).fill(false);

/** The effective dates of a line: planned, else stored. */
export function effectiveOf(stored: readonly number[], plan: readonly number[]): number[] {
  return stored.map((date, node) => (plan[node]! > 0 ? plan[node]! : date));
}
