// The approval gates of a project: their criteria, their approvers and the
// decision taken in place, each gesture as one history entry; the rule that
// holds a step back while the gate before it is not passed.
import { blockingGate, decisionProblem, gateProgress, type GateFacts, type GateProgress, type StepGate } from '../../domain/checkpoints/approval';
import type { ApprovalOptions, DecisionDef } from '../../domain/checkpoints/options';
import { refusal, refused, type Rec, type Result } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { StoreRule } from '../../domain/model/rules';
import { orderBySort } from '../../domain/records';
import { today, type IsoDate } from '../../domain/util/dates';
import { clean, textOf } from '../../domain/util/text';
import { checkpointOptions, type CheckpointServices } from './context';

type Services = Pick<CheckpointServices, 'store' | 'config' | 'lists' | 'clock' | 'user'>;

export interface GateView {
  gate: Rec;
  name: string;
  status: unknown;
  /** Passed: its status carries the role "done" (approved, with or without conditions). */
  passed: boolean;
  decided: boolean;
  step: string;
  date: IsoDate | null;
  criteria: Rec[];
  approvers: Rec[];
  history: Rec[];
  facts: GateFacts;
  progress: GateProgress;
}

const living = (reader: Reader, entity: string, field: string, value: string): Rec[] => reader.table(entity).find(field, value).filter((rec) => !reader.isHidden(entity, rec.id));

function factsOf(services: Services, options: ApprovalOptions, reader: Reader, gateId: string): { facts: GateFacts; criteria: Rec[]; approvers: Rec[] } {
  const criteria = options.criteria ? orderBySort(living(reader, options.criteria.entity, options.criteria.fields.gate, gateId), 'sort') : [];
  const approvers = options.approvers ? living(reader, options.approvers.entity, options.approvers.fields.gate, gateId) : [];
  const answer = (rec: Rec): 'approved' | 'rejected' | 'pending' => {
    const value = rec[options.approvers!.fields.decision];
    const list = options.approvers!.list;
    return services.lists.hasRole(list, value, 'cancelled') ? 'rejected' : services.lists.hasRole(list, value, 'done') ? 'approved' : 'pending';
  };
  return { criteria, approvers, facts: { criteria: criteria.map((rec) => ({ met: rec[options.criteria!.fields.met] === true })), approvers: approvers.map(answer) } };
}

/** A gate as its drawer and the lifecycle strip show it. */
export function gateView(services: Services, gateId: string, reader: Reader = services.store): GateView | undefined {
  const options = checkpointOptions(services).approval;
  const gate = options ? reader.table(options.gate.entity).get(gateId) : undefined;
  if (!options || !gate || reader.isHidden(options.gate.entity, gate.id)) return undefined;
  const fields = options.gate.fields;
  const read = factsOf(services, options, reader, gate.id);
  const history = options.history ? living(reader, options.history.entity, options.history.fields.gate, gate.id) : [];
  const status = gate[fields.status];
  const date = fields.date ? gate[fields.date] : null;
  return {
    gate, name: textOf(gate[fields.name]), status, passed: services.lists.hasRole(options.statusList, status, 'done'),
    decided: services.lists.hasRole(options.statusList, status, 'closed'), step: fields.phase ? textOf(gate[fields.phase]) : '',
    date: typeof date === 'string' && date !== '' ? (date as IsoDate) : null, ...read, history, progress: gateProgress(read.facts),
  };
}

/** The gates of a project, in the order of their target date. */
export function gatesOfProject(services: Services, projectId: string): GateView[] {
  const options = checkpointOptions(services).approval;
  if (!options) return [];
  return living(services.store, options.gate.entity, options.gate.fields.project, projectId)
    .map((gate) => gateView(services, gate.id)!)
    .sort((a, b) => (a.date ?? '9999') < (b.date ?? '9999') ? -1 : (a.date ?? '9999') > (b.date ?? '9999') ? 1 : a.gate.id < b.gate.id ? -1 : 1);
}

/** The steps of a project in their order (its phases). */
export function stepsOfProject(services: Services, projectId: string, reader: Reader = services.store): Rec[] {
  const phases = checkpointOptions(services).approval?.phases;
  if (!phases) return [];
  return orderBySort(living(reader, phases.entity, phases.fields.project, projectId), phases.fields.sort);
}

export interface Decision { gateId: string; decision: string; comment?: string; date?: IsoDate | null }

/**
 * Takes a decision on a gate (approve, approve with conditions, reject, defer...): the status of the
 * gate, the date and the text of the decision, and one line of its history, in ONE gesture.
 */
export function decideGate(services: Services, input: Decision, label: string): Result<Rec> {
  const options = checkpointOptions(services).approval;
  const decision = options?.decisions.find((candidate) => candidate.key === input.decision);
  if (!options || !decision) return refused(refusal('GATE_DECISION_UNKNOWN', 'This decision is not offered for a gate.'));
  const status = services.lists.values(options.statusList).find((value) => value.active && value.roles.includes(decision.role))?.value;
  if (status === undefined) return refused(refusal('GATE_DECISION_UNKNOWN', 'This decision is not offered for a gate.'));
  const fields = options.gate.fields;
  const on = today(services.clock);
  return services.store.tryTx({ label, command: 'checkpoints.decide' }, (w) => {
    const view = gateView(services, input.gateId, w);
    if (!view) return w.refuse('GATE_GONE', 'This gate no longer exists.');
    const problem = decisionProblem(decision, view.facts, input.comment);
    if (problem) return w.refuse(problem.code, problem.message, { params: problem.params });
    const closes = services.lists.hasRole(options.statusList, status, 'closed');
    const comment = clean(input.comment);
    const patch: Record<string, unknown> = { [fields.status]: status };
    if (fields.decidedOn) patch[fields.decidedOn] = closes ? on : null;
    if (fields.decision) patch[fields.decision] = comment === '' ? null : comment;
    if (fields.conditions) patch[fields.conditions] = decision.needsComment && closes && services.lists.hasRole(options.statusList, status, 'done') ? comment : null;
    if (fields.date && decision.asksDate && input.date !== undefined) patch[fields.date] = input.date;
    const written = w.update(options.gate.entity, view.gate.id, patch);
    if (options.history) {
      const h = options.history.fields;
      w.insert(options.history.entity, { [h.gate]: view.gate.id, [h.decision]: decision.key, [h.on]: on, [h.by]: services.user(), [h.comment]: comment === '' ? null : comment });
    }
    return written;
  });
}

/** The decisions a gate offers, each with what stands against it now (shown on its button). */
export function offeredDecisions(services: Services, gateId: string): { decision: DecisionDef; problem: { code: string; message: string; params?: Record<string, unknown> } | null }[] {
  const options = checkpointOptions(services).approval;
  const view = gateView(services, gateId);
  if (!options || !view) return [];
  return options.decisions.map((decision) => ({ decision, problem: decision.needsAll ? decisionProblem({ ...decision, needsComment: false }, view.facts, '') : null }));
}

/** The gate that holds a step of a project back, if any (the lifecycle strip says it; the rule below enforces it). */
export function heldBy(services: Services, projectId: string, stepId: string, reader: Reader = services.store): StepGate | undefined {
  const options = checkpointOptions(services).approval;
  if (!options?.blocking || !options.phases || !options.gate.fields.phase) return undefined;
  const gates: StepGate[] = living(reader, options.gate.entity, options.gate.fields.project, projectId).map((gate) => ({
    id: gate.id, name: textOf(gate[options.gate.fields.name]), step: textOf(gate[options.gate.fields.phase!]),
    passed: services.lists.hasRole(options.statusList, gate[options.gate.fields.status], 'done'),
  }));
  return blockingGate(stepsOfProject(services, projectId, reader).map((step) => step.id), gates, stepId);
}

/**
 * A gate blocks the next step when the pack says so: a step cannot start (leave the default status)
 * while the gate of a step before it is not passed. The same rule for the form, the grid, a paste and an import.
 */
export function gateBlockingRule(services: Services): StoreRule {
  return {
    name: 'checkpoints.gateBlocksNextStep',
    onWrite(change) {
      const options = checkpointOptions(services).approval;
      const phases = options?.phases;
      if (!options?.blocking || !phases || change.entity !== phases.entity) return;
      const field = phases.fields.status;
      const starts = (rec: Rec | undefined): boolean => rec !== undefined && !services.lists.hasRole(phases.statusList, rec[field], 'default');
      // Only the step that starts now is held: one already started stays as it is.
      if (!starts(change.after) || starts(change.before)) return;
      const held = heldBy(services, textOf(change.after[phases.fields.project]), change.after.id, change.reader);
      if (held) return refusal('GATE_BLOCKS_STEP', `This step cannot start: the gate "${held.name}" is not passed.`, { params: { gate: held.name }, field });
    },
  };
}

/**
 * GATE-APPROVAL-BYPASS: the status of a gate IS its decision. The one that asks every criterion met and every
 * approver (`needsAll`) is refused the same way wherever the status is written: the drawer, the form, the grid,
 * a pasted cell or an import. A gate that already holds the decision stays as it is; an archive brings it back as stored.
 */
export function gateDecisionRule(services: Services): StoreRule {
  return {
    name: 'checkpoints.gateDecision',
    onWrite(change) {
      const options = checkpointOptions(services).approval;
      if (!options || change.entity !== options.gate.entity || change.gesture.asStored) return;
      const field = options.gate.fields.status;
      const takes = (rec: Rec | undefined): DecisionDef | undefined => (rec === undefined ? undefined
        : options.decisions.find((candidate) => candidate.needsAll === true && services.lists.hasRole(options.statusList, rec[field], candidate.role)));
      const decision = takes(change.after);
      if (!decision || takes(change.before) === decision) return;
      const problem = decisionProblem({ ...decision, needsComment: false }, factsOf(services, options, change.reader, change.after.id).facts, '');
      if (problem) return { ...problem, field };
    },
  };
}
