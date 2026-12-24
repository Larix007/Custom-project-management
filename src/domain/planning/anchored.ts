// The anchored calculation of one line (port of Dom_CpmPlan.PlanAnchored and
// PlanDownstream, pure). The anchor keeps its date; its ancestors are dated at
// the latest from it, then again at the earliest, the branch starts beginning
// together and never later than the latest (R-PLN-10); what follows the anchor
// or an ancestor is dated forward, the rest keeps its date (R-PLN-11). The
// links into the nodes the other level dates are cut (R-PLN-17).
import { msg, type PlanMessage } from './messages';
import {
  dateAt, fixedArray, fixedEndOf, flagAt, NO_DATE, reachable, shiftStep, type Net, type PlanResult, type StepFailure, type Steps,
} from './forward';

export interface AnchoredOptions {
  fixed?: readonly number[] | null;
  held?: readonly number[] | null;
  /** The types the other level carries: the links into them are cut, dated or not. */
  cut?: readonly boolean[] | null;
  /** The held nodes whose date is the same in every round (absent: every held node). */
  steady?: readonly boolean[] | null;
  orphanDate?: number;
  orphanBlocked?: readonly boolean[] | null;
}

type Links = readonly (readonly number[])[];

/** The held nodes whose date is the same in every round. */
function steadyFlags(held: readonly boolean[], steady?: readonly boolean[] | null): boolean[] {
  return held.map((isHeld, node) => (isHeld && steady ? steady[node] === true : isHeld));
}

/** The nodes whose incoming links are cut: the fixed ones and the absent ones of `cut`. */
function cutFlags(fx: readonly number[], present: readonly boolean[], cut?: readonly boolean[] | null): boolean[] {
  return fx.map((date, node) => date > 0 || (!present[node] && cut?.[node] === true));
}

/** The network with the links INTO each cut node removed, in the order of the original. */
function cutFixed(cut: readonly boolean[], preds: Links): { preds: number[][]; succs: number[][] } {
  const cutPreds: number[][] = preds.map(() => []);
  const cutSuccs: number[][] = preds.map(() => []);
  preds.forEach((list, node) => {
    if (cut[node]) return;
    for (const p of list) { cutPreds[node]!.push(p); cutSuccs[p]!.push(node); }
  });
  return { preds: cutPreds, succs: cutSuccs };
}

/**
 * R-PLN-17: the nodes, not cut, that precede a cut node NOT stable on the way to the anchor: they
 * keep their date, even when another path leads them to it.
 */
function beforeCut(allPreds: Links, cut: readonly boolean[], steady: readonly boolean[], anchor: number): boolean[] {
  const n = allPreds.length;
  const marks = new Array<boolean>(n).fill(false);
  const whole = reachable(allPreds, anchor);
  const pending: number[] = [];
  for (let node = 0; node < n; node++) if (cut[node] && whole[node] && !steady[node]) pending.push(node);
  while (pending.length > 0) {
    const node = pending.pop()!;
    for (const p of allPreds[node]!) if (!marks[p]) { marks[p] = true; pending.push(p); }
  }
  return marks.map((mark, node) => mark && !cut[node]);
}

const undatedReason = (pending: PlanMessage | null, typeName: string): PlanMessage => pending ?? msg('NOT_FROM_ANCHOR', { type: typeName });

/** R-PLN-10, R-PLN-11: one line dated from its anchor (an open item with a date in `known`). */
export function planAnchored(net: Net, steps: Steps, known: readonly number[], anchor: number, options: AnchoredOptions = {}): PlanResult {
  const n = steps.present.length;
  const out: PlanResult = {
    reason: null, end: new Array<number>(n).fill(0), hasEnd: new Array<boolean>(n).fill(false), linked: new Array<boolean>(n).fill(false),
    keptOwn: 0, undated: 0, inherited: 0,
  };
  const { present } = steps;
  const hasLate = new Array<boolean>(n).fill(false);
  const lateEnd = new Array<number>(n).fill(0);
  const { fx, held } = fixedArray(n, present, options.fixed, options.held);
  const steady = steadyFlags(held, options.steady);
  const cut = cutFlags(fx, present, options.cut);
  const anyCut = cut.some(Boolean);
  const allPreds = net.preds;
  const { preds, succs } = anyCut ? cutFixed(cut, net.preds) : { preds: net.preds, succs: net.succs };
  const isAncestor = reachable(preds, anchor);
  let before = new Array<boolean>(n).fill(false);
  const failure: StepFailure = { reason: null };
  let pending: PlanMessage | null = null;

  // 0. Before a cut node that is not stable: the node keeps its date, out of the ancestors.
  if (anyCut) {
    before = beforeCut(allPreds, cut, steady, anchor);
    for (let node = 0; node < n; node++) {
      if (!before[node]) continue;
      isAncestor[node] = false;
      if (present[node] && known[node]! > 0) { out.end[node] = known[node]!; out.hasEnd[node] = true; }
    }
  }

  // 1. The ancestors, at the latest.
  hasLate[anchor] = true;
  lateEnd[anchor] = known[anchor]!;
  for (let position = net.order.length - 1; position >= 0; position--) {
    const node = net.order[position]!;
    if (!isAncestor[node]) continue;
    for (const next of succs[node]!) {
      if (!(isAncestor[next] || next === anchor) || !hasLate[next]) continue;
      const candidate = shiftStep(steps, next, lateEnd[next]!, -1, failure);
      if (candidate !== NO_DATE) {
        if (!hasLate[node] || candidate < lateEnd[node]!) { lateEnd[node] = candidate; hasLate[node] = true; }
      } else if (!pending) pending = failure.reason;
    }
  }

  // 2. The branch starts together, then each ancestor at the earliest.
  let presentStarts = 0;
  for (let node = 0; node < n; node++) if (isAncestor[node] && preds[node]!.length === 0 && present[node]) presentStarts++;
  let branchKnown = false;
  let branchStart = 0;
  for (let node = 0; node < n; node++) {
    if (!(isAncestor[node] && preds[node]!.length === 0 && hasLate[node] && !cut[node])) continue;
    const candidate = shiftStep(steps, node, lateEnd[node]!, -1, failure);
    if (candidate !== NO_DATE) {
      if (!branchKnown || candidate < branchStart) { branchStart = candidate; branchKnown = true; }
    } else if (!pending) pending = failure.reason;
  }
  for (const node of net.order) {
    if (!isAncestor[node]) continue;
    if (fx[node]! > 0) {
      out.end[node] = fx[node]!; out.hasEnd[node] = true; out.linked[node] = true;
    } else if (cut[node]) {
      // Cut without a date: as late as the anchor allows.
      if (hasLate[node]) { out.end[node] = lateEnd[node]!; out.hasEnd[node] = true; }
      out.linked[node] = true;
    } else {
      let baseKnown = false;
      let base = 0;
      if (preds[node]!.length === 0) {
        if (branchKnown) { base = branchStart; baseKnown = true; }
      } else {
        for (const p of preds[node]!) if (out.hasEnd[p] && (!baseKnown || out.end[p]! > base)) { base = out.end[p]!; baseKnown = true; }
      }
      if (baseKnown) {
        let candidate = shiftStep(steps, node, base, 1, failure);
        if (candidate !== NO_DATE) {
          if (hasLate[node] && candidate > lateEnd[node]!) candidate = lateEnd[node]!;
          out.end[node] = candidate; out.hasEnd[node] = true;
        } else if (preds[node]!.length > 0 || presentStarts > 1) {
          out.reason = failure.reason;
          return out;
        } else if (!pending) pending = failure.reason;
      }
      if (!out.hasEnd[node] && hasLate[node]) { out.end[node] = lateEnd[node]!; out.hasEnd[node] = true; }
      if (!out.hasEnd[node] && present[node]) { out.reason = undatedReason(pending, steps.names[node] ?? ''); return out; }
      out.linked[node] = true;
    }
  }
  out.hasEnd[anchor] = true;
  out.end[anchor] = known[anchor]!;
  out.linked[anchor] = true;

  // 3. Forward, for everything linked; the rest keeps its date.
  out.reason = planDownstream(net.order, allPreds, steps, known, anchor, isAncestor, pending, fx, held, before, options, out, failure);
  return out;
}

function planDownstream(
  order: readonly number[], preds: Links, steps: Steps, known: readonly number[], anchor: number, isAncestor: readonly boolean[],
  pending: PlanMessage | null, fx: readonly number[], held: readonly boolean[], before: readonly boolean[], options: AnchoredOptions,
  out: PlanResult, failure: StepFailure,
): PlanMessage | null {
  const orphanDate = options.orphanDate ?? 0;
  for (const node of order) {
    if (node === anchor || isAncestor[node]) continue;
    let linkedPred = false;
    let linkedDated = false;
    let baseKnown = false;
    let base = 0;
    for (const p of preds[node]!) {
      if (out.linked[p]) { linkedPred = true; if (out.hasEnd[p]) linkedDated = true; }
      if (out.hasEnd[p] && (!baseKnown || out.end[p]! > base)) { base = out.end[p]!; baseKnown = true; }
    }
    // Before a cut node: never linked, it keeps its date.
    if (before[node]) linkedPred = false;
    if (fx[node]! > 0) {
      out.end[node] = fixedEndOf(fx[node]!, held[node]!, baseKnown, base); out.hasEnd[node] = true; out.linked[node] = linkedPred;
    } else if (linkedPred) {
      out.linked[node] = true;
      if (linkedDated) {
        const candidate = shiftStep(steps, node, base, 1, failure);
        if (candidate === NO_DATE) return failure.reason;
        out.end[node] = candidate; out.hasEnd[node] = true;
      } else if (steps.present[node]) {
        return undatedReason(pending, steps.names[node] ?? '');
      }
    } else if (steps.present[node]) {
      // R-PLN-16: without any predecessor, after the first item of the project.
      let candidate = NO_DATE;
      if (orphanDate > 0 && !before[node] && preds[node]!.length === 0 && !flagAt(options.orphanBlocked, node)) {
        candidate = shiftStep(steps, node, Math.floor(orphanDate), 1, failure);
      }
      if (candidate !== NO_DATE) {
        out.end[node] = candidate; out.hasEnd[node] = true; out.linked[node] = true; out.inherited++;
      } else if (known[node]! > 0) {
        out.end[node] = known[node]!; out.hasEnd[node] = true;
      }
    } else if (baseKnown) {
      out.end[node] = base; out.hasEnd[node] = true;
    }
  }
  return null;
}

export interface CutInputs extends AnchoredOptions { written?: readonly number[] | null }

/**
 * R-PLN-17: the present nodes that precede the anchor in the whole network but are not dated from
 * it: cut off by its cut nodes, or placed before one that is not stable. A node whose date is
 * written is never counted.
 */
export function ancestorsCutOff(net: Pick<Net, 'preds'>, present: readonly boolean[], anchor: number, inputs: CutInputs = {}): number {
  const n = present.length;
  if (n <= 0 || anchor < 0 || anchor >= n) return 0;
  const { fx, held } = fixedArray(n, present, inputs.fixed, inputs.held);
  const steady = steadyFlags(held, inputs.steady);
  const cut = cutFlags(fx, present, inputs.cut);
  if (!cut.some(Boolean)) return 0;
  const whole = reachable(net.preds, anchor);
  const before = beforeCut(net.preds, cut, steady, anchor);
  const kept = reachable(cutFixed(cut, net.preds).preds, anchor);
  let count = 0;
  for (let node = 0; node < n; node++) {
    if (present[node] && whole[node] && dateAt(inputs.written, node) === 0 && (!kept[node] || before[node])) count++;
  }
  return count;
}

/**
 * R-PLN-17: how many present nodes whose date is written end after the date of a stable held node
 * that follows them, directly or through nodes not held: the completion date is kept.
 */
export function endsAfterHeld(
  succs: Links, present: readonly boolean[], written: readonly number[], heldDates: readonly number[] | null | undefined, steadyNodes?: readonly boolean[] | null,
): number {
  const n = present.length;
  const { fx, held } = fixedArray(n, present, null, heldDates);
  if (!held.some(Boolean)) return 0;
  const steady = steadyFlags(held, steadyNodes);
  let count = 0;
  for (let node = 0; node < n; node++) {
    const date = dateAt(written, node);
    if (!present[node] || date <= 0) continue;
    const seen = new Array<boolean>(n).fill(false);
    const pending = [...succs[node]!];
    let found = false;
    while (pending.length > 0 && !found) {
      const next = pending.pop()!;
      if (seen[next]) continue;
      seen[next] = true;
      if (held[next]) { if (steady[next] && fx[next]! < date) found = true; } else pending.push(...succs[next]!);
    }
    if (found) count++;
  }
  return count;
}
