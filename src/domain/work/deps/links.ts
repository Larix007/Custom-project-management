// The links of one line as a screen shows them (port of Dom_Links): where the
// predecessors of each node come from, the links before and after a node, the
// first item of the project that items without predecessor follow, the dates
// the links read. Pure functions over the nodes of the type network; dates
// are day numbers or ISO dates compared as texts by the callers.
import { ancestors, buildGraph, groupLinks, splitCodes, type Graph, type TypeNode } from './graph';

/** C-SCH-27: where a list of predecessors comes from. */
export type LinkSource = 'type' | 'order' | 'own' | 'upper' | 'first';

export interface LineNetwork extends Graph {
  /** The source of the predecessors of each node. */
  sources: LinkSource[];
}

/**
 * R-SCH-39: the network of one line and the source of each node's predecessors: its own, those of
 * the upper line for an upper step (in a lower line), else its type's, else the display order.
 */
export function buildLinks(
  nodes: readonly TypeNode[], lineOwn: readonly (readonly string[] | string)[], upperOwn: readonly (readonly string[] | string)[], lowerLine: boolean,
): LineNetwork {
  const base: LinkSource = nodes.some((node) => splitCodes(node.predecessors).length > 0) ? 'type' : 'order';
  const own = new Map<string, string[]>();
  const sources = nodes.map((node, index): LinkSource => {
    const mine = splitCodes(lineOwn[index] ?? []);
    const above = lowerLine && node.upper ? splitCodes(upperOwn[index] ?? []) : [];
    const code = node.code.trim().toUpperCase();
    if (mine.length > 0) { own.set(code, mine); return 'own'; }
    if (above.length > 0) { own.set(code, above); return 'upper'; }
    return base;
  });
  const graph = buildGraph(nodes.map((node) => node.code), groupLinks(nodes, own), nodes.map((node) => node.parallel === true));
  return { ...graph, sources };
}

export interface NodeLink {
  direction: 'before' | 'after';
  node: number;
  source: LinkSource;
}

/** R-SCH-39: the predecessors then the successors of a node, each in display order; the source of an "after" link is its successor's. */
export function nodeLinks(network: Pick<LineNetwork, 'preds' | 'succs' | 'sources'>, node: number): NodeLink[] {
  if (node < 0 || node >= network.preds.length) return [];
  const sorted = (list: readonly number[]): number[] => [...list].sort((a, b) => a - b);
  return [
    ...sorted(network.preds[node]!).map((other): NodeLink => ({ direction: 'before', node: other, source: network.sources[node]! })),
    ...sorted(network.succs[node]!).map((other): NodeLink => ({ direction: 'after', node: other, source: network.sources[other]! })),
  ];
}

/** R-SCH-124: F, the first node the upper line carries, else the first the line itself carries; -1 when none. */
export function firstNode(upperCarried: readonly boolean[], lineCarried: readonly boolean[]): number {
  const above = upperCarried.findIndex(Boolean);
  return above >= 0 ? above : lineCarried.findIndex(Boolean);
}

/** R-SCH-40: a node without any predecessor follows F, F itself and what F waits for aside. */
export function followsFirst(node: number, first: number, preds: readonly (readonly number[])[]): boolean {
  const n = preds.length;
  if (first < 0 || first >= n || node < 0 || node >= n || node === first) return false;
  if (preds[node]!.length > 0) return false;
  return !ancestors(preds, first)[node];
}

export function firstFollowers(first: number, preds: readonly (readonly number[])[], lineOpen: readonly boolean[]): number[] {
  return preds.flatMap((_, node) => (lineOpen[node] && followsFirst(node, first, preds) ? [node] : []));
}

/** R-SCH-41: the position of the latest date, the first on a tie; -1 when no date counts. */
export function latestPosition(dates: readonly (number | null | undefined)[]): number {
  let best = 0;
  let position = -1;
  dates.forEach((date, index) => { if (typeof date === 'number' && date > best) { best = date; position = index; } });
  return position;
}

/** R-SCH-122: whether an item stands for its type in a line rather than the one already kept: open wins, then the later date. */
export function standsForType(date: number, open: boolean, kept: number, keptOpen: boolean): boolean {
  if (kept === 0) return true;
  if (open !== keptOpen) return open;
  return Math.floor(date) > kept;
}

export interface FixedDates {
  dates: number[];
  /** The date is a completion date: no predecessor moves it. */
  held: boolean[];
  /** The held date is the line's own. */
  fromOwn: boolean[];
}

/**
 * R-SCH-123: the date that fixes each type a line does not plan: the latest of the other level;
 * a date completed in the line is held, unless the other level is completed too and later.
 */
export function fixedDates(
  lineStored: readonly number[], lineDone: readonly boolean[], otherStored: readonly (readonly number[])[], otherDone: readonly (readonly boolean[])[],
): FixedDates {
  const n = lineStored.length;
  const source = new Array<number>(n).fill(0);
  const notDone = new Array<boolean>(n).fill(false);
  otherStored.forEach((dates, k) => dates.forEach((date, node) => {
    if (node >= n || !(date > 0)) return;
    if (date > source[node]!) source[node] = date;
    if (!otherDone[k]?.[node]) notDone[node] = true;
  }));
  const out: FixedDates = { dates: [], held: [], fromOwn: [] };
  for (let node = 0; node < n; node++) {
    const sourceHeld = source[node]! > 0 && !notDone[node] ? source[node]! : 0;
    const own = lineDone[node] ? lineStored[node] ?? 0 : 0;
    const heldDate = Math.max(sourceHeld, own);
    out.dates.push(heldDate > 0 ? heldDate : source[node]!);
    out.held.push(heldDate > 0);
    out.fromOwn.push(own > sourceHeld);
  }
  return out;
}

/**
 * R-SCH-41: the dates the links read. A node the line plans keeps its own date; one it does not
 * plan lets the dates through (the latest of its predecessors), unless a date fixes it: then that
 * date, or the later base when the date is not held.
 */
export function effectiveDates(
  network: Pick<Graph, 'preds' | 'order'>, ownDates: readonly number[], present: readonly boolean[], held: readonly boolean[] = [],
): number[] {
  const result = ownDates.map(() => 0);
  for (const node of network.order ?? []) {
    result[node] = ownDates[node] ?? 0;
    if (present[node]) continue;
    const base = Math.max(0, ...network.preds[node]!.map((pred) => result[pred]!));
    if (result[node]! <= 0) result[node] = base;
    else if (base > 0 && !held[node] && base > result[node]!) result[node] = base;
  }
  return result;
}

/** R-SCH-125: "3 d", "-2 d"; empty without a float. */
export const floatText = (hasFloat: boolean, days: number): string => (hasFloat ? `${Math.round(days)} d` : '');

/** The key of the sentence that says where the predecessors of an item come from (texts of the feature). */
export const sourceKey = (source: LinkSource): string => `work.links.source.${source}`;

/** The words of a heading; the screen gives those of its language. */
export interface HeadingWords { due: string; float: string; critical: string }

/** R-SCH-42: the heading of an item among its links; `sentence` says its source, or that the dates ignore it. */
export function heading(
  input: { type: string; code: string; status: string; due: string; float: string; critical: boolean; sentence: string },
  words: HeadingWords = { due: 'due', float: 'float', critical: 'critical' },
): string {
  let text = input.type.trim();
  if (input.code.trim() !== '') text += ` (${input.code.trim()})`;
  text += ':';
  if (input.status.trim() !== '') text += ` ${input.status.trim()}`;
  if (input.due !== '') text += `, ${words.due} ${input.due}`;
  if (input.float !== '') text += `, ${words.float} ${input.float}`;
  if (input.critical) text += `, ${words.critical}`;
  return `${text}. ${input.sentence}`;
}
