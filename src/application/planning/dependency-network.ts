// The networks of a whole project as the Dependencies window reads them (port
// of the reading part of Sch_DependencyRows: ReadLines, IndexLine, FixLine,
// ReadFirst, ReadEffective): for the line of the project and each line under
// it, the item that stands for each type (R-SCH-122), where the links of each
// type come from (R-SCH-39), the date the other level gives a type a line does
// not plan (R-SCH-123), the first item of the project F (R-SCH-124) and the
// dates the links of the line shown read (R-SCH-41). Rules: domain/work/deps.
import { buildLinks, effectiveDates, firstFollowers, firstNode, fixedDates, followsFirst, standsForType, type FixedDates, type LineNetwork, type LinkSource } from '../../domain/work/deps/links';
import { formatPath } from '../../domain/work/deps/graph';
import { nodesOf, ownTexts, readDate, type LineGroup, type NodeSet, type PlanBook, type ProjectGroup } from '../../domain/planning/reading';
import { linesUnder, statusContext, type LineRef } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import type { Rec } from '../../domain/model/records';
import { textOf } from '../../domain/util/text';

/** 3 open, 2 completed, 1 cancelled, 0 none: what stands for a type in a line, in this order. */
export type Rank = 0 | 1 | 2 | 3;

export interface DependencyNetLine {
  ref: LineRef;
  /** Per node: the item that stands for the type, none when the line has none. */
  items: (Rec | undefined)[];
  /** Per node: an open item of an active type (the dates plan it). */
  open: boolean[];
  stored: number[];
  done: boolean[];
  own: string[][];
  net: LineNetwork;
  fixed: FixedDates;
  /** Why the dates refuse the line; nothing when they accept it. */
  problem?: { kind: 'duplicate'; type: string } | { kind: 'loop'; path: string };
}

/** One link of an item: the linked type, the item that stands for it (in `line`), the date it counts for (0: none). */
export interface NetLink { side: 'before' | 'after'; node: number; source: LinkSource; item?: Rec; line: number; date: number }

export interface DependencyNet {
  set: NodeSet;
  /** The line of the project, then its lines below. */
  lines: DependencyNetLine[];
  current: number;
  rank(item: Rec | undefined): Rank;
  /** The date an item is read at: its completion once completed, else its forecast; 0 when none. */
  dateOf(item: Rec | undefined): number;
  nodeOf(item: Rec): number;
  linksOf(item: Rec): NetLink[];
}

/** The lines of one project: its own, then the living lines under it, level after level. */
export function refsOf(book: PlanBook, projectId: string): LineRef[] {
  const ctx = book.ctx;
  const refs: LineRef[] = [{ level: ctx.levels[0]!, id: projectId }];
  const under = (parent: LineRef): void => {
    for (const level of ctx.levels.filter((candidate) => candidate.parent === parent.level.key)) {
      for (const rec of linesUnder(ctx, level, parent.id)) { refs.push({ level, id: rec.id }); under({ level, id: rec.id }); }
    }
  };
  under(refs[0]!);
  return refs;
}

export const groupOf = (project: ProjectGroup | undefined, ref: LineRef): LineGroup | undefined =>
  project?.lines.find((candidate) => candidate.ref.level.key === ref.level.key && candidate.ref.id === ref.id);

const sorted = (list: readonly number[]): number[] => [...list].sort((a, b) => a - b);

/** The networks of the project of `shown`; undefined without a catalogue of types (the links are then those the items name). */
export function dependencyNet(book: PlanBook, projectId: string, shown: LineRef): DependencyNet | undefined {
  const project = book.projects.get(projectId);
  const typeField = book.ctx.options.item.fields.type;
  if (!book.typed || !project || !typeField) return undefined;
  const set = nodesOf(book, project);
  const n = set.codes.length;
  const status = statusContext(book.ctx);
  const statusField = book.ctx.options.item.fields.status;
  const rank = (item: Rec | undefined): Rank => (!item ? 0 : isCancelled(status, item[statusField]) ? 1 : isClosed(status, item[statusField]) ? 2 : 3);
  const dateOf = (item: Rec | undefined): number => (item ? readDate(book, item, rank(item) < 3) : 0);
  const nodeOf = (item: Rec): number => set.nodeOf.get(textOf(item[typeField]).trim().toUpperCase()) ?? -1;

  const refs = refsOf(book, projectId);
  const current = refs.findIndex((ref) => ref.level.key === shown.level.key && ref.id === shown.id);
  if (current < 0) return undefined;
  const lines: DependencyNetLine[] = [];
  refs.forEach((ref, index) => {
    const group = { items: groupOf(project, ref)?.items ?? [] };
    const depth = book.ctx.levels.findIndex((level) => level.key === ref.level.key);
    const items = new Array<Rec | undefined>(n).fill(undefined);
    const stored = new Array<number>(n).fill(0);
    const storedOpen = new Array<boolean>(n).fill(false);
    const openTypes = new Set<string>();
    let problem: DependencyNetLine['problem'];
    for (const item of group.items) {
      const node = nodeOf(item);
      const mine = rank(item);
      const type = textOf(item[typeField]).trim().toUpperCase();
      // Two open items of a type: the dates refuse the line (Dom_CpmGroups.IndexGroup).
      if (mine === 3 && type !== '') {
        if (openTypes.has(type)) problem ??= { kind: 'duplicate', type: set.names[node] ?? type };
        openTypes.add(type);
      }
      if (node < 0) continue;
      const kept = rank(items[node]);
      if (mine > kept || (mine === kept && mine === 2 && dateOf(item) > dateOf(items[node]))) items[node] = item;
      const date = dateOf(item);
      if (mine >= 2 && date > 0 && standsForType(date, mine === 3, stored[node]!, storedOpen[node]!)) { stored[node] = date; storedOpen[node] = mine === 3; }
    }
    const own = ownTexts(book, set, group);
    const nodes = set.nodes.map((node, at) => ({ ...node, upper: set.depth[at]! < depth }));
    const net = buildLinks(nodes, own, index === 0 ? own : lines[0]!.own, index > 0);
    if (!problem && net.order === null) problem = { kind: 'loop', path: formatPath(net.loop) };
    lines.push({
      ref, items, stored, own, net, open: items.map((item, node) => rank(item) === 3 && set.active[node]!), done: stored.map((date, node) => date > 0 && !storedOpen[node]),
      fixed: { dates: [], held: [], fromOwn: [] }, ...(problem ? { problem } : {}),
    });
  });
  lines.forEach((line, index) => {
    const others = lines.filter((_, other) => (other === 0) !== (index === 0));
    line.fixed = fixedDates(line.stored, line.done, others.map((other) => other.stored), others.map((other) => other.done));
  });

  const here = lines[current]!;
  // F: the first type the line of the project carries, else the first the line shown carries; none in a refused line.
  const carried = (line: DependencyNetLine): boolean[] => line.items.map((item, node) => line.open[node]! || (rank(item) === 2 && dateOf(item) > 0));
  let first = lines[0]!.problem ? -1 : firstNode(carried(lines[0]!), []);
  const firstLine = first >= 0 ? 0 : current;
  if (first < 0 && !lines[0]!.problem && !here.problem) first = firstNode([], carried(here));
  const effective = effectiveDates(here.net, here.fixed.dates.map((date, node) => (here.open[node] ? dateOf(here.items[node]) : date)), here.open, here.fixed.held);

  /** One predecessor: the item of the line, else those of the other level that date the type (Sch_DependencyRows.AddPredecessor). */
  const predecessor = (node: number, source: LinkSource): NetLink[] => {
    const link = (item: Rec | undefined, line: number, date = effective[node]!): NetLink => ({ side: 'before', node, source, line, date, ...(item ? { item } : {}) });
    const pinned = here.fixed.dates[node]!;
    if (here.open[node] || (pinned > 0 && here.fixed.fromOwn[node])) return [link(here.items[node], current)];
    if (current > 0) {
      const above = lines[0]!.items[node];
      return [above && (pinned > 0 || !here.items[node]) ? link(above, 0) : link(here.items[node], current)];
    }
    const out = lines.flatMap((line, index): NetLink[] => {
      if (!line.items[node]) return [];
      // The project line's own date counts only completed: open, its type is inactive.
      const date = index === 0 && !line.done[node] ? 0 : line.stored[node]!;
      return [link(line.items[node], index, pinned === 0 || date === pinned ? effective[node]! : date)];
    });
    return out.length > 0 ? out : [link(undefined, current)];
  };

  const linksOf = (item: Rec): NetLink[] => {
    const node = nodeOf(item);
    if (node < 0) return [];
    const out = sorted(here.net.preds[node]!).flatMap((other) => predecessor(other, here.net.sources[node]!));
    if (rank(item) === 3 && set.active[node] && first >= 0 && !here.problem && followsFirst(node, first, here.net.preds)) {
      const start = lines[firstLine]!.items[first];
      out.push({ side: 'before', node: first, source: 'first', line: firstLine, date: dateOf(start), ...(start ? { item: start } : {}) });
    }
    const after = (line: number, other: number, source: LinkSource): void => {
      const rec = lines[line]!.items[other];
      out.push({ side: 'after', node: other, source, line, date: 0, ...(rec ? { item: rec } : {}) });
    };
    const elsewhere = (other: number): boolean => lines.some((line, index) => (current > 0 ? index === 0 : index > 0) && rank(line.items[other]) >= 2);
    for (const other of sorted(here.net.succs[node]!)) {
      if (here.items[other] || !elsewhere(other)) after(current, other, here.net.sources[other]!);
    }
    // The items of the other level that follow this one because their line takes its date (AddAfter, TakesOther).
    if (rank(item) >= 2) {
      lines.forEach((line, index) => {
        if ((current > 0 ? index !== 0 : index === 0) || line.open[node] || line.fixed.fromOwn[node] || line.problem) return;
        for (const other of sorted(line.net.succs[node]!)) if (line.items[other]) after(index, other, line.net.sources[other]!);
      });
    }
    if (node === first && lines[firstLine]!.items[node]?.id === item.id) {
      lines.forEach((line, index) => {
        if ((firstLine > 0 && index !== current) || line.problem) return;
        for (const other of firstFollowers(first, line.net.preds, line.open)) after(index, other, 'first');
      });
    }
    return out;
  };
  return { set, lines, current, rank, dateOf, nodeOf, linksOf };
}
