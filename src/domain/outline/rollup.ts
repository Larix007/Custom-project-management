// What a parent shows of its breakdown: the span of the dates below it, the
// sum of the efforts, the progress of its leaves and how many of them are
// done or late. Computed from the tree at each reading, never stored: a
// roll-up follows every change at once and cannot go stale.
import { compareDates, maxDate, minDate, parseDate, type IsoDate } from '../util/dates';
import { parseNumber } from '../util/numbers';
import { statusContext, type WorkContext } from '../work/model';
import { isCancelled, isClosed, isDone } from '../work/status';
import type { OutlineOptions } from './options';
import type { Outline, OutlineNode } from './tree';

export interface NodeRollUp {
  start: IsoDate | null;
  end: IsoDate | null;
  /** The effort of the node: its own, or the sum below it; null when nothing is estimated. */
  effort: number | null;
  /** 0..100; null when nothing counts (no leaf, or all cancelled). */
  progress: number | null;
  /** The leaves below the node (itself when it is one), cancelled ones aside. */
  leaves: number;
  done: number;
  /** Leaves that are open with an end before today. */
  late: number;
  /** What is shown from the breakdown, not from the node's own fields: such a cell is not typed in. */
  computed: { dates: boolean; effort: boolean; progress: boolean };
}

const OWN = { dates: false, effort: false, progress: false } as const;

interface Measure {
  start: IsoDate | null;
  end: IsoDate | null;
  effort: number | null;
  /** Sum of weight x progress and of the weights, by effort and by count. */
  byEffort: { sum: number; weight: number; complete: boolean };
  byCount: { sum: number; weight: number };
  leaves: number;
  done: number;
  late: number;
}

const EMPTY = (): Measure => ({
  start: null, end: null, effort: null, byEffort: { sum: 0, weight: 0, complete: true }, byCount: { sum: 0, weight: 0 }, leaves: 0, done: 0, late: 0,
});

const clampPercent = (value: number): number => Math.min(100, Math.max(0, value));

/** The fields of a node by the part they play: an item reads the work options, a sub-item its own. */
export function roleFields(ctx: WorkContext, node: Pick<OutlineNode, 'kind'>): { status?: string; start?: string; end?: string } {
  if (node.kind === 'item') return { status: ctx.options.item.fields.status, start: ctx.options.item.fields.start, end: ctx.options.item.fields.end };
  if (node.kind === 'subItem') return { status: ctx.options.subItems?.fields.status, end: ctx.options.subItems?.fields.end };
  return {};
}

/** The progress of a leaf: 100 once done, else the percentage typed, else 0. */
export function leafProgress(ctx: WorkContext, options: OutlineOptions, node: OutlineNode): number {
  const status = roleFields(ctx, node).status;
  if (status && isDone(statusContext(ctx), node.rec[status])) return 100;
  const typed = node.kind === 'item' && options.fields.progress ? parseNumber(node.rec[options.fields.progress]) : null;
  return typed === null ? 0 : clampPercent(typed);
}

function leafMeasure(ctx: WorkContext, options: OutlineOptions, node: OutlineNode, today: IsoDate | null): Measure {
  const out = EMPTY();
  const fields = roleFields(ctx, node);
  const status = fields.status ? node.rec[fields.status] : undefined;
  const states = statusContext(ctx);
  const end = fields.end ? parseDate(node.rec[fields.end]) : null;
  const start = fields.start ? parseDate(node.rec[fields.start]) : null;
  const effort = node.kind === 'item' && options.fields.effort ? parseNumber(node.rec[options.fields.effort]) : null;
  out.effort = effort;
  // A cancelled leaf counts for nothing: neither its dates nor its progress (its effort is still shown on its own row).
  if (fields.status && isCancelled(states, status)) return out;
  out.start = start ?? end;
  out.end = end ?? start;
  const progress = leafProgress(ctx, options, node);
  out.leaves = 1;
  out.done = fields.status && isDone(states, status) ? 1 : 0;
  out.late = today && end && compareDates(end, today) < 0 && !(fields.status && isClosed(states, status)) ? 1 : 0;
  out.byCount = { sum: progress, weight: 1 };
  out.byEffort = effort !== null && effort > 0 ? { sum: progress * effort, weight: effort, complete: true } : { sum: 0, weight: 0, complete: false };
  return out;
}

function merge(into: Measure, other: Measure, cancelled: boolean): void {
  into.start = minDate(into.start, other.start);
  into.end = maxDate(into.end, other.end);
  if (other.effort !== null && !cancelled) into.effort = (into.effort ?? 0) + other.effort;
  into.byEffort = { sum: into.byEffort.sum + other.byEffort.sum, weight: into.byEffort.weight + other.byEffort.weight, complete: into.byEffort.complete && other.byEffort.complete };
  into.byCount = { sum: into.byCount.sum + other.byCount.sum, weight: into.byCount.weight + other.byCount.weight };
  into.leaves += other.leaves;
  into.done += other.done;
  into.late += other.late;
}

function progressOf(measure: Measure, mode: OutlineOptions['rollUp']['progress']): number | null {
  if (mode === 'none' || measure.byCount.weight === 0) return null;
  // By effort only when every leaf has one: a leaf without an estimate would weigh nothing and its progress would be lost.
  const pair = mode === 'effort' && measure.byEffort.complete && measure.byEffort.weight > 0 ? measure.byEffort : measure.byCount;
  return Math.round((pair.sum / pair.weight) * 10) / 10;
}

/**
 * The roll-up of every node of the tree, by node key. A leaf shows its own values. A group, a line
 * and the project always show their breakdown; an item with sub-items shows its breakdown when the
 * pack says `computed`, its own values (and the progress of its sub-items when it has no progress
 * field) when the pack says `own`.
 */
export function rollUps(ctx: WorkContext, options: OutlineOptions, outline: Outline, today: IsoDate | null = null): Map<string, NodeRollUp> {
  const out = new Map<string, NodeRollUp>();
  const states = statusContext(ctx);
  const visit = (node: OutlineNode): Measure => {
    const isRecord = node.kind === 'item' || node.kind === 'subItem';
    const own = isRecord ? leafMeasure(ctx, options, node, today) : EMPTY();
    if (node.children.length === 0) {
      out.set(node.key, {
        start: own.start, end: own.end, effort: own.effort, progress: isRecord && own.leaves > 0 ? own.byCount.sum : null,
        leaves: own.leaves, done: own.done, late: own.late, computed: { ...OWN },
      });
      return own;
    }
    const below = EMPTY();
    for (const child of node.children) {
      const fields = roleFields(ctx, child);
      merge(below, visit(child), fields.status !== undefined && isCancelled(states, child.rec[fields.status]));
    }
    const keepsOwn = isRecord && options.rollUp.parents === 'own';
    // A breakdown that says nothing (no date, no estimate below) leaves the parent its own value, which stays typed in.
    const dates = !keepsOwn && options.rollUp.dates && (below.start !== null || below.end !== null);
    const effort = !keepsOwn && options.rollUp.effort && below.effort !== null;
    const rolled = keepsOwn && options.fields.progress ? null : progressOf(below, options.rollUp.progress);
    const shown: NodeRollUp = {
      start: dates ? below.start : own.start,
      end: dates ? below.end : own.end,
      effort: effort ? below.effort : own.effort,
      progress: rolled ?? (isRecord && own.leaves > 0 ? own.byCount.sum : null),
      leaves: below.leaves, done: below.done, late: below.late,
      computed: { dates, effort, progress: rolled !== null },
    };
    out.set(node.key, shown);
    if (!keepsOwn) return { ...below, start: shown.start, end: shown.end, effort: shown.effort };
    // An item that keeps its own dates stands for itself in the tiers above: one leaf, with the progress it shows.
    const self = leafMeasure(ctx, options, node, today);
    if (self.leaves > 0 && shown.progress !== null) {
      self.byCount = { sum: shown.progress, weight: 1 };
      self.byEffort = self.byEffort.complete ? { sum: shown.progress * self.byEffort.weight, weight: self.byEffort.weight, complete: true } : self.byEffort;
    }
    return self;
  };
  visit(outline.root);
  return out;
}
