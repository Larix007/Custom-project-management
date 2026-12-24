// The network of the work-item types (port of Dom_TypeGraph): each type names
// its predecessors (finish to start, no lag, C-SCH-13); an item may carry its
// own, which replace those of its type; when no type has any, the network is
// the chain of the display order with its "parallel with previous" flags.
// Pure functions over codes: the callers read the records.
import { parseNumber } from '../../util/numbers';

const PATH_SEPARATOR = ' -> ';
export const PREDECESSOR_SEPARATOR = ';';

const key = (code: unknown): string => String(code ?? '').trim().toUpperCase();

/** R-SCH-05: the codes of a text or of a list: upper case, trimmed, each once, a comma read as a separator. */
export function splitCodes(value: unknown): string[] {
  const parts = Array.isArray(value) ? value : String(value ?? '').replace(/,/g, PREDECESSOR_SEPARATOR).split(PREDECESSOR_SEPARATOR);
  const out: string[] = [];
  for (const part of parts) {
    const code = key(part);
    if (code !== '' && !out.includes(code)) out.push(code);
  }
  return out;
}

/** The stored form: "LAUNCH_ECE;GA_QCE". */
export const normalizePredecessors = (value: unknown): string => splitCodes(value).join(PREDECESSOR_SEPARATOR);
/** The displayed form: "LAUNCH_ECE, GA_QCE". */
export const displayPredecessors = (value: unknown): string => splitCodes(value).join(', ');
export const citesPredecessor = (value: unknown, code: string): boolean => splitCodes(value).includes(key(code));
export const formatPath = (codes: readonly string[]): string => codes.join(PATH_SEPARATOR);

/** A type as the network reads it, in display order. */
export interface TypeNode {
  code: string;
  predecessors: readonly string[];
  /** Starts with the previous type instead of after it (fallback chain only). */
  parallel?: boolean;
  /** A step of the upper level, present in the network of every line below (R-SCH-35). */
  upper?: boolean;
}

/** R-SCH-33: the chain of the display order; a "parallel" type shares the predecessors of the one before. */
export function chainPredecessors(codes: readonly string[], parallel: readonly boolean[]): string[][] {
  const out: string[][] = [];
  let group: string[] = [];
  let groupPredecessors: string[] = [];
  codes.forEach((raw, index) => {
    const code = key(raw);
    if (index === 0) {
      out.push([]);
      group = [code];
      groupPredecessors = [];
    } else if (parallel[index]) {
      out.push([...groupPredecessors]);
      group = [...group, code];
    } else {
      out.push([...group]);
      groupPredecessors = group;
      group = [code];
    }
  });
  return out;
}

type Links = ReadonlyMap<string, readonly string[]>;

function reachesBack(node: string, target: string, links: Links, visited: Set<string>, trail: string[]): boolean {
  if (visited.has(node)) return false;
  visited.add(node);
  for (const code of splitCodes(links.get(node) ?? [])) {
    if (code === target) return true;
    trail.push(code);
    if (reachesBack(code, target, links, visited, trail)) return true;
    trail.pop();
  }
  return false;
}

/** R-SCH-06: the loop that `proposed` as predecessors of `typeCode` would close, in the order of the work; empty when none. */
export function findLoop(typeCode: string, proposed: unknown, links: Links): string[] {
  const target = key(typeCode);
  if (target === '') return [];
  for (const candidate of splitCodes(proposed)) {
    if (candidate === target) return [target, target];
    const trail = [candidate];
    if (reachesBack(candidate, target, links, new Set(), trail)) return [target, ...trail.reverse(), target];
  }
  return [];
}

export interface PredecessorProblem {
  kind: 'self' | 'unknown' | 'loop';
  code: string;
  /** The loop, for `loop`. */
  path: string[];
}

/** R-SCH-06: a type is never its own predecessor, names only known types, and closes no loop. */
export function predecessorProblem(typeCode: string, proposed: unknown, links: Links): PredecessorProblem | null {
  const target = key(typeCode);
  for (const code of splitCodes(proposed)) {
    if (code === target) return { kind: 'self', code: target, path: [] };
    if (!links.has(code)) return { kind: 'unknown', code, path: [] };
  }
  const path = findLoop(typeCode, proposed, links);
  return path.length === 0 ? null : { kind: 'loop', code: path[path.length - 2]!, path };
}

export interface Graph {
  codes: string[];
  preds: number[][];
  succs: number[][];
  /** Topological order (Kahn, seeded in display order: stable); null when the links loop. */
  order: number[] | null;
  /** The codes of a loop, when there is one. */
  loop: string[];
}

/** R-SCH-32: one node per type; unknown codes are ignored; no link at all reads the fallback chain. */
export function buildGraph(codes: readonly string[], predecessors: readonly (readonly string[] | string)[], parallel: readonly boolean[] = []): Graph {
  const upper = codes.map(key);
  const nodeOf = new Map<string, number>();
  upper.forEach((code, node) => { if (code !== '' && !nodeOf.has(code)) nodeOf.set(code, node); });
  let texts = upper.map((_, node) => splitCodes(predecessors[node] ?? []));
  if (!texts.some((list) => list.length > 0)) texts = chainPredecessors(upper, parallel);
  const preds: number[][] = upper.map(() => []);
  const succs: number[][] = upper.map(() => []);
  texts.forEach((list, node) => {
    for (const code of list) {
      const pred = nodeOf.get(code);
      if (pred === undefined || pred === node || preds[node]!.includes(pred)) continue;
      preds[node]!.push(pred);
      succs[pred]!.push(node);
    }
  });
  const remaining = preds.map((list) => list.length);
  const queue = remaining.flatMap((count, node) => (count === 0 ? [node] : []));
  const order: number[] = [];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]!;
    order.push(node);
    for (const next of succs[node]!) if (--remaining[next]! === 0) queue.push(next);
  }
  if (order.length === upper.length) return { codes: upper, preds, succs, order, loop: [] };
  return { codes: upper, preds, succs, order: null, loop: describeLoop(upper, preds, remaining) };
}

function describeLoop(codes: string[], preds: number[][], remaining: number[]): string[] {
  let node = remaining.findIndex((count) => count > 0);
  if (node < 0) return [];
  const trail: number[] = [];
  const seenAt = new Map<number, number>();
  while (!seenAt.has(node)) {
    seenAt.set(node, trail.length);
    trail.push(node);
    const next = preds[node]!.find((pred) => remaining[pred]! > 0);
    if (next === undefined) return [];
    node = next;
  }
  const first = seenAt.get(node)!;
  const out = [codes[trail[first]!]!];
  for (let i = trail.length - 1; i >= first; i--) out.push(codes[trail[i]!]!);
  return out;
}

/** Every node that must be finished before `start`, directly or not. */
export function ancestors(preds: readonly (readonly number[])[], start: number): boolean[] {
  const marks = preds.map(() => false);
  const pending = [start];
  while (pending.length > 0) {
    const node = pending.pop()!;
    for (const pred of preds[node] ?? []) {
      if (!marks[pred] && pred !== start) { marks[pred] = true; pending.push(pred); }
    }
  }
  return marks;
}

/** R-SCH-38: positions sorted by key (a number; blank or unreadable last), then by name, stable. */
export function sortedPositions(sortKeys: readonly unknown[], names: readonly unknown[]): number[] {
  const rows = sortKeys.map((raw, index) => ({ index, sort: parseNumber(raw) ?? Number.POSITIVE_INFINITY, name: String(names[index] ?? '').toUpperCase() }));
  return rows.sort((a, b) => a.sort - b.sort || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.index - b.index)).map((row) => row.index);
}

/**
 * R-SCH-34: the links ONE group of items is dated on: those of the types (or the fallback chain
 * when no type has any, so that one own text does not cut the chain), the item's own in their place.
 */
export function groupLinks(nodes: readonly TypeNode[], own: ReadonlyMap<string, readonly string[]> | undefined): string[][] {
  const typed = nodes.map((node) => splitCodes(node.predecessors));
  const base = typed.some((list) => list.length > 0) ? typed : chainPredecessors(nodes.map((node) => node.code), nodes.map((node) => node.parallel === true));
  return nodes.map((node, index) => {
    const mine = splitCodes(own?.get(key(node.code)) ?? []);
    return mine.length > 0 ? mine : base[index]!;
  });
}

/**
 * R-SCH-35: the links of one line as the calculation makes them. In a lower line, a step of the
 * upper level the line has no own links of takes the own links it has on the upper line.
 */
export function lineLinks(
  nodes: readonly TypeNode[], own: ReadonlyMap<string, readonly string[]> | undefined, upperOwn?: ReadonlyMap<string, readonly string[]>,
): Map<string, string[]> {
  const merged = new Map<string, readonly string[]>();
  for (const node of nodes) {
    const code = key(node.code);
    const mine = splitCodes(own?.get(code) ?? []);
    const above = node.upper ? splitCodes(upperOwn?.get(code) ?? []) : [];
    if (mine.length > 0) merged.set(code, mine);
    else if (above.length > 0) merged.set(code, above);
  }
  const links = groupLinks(nodes, merged);
  const out = new Map<string, string[]>();
  nodes.forEach((node, index) => { const code = key(node.code); if (code !== '' && !out.has(code)) out.set(code, links[index]!); });
  return out;
}

export type OwnByLine = Map<string, Map<string, string[]>>;

/**
 * R-SCH-36: the loop that `proposed`, as the OWN predecessors of the item of `typeCode` on the line
 * `lineKey`, would close in the networks the dates use. On the upper line the lines below are read
 * too: they take the own links of an upper step they have no own links of.
 */
export function ownLoop(
  typeCode: string, proposed: unknown, lineKey: string, upperKey: string, nodes: readonly TypeNode[], ownByLine: OwnByLine,
): { path: string[]; line: string } {
  const upperOwn = ownByLine.get(upperKey);
  if (lineKey !== upperKey) {
    const path = findLoop(typeCode, proposed, lineLinks(nodes, ownByLine.get(lineKey), upperOwn));
    return { path, line: path.length > 0 ? lineKey : '' };
  }
  let path = findLoop(typeCode, proposed, lineLinks(nodes, upperOwn));
  if (path.length > 0) return { path, line: upperKey };
  const code = key(typeCode);
  if (!nodes.some((node) => key(node.code) === code && node.upper)) return { path: [], line: '' };
  for (const [line, own] of ownByLine) {
    if (line === upperKey || splitCodes(own.get(code) ?? []).length > 0) continue;
    path = findLoop(typeCode, proposed, lineLinks(nodes, own, upperOwn));
    if (path.length > 0) return { path, line };
  }
  return { path: [], line: '' };
}

export interface OwnProposal {
  line: string;
  code: string;
  predecessors: readonly string[] | string;
}

/**
 * R-SCH-37: which own predecessors of items about to be created together may be written. All are
 * read together (the order of the template does not matter); of a loop the LAST proposal is
 * refused, then the others again until none loops; a refused one is taken back when the links kept
 * no longer loop with it. `ownByLine` is completed in place; returns the refused ones by position.
 */
export function acceptOwn(proposals: readonly OwnProposal[], upperKey: string, nodes: readonly TypeNode[], ownByLine: OwnByLine): Map<number, { path: string[]; line: string }> {
  const setOwn = (line: string, code: string, value: string[]): void => {
    let own = ownByLine.get(line);
    if (!own) { own = new Map(); ownByLine.set(line, own); }
    if (value.length > 0) own.set(code, value); else own.delete(code);
  };
  const items = proposals.map((proposal) => ({ line: proposal.line, code: key(proposal.code), own: splitCodes(proposal.predecessors), refused: false }));
  for (const item of items) setOwn(item.line, item.code, item.own);
  for (let again = true; again;) {
    again = false;
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i]!;
      if (item.refused) continue;
      if (ownLoop(item.code, item.own, item.line, upperKey, nodes, ownByLine).path.length > 0) {
        item.refused = true;
        setOwn(item.line, item.code, []);
        again = true;
      }
    }
  }
  const refused = new Map<number, { path: string[]; line: string }>();
  items.forEach((item, index) => {
    if (!item.refused) return;
    const found = ownLoop(item.code, item.own, item.line, upperKey, nodes, ownByLine);
    if (found.path.length === 0) setOwn(item.line, item.code, item.own);
    else refused.set(index, found);
  });
  return refused;
}
