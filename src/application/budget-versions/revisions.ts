// The life of a version of the baseline (Tracker Bud_Baseline; F-PLN-18..20,
// F-BUD-32, R-PLN-34..39, R-BUD-80, R-BUD-81, R-BUD-83): Start Revision opens
// the single draft, blank or a copy of the computed scenario of today (items,
// adjustments, what is not dated, what the cancelled items already cost);
// Update Draft takes that copy again in place; Apply Revision approves the
// draft and supersedes the version in force; Discard Revision deletes the
// draft and its lines. Each is ONE entry of the history; what a gesture
// loses is counted and said before it runs.
import { countDraft, discardQuestion, updateQuestion, type Origin } from '../../domain/budget-versions/draft';
import { cancelledActuals, planSnapshot, snapshotKey, snapshotReport, snapshotRow, type SnapshotRow, type SnapshotSource, type SnapshotTotals } from '../../domain/budget-versions/snapshot';
import type { PlanMessage } from '../../domain/planning/messages';
import {
  applyProblem, approverProblem, currentNumber, discardProblem, draftNumber, nextNumber, startProblem, startQuestion, updateProblem,
} from '../../domain/planning/revision';
import type { Rec } from '../../domain/model/records';
import { clean, textOf } from '../../domain/util/text';
import { statusContext } from '../../domain/work/model';
import { isCancelled } from '../../domain/work/status';
import { adjustmentRows } from '../budget/adjustments';
import type { BudgetServices } from '../budget/context';
import { forecastThrough } from '../budget/forecast';
import { natureOf, projectEntries } from '../budget/ledger';
import { sayer as planSayer } from '../planning/context';
import type { Writer } from '../ports/store';
import { isTypedRow, moneyOf, sayer, statusWith, VERSION_COMMAND, versionContext, versionRows, versionsOf, type VersionContext, type VersionInfo } from './context';

/** What a gesture answers: done with what it says, or refused with the reason. */
export type VersionOutcome<T = object> = ({ ok: true; text: string } & T) | { ok: false; message: string };

const NO_VERSIONS = 'BL_NO_TABLES' as const;
const no = (message: string): { ok: false; message: string } => ({ ok: false, message });

interface Ready { v: VersionContext; versions: VersionInfo[] }

/** The checks every gesture starts with: the pack keeps versions, the workspace takes writes, the rule of the gesture. */
function ready(services: BudgetServices, projectId: string, problem: (versions: VersionInfo[]) => PlanMessage | null, writes = true): Ready | { ok: false; message: string } {
  const v = versionContext(services);
  if (!v) return no(planSayer(services)({ code: NO_VERSIONS }));
  const versions = versionsOf(v, projectId);
  const found = problem(versions);
  if (found) return no(planSayer(services)(found));
  const lock = services.store.readOnly();
  return writes && lock.on ? no(lock.reason ?? '') : { v, versions };
}

const isReady = (value: Ready | { ok: false; message: string }): value is Ready => 'v' in value;

/** C-PLN-26: what the window of Start Revision shows: its question and the origins offered. */
export function startQuestionOf(services: BudgetServices, projectId: string): VersionOutcome<{ origins: { value: Origin; label: string }[]; field: string; version: number }> {
  const r = ready(services, projectId, startProblem);
  if (!isReady(r)) return r;
  const say = sayer(services, r.v);
  const origins: { value: Origin; label: string }[] = [];
  if (r.v.ctx.options.forecast && r.v.scenario.computed !== '') origins.push({ value: 'forecast', label: say('VER_ORIGIN_FORECAST') });
  origins.push({ value: 'blank', label: say('VER_ORIGIN_BLANK') });
  return { ok: true, text: planSayer(services)(startQuestion(r.versions)), origins, field: say('VER_ORIGIN_FIELD'), version: nextNumber(r.versions) };
}

interface Snapshot { targets: SnapshotRow[]; totals: SnapshotTotals; noRate: string[] }

/** R-PLN-37, R-BUD-81: the rows a snapshot of today holds, read through the transaction. */
function snapshotOf(services: BudgetServices, v: VersionContext, projectId: string): Snapshot {
  const { ctx, rules } = v;
  const forecast = forecastThrough(ctx, projectId);
  const sources: SnapshotSource[] = forecast.entries.map((entry) => ({ nature: 'computed', dims: entry.dims, month: entry.month, amount: entry.amount }));
  // One row per type and month of the adjustments of the computed scenario, their sum (a version holds one line per key).
  const adjusted = new Map<string, SnapshotSource>();
  for (const row of adjustmentRows(ctx, projectId)) {
    if (row.nature !== 'computed' || row.month === null) continue;
    const key = `${clean(row.dims[rules.type] ?? '').toUpperCase()}|${row.month}`;
    const held = adjusted.get(key);
    if (held) held.amount += row.amount;
    else adjusted.set(key, { nature: 'computed', dims: { ...row.dims }, month: row.month, amount: row.amount, adjustment: true });
  }
  sources.push(...adjusted.values());
  // V-253: what the cancelled items already cost is spent: the baseline keeps it.
  const work = ctx.work;
  const status = work ? statusContext(work) : undefined;
  const cancelledItem = (item: string): boolean => {
    const rec = work ? ctx.reader.table(work.options.item.entity).get(item) : undefined;
    return !!(rec && status && isCancelled(status, rec[work!.options.item.fields.status]));
  };
  const actuals: SnapshotSource[] = projectEntries(ctx, projectId).filter((entry) => natureOf(ctx, entry.scenario) === 'actual')
    .map((entry) => ({ nature: 'actual', dims: entry.dims, month: entry.month, amount: entry.amount }));
  const spent = cancelledActuals(rules, actuals, cancelledItem);
  const totals: SnapshotTotals = { lines: 0, total: 0, notDated: 0, notDatedItems: 0, cancelled: 0, cancelledItems: 0 };
  const targets: SnapshotRow[] = [];
  const seen = new Set<string>();
  const cancelledItems = new Set<string>();
  const take = (source: SnapshotSource, cancelled: boolean): void => {
    const row = snapshotRow(rules, source);
    if (!row) return;
    // A cancelled item may hold actuals of two categories in a month: each keeps its row.
    const key = `${snapshotKey(rules, row)}|${cancelled ? Object.values(row.dims).join('|') : ''}`;
    if (seen.has(key) && !cancelled) return;
    seen.add(key);
    targets.push(row);
    totals.lines += 1;
    totals.total += row.amount;
    if (row.month === null) { totals.notDated += row.amount; totals.notDatedItems += 1; }
    if (cancelled) { totals.cancelled += row.amount; cancelledItems.add(row.dims[rules.item] ?? ''); }
  };
  for (const source of sources) take(source, false);
  for (const source of spent) take(source, true);
  totals.cancelledItems = cancelledItems.size;
  return { targets, totals, noRate: forecast.noRate.map((item) => item.label) };
}

function rowValues(v: VersionContext, projectId: string, versionId: string, row: SnapshotRow): Record<string, unknown> {
  const { fields, dimensions, sourceList, sourceRoles } = v.ctx.options.ledger;
  const values: Record<string, unknown> = { [fields.project]: projectId, [fields.scenario]: v.scenario.snapshot, [fields.month]: row.month, [fields.amount]: row.amount, [v.versionField]: versionId };
  for (const dimension of dimensions) values[dimension.field] = row.dims[dimension.key] ?? '';
  if (fields.source && sourceList && sourceRoles) values[fields.source] = v.ctx.lists.withRole(sourceList, row.derived ? sourceRoles.derived : sourceRoles.entered)[0]?.value ?? '';
  return values;
}

/** Bud_Baseline.WriteSnapshot: the draft takes the snapshot in place: the rows already right stay, the others are rewritten, added or removed. */
function writeSnapshot(v: VersionContext, w: Writer, projectId: string, versionId: string, snapshot: Snapshot): void {
  const { entity } = v.ctx.options.ledger;
  const stored = versionRows(v, projectId, versionId).map((row) => ({ id: row.id, row: { dims: row.dims, month: row.month, amount: row.amount, derived: !isTypedRow(v, row) } }));
  const plan = planSnapshot(v.rules, stored, snapshot.targets);
  // Removals first: a row typed above an item gives its place to the rows of the snapshot.
  for (const id of plan.removals) w.remove(entity, id);
  for (const update of plan.updates) w.update(entity, update.id, rowValues(v, projectId, versionId, update.row));
  for (const row of plan.additions) w.insert(entity, rowValues(v, projectId, versionId, row));
}

function reportOf(services: BudgetServices, v: VersionContext, projectId: string, version: number, updating: boolean, snapshot: Snapshot): string {
  const names = snapshot.noRate;
  const noRate = names.length === 0 ? '' : services.i18n.t('budget.noRate.notice', { names: names.slice(0, 15).join('; '), others: names.length > 15 ? services.i18n.t('budget.noRate.others', { count: names.length - 15 }) : '' }).replace(/\.$/, '');
  return snapshotReport(sayer(services, v), moneyOf(v, projectId), version, updating, snapshot.totals, noRate);
}

/** F-PLN-18, F-BUD-32, C-PLN-26: Start Revision: the draft and its lines, one gesture; the version in force stays in force. */
export function startRevision(services: BudgetServices, projectId: string, origin: Origin): VersionOutcome<{ version: number; id: string }> {
  const r = ready(services, projectId, startProblem);
  if (!isReady(r)) return r;
  const say = sayer(services, r.v);
  const version = nextNumber(r.versions);
  const f = r.v.revisions.fields;
  let report = '';
  const result = services.store.tryTx({ label: services.i18n.t('versions.gesture.start', { version }), command: VERSION_COMMAND }, (w) => {
    const live = versionContext(services, w) ?? r.v;
    const id = w.insert(live.revisions.entity, { [f.project]: projectId, [f.version]: version, [f.status]: statusWith(live, live.revisions.roles.draft) }).id;
    if (origin === 'blank') { report = say('VER_REPORT_BLANK', { version }); return id; }
    const snapshot = snapshotOf(services, live, projectId);
    writeSnapshot(live, w, projectId, id, snapshot);
    report = reportOf(services, live, projectId, version, false, snapshot);
    return id;
  });
  return result.ok ? { ok: true, text: report, version, id: result.value } : no(say('VER_START_FAILED', { reason: result.refusal.message }));
}

function draftCount(v: VersionContext, projectId: string, draft: VersionInfo): { lines: number; typed: number; typedTotal: number } {
  return countDraft(versionRows(v, projectId, draft.id).map((row) => ({ amount: row.amount, typed: isTypedRow(v, row) })));
}

const draftOf = (versions: VersionInfo[]): VersionInfo => versions.find((version) => version.number === draftNumber(versions))!;

/** R-PLN-39, R-BUD-83: what Update Draft asks: its lines replaced, the amounts typed by hand LOST first. */
export function updateQuestionOf(services: BudgetServices, projectId: string): VersionOutcome<{ version: number; lost: number }> {
  const r = ready(services, projectId, updateProblem);
  if (!isReady(r)) return r;
  const draft = draftOf(r.versions);
  const count = draftCount(r.v, projectId, draft);
  return { ok: true, text: updateQuestion(sayer(services, r.v), moneyOf(r.v, projectId), draft.number, count.lines, count.typed, count.typedTotal), version: draft.number, lost: count.typed };
}

/** F-PLN-19, R-PLN-37: Update Draft: the draft takes the computed scenario of today again, in place. */
export function updateDraft(services: BudgetServices, projectId: string): VersionOutcome<{ version: number }> {
  const r = ready(services, projectId, updateProblem);
  if (!isReady(r)) return r;
  const draft = draftOf(r.versions);
  let report = '';
  const result = services.store.tryTx({ label: services.i18n.t('versions.gesture.update', { version: draft.number }), command: VERSION_COMMAND }, (w) => {
    const live = versionContext(services, w) ?? r.v;
    const snapshot = snapshotOf(services, live, projectId);
    writeSnapshot(live, w, projectId, draft.id, snapshot);
    report = reportOf(services, live, projectId, draft.number, true, snapshot);
  });
  return result.ok ? { ok: true, text: report, version: draft.number } : no(sayer(services, r.v)('VER_UPDATE_FAILED', { reason: result.refusal.message }));
}

/** F-PLN-20: what the window of Apply Revision shows: the draft, the version it replaces, its lines. */
export function applyQuestionOf(services: BudgetServices, projectId: string): VersionOutcome<{ version: number; replaced: number; lines: number; approver: string }> {
  const r = ready(services, projectId, applyProblem);
  if (!isReady(r)) return r;
  const draft = draftOf(r.versions);
  const replaced = currentNumber(r.versions);
  const lines = versionRows(r.v, projectId, draft.id).length;
  const text = services.i18n.t(replaced > 0 ? 'versions.apply.note' : 'versions.apply.first', { version: draft.number, replaced, lines });
  return { ok: true, text, version: draft.number, replaced, lines, approver: clean(services.user()) };
}

export interface Approval { approvedBy: string; reference?: string; comments?: string }

/**
 * R-BUD-83, C-BUD-35: the approval trace of the version superseded, completed
 * when a migration left it incomplete: approved when it was opened (now when
 * that is not known either), by "Unknown".
 */
function approvalTrace(services: BudgetServices, v: VersionContext, rec: Rec): Record<string, unknown> {
  const f = v.revisions.fields;
  const patch: Record<string, unknown> = {};
  if (f.appliedOn && clean(textOf(rec[f.appliedOn])) === '') patch[f.appliedOn] = (f.createdOn ? clean(textOf(rec[f.createdOn])) : '') || services.clock();
  if (f.approvedBy && clean(textOf(rec[f.approvedBy])) === '') patch[f.approvedBy] = sayer(services, v)('VER_UNKNOWN_APPROVER');
  return patch;
}

/** F-PLN-20, R-PLN-36, R-BUD-80: Apply Revision: the draft comes in force, approved by someone; the version in force before it is superseded. */
export function applyRevision(services: BudgetServices, projectId: string, approval: Approval): VersionOutcome<{ version: number }> {
  const r = ready(services, projectId, (versions) => applyProblem(versions) ?? approverProblem(approval.approvedBy));
  if (!isReady(r)) return r;
  const draft = draftOf(r.versions);
  const current = r.versions.find((version) => version.state === 'current');
  const { entity, fields: f, roles } = r.v.revisions;
  const result = services.store.tryTx({ label: services.i18n.t('versions.gesture.apply', { version: draft.number }), command: VERSION_COMMAND }, (w) => {
    // The version in force first: at no time two versions are in force.
    if (current) w.update(entity, current.id, { [f.status]: statusWith(r.v, roles.superseded), ...approvalTrace(services, r.v, current.rec) });
    w.update(entity, draft.id, {
      [f.status]: statusWith(r.v, roles.current), ...(f.approvedBy ? { [f.approvedBy]: clean(approval.approvedBy) } : {}), ...(f.appliedOn ? { [f.appliedOn]: services.clock() } : {}),
      ...(f.reference ? { [f.reference]: clean(approval.reference) } : {}), ...(f.comments ? { [f.comments]: clean(approval.comments) } : {}),
    });
  });
  return result.ok ? { ok: true, text: sayer(services, r.v)('VER_APPLIED', { version: draft.number }), version: draft.number } : no(result.refusal.message);
}

/** R-PLN-39, R-BUD-83: what Discard Revision asks: the lines of the draft, and its amounts typed by hand LOST. */
export function discardQuestionOf(services: BudgetServices, projectId: string): VersionOutcome<{ version: number; lost: number }> {
  const r = ready(services, projectId, discardProblem);
  if (!isReady(r)) return r;
  const draft = draftOf(r.versions);
  const count = draftCount(r.v, projectId, draft);
  return { ok: true, text: discardQuestion(sayer(services, r.v), moneyOf(r.v, projectId), draft.number, count.lines, count.typed, count.typedTotal), version: draft.number, lost: count.typed };
}

/** F-PLN-20: Discard Revision: the draft and its lines are deleted; the version in force is not touched. */
export function discardRevision(services: BudgetServices, projectId: string): VersionOutcome<{ version: number; lines: number }> {
  const r = ready(services, projectId, discardProblem);
  if (!isReady(r)) return r;
  const draft = draftOf(r.versions);
  const rows = versionRows(r.v, projectId, draft.id);
  const result = services.store.tryTx({ label: services.i18n.t('versions.gesture.discard', { version: draft.number }), command: VERSION_COMMAND }, (w) => {
    for (const row of rows) w.remove(r.v.ctx.options.ledger.entity, row.id);
    w.remove(r.v.revisions.entity, draft.id);
  });
  return result.ok ? { ok: true, text: sayer(services, r.v)('VER_DISCARDED'), version: draft.number, lines: rows.length } : no(result.refusal.message);
}
