// What ties the levels of a project together (port of Dom_CpmAnchors, pure):
// the loops between the levels (R-PLN-12) and F, the first item of the
// project, which an open item without any predecessor follows (R-PLN-16).
import { reachable } from './forward';
import { flags, type Net, type PlanLine } from './lines';

/** The first item of a line: the lowest node it carries open, or completed with a date. -1 when none. */
export function firstNode(open: readonly boolean[], done: readonly boolean[], skipOpen = -1): number {
  for (let node = 0; node < open.length; node++) if ((open[node] && node !== skipOpen) || done[node]) return node;
  return -1;
}

export interface FirstNodes {
  /** Per line: the node of F (-1: none). */
  firstOf: number[];
  /** Per line: the line that carries F. */
  firstFrom: number[];
  /** Per line: F and what precedes it, which never follow F (null without F). */
  blocked: (boolean[] | null)[];
}

/**
 * R-PLN-16: F per line: the first item of the upper line, else of the line itself. An upper line
 * read with a problem gives no F at all. `skipOpen`: a node open only as the anchor, never F.
 */
export function firstNodes(lines: readonly PlanLine[], nets: readonly Net[], skipOpen = -1): FirstNodes {
  const out: FirstNodes = { firstOf: [], firstFrom: [], blocked: [] };
  let upperProblem = false;
  let upperFirst = -1;
  lines.forEach((line, index) => {
    if (index === 0) {
      upperProblem = line.problem !== null;
      if (!upperProblem) upperFirst = firstNode(line.open, line.done, skipOpen);
    }
    let first = upperFirst;
    let from = 0;
    if (upperFirst < 0 && !upperProblem) { first = firstNode(line.open, line.done, skipOpen); from = index; }
    let blocked: boolean[] | null = null;
    if (first >= 0) { blocked = reachable(nets[line.net]!.preds, first); blocked[first] = true; }
    out.firstOf.push(first); out.firstFrom.push(from); out.blocked.push(blocked);
  });
  return out;
}

/** Every open node R without predecessor, not F nor before F, follows F, and so does every open node after R. */
function firstArcs(net: Net, first: number, open: readonly boolean[], adj: boolean[][]): void {
  const n = open.length;
  const before = reachable(net.preds, first);
  for (let r = 0; r < n; r++) {
    if (r === first || before[r] || !open[r] || net.preds[r]!.length > 0) continue;
    const after = reachable(net.succs, r);
    for (let o = 0; o < n; o++) if (o !== first && open[o] && (o === r || after[o])) adj[first]![o] = true;
  }
}

/** A cycle of the graph as "A -> B -> A", "" when none (depth first, the lowest node first). */
function cyclePath(adj: readonly (readonly boolean[])[], names: readonly string[]): string {
  const n = adj.length;
  const color = new Array<number>(n).fill(0);
  for (let start = 0; start < n; start++) {
    if (color[start] !== 0) continue;
    const pathNode = [start];
    const pathNext = [-1];
    color[start] = 1;
    while (pathNode.length > 0) {
      const depth = pathNode.length - 1;
      const v = pathNode[depth]!;
      let w = pathNext[depth]! + 1;
      while (w < n && !adj[v]![w]) w++;
      if (w >= n) { color[v] = 2; pathNode.pop(); pathNext.pop(); continue; }
      pathNext[depth] = w;
      if (color[w] === 1) {
        const from = pathNode.indexOf(w);
        return [...pathNode.slice(from), w].map((node) => names[node] ?? '').join(' -> ');
      }
      if (color[w] === 0) { pathNode.push(w); pathNext.push(-1); color[w] = 1; }
    }
  }
  return '';
}

/**
 * R-PLN-12: a loop between the levels of a project: "" or the path of type names. The coupling
 * graph has an arc i -> o when a date of i coming from the other level can date o: in the upper
 * line, i is not open there but is below, o is open there and follows i; in each network of the
 * lines below, i is open in the upper line, o is open below and follows i. Backward: "precedes".
 * Forward, the arcs of F too (R-PLN-16). The lines with a problem are left out.
 */
export function levelLoop(lines: readonly PlanLine[], nets: readonly Net[], names: readonly string[], backward = false, skipOpen = -1): string {
  const n = names.length;
  if (n <= 0 || lines.length === 0 || nets.length === 0) return '';
  const side = (net: Net) => (backward ? net.preds : net.succs);
  const adj = Array.from({ length: n }, () => flags(n));
  let openUpper = flags(n);
  const openBelow = flags(n);
  const netOpen = new Map<number, boolean[]>();
  lines.forEach((line, index) => {
    if (index === 0) { if (!line.problem) openUpper = line.open; return; }
    if (line.problem) return;
    let marks = netOpen.get(line.net);
    if (!marks) { marks = flags(n); netOpen.set(line.net, marks); }
    for (let node = 0; node < n; node++) if (line.open[node]) { marks[node] = true; openBelow[node] = true; }
  });
  const upperNet = nets[lines[0]!.net]!;
  for (let i = 0; i < n; i++) {
    if (openUpper[i] || !openBelow[i]) continue;
    const below = reachable(side(upperNet), i);
    for (let o = 0; o < n; o++) if (below[o] && openUpper[o]) adj[i]![o] = true;
  }
  for (const [index, marks] of netOpen) {
    const net = nets[index]!;
    for (let i = 0; i < n; i++) {
      if (!openUpper[i]) continue;
      const below = reachable(side(net), i);
      for (let o = 0; o < n; o++) if (o !== i && below[o] && marks[o]) adj[i]![o] = true;
    }
  }
  if (!backward) {
    const first = firstNode(lines[0]!.open, lines[0]!.done, skipOpen);
    if (first >= 0 && openUpper[first]) {
      firstArcs(upperNet, first, openUpper, adj);
      for (const [index, marks] of netOpen) firstArcs(nets[index]!, first, marks, adj);
    }
  }
  return cyclePath(adj, names);
}
