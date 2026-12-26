// What a calculation reads of the workspace (port of Dom_CpmGroups): the
// nodes of the network, the lines of each project and, for one line, the
// arrays the rounds work on. With a catalogue of types a node is a type and a
// line carries at most one open item per type (the Tracker); without one a
// node is an item of the project and its predecessors are other items.
// One pass over the items builds the groups: a calculation of every project
// stays linear in the number of items (R-PLN-23).
import type { Rec } from '../model/records';
import { parseDate, toSerial } from '../util/dates';
import { parseNumber } from '../util/numbers';
import { isBlank, textOf } from '../util/text';
import { parseLeadTime } from '../work/dates';
import { buildGraph, formatPath, groupLinks, splitCodes, type TypeNode } from '../work/deps/graph';
import { standsForType } from '../work/deps/links';
import { NOTE_HEAD } from '../work/levelchange';
import {
  isTypeActive, lineKey, lineLabel, lineOf, rootIdOf, statusContext, typeLevel, typeName, typesInOrder, type LineRef, type WorkContext,
} from '../work/model';
import { isCancelled, isClosed, isDone } from '../work/status';
import { calendarOf, type PlanCalendar } from './calendar';
import type { Net } from './forward';
import { flags, zeros, type PlanLine } from './lines';
import { msg, type PlanMessage } from './messages';
import type { PlanningOptions } from './options';

/** The nodes of a network and the networks built on them (0: the catalogue's, then one per set of own links, R-PLN-07). */
export interface NodeSet {
  /** The id of the type (or of the item) of each node. */
  ids: string[];
  codes: string[];
  names: string[];
  active: boolean[];
  defaults: unknown[];
  /** Depth of the level of each node (0: the root level). */
  depth: number[];
  nodes: TypeNode[];
  nodeOf: Map<string, number>;
  nets: Net[];
  own: Map<string, { net: number; loop: string[] }>;
  /** Why nothing can be calculated on these nodes (an empty catalogue, a loop), or null. */
  problem: PlanMessage | null;
}

export interface LineGroup { ref: LineRef; key: string; label: string; depth: number; items: Rec[] }
/** The lines of a project: its own first (maybe without any item), then the lines below in the order of their items. */
export interface ProjectGroup { id: string; lines: LineGroup[] }

export interface PlanBook {
  ctx: WorkContext;
  options: PlanningOptions;
  calendar: PlanCalendar;
  /** True when the nodes are the types of a catalogue. */
  typed: boolean;
  /** The nodes of the catalogue (typed), shared by every project. */
  catalogue?: NodeSet;
  projects: Map<string, ProjectGroup>;
  leadField?: string;
  predecessorField?: string;
  sets: Map<string, NodeSet>;
}

const code = (value: unknown): string => textOf(value).trim().toUpperCase();
const EMPTY: Net = { preds: [], succs: [], order: [] };

function nodeSet(ids: string[], names: string[], active: boolean[], defaults: unknown[], depth: number[], texts: string[][], parallel: boolean[], chain: boolean, loopCode: 'CATALOGUE_LOOP' | 'ITEM_LOOP'): NodeSet {
  const codes = ids.map(code);
  const nodes = codes.map((value, index): TypeNode => ({ code: value, predecessors: texts[index]!, parallel: parallel[index] }));
  const nodeOf = new Map<string, number>();
  codes.forEach((value, index) => { if (value !== '' && !nodeOf.has(value)) nodeOf.set(value, index); });
  const set: NodeSet = { ids, codes, names, active, defaults, depth, nodes, nodeOf, nets: [EMPTY], own: new Map(), problem: null };
  // Without a catalogue no link at all means no order at all: the fallback chain is the rule of a catalogue (R-SCH-32).
  if (!chain && !texts.some((list) => list.length > 0)) {
    set.nets[0] = { preds: codes.map(() => []), succs: codes.map(() => []), order: codes.map((_, index) => index) };
    return set;
  }
  const graph = buildGraph(codes, texts, parallel);
  // A loop of types is named by their codes (the Tracker's words); a loop of items by their titles, which the user knows them by.
  const named = (value: string): string => (loopCode === 'ITEM_LOOP' ? names[nodeOf.get(value) ?? -1] ?? value : value);
  if (graph.order === null) set.problem = msg(loopCode, { path: formatPath(graph.loop.map(named)) });
  else set.nets[0] = { preds: graph.preds, succs: graph.succs, order: graph.order };
  return set;
}

/**
 * One read of the items: the lines of every project, the nodes of the catalogue.
 * R-PLN-03: a line is the project itself (its steps) or a line below it (a PN Level); C-PLN-05: the level of a
 * type says which. C-PLN-01, C-PLN-02, C-PLN-03, C-PLN-04: the predecessors of a type, "parallel with previous",
 * the order and the active flag are read from the catalogue; C-PLN-06, C-PLN-07: the lead time of an item, else
 * the default of its type; C-PLN-08: the predecessors of its own; C-PLN-12: what closes or cancels an item is a
 * role of its status, never a name.
 */
export function readBook(ctx: WorkContext, options: PlanningOptions): PlanBook {
  const fields = ctx.options.item.fields;
  const types = ctx.options.types;
  const typed = types !== undefined && fields.type !== undefined;
  const book: PlanBook = {
    ctx, options, calendar: calendarOf(options.calendar), typed, projects: new Map(), sets: new Map(),
    leadField: options.fields.leadTime ?? fields.leadTime, predecessorField: options.fields.predecessors ?? fields.predecessors,
  };
  if (typed) {
    const list = typesInOrder(ctx);
    const depthOf = (key: string | undefined): number => Math.max(0, ctx.levels.findIndex((level) => level.key === key));
    const yes = (value: unknown): boolean => value === true || /^yes$/i.test(textOf(value));
    book.catalogue = nodeSet(
      list.map((type) => type.id), list.map((type) => typeName(ctx, type)), list.map((type) => isTypeActive(ctx, type)),
      list.map((type) => (types.fields.defaultLeadTime ? type[types.fields.defaultLeadTime] : undefined)),
      list.map((type) => depthOf(typeLevel(ctx, type)?.key)),
      list.map((type) => (types.fields.predecessors ? splitCodes(type[types.fields.predecessors]) : [])),
      list.map((type) => (types.fields.parallelWithPrevious ? yes(type[types.fields.parallelWithPrevious]) : false)), true, 'CATALOGUE_LOOP',
    );
    if (list.length === 0) book.catalogue.problem = msg('CATALOGUE_EMPTY');
  }
  const keptHead = options.keptHead ?? `${ctx.options.levelChange?.noteHead ?? NOTE_HEAD}: closed`;
  const status = statusContext(ctx);
  const entity = ctx.options.item.entity;
  const byKey = new Map<string, LineGroup>();
  const projectOf = (id: string): ProjectGroup => {
    let project = book.projects.get(id);
    if (!project) {
      const ref: LineRef = { level: ctx.levels[0]!, id };
      const root: LineGroup = { ref, key: lineKey(ref), label: '', depth: 0, items: [] };
      byKey.set(root.key, root);
      project = { id, lines: [root] };
      book.projects.set(id, project);
    }
    return project;
  };
  for (const item of ctx.reader.table(entity).all()) {
    if (ctx.reader.isHidden(entity, item.id)) continue;
    const ref = lineOf(ctx, item);
    const rootId = rootIdOf(ctx, item);
    if (!ref || rootId === '') continue;
    const project = projectOf(rootId);
    const key = lineKey(ref);
    let group = byKey.get(key);
    if (!group) {
      group = { ref, key, label: '', depth: Math.max(0, ctx.levels.findIndex((level) => level.key === ref.level.key)), items: [] };
      byKey.set(key, group);
      project.lines.push(group);
    }
    // An item kept by a change of level names its line but is not read (R-SCH-58).
    const kept = fields.comments !== undefined && isClosed(status, item[fields.status]) && textOf(item[fields.comments]).trim().startsWith(keptHead);
    if (!kept) group.items.push(item);
  }
  return book;
}

/** How a line is named in the messages: its label, read once. */
export function labelOf(book: PlanBook, line: LineGroup): string {
  if (line.label === '') line.label = lineLabel(book.ctx, line.ref) || line.ref.id;
  return line.label;
}

/** The nodes a project is calculated on: those of the catalogue, else its own items in order. */
export function nodesOf(book: PlanBook, project: ProjectGroup): NodeSet {
  if (book.catalogue) return book.catalogue;
  let set = book.sets.get(project.id);
  if (set) return set;
  const fields = book.ctx.options.item.fields;
  const status = statusContext(book.ctx);
  const items = project.lines.flatMap((line) => line.items.filter((item) => !isCancelled(status, item[fields.status])).map((item) => ({ item, depth: line.depth })));
  const field = book.predecessorField;
  set = nodeSet(
    items.map(({ item }) => item.id), items.map(({ item }) => (fields.title ? textOf(item[fields.title]) : '') || item.id), items.map(() => true),
    items.map(() => book.options.emptyLeadTime), items.map(({ depth }) => depth),
    items.map(({ item }) => (field ? splitCodes(item[field]) : [])), items.map(() => false), false, 'ITEM_LOOP',
  );
  book.sets.set(project.id, set);
  return set;
}

/** The date an item is read at: its completion date once closed (else its end), its end while open; 0 = none (R-PLN-04). */
export function readDate(book: PlanBook, item: Rec, closed: boolean): number {
  const fields = book.ctx.options.item.fields;
  const date = (closed && fields.completedOn ? parseDate(item[fields.completedOn]) : null) ?? parseDate(item[fields.end]);
  return date ? toSerial(date) : 0;
}

/** A lead time in days: a whole number with a catalogue; without one, a number of days rounded up. */
function leadOf(book: PlanBook, value: unknown): number | null {
  const max = book.ctx.options.maxLeadTime;
  if (book.typed) return parseLeadTime(value, max);
  const days = typeof value === 'number' ? value : isBlank(value) ? null : parseNumber(value);
  return days === null || !Number.isFinite(days) || days < 0 || days > max ? null : Math.ceil(days);
}

/** R-PLN-05: the lead time of an open item: its own, else the default of its type; or why it cannot be used. */
export function readLead(book: PlanBook, set: NodeSet, item: Rec, node: number): { days: number; fail: PlanMessage | null } {
  const own = book.leadField ? item[book.leadField] : undefined;
  const fallback = set.defaults[node];
  const days = leadOf(book, isBlank(own) ? fallback : own);
  if (days !== null) return { days, fail: null };
  const type = set.names[node]!;
  if (!isBlank(own)) return { days: 0, fail: msg('LEAD_UNUSABLE', { type, value: textOf(own) }) };
  if (isBlank(fallback)) return { days: 0, fail: msg(book.typed ? 'LEAD_NO_DEFAULT' : 'LEAD_NONE', { type }) };
  return { days: 0, fail: msg('LEAD_DEFAULT_UNUSABLE', { type, value: textOf(fallback) }) };
}

/** The first own predecessors of each node among the items of a line. */
export function ownTexts(book: PlanBook, set: NodeSet, line: Pick<LineGroup, 'items'>): string[][] {
  const out: string[][] = set.codes.map(() => []);
  const field = book.predecessorField;
  const typeField = book.ctx.options.item.fields.type;
  if (!field || !typeField) return out;
  for (const item of line.items) {
    const own = splitCodes(item[field]);
    const node = own.length > 0 ? set.nodeOf.get(code(item[typeField])) : undefined;
    if (node !== undefined && out[node]!.length === 0) out[node] = own;
  }
  return out;
}

/** R-PLN-07: the network of a line: the catalogue's, the own links of its items in their place; a line below takes those of the upper steps too. */
function lineNet(book: PlanBook, set: NodeSet, project: ProjectGroup, line: LineGroup): { net: number; problem: PlanMessage | null } {
  if (!book.typed) return { net: 0, problem: null };
  const own = ownTexts(book, set, line);
  const named = set.names.filter((_, node) => own[node]!.length > 0);
  if (line !== project.lines[0]) {
    const above = ownTexts(book, set, project.lines[0]!);
    set.codes.forEach((_, node) => {
      if (set.depth[node]! < line.depth && own[node]!.length === 0 && above[node]!.length > 0) { own[node] = above[node]!; named.push(set.names[node]!); }
    });
  }
  if (!own.some((list) => list.length > 0)) return { net: 0, problem: null };
  const signature = own.map((list) => list.join(';')).join('\u001e');
  let kept = set.own.get(signature);
  if (!kept) {
    const map = new Map<string, string[]>();
    own.forEach((list, node) => { if (list.length > 0) map.set(set.codes[node]!, list); });
    const graph = buildGraph(set.codes, groupLinks(set.nodes, map), set.nodes.map((node) => node.parallel === true));
    if (graph.order === null) kept = { net: 0, loop: graph.loop };
    else { set.nets.push({ preds: graph.preds, succs: graph.succs, order: graph.order }); kept = { net: set.nets.length - 1, loop: [] }; }
    set.own.set(signature, kept);
  }
  if (kept.loop.length === 0) return { net: kept.net, problem: null };
  return { net: 0, problem: msg('OWN_LOOP', { names: named.join(', '), loop: msg('CATALOGUE_LOOP', { path: formatPath(kept.loop) }) }) };
}

export interface LineRead {
  line: PlanLine;
  /** The open item of each node (undefined: none). */
  rows: (Rec | undefined)[];
  /** True when the line carries an open item at all. */
  anyOpen: boolean;
}

/**
 * R-PLN-04: all a calculation reads of one line (Dom_CpmGroups.LineInputs). `anchorNode`: a node
 * read open whatever the state of its type (the anchor of the command); -1 = none.
 */
export function readLine(book: PlanBook, project: ProjectGroup, line: LineGroup, anchorNode = -1): LineRead {
  const set = nodesOf(book, project);
  const n = set.codes.length;
  const fields = book.ctx.options.item.fields;
  const status = statusContext(book.ctx);
  const out: PlanLine = { label: labelOf(book, line), stored: zeros(n), done: flags(n), open: flags(n), duration: zeros(n), fail: new Array<PlanMessage | null>(n).fill(null), net: 0, problem: null };
  const rows = new Array<Rec | undefined>(n).fill(undefined);
  const fromOpen = flags(n);
  const unknown = new Set<string>();
  let anyOpen = false;
  for (const item of line.items) {
    const typeKey = book.typed ? code(item[fields.type!]) : code(item.id);
    const node = set.nodeOf.get(typeKey);
    const closed = isClosed(status, item[fields.status]);
    if (node !== undefined && !isCancelled(status, item[fields.status])) {
      const date = readDate(book, item, closed);
      if (date > 0 && standsForType(date, !closed, out.stored[node]!, fromOpen[node]!)) { out.stored[node] = date; fromOpen[node] = !closed; }
    }
    if (typeKey === '' || closed) continue;
    anyOpen = true;
    // C-PLN-02: two open items of one type on a line: the order between them is undefined.
    if (node === undefined ? unknown.has(typeKey) : rows[node] !== undefined) {
      if (out.problem === null) out.problem = msg('DUPLICATE_TYPE', { type: book.typed ? textOf(item[fields.type!]) : typeKey });
      continue;
    }
    if (node === undefined) unknown.add(typeKey);
    else rows[node] = item;
  }
  for (let node = 0; node < n; node++) out.done[node] = out.stored[node]! > 0 && !fromOpen[node];
  if (out.problem !== null) return { line: out, rows: new Array<Rec | undefined>(n).fill(undefined), anyOpen };
  for (let node = 0; node < n; node++) {
    const item = rows[node];
    if (!item || !(set.active[node] || node === anchorNode)) continue;
    out.open[node] = true;
    const lead = readLead(book, set, item, node);
    out.duration[node] = lead.days;
    out.fail[node] = lead.fail;
  }
  const network = lineNet(book, set, project, line);
  out.net = network.net;
  out.problem = network.problem;
  return { line: out, rows, anyOpen };
}

/** R-PLN-13: the line carries a completed item of the node without any date. */
export function completedWithoutDate(book: PlanBook, project: ProjectGroup, line: LineGroup, node: number): boolean {
  const set = nodesOf(book, project);
  const fields = book.ctx.options.item.fields;
  const status = statusContext(book.ctx);
  return line.items.some((item) => set.nodeOf.get(book.typed ? code(item[fields.type!]) : code(item.id)) === node
    && isDone(status, item[fields.status]) && readDate(book, item, true) === 0);
}

/** R-PLN-14, R-PLN-15: the start (or the end) date of a project as a day, 0 when none. */
export function projectBound(book: PlanBook, project: ProjectGroup, wantEnd: boolean): number {
  const field = wantEnd ? book.options.bounds.end : book.options.bounds.start;
  const root = book.ctx.levels[0];
  if (!field || !root) return 0;
  const date = parseDate(book.ctx.reader.table(root.entity).get(project.id)?.[field]);
  return date ? toSerial(date) : 0;
}
