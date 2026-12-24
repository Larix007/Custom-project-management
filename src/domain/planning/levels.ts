// The rounds between the levels of a project (port of Dom_CpmLevels, pure).
// A calculation always dates the whole project, forward, on both levels: in a
// line below, a type it carries no open item of takes as a FIXED date the one
// of the upper step of that type; in the upper line, the LATEST of that type
// among the lines below, HELD when every date counted is a completed one
// (R-PLN-12). Each round plans the upper line from the lines below of the
// round before, then every line below from the upper line of this round; it
// stops when a round changes no plan, at the latest after n + 2 rounds.
// Nothing here is written: `planned` receives, per line, the dates that change.
import type { PlanCalendar } from './calendar';
import { ancestorsCutOff, endsAfterHeld, planAnchored } from './anchored';
import { backwardDates, firstStart, latestOfLevels, movedEnd, movingText, openEnd, sameDates, startNodes, stepsOf } from './anchors';
import { firstNodes, levelLoop } from './coupling';
import { heldDateOf, planForward } from './forward';
import { effectiveOf, flags, zeros, type Net, type PlanLine, type PlanMode, type PlanSkip } from './lines';
import { msg, type PlanMessage, type PlanParam } from './messages';
import { endsNotes, isoOf, notCountedNotes, orphanNotes } from './notes';

export interface ProjectInput {
  /** Line 0: the upper line (maybe empty); then the lines below. */
  lines: PlanLine[];
  nets: Net[];
  names: string[];
  mode: PlanMode;
  /** Per line: selected, its anchor node; first / last, the node of the anchor in its line; -1 elsewhere. */
  anchors: number[];
  /** First / last without an anchor: the start / end date of the project. */
  boundDate?: number;
  /** Last without an anchor: the start of From First Date (0: none). */
  firstBound?: number;
  today?: number;
  /** A node open only as the anchor (an inactive type): never F. */
  skipFirst?: number;
  skipLoopCheck?: boolean;
  calendar?: PlanCalendar;
  /** C-PLN-14: From Last Date, the forward passes to land on the last date (15 as delivered). */
  maxPasses?: number;
}

export interface ProjectPlan {
  /** Null, or why the whole project is refused: `planned` then holds zeros only. */
  reason: PlanMessage | null;
  /** Per line, per node: > 0, the date to write on the open item of that node. */
  planned: number[][];
  skips: PlanSkip[];
  notes: PlanMessage[];
  backRounds: number;
  forwardRounds: number;
  /** How many times a line was planned; the forward passes run. */
  linePlans: number;
  forwardPasses: number;
}

/** What a forward pass changes; copied to come back to the pass without a shift. */
interface Pass {
  problem: (PlanMessage | null)[];
  plan: number[][];
  lastFx: (number[] | null)[];
  lastHeld: (number[] | null)[];
  lastStarts: (boolean[] | null)[];
  wasPlanned: boolean[];
  keptOwn: number[];
  undated: number[];
  lastOrphan: number[];
  inherited: number[];
  moved: boolean;
  movedNode: boolean[];
  shift: number;
  rounds: number;
}

interface State {
  n: number;
  input: ProjectInput;
  lines: PlanLine[];
  restricted: boolean;
  cut: boolean[][];
  steady: boolean[][];
  anchorOf: number[];
  startAnchor: number[];
  firstOf: number[];
  firstFrom: number[];
  blocked: (boolean[] | null)[];
  boundDate: number;
  lastDate: number;
  endsLine: number;
  baseProblem: (PlanMessage | null)[];
  baseSkips: number;
  passes: number;
  plans: number;
  unreached: boolean;
  reachedEnd: number;
  p: Pass;
  skips: PlanSkip[];
}

const clonePass = (p: Pass): Pass => ({
  ...p, problem: [...p.problem], plan: p.plan.map((list) => [...list]), lastFx: [...p.lastFx], lastHeld: [...p.lastHeld], lastStarts: [...p.lastStarts],
  wasPlanned: [...p.wasPlanned], keptOwn: [...p.keptOwn], undated: [...p.undated], lastOrphan: [...p.lastOrphan], inherited: [...p.inherited], movedNode: [...p.movedNode],
});

/** R-PLN-17: the cut of each line when it is anchored and its steady nodes, from the lines as read (the same in every round). */
function setCutNodes(s: State): void {
  const n = s.n;
  const levelCarries = flags(n); const upperCarries = flags(n); const levelCompleted = flags(n); const levelMoves = flags(n); const upperCompleted = flags(n);
  s.lines.forEach((line, i) => {
    for (let node = 0; node < n; node++) {
      const open = line.open[node]!; const stored = line.stored[node]!; const done = line.done[node]!;
      if (open || stored > 0) (i === 0 ? upperCarries : levelCarries)[node] = true;
      if (i === 0) { if (done && stored > 0 && !open) upperCompleted[node] = true; }
      else if (open || (stored > 0 && !done)) levelMoves[node] = true;
      else if (done && stored > 0) levelCompleted[node] = true;
    }
  });
  s.lines.forEach((line, i) => {
    const cut = flags(n); const steady = flags(n);
    for (let node = 0; node < n; node++) {
      if (line.open[node]) continue;
      cut[node] = i === 0 ? levelCarries[node]! : upperCarries[node]!;
      if (line.done[node] && line.stored[node]! > 0) steady[node] = true;
      else steady[node] = i === 0 ? levelCompleted[node]! && !levelMoves[node] : upperCompleted[node]!;
    }
    s.cut.push(cut); s.steady.push(steady);
  });
}

/** R-PLN-13: the anchored lines and the start anchor of the others; null, or why the project has no anchor at all. */
function setAnchors(s: State, lineSkips: PlanSkip[]): PlanMessage | null {
  const { anchors, names } = s.input;
  s.restricted = true;
  const upperGiven = (anchors[0] ?? -1) >= 0;
  let wanted = -1;
  let upperAnchored = false; let levelAnchored = false; let upperCompleted = false; let levelCompleted = false; let levelStart = false; let anyOpen = false;
  s.lines.forEach((line, i) => {
    const a = anchors[i] ?? -1;
    if (a < 0 || a >= s.n) return;
    wanted = a;
    if (s.p.problem[i]) return;
    if (line.open[a]) {
      anyOpen = true;
      if (line.stored[a]! > 0 && !line.done[a]) {
        s.anchorOf[i] = a;
        if (i === 0) upperAnchored = true; else levelAnchored = true;
      } else {
        s.p.problem[i] = msg('ANCHOR_NO_DATE', { type: names[a]! });
        lineSkips.push({ label: line.label, reason: s.p.problem[i]!, kind: 'line', line: i });
      }
    } else if (line.done[a] && line.stored[a]! > 0) {
      if (i === 0) upperCompleted = true; else levelCompleted = true;
      if (i > 0 && !upperGiven) { levelStart = true; s.startAnchor[i] = a; }
    }
  });
  if (!upperAnchored && !levelAnchored && !levelStart && !upperCompleted) {
    if (levelCompleted && !anyOpen) return msg('ANCHOR_COMPLETED', { type: names[wanted]! });
    return wanted >= 0 ? msg('NO_DATED_TYPE', { type: names[wanted]! }) : msg('NO_DATED');
  }
  s.lines.forEach((_, i) => {
    if (s.anchorOf[i]! >= 0) return;
    if (i === 0 && (levelAnchored || upperCompleted || levelStart)) s.startAnchor[i] = wanted;
    if (i > 0 && (upperAnchored || upperCompleted)) s.startAnchor[i] = wanted;
  });
  return null;
}

/** R-PLN-14, R-PLN-15: the last date D and the first start S; null or the loop of the backward rounds. */
function setEnds(s: State, out: ProjectPlan): PlanParam | null {
  const { anchors, mode, firstBound = 0, boundDate = 0, nets, names, calendar } = s.input;
  let endsNode = -1;
  for (let i = 0; i < s.lines.length && s.endsLine < 0; i++) {
    const a = anchors[i] ?? -1;
    if (a >= 0 && a < s.n) { s.endsLine = i; endsNode = a; }
  }
  s.boundDate = boundDate;
  if (mode === 'last') {
    s.lastDate = boundDate;
    // without an anchor, the pass without a shift is From First: from its start
    if (s.endsLine < 0 && firstBound > 0) s.boundDate = firstBound;
    if (s.endsLine >= 0) s.lastDate = s.lines[s.endsLine]!.stored[endsNode]!;
  }
  if (s.endsLine < 0) return null;
  const back = backwardDates(s.lines, nets, names, s.p.problem, calendar);
  out.backRounds = back.rounds;
  if (back.loop) return back.loop;
  s.boundDate = firstStart(s.lines, s.p.problem, back.lateStarts, back.hasLates, calendar);
  return null;
}

/** R-PLN-16: the date of F that line i follows, 0 when none (selected: F neither started from nor moved). */
function orphanDateOf(s: State, i: number): number {
  const f = s.firstOf[i]!;
  if (f < 0) return 0;
  const src = s.firstFrom[i]!;
  const line = s.lines[src]!;
  if (s.restricted && s.p.plan[src]![f] === 0 && s.anchorOf[src] !== f) {
    // F completed with a date, the start of every line
    if (s.startAnchor[src] !== f || !line.done[f] || line.open[f]) return 0;
  }
  return effectiveOf(line.stored, s.p.plan[src]!)[f]!;
}

/** The plan of line i: anchored on its anchor, else forward (from its starts when given). */
function planOneLine(s: State, i: number, fx: number[], held: number[], starts: boolean[] | null): { reason: PlanMessage | null; plan: number[] } {
  const line = s.lines[i]!;
  const { names, nets, calendar } = s.input;
  const p = s.p;
  const known = line.stored.map((date, node) => (line.open[node] && !line.done[node] && date > 0 ? date + p.shift : 0));
  const net = nets[line.net]!;
  const steps = stepsOf(line, names, calendar);
  const anchor = s.anchorOf[i]!;
  const orphan = { orphanDate: p.lastOrphan[i]!, orphanBlocked: s.blocked[i] };
  const result = anchor >= 0
    ? planAnchored(net, steps, known, anchor, { fixed: fx, held, cut: s.cut[i], steady: s.steady[i], ...orphan })
    : planForward(net, steps, known, { fixed: fx, held, starts, bound: s.boundDate > 0 ? s.boundDate + p.shift : 0, ...orphan });
  if (anchor < 0) { p.keptOwn[i] = result.keptOwn; p.undated[i] = result.undated; }
  p.inherited[i] = result.inherited;
  const plan = zeros(s.n);
  if (result.reason) return { reason: result.reason, plan };
  for (let node = 0; node < s.n; node++) {
    if (node === anchor || !(result.linked[node] || p.shift !== 0) || !result.hasEnd[node] || !line.open[node]) continue;
    const end = Math.floor(result.end[node]!);
    if (end !== (line.done[node] ? 0 : line.stored[node]!)) plan[node] = end;
  }
  return { reason: null, plan };
}

/** Plans line i when its inputs changed since its last plan. */
function planLineIfChanged(s: State, i: number, source: readonly number[], sourceHeld: readonly number[], sourceStored: readonly number[]): void {
  const line = s.lines[i]!;
  const p = s.p;
  const fx = zeros(s.n); const held = zeros(s.n); const fxStored = zeros(s.n);
  for (let node = 0; node < s.n; node++) {
    if (line.open[node]) continue;
    fx[node] = source[node]!; fxStored[node] = sourceStored[node]!;
    held[node] = heldDateOf(sourceHeld[node]!, line.done[node] ? line.stored[node]! : 0);
  }
  const starts = s.restricted && s.anchorOf[i]! < 0 ? startNodes(fx, fxStored, s.startAnchor[i]!) : null;
  const orphanDate = orphanDateOf(s, i);
  if (p.wasPlanned[i]) {
    const last = p.lastStarts[i]!;
    const sameStarts = (starts === null) === (last === null) && (starts === null || starts.every((flag, node) => flag === last![node]));
    if (sameDates(fx, p.lastFx[i]!) && sameDates(held, p.lastHeld[i]!) && sameStarts && p.lastOrphan[i] === orphanDate) return;
  }
  p.lastFx[i] = fx; p.lastHeld[i] = held; p.lastStarts[i] = starts; p.lastOrphan[i] = orphanDate; p.wasPlanned[i] = true;
  let plan = zeros(s.n);
  if (starts === null || starts.some(Boolean) || orphanDate > 0) {
    s.plans++;
    const result = planOneLine(s, i, fx, held, starts);
    plan = result.plan;
    if (result.reason) {
      p.problem[i] = result.reason;
      s.skips.push({ label: line.label, reason: result.reason, kind: 'line', line: i });
    }
  } else p.inherited[i] = 0;
  const old = p.plan[i]!;
  for (let node = 0; node < s.n; node++) if (plan[node] !== old[node]) { p.moved = true; p.movedNode[node] = true; }
  p.plan[i] = plan;
}

/** One round: the upper line from the lines below of the round before, then every line below from the upper line of this round. */
function planRound(s: State): void {
  const p = s.p;
  const below = s.lines.slice(1);
  const latest = latestOfLevels(s.n, below.map((line, k) => effectiveOf(line.stored, p.plan[k + 1]!)), below.map((line, k) => line.done.map((done, node) => done && !(p.plan[k + 1]![node]! > 0))));
  const latestStored = latestOfLevels(s.n, below.map((line) => line.stored), below.map((line) => line.done)).dates;
  if (!p.problem[0]) planLineIfChanged(s, 0, latest.dates, latest.held, latestStored);
  const upper = s.lines[0]!;
  const upperEff = effectiveOf(upper.stored, p.plan[0]!);
  const upperHeld = upper.stored.map((date, node) => (upper.done[node] && p.plan[0]![node] === 0 ? date : 0));
  for (let i = 1; i < s.lines.length; i++) if (!p.problem[i]) planLineIfChanged(s, i, upperEff, upperHeld, upper.stored);
}

/** One forward pass, every open date shifted by `shift` days. False when it still moves after n + 2 rounds. */
function forwardPass(s: State, shift: number): boolean {
  const p = s.p;
  p.shift = shift;
  s.passes++;
  s.lines.forEach((_, i) => { p.problem[i] = s.baseProblem[i]!; p.plan[i] = zeros(s.n); p.wasPlanned[i] = false; p.inherited[i] = 0; });
  s.skips.length = s.baseSkips;
  for (let round = 1; round <= s.n + 2; round++) {
    p.rounds = round;
    p.moved = false;
    p.movedNode = flags(s.n);
    planRound(s);
    if (round >= 2 && !p.moved) return true;
  }
  return false;
}

/**
 * R-PLN-15: the shift whose pass ends on the last date: step by the gap; when the end does not
 * move, by the gap to the end of what moved; stop when nothing moved or the end stays after the
 * last date. No shift lands on it: the pass without a shift is kept (unreached).
 */
function reachLastDate(s: State): boolean {
  const end = (): number => openEnd(s.lines, s.p.plan);
  const baseEnd = end();
  if (baseEnd === 0 || baseEnd === s.lastDate) return true;
  const basePass = clonePass(s.p);
  const keptSkips = s.skips.slice(s.baseSkips);
  let previous = baseEnd;
  let shift = s.lastDate - baseEnd;
  if (!forwardPass(s, shift)) return false;
  let e = end();
  const maxPasses = s.input.maxPasses ?? 15;
  while (e !== s.lastDate && s.passes < maxPasses) {
    if (e === previous) {
      if (e > s.lastDate) break;
      const reach = movedEnd(s.lines, s.p.plan, basePass.plan);
      if (reach === 0) break;
      shift += s.lastDate - reach;
    } else shift += s.lastDate - e;
    previous = e;
    if (!forwardPass(s, shift)) return false;
    e = end();
  }
  if (e === s.lastDate) return true;
  s.p = basePass;
  s.unreached = true;
  s.reachedEnd = baseEnd;
  s.skips.length = s.baseSkips;
  s.skips.push(...keptSkips);
  return true;
}

/** R-PLN-17, R-PLN-22: the notes of the preview, from the final state. */
function addNotes(s: State, notes: PlanMessage[]): void {
  const { nets, names, mode, today = 0, skipFirst = -1 } = s.input;
  const p = s.p;
  notCountedNotes(s.lines, nets, names, p.problem, p.plan, notes);
  const upper = s.lines[0]!;
  const anchor = s.anchorOf[0]!;
  if (mode === 'selected' && anchor >= 0 && !p.problem[0] && p.wasPlanned[0]) {
    const fx = [...p.lastFx[0]!]; const held = [...p.lastHeld[0]!]; const cut = [...s.cut[0]!];
    for (let node = 0; node < s.n; node++) if (upper.done[node] && !upper.open[node] && upper.stored[node]! > 0) { fx[node] = 0; held[node] = 0; cut[node] = false; }
    const net = nets[upper.net]!;
    const byLevels = ancestorsCutOff(net, upper.open, anchor, { fixed: fx, held, cut, steady: s.steady[0], written: p.plan[0] });
    const cutOff = ancestorsCutOff(net, upper.open, anchor, { fixed: p.lastFx[0], held: p.lastHeld[0], cut: s.cut[0], steady: s.steady[0], written: p.plan[0] }) - byLevels;
    if (byLevels > 0) notes.push(msg('NOTE_CUT_BY_LEVELS', { count: byLevels, anchor: names[anchor]! }));
    if (cutOff > 0) notes.push(msg('NOTE_CUT_BY_COMPLETED', { count: cutOff, anchor: names[anchor]! }));
  }
  const counted = s.lines.map((_, i) => !p.problem[i] && p.wasPlanned[i]!);
  if (mode === 'first' || mode === 'last') {
    endsNotes({ counted, kept: p.keptOwn, undated: p.undated, plans: p.plan, today, wantLast: mode === 'last', unreached: s.unreached, lastDate: s.lastDate, reachedEnd: s.reachedEnd }, notes);
  }
  orphanNotes(s.lines, nets, names, counted, p.inherited, p.lastOrphan, notes, skipFirst);
  s.lines.forEach((line, i) => {
    if (!counted[i]) return;
    const count = endsAfterHeld(nets[line.net]!.succs, line.open, p.plan[i]!, p.lastHeld[i], s.steady[i]);
    if (count > 0) notes.push(msg('NOTE_AFTER_HELD', { count, line: line.label }));
  });
}

/** R-PLN-12..17: every line of a project, by rounds. */
export function planProjectLines(input: ProjectInput): ProjectPlan {
  const n = input.names.length;
  const lines = input.lines;
  const out: ProjectPlan = { reason: null, planned: lines.map(() => zeros(n)), skips: [], notes: [], backRounds: 0, forwardRounds: 0, linePlans: 0, forwardPasses: 0 };
  if (n <= 0 || lines.length === 0) return out;
  const skipFirst = input.skipFirst ?? -1;
  const first = firstNodes(lines, input.nets, skipFirst);
  const s: State = {
    n, input, lines, restricted: false, cut: [], steady: [], anchorOf: lines.map(() => -1), startAnchor: lines.map(() => -1),
    firstOf: first.firstOf, firstFrom: first.firstFrom, blocked: first.blocked, boundDate: 0, lastDate: 0, endsLine: -1,
    baseProblem: [], baseSkips: 0, passes: 0, plans: 0, unreached: false, reachedEnd: 0, skips: out.skips,
    p: {
      problem: lines.map((line) => line.problem), plan: lines.map(() => zeros(n)), lastFx: lines.map(() => null), lastHeld: lines.map(() => null),
      lastStarts: lines.map(() => null), wasPlanned: lines.map(() => false), keptOwn: lines.map(() => 0), undated: lines.map(() => 0),
      lastOrphan: lines.map(() => 0), inherited: lines.map(() => 0), moved: false, movedNode: flags(n), shift: 0, rounds: 0,
    },
  };
  setCutNodes(s);
  const label = lines[0]!.label;
  const refuse = (reason: PlanMessage, kind: PlanSkip['kind'], line: number): ProjectPlan => {
    out.reason = reason;
    out.skips.push({ label, reason, kind, line });
    out.planned = lines.map(() => zeros(n));
    return out;
  };
  const loopMessage = (detail: PlanParam): PlanMessage => msg('LEVEL_LOOP', { project: label, detail });

  // 0. A loop between the levels refuses the project before any round.
  if (!input.skipLoopCheck) {
    const path = levelLoop(lines, input.nets, input.names, false, skipFirst);
    if (path) return refuse(loopMessage(path), 'loop', 0);
  }
  // The lines read with a problem, named first.
  lines.forEach((line, i) => { if (line.problem) out.skips.push({ label: line.label, reason: line.problem, kind: 'line', line: i }); });
  if (input.mode === 'selected') {
    const lineSkips: PlanSkip[] = [];
    const reason = setAnchors(s, lineSkips);
    if (reason) return refuse(reason, 'noDate', -1);
    out.skips.push(...lineSkips);
  }
  // 1. First / last: the first start S, the last date D.
  if (input.mode === 'first' || input.mode === 'last') {
    const loop = setEnds(s, out);
    if (loop) return refuse(loopMessage(loop), 'loop', 0);
  }
  // 2. Forward, by rounds (last: the passes that land on the last date).
  s.baseProblem = [...s.p.problem];
  s.baseSkips = out.skips.length;
  let stable = forwardPass(s, 0);
  if (stable && input.mode === 'last') stable = reachLastDate(s);
  out.forwardRounds = s.p.rounds;
  out.linePlans = s.plans;
  out.forwardPasses = s.passes;
  if (stable && s.unreached && s.endsLine < 0 && (input.firstBound ?? 0) <= 0) return refuse(msg('LAST_UNREACHED', { date: isoOf(s.lastDate) }), 'noDate', -1);
  if (!stable) return refuse(loopMessage(msg('STILL_MOVING', { types: movingText(s.p.movedNode, input.names) })), 'loop', 0);
  // 3. The notes, then the plans.
  addNotes(s, out.notes);
  out.planned = s.p.plan;
  return out;
}
