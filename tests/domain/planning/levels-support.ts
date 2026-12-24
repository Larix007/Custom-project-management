// Helpers of the oracles of the rounds (Tst_CpmLevels*, Tst_CpmEnds, Tst_CpmFirst, Tst_CpmKept).
import { buildGraph } from '../../../src/domain/work/deps/graph';
import { planProjectLines, type ProjectInput, type ProjectPlan } from '../../../src/domain/planning/levels';
import type { Net, PlanLine, PlanMode } from '../../../src/domain/planning/lines';
import { msg, sayPlan, type PlanMessage } from '../../../src/domain/planning/messages';
import { toSerial, type IsoDate } from '../../../src/domain/util/dates';
import { TRACKER_PLAN_MESSAGES } from '../../../src/packs/tracker/features/planning-messages';

/** J0 = 2027-01-01 plus k days. */
export const J = (k: number): number => toSerial('2027-01-01') + k;
export const day = (iso: string): number => toSerial(iso as IsoDate);
/** The sentence of the Tracker (the wording of the VBA oracles). */
export const tracker = (message: PlanMessage | null): string => (message ? sayPlan(message, (code) => TRACKER_PLAN_MESSAGES[code]) : '');

export interface Catalogue { codes: string[]; names: string[]; nets: Net[]; at: Record<string, number> }

/** A catalogue from "CODE:PRED;PRED" entries; `own` adds other networks on the same codes. */
export function catalogue(entries: string[], names?: string[], ...own: string[][]): Catalogue {
  const codes = entries.map((entry) => entry.split(':')[0]!);
  const net = (list: string[]): Net => {
    const graph = buildGraph(codes, list.map((entry) => entry.split(':')[1] ?? ''), codes.map(() => false));
    if (!graph.order) throw new Error('loop');
    return { preds: graph.preds, succs: graph.succs, order: graph.order };
  };
  return { codes, names: names ?? [...codes], nets: [net(entries), ...own.map(net)], at: Object.fromEntries(codes.map((code, node) => [code, node])) };
}

/** An entry of a line: [code, date, lead time] open, or [code, date, lead time, 'C'] completed. */
export type Entry = [string, number, number] | [string, number, number, 'C'];

export function line(cat: Catalogue, label: string, entries: Entry[], problem = '', net = 0): PlanLine {
  const n = cat.codes.length;
  const out: PlanLine = {
    label, stored: new Array<number>(n).fill(0), done: new Array<boolean>(n).fill(false), open: new Array<boolean>(n).fill(false),
    duration: new Array<number>(n).fill(0), fail: new Array<PlanMessage | null>(n).fill(null), net,
    problem: problem === '' ? null : msg('DUPLICATE_TYPE', { type: problem }),
  };
  for (const entry of entries) {
    const node = cat.at[entry[0]]!;
    out.stored[node] = entry[1];
    out.duration[node] = entry[2];
    if (entry.length > 3) out.done[node] = entry[1] > 0; else out.open[node] = true;
  }
  return out;
}

export interface Run extends ProjectPlan {
  cat: Catalogue;
  at(lineIndex: number, code: string): number;
  written(lineIndex?: number): number;
  noteTexts: string[];
  skipTexts: string[];
  text: string;
}

/** Anchors: a code for every line, `{ line, code }` for one line, a code (or null) per line, or nothing. */
export function plan(
  cat: Catalogue, lines: PlanLine[], mode: PlanMode, anchors: string | { line: number; code: string } | (string | null)[] | null = null,
  more: Partial<ProjectInput> = {},
): Run {
  const list = lines.map((_, index) => {
    if (anchors === null) return -1;
    if (Array.isArray(anchors)) return anchors[index] ? cat.at[anchors[index]!]! : -1;
    if (typeof anchors === 'string') return cat.at[anchors]!;
    return index === anchors.line ? cat.at[anchors.code]! : -1;
  });
  const out = planProjectLines({ lines, nets: cat.nets, names: cat.names, mode, anchors: list, ...more });
  const written = (index?: number): number =>
    out.planned.reduce((sum, dates, i) => sum + (index === undefined || index === i ? dates.filter((date) => date > 0).length : 0), 0);
  return {
    ...out, cat, written, at: (index, code) => out.planned[index]?.[cat.at[code]!] ?? 0,
    noteTexts: out.notes.map(tracker), skipTexts: out.skips.map((skip) => tracker(skip.reason)), text: tracker(out.reason),
  };
}

/** The lines with the dates of `planned` stored (a calculation written). */
export function applied(lines: PlanLine[], planned: number[][]): PlanLine[] {
  return lines.map((item, index) => ({ ...item, stored: item.stored.map((date, node) => (planned[index]![node]! > 0 ? planned[index]![node]! : date)) }));
}

const NAMES4 = ['Gate A', 'CR Created', 'Transition Completed', 'Post-Mortem'];
/** GA -> CR -> TC -> PM (and AU after TC). */
export const example = (withAudit = false): Catalogue => (withAudit
  ? catalogue(['GA', 'CR:GA', 'TC:CR', 'PM:TC', 'AU:TC'], [...NAMES4, 'Audit'])
  : catalogue(['GA', 'CR:GA', 'TC:CR', 'PM:TC'], NAMES4));
/** GA -> CR -> G2 -> TC -> PM (Gate 2 an upper step between CR and TC). */
export const gateTwo = (): Catalogue => catalogue(['GA', 'CR:GA', 'G2:CR', 'TC:G2', 'PM:TC'], ['Gate A', 'CR Created', 'Gate 2', 'Transition Completed', 'Post-Mortem']);

/** P1, X, Y of the worked example (and Z, W). */
export function exampleLines(cat: Catalogue, withBis = false): PlanLine[] {
  const lines = [
    line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
    line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]]),
    line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]]),
  ];
  if (withBis) {
    lines.push(line(cat, 'P1 / 300', [['TC', J(100), 30], ['AU', J(50), 5]]));
    lines.push(line(cat, 'P1 / 400', [['CR', J(20), 20], ['AU', J(70), 5]]));
  }
  return lines;
}
