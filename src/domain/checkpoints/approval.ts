// An approval gate (the gates of the generic pack): a checklist of criteria,
// approvers who each give their answer, and a decision written in place.
// Pure rules: what a decision asks for, and which gate holds a step back.
import type { Refusal } from '../model/records';
import type { DecisionDef } from './options';

export interface GateFacts {
  criteria: { met: boolean }[];
  /** The answer of each approver: approved, refused, or still awaited. */
  approvers: ('approved' | 'rejected' | 'pending')[];
}

export interface GateProgress { met: number; criteria: number; approved: number; rejected: number; approvers: number; ready: boolean }

/** How far a gate is: criteria met, approvers who answered; ready when nothing is left and nobody refused. */
export function gateProgress(facts: GateFacts): GateProgress {
  const met = facts.criteria.filter((criterion) => criterion.met).length;
  const approved = facts.approvers.filter((answer) => answer === 'approved').length;
  const rejected = facts.approvers.filter((answer) => answer === 'rejected').length;
  return { met, criteria: facts.criteria.length, approved, rejected, approvers: facts.approvers.length, ready: met === facts.criteria.length && approved === facts.approvers.length };
}

const refusal = (code: string, message: string, params: Record<string, unknown> = {}): Refusal => ({ code, message, params });

/** What stands against a decision: a comment it asks for, criteria not met, approvers who did not approve. */
export function decisionProblem(decision: DecisionDef, facts: GateFacts, comment: unknown): Refusal | null {
  if (decision.needsComment && String(comment ?? '').trim() === '') return refusal('GATE_COMMENT_REQUIRED', 'This decision asks for a comment: write the conditions or the reason.');
  if (decision.needsAll) {
    const progress = gateProgress(facts);
    if (progress.met < progress.criteria) {
      return refusal('GATE_CRITERIA_OPEN', '{count} criterion(s) are not met: meet them, or approve with conditions.', { count: progress.criteria - progress.met });
    }
    if (progress.approved < progress.approvers) {
      return refusal('GATE_APPROVERS_OPEN', '{count} approver(s) have not approved: wait for them, or approve with conditions.', { count: progress.approvers - progress.approved });
    }
  }
  return null;
}

export interface StepGate { id: string; name: string; step: string; passed: boolean }

/**
 * The gate that holds a step back: the first gate not passed among those of the steps before it
 * (steps in their order). Undefined when the step is free to start.
 */
export function blockingGate(orderedSteps: readonly string[], gates: readonly StepGate[], step: string): StepGate | undefined {
  const index = orderedSteps.indexOf(step);
  if (index <= 0) return undefined;
  const before = orderedSteps.slice(0, index);
  for (const earlier of before) {
    const held = gates.find((gate) => gate.step === earlier && !gate.passed);
    if (held) return held;
  }
  return undefined;
}

/** The lifecycle of a project: its steps in order, each followed by its gates. */
export function lifecycleOf<S extends { id: string }, G extends { step: string }>(steps: readonly S[], gates: readonly G[]): ({ kind: 'step'; step: S } | { kind: 'gate'; gate: G })[] {
  const out: ({ kind: 'step'; step: S } | { kind: 'gate'; gate: G })[] = [];
  const known = new Set(steps.map((step) => step.id));
  // A gate that names no step of the project stands before the first one.
  for (const gate of gates) if (!known.has(gate.step)) out.push({ kind: 'gate', gate });
  for (const step of steps) {
    out.push({ kind: 'step', step });
    for (const gate of gates) if (gate.step === step.id) out.push({ kind: 'gate', gate });
  }
  return out;
}
