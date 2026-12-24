// Helpers of the planning oracles: the networks and inputs of the VBA tests (Tst_Cpm*).
import { buildGraph } from '../../../src/domain/work/deps/graph';
import type { Net, Steps } from '../../../src/domain/planning/forward';
import { sayPlan, type PlanMessage } from '../../../src/domain/planning/messages';

export interface Example { net: Net; steps: { present: boolean[]; duration: number[]; fail: (PlanMessage | null)[]; names: string[] }; known: number[]; at: Record<string, number> }

/** A network from "CODE:PRED;PRED" entries, nothing present. */
export function network(...entries: string[]): Example {
  const codes = entries.map((entry) => entry.split(':')[0]!);
  const graph = buildGraph(codes, entries.map((entry) => entry.split(':')[1] ?? ''), codes.map(() => false));
  if (!graph.order) throw new Error('loop');
  const n = codes.length;
  return {
    net: { preds: graph.preds, succs: graph.succs, order: graph.order },
    steps: { present: new Array<boolean>(n).fill(false), duration: new Array<number>(n).fill(0), fail: new Array<PlanMessage | null>(n).fill(null), names: [...codes] },
    known: new Array<number>(n).fill(0),
    at: Object.fromEntries(codes.map((code, node) => [code, node])),
  };
}

/** Marks nodes present: `{ R: 20 }` = lead time 20; `{ R: [20, 300] }` = lead time 20, known date 300. */
export function carry(example: Example, present: Record<string, number | [number, number]>): Example {
  for (const [code, value] of Object.entries(present)) {
    const node = example.at[code]!;
    example.steps.present[node] = true;
    example.steps.duration[node] = Array.isArray(value) ? value[0] : value;
    if (Array.isArray(value)) example.known[node] = value[1];
  }
  return example;
}

/** A sparse array of dates or flags by code. */
export function by<T extends number | boolean>(example: Example, values: Record<string, T>, empty: T): T[] {
  const out = new Array<T>(example.steps.present.length).fill(empty);
  for (const [code, value] of Object.entries(values)) out[example.at[code]!] = value;
  return out;
}

/** A -> B -> (C, D): every node present, lead times A 5, B 10, C 30, D 10, no date. */
export const example = (): Example => carry(network('A', 'B:A', 'C:B', 'D:B'), { A: 5, B: 10, C: 30, D: 10 });
/** G -> W -> R -> S, X alone: R 20, S 10, X 5 present, G and W not. */
export const levelExample = (): Example => carry(network('G', 'W:G', 'R:W', 'S:R', 'X'), { R: 20, S: 10, X: 5 });

export const say = (message: PlanMessage | null): string => (message ? sayPlan(message) : '');
export const steps = (e: Example): Steps => e.steps;
