// The commands of a calculation over what was read of the workspace (port of
// Dom_Cpm: PlanLine, PlanProject, PlanAll): which lines are anchored, on
// what, and the dates to write. Nothing is written here: the outcome is the
// preview the user confirms (R-PLN-18..20).
import type { Rec } from '../model/records';
import { textOf } from '../util/text';
import { anchorOfProject, earliestCompleted } from './anchors';
import { planProjectLines } from './levels';
import type { PlanLine, PlanMode, PlanSkip } from './lines';
import { msg, sayPlan, type PlanMessage } from './messages';
import { isoOf } from './notes';
import { completedWithoutDate, labelOf, nodesOf, projectBound, readDate, readLine, type NodeSet, type PlanBook, type ProjectGroup } from './reading';

/** One date to write: the open item of a node of a line. */
export interface PlanUpdate {
  itemId: string;
  projectId: string;
  lineKey: string;
  line: string;
  type: string;
  /** The item is a step of the project itself (line 0), not of a line below. */
  upper: boolean;
  /** Day serials; 0 = no date before. */
  oldDate: number;
  newDate: number;
}

export interface PlanOutcome {
  /** Why the command is refused as a whole, or null. */
  reason: PlanMessage | null;
  updates: PlanUpdate[];
  skips: PlanSkip[];
  notes: PlanMessage[];
  /** What the dates start from, for the preview. */
  anchor: PlanMessage | null;
  /** Projects with at least one date to write. */
  projects: number;
}

/** How the catalogue of types is named in a list of what was left out ("Activity Types"). */
function catalogueLabel(book: PlanBook): string {
  const entity = book.ctx.options.types?.entity;
  const def = entity ? book.ctx.reader.entityDef(entity) : undefined;
  return book.options.catalogueName ?? def?.labelPlural ?? def?.label ?? sayPlan(msg('CATALOGUE'));
}

const empty = (reason: PlanMessage | null = null): PlanOutcome => ({ reason, updates: [], skips: [], notes: [], anchor: null, projects: 0 });

interface ProjectRead { set: NodeSet; lines: PlanLine[]; rows: (Rec | undefined)[][] }

/** The lines of a project as the rounds read them; `anchorLine`: the only line the anchor is read open in (-1: every line). */
function readProject(book: PlanBook, project: ProjectGroup, anchorNode: number, anchorLine = -1): ProjectRead {
  const set = nodesOf(book, project);
  const lines: PlanLine[] = [];
  const rows: (Rec | undefined)[][] = [];
  project.lines.forEach((group, index) => {
    const read = readLine(book, project, group, anchorLine < 0 || anchorLine === index ? anchorNode : -1);
    lines.push(read.line);
    rows.push(read.rows);
  });
  return { set, lines, rows };
}

/** R-PLN-13: the node of the anchor of From Selected Date, or why there is none. */
function anchorNodeOf(book: PlanBook, set: NodeSet, mode: PlanMode, anchorId: string): { node: number; reason: PlanMessage | null } {
  if (set.problem) return { node: -1, reason: set.problem };
  if (set.codes.length === 0) return { node: -1, reason: msg(book.typed ? 'CATALOGUE_EMPTY' : 'NOTHING_TO_DATE') };
  if (mode !== 'selected') return { node: -1, reason: null };
  const node = set.nodeOf.get(anchorId.trim().toUpperCase());
  return node === undefined ? { node: -1, reason: msg('TYPE_UNKNOWN', { code: anchorId }) } : { node, reason: null };
}

interface EndsPick { anchors: number[]; boundDate: number; firstBound: number; anchor: PlanMessage | null; reason: PlanMessage | null; skip: PlanMessage | null }

/** R-PLN-14, R-PLN-15: the anchor of From First / Last Date: an open dated item, else the bound of the project, else its first completed item. */
function endsAnchor(book: PlanBook, project: ProjectGroup, read: ProjectRead, mode: PlanMode): EndsPick {
  const wantLast = mode === 'last';
  const label = read.lines[0]!.label;
  const out: EndsPick = { anchors: read.lines.map(() => -1), boundDate: 0, firstBound: 0, anchor: null, reason: null, skip: null };
  const pick = anchorOfProject(read.lines, wantLast);
  if (pick) {
    out.anchors[pick.line] = pick.node;
    const line = read.lines[pick.line]!;
    out.anchor = msg(wantLast ? 'TO_LAST' : 'FROM_FIRST', { type: read.set.names[pick.node]!, line: line.label, date: isoOf(line.stored[pick.node]!) });
    return out;
  }
  out.boundDate = projectBound(book, project, wantLast);
  if (out.boundDate > 0) {
    out.anchor = msg(wantLast ? 'TO_END_BOUND' : 'FROM_START_BOUND', { project: label, date: isoOf(out.boundDate) });
    if (wantLast) out.firstBound = projectBound(book, project, false) || earliestCompleted(read.lines);
    return out;
  }
  if (!wantLast) {
    out.boundDate = earliestCompleted(read.lines);
    if (out.boundDate > 0) { out.anchor = msg('FROM_FIRST_COMPLETED', { project: label, date: isoOf(out.boundDate) }); return out; }
  }
  out.reason = msg(wantLast ? 'NO_LAST_DATE' : 'NO_FIRST_DATE', { project: label });
  out.skip = msg(wantLast ? 'NO_LAST_DATE_SKIP' : 'NO_FIRST_DATE_SKIP');
  return out;
}

interface RunInput { mode: PlanMode; anchors: number[]; boundDate: number; firstBound: number; today: number; clicked: number; prefix: boolean }

/** Plans one project and appends its dates, skips and notes; a command on one line (`clicked`) returns its refusal and appends nothing. */
function runProject(book: PlanBook, project: ProjectGroup, read: ProjectRead, input: RunInput, out: PlanOutcome): PlanMessage | null {
  let skipFirst = -1;
  // An anchor of an inactive type (read open as the anchor) is never the first item.
  if (input.mode === 'selected') for (const node of input.anchors) if (node >= 0 && !read.set.active[node]) skipFirst = node;
  const plan = planProjectLines({
    lines: read.lines, nets: read.set.nets, names: read.set.names, mode: input.mode, anchors: input.anchors, boundDate: input.boundDate,
    firstBound: input.firstBound, today: input.today, skipFirst, calendar: book.calendar, maxPasses: book.options.maxPasses,
  });
  if (input.clicked >= 0) {
    if (plan.reason) return plan.reason;
    const own = plan.skips.find((skip) => skip.line === input.clicked);
    if (own) return own.reason;
  }
  out.skips.push(...plan.skips);
  const label = read.lines[0]!.label;
  for (const note of plan.notes) out.notes.push(input.prefix ? msg('PREFIXED', { label, text: note }) : note);
  if (plan.reason) return plan.reason;
  let written = 0;
  plan.planned.forEach((dates, index) => {
    const group = project.lines[index]!;
    dates.forEach((date, node) => {
      const item = read.rows[index]![node];
      if (date === 0 || !item) return;
      written++;
      out.updates.push({
        itemId: item.id, projectId: project.id, lineKey: group.key, line: labelOf(book, group), type: read.set.names[node]!, upper: index === 0,
        oldDate: readDate(book, item, false), newDate: date,
      });
    });
  });
  if (written > 0) out.projects++;
  return null;
}

/**
 * R-PLN-13..15: Update Line. `lineKey` names the line the command was run on; From Selected Date
 * starts from its item of `anchorId` (a type, or an item without a catalogue). From the line of the
 * project every line is anchored; from a line below, that line alone.
 */
export function planLine(book: PlanBook, projectId: string, lineKey: string, mode: PlanMode, anchorId: string, today: number): PlanOutcome {
  const project = book.projects.get(projectId);
  const clicked = project ? project.lines.findIndex((line) => line.key === lineKey) : -1;
  const set = project ? nodesOf(book, project) : book.catalogue;
  if (set) { const start = anchorNodeOf(book, set, mode, anchorId); if (start.reason) return empty(start.reason); }
  if (!project || clicked < 0 || !set) return empty(msg(project ? 'NO_ACTIVITY' : 'LINE_MISSING', { id: textOf(lineKey.split(':').pop() ?? lineKey) }));
  const anchorNode = anchorNodeOf(book, set, mode, anchorId).node;
  const read = readProject(book, project, anchorNode, clicked === 0 ? -1 : clicked);
  const line = read.lines[clicked]!;
  if (line.problem) return empty(line.problem);
  const out = empty();
  let anchors = read.lines.map(() => -1);
  let boundDate = 0;
  let firstBound = 0;
  if (mode === 'selected') {
    const type = set.names[anchorNode]!;
    if (!line.open[anchorNode]) {
      if (!(line.done[anchorNode] && line.stored[anchorNode]! > 0)) {
        return empty(msg(completedWithoutDate(book, project, project.lines[clicked]!, anchorNode) ? 'COMPLETED_NO_DATE' : 'NO_ACTIVE_ANCHOR', { type }));
      }
      // Completed with a date, held: what follows starts from it.
      out.anchor = msg('START_COMPLETED', { type, line: line.label, date: isoOf(line.stored[anchorNode]!) });
    } else if (line.stored[anchorNode] === 0 || line.done[anchorNode]) return empty(msg('ANCHOR_NO_DATE', { type }));
    else out.anchor = msg('FROM_SELECTED', { type, line: line.label, date: isoOf(line.stored[anchorNode]!) });
    anchors = read.lines.map((_, index) => (clicked === 0 || index === clicked ? anchorNode : -1));
  } else {
    const ends = endsAnchor(book, project, read, mode);
    if (ends.reason) return empty(ends.reason);
    ({ anchors, boundDate, firstBound } = ends);
    out.anchor = ends.anchor;
  }
  const reason = runProject(book, project, read, { mode, anchors, boundDate, firstBound, today, clicked, prefix: false }, out);
  return reason ? { ...empty(reason), anchor: out.anchor } : out;
}

/** R-PLN-13: a whole project From Selected Date: every line that carries an open item of the anchor is anchored on it. */
export function planProject(book: PlanBook, projectId: string, anchorId: string, today: number): PlanOutcome {
  const project = book.projects.get(projectId);
  const set = project ? nodesOf(book, project) : book.catalogue;
  if (set) {
    const start = anchorNodeOf(book, set, 'selected', anchorId);
    if (start.reason) return { ...empty(start.reason), skips: [{ label: catalogueLabel(book), reason: start.reason, kind: 'line', line: -1 }] };
  }
  if (!project || !set) {
    const reason = msg('PROJECT_MISSING', { id: projectId });
    return { ...empty(reason), skips: [{ label: projectId, reason, kind: 'line', line: -1 }] };
  }
  const anchorNode = anchorNodeOf(book, set, 'selected', anchorId).node;
  const read = readProject(book, project, anchorNode);
  const out = empty();
  out.anchor = msg('FROM_SELECTED_ALL', { type: set.names[anchorNode]! });
  out.reason = runProject(book, project, read, { mode: 'selected', anchors: read.lines.map(() => anchorNode), boundDate: 0, firstBound: 0, today, clicked: -1, prefix: false }, out);
  return out;
}

/**
 * R-PLN-13..15: Update All: every project, whole. From Selected Date: every line that carries an open
 * item of the anchor. From First / Last Date: one anchor per project; a project without any date
 * to start from is listed, one without an open item left out.
 */
export function planAll(book: PlanBook, mode: PlanMode, anchorId: string, today: number): PlanOutcome {
  const out = empty();
  out.anchor = mode === 'first' ? msg('ALL_FIRST') : mode === 'last' ? msg('ALL_LAST') : null;
  for (const project of book.projects.values()) {
    const set = nodesOf(book, project);
    const start = anchorNodeOf(book, set, mode, anchorId);
    if (start.reason) {
      // With a catalogue the refusal is the same for every project: said once. Without one, a project that cannot be read is listed.
      if (book.typed) return { ...empty(start.reason), skips: [{ label: catalogueLabel(book), reason: start.reason, kind: 'line', line: -1 }] };
      if (mode !== 'selected') out.skips.push({ label: labelOf(book, project.lines[0]!), reason: start.reason, kind: 'line', line: -1 });
      continue;
    }
    const read = readProject(book, project, start.node);
    let anchors = read.lines.map(() => start.node);
    let boundDate = 0;
    let firstBound = 0;
    if (mode === 'selected') out.anchor ??= msg('FROM_SELECTED_ALL', { type: set.names[start.node]! });
    else {
      if (!read.lines.some((line) => line.open.some(Boolean))) continue;
      const ends = endsAnchor(book, project, read, mode);
      if (ends.reason) { out.skips.push({ label: read.lines[0]!.label, reason: ends.skip!, kind: 'noDate', line: -1 }); continue; }
      ({ anchors, boundDate, firstBound } = ends);
    }
    runProject(book, project, read, { mode, anchors, boundDate, firstBound, today, clicked: -1, prefix: true }, out);
  }
  return out;
}

/** R-PLN-21: what a preview counts: the dates of the upper steps, those of the lines below and how many of them, the projects. */
export function countsOf(updates: readonly PlanUpdate[]): { upper: number; lower: number; lines: number; projects: number } {
  const lines = new Set<string>();
  const projects = new Set<string>();
  let upper = 0;
  for (const update of updates) {
    projects.add(update.projectId);
    if (update.upper) upper++; else lines.add(update.lineKey);
  }
  return { upper, lower: updates.length - upper, lines: lines.size, projects: projects.size };
}

/** R-PLN-21: the question before the dates are written (Dom_Cpm.QuestionText). */
export function questionOf(upper: number, lower: number, lines: number, projects: number, everyProject: boolean, undoable: boolean): PlanMessage[] {
  const out: PlanMessage[] = [msg('Q_REPLACED', { count: upper + lower })];
  if (upper > 0 && lower > 0) out.push(msg('Q_BOTH', { upper, lower, lines }));
  else if (upper > 0) out.push(msg('Q_UPPER', { upper }));
  else if (lower > 0) out.push(msg('Q_LOWER', { lower, lines }));
  if (upper + lower > 0 && everyProject) out.push(msg('Q_ACROSS', { projects }));
  if (!undoable) out.push(msg('Q_NO_UNDO'));
  out.push(msg('Q_CONTINUE'));
  return out;
}
