// The revisions of an approved baseline as use cases (F-PLN-18, F-PLN-20,
// R-PLN-34..36): start a revision (a draft), apply it (it comes in force, the
// version in force is superseded) or discard it. The amounts a version holds
// belong to the feature that keeps them (the budget): it reads `writeTarget`
// to know where a write goes, and names its records in the options so that a
// discarded draft takes them with it.
import type { Result } from '../../domain/model/records';
import { ok, refused } from '../../domain/model/records';
import { msg, type PlanMessage } from '../../domain/planning/messages';
import type { RevisionOptions } from '../../domain/planning/options';
import {
  applyProblem, approvalWrites, approverProblem, discardProblem, draftNumber, currentNumber, nextNumber, startProblem, startQuestion, writeVersion,
  type Approval, type Version, type VersionState,
} from '../../domain/planning/revision';
import { parseNumber } from '../../domain/util/numbers';
import type { Rec } from '../../domain/model/records';
import type { ListService } from '../ports/services';
import type { Writer } from '../ports/store';
import { planningOptions, sayer, type PlanningServices } from './context';
import { planRefusal } from './plan';

export const REVISION_COMMAND = 'planning.revision';

interface Reading { options: RevisionOptions; records: Rec[]; versions: Version[] }

function reading(services: PlanningServices, projectId: string): Reading | undefined {
  const options = planningOptions(services).revisions;
  if (!options || !services.store.entityDef(options.entity)) return undefined;
  const records = services.store.table(options.entity).find(options.fields.project, projectId);
  const stateOf = (status: unknown): VersionState => (services.lists.hasRole(options.statusList, status, options.roles.draft) ? 'draft'
    : services.lists.hasRole(options.statusList, status, options.roles.current) ? 'current' : 'superseded');
  return { options, records, versions: records.map((rec) => ({ number: parseNumber(rec[options.fields.version]) ?? 0, state: stateOf(rec[options.fields.status]) })) };
}

const statusWith = (services: PlanningServices, options: RevisionOptions, role: string): string => services.lists.withRole(options.statusList, role)[0]?.value ?? '';
const recordOf = (r: Reading, number: number): Rec | undefined => r.records.find((rec) => (parseNumber(rec[r.options.fields.version]) ?? 0) === number);
const none = (services: PlanningServices): Result<never> => refused(planRefusal(services, msg('BL_NO_TABLES')));
const no = (services: PlanningServices, problem: PlanMessage): Result<never> => refused(planRefusal(services, problem));

/** R-PLN-34: the versions of a project: their number and state. */
export function revisionsOf(services: PlanningServices, projectId: string): Version[] {
  return reading(services, projectId)?.versions.slice().sort((a, b) => a.number - b.number) ?? [];
}

/** R-PLN-35: what the window of Start Revision says, or why it cannot open. */
export function startRevisionQuestion(services: PlanningServices, projectId: string): Result<string> {
  const r = reading(services, projectId);
  if (!r) return none(services);
  const problem = startProblem(r.versions);
  return problem ? no(services, problem) : ok(sayer(services)(startQuestion(r.versions)));
}

/** F-PLN-18: opens a draft numbered one above the highest number ever given; the version in force stays in force. */
export function startRevision(services: PlanningServices, projectId: string): Result<{ version: number; id: string }> {
  const r = reading(services, projectId);
  if (!r) return none(services);
  const problem = startProblem(r.versions);
  if (problem) return no(services, problem);
  const version = nextNumber(r.versions);
  const f = r.options.fields;
  return services.store.tryTx({ label: `Start Revision v${version}`, command: REVISION_COMMAND }, (w) => (
    { version, id: w.insert(r.options.entity, { [f.project]: projectId, [f.version]: version, [f.status]: statusWith(services, r.options, r.options.roles.draft) }).id }
  ));
}

/**
 * F-PLN-20, R-BUD-83: the writes of Apply Revision inside a transaction, for every use case
 * that approves a draft (the schedule here, the budget versions): the version in force first
 * (at no time two versions are in force), with its approval trace completed, then the draft.
 */
export function approveDraft(w: Writer, services: { lists: Pick<ListService, 'withRole'>; clock: () => string }, options: RevisionOptions, input: {
  draftId: string; replaced?: Rec; approval: Approval; unknownApprover: string;
}): void {
  const status = (role: string): string => services.lists.withRole(options.statusList, role)[0]?.value ?? '';
  const writes = approvalWrites(options.fields, {
    statuses: { current: status(options.roles.current), superseded: status(options.roles.superseded) },
    approval: input.approval, now: services.clock(), unknownApprover: input.unknownApprover, replaced: input.replaced,
  });
  if (input.replaced && writes.superseded) w.update(options.entity, input.replaced.id, writes.superseded);
  w.update(options.entity, input.draftId, writes.approved);
}

/** F-PLN-20: the draft comes in force, approved by someone; the version in force before it is superseded, its approval trace completed (R-BUD-83). */
export function applyRevision(services: PlanningServices, projectId: string, approval: string | Approval): Result<{ version: number }> {
  const r = reading(services, projectId);
  if (!r) return none(services);
  const given: Approval = typeof approval === 'string' ? { approvedBy: approval } : approval;
  const problem = applyProblem(r.versions) ?? approverProblem(given.approvedBy);
  if (problem) return no(services, problem);
  const draft = recordOf(r, draftNumber(r.versions))!;
  return services.store.tryTx({ label: `Apply Revision v${draftNumber(r.versions)}`, command: REVISION_COMMAND }, (w) => {
    approveDraft(w, services, r.options, {
      draftId: draft.id, replaced: recordOf(r, currentNumber(r.versions)), approval: given, unknownApprover: sayer(services)(msg('RV_UNKNOWN_APPROVER')),
    });
    return { version: draftNumber(r.versions) };
  });
}

/** The records that hold the amounts of a version of a project. */
function linesOfVersion(services: PlanningServices, r: Reading, projectId: string, version: number): Rec[] {
  const lines = r.options.lines;
  if (!lines || !services.store.entityDef(lines.entity)) return [];
  return services.store.table(lines.entity).find(lines.fields.project, projectId).filter((rec) => (parseNumber(rec[lines.fields.version]) ?? 0) === version
    && Object.entries(lines.where ?? {}).every(([field, value]) => rec[field] === value));
}

/** R-PLN-39: what Discard Revision asks: the draft and the lines it loses. */
export function discardRevisionQuestion(services: PlanningServices, projectId: string): Result<string> {
  const r = reading(services, projectId);
  if (!r) return none(services);
  const problem = discardProblem(r.versions);
  if (problem) return no(services, problem);
  const version = draftNumber(r.versions);
  return ok(sayer(services)(msg('RV_DISCARD_Q', { version, lines: linesOfVersion(services, r, projectId, version).length })));
}

/** F-PLN-20: the draft and its lines are deleted; the version in force is not touched. Its number is never given again while a later one exists. */
export function discardRevision(services: PlanningServices, projectId: string): Result<{ version: number; lines: number }> {
  const r = reading(services, projectId);
  if (!r) return none(services);
  const problem = discardProblem(r.versions);
  if (problem) return no(services, problem);
  const version = draftNumber(r.versions);
  const lines = linesOfVersion(services, r, projectId, version);
  return services.store.tryTx({ label: `Discard Revision v${version}`, command: REVISION_COMMAND }, (w) => {
    for (const line of lines) w.remove(r.options.lines!.entity, line.id);
    w.remove(r.options.entity, recordOf(r, version)!.id);
    return { version, lines: lines.length };
  });
}

/** R-PLN-36: the version a write of the baseline goes to: the draft; the first draft is opened by the write itself; refused on an approved version. */
export function writeTarget(services: PlanningServices, projectId: string): Result<{ version: number; needsDraft: boolean }> {
  const r = reading(services, projectId);
  if (!r) return none(services);
  const target = writeVersion(r.versions);
  return target.problem ? no(services, target.problem) : ok({ version: target.version, needsDraft: target.needsDraft });
}
