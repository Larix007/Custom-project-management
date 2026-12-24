// The anchor of From First / From Last Date, the backward rounds and the
// helpers of the rounds between the levels (port of Dom_CpmAnchors, pure).
import { CALENDAR_DAYS, type PlanCalendar } from './calendar';
import { levelLoop } from './coupling';
import { planLate, type Steps } from './forward';
import { flags, zeros, type Net, type PlanLine } from './lines';
import { msg, type PlanMessage } from './messages';

export interface AnchorPick { line: number; node: number }

/**
 * R-PLN-14, R-PLN-15: the first (wantLast: the last) open item with a date of the whole project,
 * in the lines without a problem: the smallest date (the largest), then the lowest node (the
 * highest), then the upper line first. Null when there is none.
 */
export function anchorOfProject(lines: readonly PlanLine[], wantLast: boolean): AnchorPick | null {
  let best: (AnchorPick & { date: number }) | null = null;
  lines.forEach((line, index) => {
    if (line.problem) return;
    for (let node = 0; node < line.open.length; node++) {
      if (!(line.open[node] && !line.done[node] && line.stored[node]! > 0)) continue;
      const date = line.stored[node]!;
      let better: boolean;
      if (!best) better = true;
      else if (date !== best.date) better = (date > best.date) === wantLast;
      else if (node !== best.node) better = (node > best.node) === wantLast;
      else better = index < best.line;
      if (better) best = { line: index, node, date };
    }
  });
  return best ? { line: (best as AnchorPick).line, node: (best as AnchorPick).node } : null;
}

/** The earliest date of a completed item in the lines, 0 when none. */
export function earliestCompleted(lines: readonly PlanLine[]): number {
  let earliest = 0;
  for (const line of lines) {
    line.done.forEach((done, node) => {
      const date = line.stored[node]!;
      if (done && date > 0 && (earliest === 0 || date < earliest)) earliest = date;
    });
  }
  return earliest;
}

/** Per node: the earliest date > 0 among the arrays, 0 without any. */
export function earliestStarts(n: number, levelStarts: readonly (readonly number[])[]): number[] {
  const deadlines = zeros(n);
  for (const starts of levelStarts) {
    for (let node = 0; node < n; node++) {
      if (starts[node]! > 0 && (deadlines[node] === 0 || starts[node]! < deadlines[node]!)) deadlines[node] = starts[node]!;
    }
  }
  return deadlines;
}

const masked = (dates: readonly number[], open: readonly boolean[]): number[] => dates.map((date, node) => (open[node] ? 0 : date));

export const stepsOf = (line: PlanLine, names: readonly string[], calendar?: PlanCalendar): Steps =>
  ({ present: line.open, duration: line.duration, fail: line.fail, names, calendar });

/** C-PLN-16: the types of `moved`, five at most, then "...". */
export function movingText(moved: readonly boolean[], names: readonly string[], shown = 5): string {
  const out: string[] = [];
  for (let node = 0; node < moved.length; node++) {
    if (!moved[node]) continue;
    if (out.length === shown) return `${out.join(', ')}, ...`;
    out.push(names[node] ?? '');
  }
  return out.join(', ');
}

export interface BackwardResult {
  /** Null, or the loop of the backward rounds: a path "A -> B -> A" or the types still moving. */
  loop: string | PlanMessage | null;
  lateEnds: number[][];
  lateStarts: number[][];
  hasLates: boolean[][];
  rounds: number;
}

/**
 * R-PLN-14: the latest dates of every line, by rounds between the levels: each open item with a
 * date ends on it; the upper steps end before the earliest start of what they date below.
 */
export function backwardDates(
  lines: readonly PlanLine[], nets: readonly Net[], names: readonly string[], problems: readonly (PlanMessage | null)[], calendar?: PlanCalendar,
): BackwardResult {
  const n = names.length;
  const out: BackwardResult = { loop: null, lateEnds: lines.map(() => zeros(n)), lateStarts: lines.map(() => zeros(n)), hasLates: lines.map(() => flags(n)), rounds: 0 };
  const lateOfLine = (index: number, deadlines: readonly number[]): void => {
    const line = lines[index]!;
    const fixedEnds = line.stored.map((date, node) => (line.open[node] && !line.done[node] ? date : 0));
    const late = planLate(nets[line.net]!, stepsOf(line, names, calendar), fixedEnds, deadlines);
    out.lateEnds[index] = late.lateEnd; out.lateStarts[index] = late.lateStart; out.hasLates[index] = late.hasLate;
  };
  let upperDeadlines = zeros(n);
  let moved = flags(n);
  for (let round = 1; round <= n + 2; round++) {
    out.rounds = round;
    // a. the upper steps, from the starts of the lines below of the round before
    const upperStarts = zeros(n);
    if (lines.length > 0 && !problems[0]) {
      const open = lines[0]!.open;
      lateOfLine(0, masked(upperDeadlines, open));
      for (let node = 0; node < n; node++) if (open[node] && out.hasLates[0]![node]) upperStarts[node] = out.lateStarts[0]![node]!;
    }
    // b. every line below, from the starts of the open upper steps
    const levelStarts: number[][] = [];
    for (let index = 1; index < lines.length; index++) {
      if (problems[index]) continue;
      const open = lines[index]!.open;
      lateOfLine(index, masked(upperStarts, open));
      levelStarts.push(out.lateStarts[index]!.map((start, node) => (open[node] && out.hasLates[index]![node] ? start : 0)));
    }
    // c. the deadlines of the upper steps for the next round
    const next = earliestStarts(n, levelStarts);
    moved = next.map((date, node) => date !== upperDeadlines[node]);
    if (!moved.some(Boolean)) return out;
    upperDeadlines = next;
  }
  out.loop = levelLoop(lines, nets, names, true) || msg('STILL_MOVING', { types: movingText(moved, names) });
  return out;
}

/**
 * R-PLN-14: the first start S: the earliest of the starts (date less lead time) of the open
 * dated items and of the latest starts of the open undated ones in the lines whose lead times
 * all read. 0 when none.
 */
export function firstStart(
  lines: readonly PlanLine[], problems: readonly (PlanMessage | null)[], lateStarts: readonly (readonly number[])[], hasLates: readonly (readonly boolean[])[],
  calendar: PlanCalendar = CALENDAR_DAYS,
): number {
  let first = 0;
  lines.forEach((line, index) => {
    if (line.problem) return;
    let readable = !problems[index];
    line.open.forEach((open, node) => { if (open && line.fail[node]) readable = false; });
    for (let node = 0; node < line.open.length; node++) {
      let start = 0;
      if (line.open[node] && line.stored[node]! > 0 && !line.done[node]) {
        start = line.fail[node] ? line.stored[node]! : calendar.add(line.stored[node]!, -(line.duration[node] ?? 0));
      } else if (line.open[node] && hasLates[index]![node] && readable) {
        start = lateStarts[index]![node]!;
      } else continue;
      if (first === 0 || start < first) first = start;
    }
  });
  return first;
}

/**
 * R-PLN-12: per node, the latest date among the lines below; held: that date when every date
 * counted comes from a completed item, else 0.
 */
export function latestOfLevels(n: number, levelDates: readonly (readonly number[])[], levelDone: readonly (readonly boolean[])[]): { dates: number[]; held: number[] } {
  const dates = zeros(n);
  const held = zeros(n);
  const notDone = flags(n);
  levelDates.forEach((list, index) => {
    for (let node = 0; node < n; node++) {
      if (list[node]! <= 0) continue;
      if (list[node]! > dates[node]!) dates[node] = list[node]!;
      if (!levelDone[index]![node]) notDone[node] = true;
    }
  });
  for (let node = 0; node < n; node++) if (dates[node]! > 0 && !notDone[node]) held[node] = dates[node]!;
  return { dates, held };
}

/**
 * R-PLN-13: the start nodes of a line in From Selected Date (only what they reach moves): the
 * anchor node of a line of the other level, and every node whose fixed date differs from the
 * stored one it stands for.
 */
export function startNodes(effective: readonly number[], stored: readonly number[], anchorNode: number): boolean[] {
  const out = effective.map((date, node) => date !== stored[node]);
  if (anchorNode >= 0 && anchorNode < out.length) out[anchorNode] = true;
  return out;
}

export const sameDates = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((value, index) => value === b[index]);

/** R-PLN-15: the end of a forward pass: the latest date of an open item of the lines read without a problem. */
export function openEnd(lines: readonly PlanLine[], plans: readonly (readonly number[])[]): number {
  let end = 0;
  lines.forEach((line, index) => {
    if (line.problem) return;
    for (let node = 0; node < line.open.length; node++) {
      if (!line.open[node]) continue;
      let value = plans[index]![node]!;
      if (value === 0 && !line.done[node]) value = line.stored[node]!;
      if (value > end) end = value;
    }
  });
  return end;
}

/** R-PLN-15: the latest date of the open items whose date differs from the pass without a shift; 0 when nothing moved. */
export function movedEnd(lines: readonly PlanLine[], plans: readonly (readonly number[])[], basePlans: readonly (readonly number[])[]): number {
  let end = 0;
  lines.forEach((line, index) => {
    if (line.problem) return;
    for (let node = 0; node < line.open.length; node++) {
      if (!line.open[node]) continue;
      const fallback = line.done[node] ? 0 : line.stored[node]!;
      const value = plans[index]![node]! || fallback;
      const base = basePlans[index]![node]! || fallback;
      if (value !== base && value > end) end = value;
    }
  });
  return end;
}
