// The dependency network read from the workspace: the nodes are the types of
// the catalogue in display order; each line (a project, a PN Level…) is dated
// on the links of its types, the own links of its items in their place. The
// "effective predecessors" query is what the planning and the Gantt read.
import type { Rec, Refusal } from '../../model/records';
import { parseDate, toDayNumber } from '../../util/dates';
import { textOf } from '../../util/text';
import { workRefusal } from '../messages';
import {
  itemsOfLine, levelByKey, lineKey, lineLabel, lineOf, linesUnder, statusContext, typeLevel, typeName, typesInOrder, isTypeActive,
  type LineRef, type WorkContext,
} from '../model';
import { isCancelled, isClosed, isDone } from '../status';
import { formatPath, ownLoop, predecessorProblem, splitCodes, buildGraph, lineLinks, type OwnByLine, type TypeNode } from './graph';
import { buildLinks, firstNode, followsFirst, standsForType, type LineNetwork, type LinkSource } from './links';

const code = (id: unknown): string => textOf(id).toUpperCase();

/** The types as nodes of the network of a line of `level` (a type of a level above is an "upper" step there). */
export function typeNodes(ctx: WorkContext, levelKey?: string): { nodes: TypeNode[]; types: Rec[] } {
  const fields = ctx.options.types?.fields;
  const types = typesInOrder(ctx);
  const depth = (key: string | undefined): number => ctx.levels.findIndex((level) => level.key === key);
  const nodes = types.map((type): TypeNode => ({
    code: code(type.id),
    predecessors: fields?.predecessors ? splitCodes(type[fields.predecessors]) : [],
    parallel: fields?.parallelWithPrevious ? type[fields.parallelWithPrevious] === true || /^yes$/i.test(textOf(type[fields.parallelWithPrevious])) : false,
    upper: levelKey !== undefined && depth(typeLevel(ctx, type)?.key) < depth(levelKey),
  }));
  return { nodes, types };
}

/** The date an item is read at by the links: its completion date once closed, else its end (R-SCH-122). */
export function readDay(ctx: WorkContext, item: Rec): number {
  const fields = ctx.options.item.fields;
  const closed = isClosed(statusContext(ctx), item[fields.status]);
  const date = parseDate((closed && fields.completedOn ? item[fields.completedOn] : undefined) ?? item[fields.end]);
  return date ? toDayNumber(date) : 0;
}

/**
 * R-SCH-122: the item that stands for each type on a line: an open one before a completed one,
 * before a cancelled one; between two completed, the later. By type id.
 */
export function representatives(ctx: WorkContext, line: LineRef): Map<string, Rec> {
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const out = new Map<string, Rec>();
  if (!fields.type) return out;
  const rank = (item: Rec): number => (isCancelled(status, item[fields.status]) ? 0 : isClosed(status, item[fields.status]) ? 1 : 2);
  for (const item of itemsOfLine(ctx, line)) {
    const typeId = code(item[fields.type]);
    const kept = out.get(typeId);
    if (!kept) { out.set(typeId, item); continue; }
    if (rank(item) > rank(kept) || (rank(item) === rank(kept) && rank(item) === 1 && standsForType(readDay(ctx, item), false, readDay(ctx, kept), false))) out.set(typeId, item);
  }
  return out;
}

/** The own predecessors of the items of a line, by type code. */
export function ownOfLine(ctx: WorkContext, line: LineRef): Map<string, string[]> {
  const field = ctx.options.item.fields.predecessors;
  const out = new Map<string, string[]>();
  if (!field) return out;
  for (const [typeId, item] of representatives(ctx, line)) {
    const own = splitCodes(item[field]);
    if (own.length > 0) out.set(typeId, own);
  }
  return out;
}

/** The line above a line (the project line of a PN Level), if any. */
export function upperLine(ctx: WorkContext, line: LineRef): LineRef | undefined {
  const parent = line.level.parent ? levelByKey(ctx, line.level.parent) : undefined;
  const id = parent && line.level.parentField ? textOf(ctx.reader.table(line.level.entity).get(line.id)?.[line.level.parentField]) : '';
  return parent && id !== '' ? { level: parent, id } : undefined;
}

export interface LineNetworkView extends LineNetwork {
  line: LineRef;
  types: Rec[];
  /** The item that stands for each node on the line, if any. */
  items: (Rec | undefined)[];
  /** F, the node items without predecessor follow (R-SCH-124); -1 when none. */
  first: number;
}

/** R-SCH-124: a node is carried by an open item of an active type, or by a completed one that has a date. */
function carried(ctx: WorkContext, type: Rec, item: Rec | undefined): boolean {
  if (!item) return false;
  const status = statusContext(ctx);
  const value = item[ctx.options.item.fields.status];
  if (isCancelled(status, value)) return false;
  return isClosed(status, value) ? isDone(status, value) && readDay(ctx, item) > 0 : isTypeActive(ctx, type);
}

/** The network one line is dated on, with the items that stand for its nodes (R-SCH-32..35, R-SCH-39, R-SCH-124). */
export function lineNetwork(ctx: WorkContext, line: LineRef): LineNetworkView {
  const { nodes, types } = typeNodes(ctx, line.level.key);
  const upper = upperLine(ctx, line);
  const own = ownOfLine(ctx, line);
  const upperOwn = upper ? ownOfLine(ctx, upper) : new Map<string, string[]>();
  const network = buildLinks(nodes, nodes.map((node) => own.get(node.code) ?? []), nodes.map((node) => upperOwn.get(node.code) ?? []), upper !== undefined);
  const mine = representatives(ctx, line);
  const above = upper ? representatives(ctx, upper) : new Map<string, Rec>();
  const items = nodes.map((node) => mine.get(node.code));
  const first = firstNode(
    types.map((type, index) => upper !== undefined && carried(ctx, type, above.get(nodes[index]!.code))),
    types.map((type, index) => carried(ctx, type, items[index])),
  );
  return { ...network, line, types, items, first };
}

export interface EffectivePredecessor {
  /** The type that must be finished first (absent for a link between items without catalogue). */
  type?: Rec;
  /** The item that stands for it: on the line, else on the line above for an upper step. */
  item?: Rec;
  source: LinkSource;
}

/**
 * The effective predecessors of an item: its own when it has some, else those of its type (or the
 * display order), an upper step reading those of the upper line; an open item without any follows
 * the first item of its project (R-SCH-40). Without a catalogue, the items it names itself.
 */
export function effectivePredecessors(ctx: WorkContext, item: Rec): EffectivePredecessor[] {
  const fields = ctx.options.item.fields;
  const line = lineOf(ctx, item);
  if (!ctx.options.types || !fields.type) {
    if (!fields.predecessors) return [];
    return splitIds(item[fields.predecessors]).flatMap((id) => {
      const other = ctx.reader.table(ctx.options.item.entity).get(id);
      return other && !ctx.reader.isHidden(ctx.options.item.entity, id) ? [{ item: other, source: 'own' as const }] : [];
    });
  }
  if (!line) return [];
  const network = lineNetwork(ctx, line);
  const node = network.codes.indexOf(code(item[fields.type]));
  if (node < 0) return [];
  const upper = upperLine(ctx, line);
  const above = upper ? representatives(ctx, upper) : new Map<string, Rec>();
  const at = (other: number, source: LinkSource): EffectivePredecessor => ({
    type: network.types[other], item: network.items[other] ?? above.get(network.codes[other]!), source,
  });
  const preds = [...network.preds[node]!].sort((a, b) => a - b).map((other) => at(other, network.sources[node]!));
  if (preds.length === 0 && !isClosed(statusContext(ctx), item[fields.status]) && followsFirst(node, network.first, network.preds)) return [at(network.first, 'first')];
  return preds;
}

const splitIds = (value: unknown): string[] => (Array.isArray(value) ? value.map(textOf) : textOf(value).split(';')).map((id) => id.trim()).filter((id) => id !== '');

/** The own predecessors of every line of a project that has some, as the loop checks read them. */
export function ownByLineOf(ctx: WorkContext, root: LineRef): OwnByLine {
  const out: OwnByLine = new Map();
  const add = (line: LineRef): void => {
    const own = ownOfLine(ctx, line);
    if (own.size > 0) out.set(lineKey(line), own);
    for (const level of ctx.levels.filter((candidate) => candidate.parent === line.level.key)) {
      for (const rec of linesUnder(ctx, level, line.id)) add({ level, id: rec.id });
    }
  };
  add(root);
  return out;
}

/** R-SCH-36: the own predecessors proposed for an item must close no loop in the networks its project is dated on. */
export function ownPredecessorProblem(ctx: WorkContext, item: Record<string, unknown>, proposed: unknown): Refusal | null {
  const fields = ctx.options.item.fields;
  const line = lineOf(ctx, item);
  if (!line || !fields.type || !fields.predecessors || splitCodes(proposed).length === 0) return null;
  let root = line;
  for (let up = upperLine(ctx, root); up; up = upperLine(ctx, root)) root = up;
  const { nodes } = typeNodes(ctx, ctx.levels[ctx.levels.length - 1]?.key);
  const byLine = ownByLineOf(ctx, root);
  // The item's present own links do not count against the proposal.
  byLine.get(lineKey(line))?.delete(code(item[fields.type]));
  const found = ownLoop(code(item[fields.type]), proposed, lineKey(line), lineKey(root), nodes, byLine);
  if (found.path.length === 0) return null;
  const where = [...lineRefs(ctx, root)].find((candidate) => lineKey(candidate) === found.line) ?? line;
  return workRefusal('WORK_OWN_PREDECESSOR_LOOP', { line: lineLabel(ctx, where), path: formatPath(found.path) }, { field: fields.predecessors });
}

function* lineRefs(ctx: WorkContext, root: LineRef): Generator<LineRef> {
  yield root;
  for (const level of ctx.levels.filter((candidate) => candidate.parent === root.level.key)) {
    for (const rec of linesUnder(ctx, level, root.id)) yield* lineRefs(ctx, { level, id: rec.id });
  }
}

/**
 * R-SCH-06, R-SCH-69: the predecessors proposed for a type name known types, never itself, close
 * no loop in the catalogue, nor in a line whose items have links of their own.
 */
export function typePredecessorProblem(ctx: WorkContext, type: Record<string, unknown>, proposed: unknown): Refusal | null {
  const types = ctx.options.types;
  if (!types?.fields.predecessors) return null;
  const field = types.fields.predecessors;
  const links = new Map<string, string[]>();
  for (const other of ctx.reader.table(types.entity).all()) links.set(code(other.id), other.id === type.id ? [] : splitCodes(other[field]));
  const own = code(type.id);
  if (!links.has(own)) links.set(own, []);
  const problem = predecessorProblem(own, proposed, links);
  if (problem?.kind === 'self') return workRefusal('WORK_PREDECESSOR_SELF', { code: problem.code }, { field });
  if (problem?.kind === 'unknown') return workRefusal('WORK_PREDECESSOR_UNKNOWN', { code: problem.code }, { field });
  if (problem) return workRefusal('WORK_PREDECESSOR_LOOP', { path: formatPath(problem.path), code: problem.code, type: own }, { field });
  // R-SCH-69: every line that has own links is read with the proposal in place of the type's links.
  const root = ctx.levels[0];
  if (!root || !ctx.options.item.fields.predecessors) return null;
  const { nodes } = typeNodes(ctx, ctx.levels[ctx.levels.length - 1]?.key);
  const proposedNodes = nodes.map((node) => (node.code === own ? { ...node, predecessors: splitCodes(proposed) } : node));
  for (const project of ctx.reader.table(root.entity).all()) {
    const rootLine = { level: root, id: project.id };
    const byLine = ownByLineOf(ctx, rootLine);
    for (const [key, ownLinks] of byLine) {
      // A line where the item of this type has its own links is not reached by the change.
      if (ownLinks.has(own)) continue;
      const linked = lineLinks(proposedNodes, ownLinks, key === lineKey(rootLine) ? undefined : byLine.get(lineKey(rootLine)));
      const graph = buildGraph(proposedNodes.map((node) => node.code), proposedNodes.map((node) => linked.get(node.code) ?? []));
      if (graph.order !== null) continue;
      const where = [...lineRefs(ctx, rootLine)].find((candidate) => lineKey(candidate) === key) ?? rootLine;
      return workRefusal('WORK_PREDECESSOR_LOOP', { path: formatPath(graph.loop), code: own, type: own, line: lineLabel(ctx, where), variant: 'line' }, { field });
    }
  }
  return null;
}

/** The label of a type in a message: "Name (CODE)". */
export const typeLabel = (ctx: WorkContext, type: Rec): string => `${typeName(ctx, type)} (${type.id})`;
