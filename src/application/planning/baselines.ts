// The baselines of a schedule as use cases (F-PLN-10..17): taking a version
// (of one project or of every open one, in ONE gesture), the versions of a
// project with their state (Intact / Altered), the details of a version and
// the comparison of a version with another one or with the current dates.
// A version is a copy: nothing here ever changes one that was taken.
import type { Rec, Refusal, Result } from '../../domain/model/records';
import { ok, refused } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import {
  compareItems, fingerprint, isIntact, itemKey, itemLabel, nextVersion, requiredProblem, skippedNames, statusCounts, storedText, summaryOf, timestampText,
  type CompareItem, type CompareRow, type CompareSummary,
} from '../../domain/planning/baseline';
import { msg } from '../../domain/planning/messages';
import type { BaselineOptions } from '../../domain/planning/options';
import { fromSerial, parseDate, toSerial, type IsoDate } from '../../domain/util/dates';
import { parseNumber } from '../../domain/util/numbers';
import { textOf } from '../../domain/util/text';
import { itemsOfLine, lineLabel, linesUnder, statusContext, subItemsOf, typeName, typeOfItem, type LineRef, type WorkContext } from '../../domain/work/model';
import { isClosed } from '../../domain/work/status';
import { contextOf } from '../work/context';
import { planningOptions, sayer, type PlanningServices } from './context';
import { planRefusal } from './plan';

export const BASELINE_COMMAND = 'planning.baseline';
/** Side B of a comparison: the dates of the schedule as they are now (R-PLN-31). */
export const CURRENT_DATES = 'current';

interface Reading { ctx: WorkContext; options: BaselineOptions }

function reading(services: PlanningServices): Reading | undefined {
  const ctx = contextOf(services);
  const options = planningOptions(services).baselines;
  return ctx && options && services.store.entityDef(options.entity) && services.store.entityDef(options.lineEntity) ? { ctx, options } : undefined;
}

const serialOf = (value: unknown): number | null => { const date = parseDate(value); return date ? toSerial(date) : null; };
const numberOf = (value: unknown): number | null => (typeof value === 'number' ? value : parseNumber(value));
/** The time of a version as days and a fraction, as the fingerprint reads it (whole seconds). */
function stampDays(value: unknown): number | null {
  const found = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(textOf(value));
  const day = found ? serialOf(found[1]) : null;
  return day === null || !found ? null : day + (Number(found[2] ?? 0) * 3600 + Number(found[3] ?? 0) * 60 + Number(found[4] ?? 0)) / 86400;
}

/** The fields of a version and of its lines in the order the fingerprint hashes them (R-PLN-29). */
function headerRow(options: BaselineOptions, rec: Record<string, unknown>): unknown[] {
  const f = options.fields;
  const text = (field: string | undefined): string => (field ? storedText(rec[field]) : '');
  return [textOf(rec.id), text(f.project), text(f.projectLabel), numberOf(rec[f.version]), text(f.name), timestampText(stampDays(rec[f.takenOn])), text(f.takenBy), text(f.approvedBy), text(f.reason)];
}
function lineRow(options: BaselineOptions, rec: Record<string, unknown>): unknown[] {
  const f = options.lineFields;
  const text = (field: string | undefined): string => (field ? storedText(rec[field]) : '');
  return [
    textOf(rec.id), text(f.baseline), text(f.item), text(f.subItem), text(f.line), text(f.type), text(f.subTitle), serialOf(rec[f.end]),
    f.completedOn ? serialOf(rec[f.completedOn]) : null, text(f.status), text(f.projectLabel), f.version ? numberOf(rec[f.version]) : null,
  ];
}

const projectLabelOf = (r: Reading, projectId: string): string => lineLabel(r.ctx, { level: r.ctx.levels[0]!, id: projectId }) || projectId;
/** What names a line below the project in a frozen line (the part number); "" for the project itself. */
const ownLabel = (r: Reading, line: LineRef): string => (line.level.key === r.ctx.levels[0]!.key ? '' : lineLabel(r.ctx, line).split(' / ').slice(1).join(' / '));

/** R-PLN-27: the lines a version of a project freezes now: one per living item, one per sub-item. Ids are given when it is written. */
function currentLines(r: Reading, projectId: string): Record<string, unknown>[] {
  const { ctx, options } = r;
  const fields = ctx.options.item.fields;
  const f = options.lineFields;
  const status = statusContext(ctx);
  const sub = ctx.options.subItems && ctx.options.subItems.entity !== ctx.options.item.entity ? ctx.options.subItems : undefined;
  const out: Record<string, unknown>[] = [];
  const lines: LineRef[] = [];
  const walk = (line: LineRef): void => {
    lines.push(line);
    for (const level of ctx.levels.filter((candidate) => candidate.parent === line.level.key)) for (const rec of linesUnder(ctx, level, line.id)) walk({ level, id: rec.id });
  };
  walk({ level: ctx.levels[0]!, id: projectId });
  const frozen = (item: string, subItem: string, line: string, type: string, subTitle: string, end: unknown, completedOn: unknown, state: unknown): Record<string, unknown> => ({
    [f.item]: item, ...(f.subItem ? { [f.subItem]: subItem } : {}), ...(f.line ? { [f.line]: line } : {}), ...(f.type ? { [f.type]: type } : {}),
    ...(f.subTitle ? { [f.subTitle]: subTitle } : {}), [f.end]: parseDate(end),
    ...(f.completedOn ? { [f.completedOn]: isClosed(status, state) ? parseDate(completedOn) : null } : {}), ...(f.status ? { [f.status]: storedText(state) } : {}),
  });
  for (const line of lines) {
    const label = ownLabel(r, line);
    for (const item of itemsOfLine(ctx, line)) {
      const type = typeName(ctx, typeOfItem(ctx, item)) || (fields.title ? textOf(item[fields.title]) : '');
      out.push(frozen(item.id, '', label, type, '', item[fields.end], fields.completedOn ? item[fields.completedOn] : null, item[fields.status]));
      if (!sub || !f.subItem) continue;
      for (const task of subItemsOf(ctx, item.id)) {
        out.push(frozen(item.id, task.id, label, type, textOf(task[sub.fields.title]), sub.fields.end ? task[sub.fields.end] : null,
          sub.fields.completedOn ? task[sub.fields.completedOn] : null, task[sub.fields.status]));
      }
    }
  }
  return out;
}

const versionsOf = (r: Reading, projectId: string): Rec[] => ownedBy(r, projectId).sort((a, b) => (numberOf(a[r.options.fields.version]) ?? 0) - (numberOf(b[r.options.fields.version]) ?? 0));
function ownedBy(r: Reading, projectId: string): Rec[] {
  const f = r.options.fields;
  const label = projectLabelOf(r, projectId).toUpperCase();
  // A version belongs to a project by its id, else by the copy of what names it (R-PLN-26).
  return r.ctx.reader.table(r.options.entity).where((rec) => rec[f.project] === projectId || (!rec[f.project] && f.projectLabel !== undefined && label !== '' && textOf(rec[f.projectLabel]).toUpperCase() === label));
}
const linesOf = (r: Reading, baselineId: string): Rec[] => r.ctx.reader.table(r.options.lineEntity).find(r.options.lineFields.baseline, baselineId);

export interface ProjectChoice { id: string; label: string }

/** R-PLN-30: the projects a baseline may be taken of: living, and (openOnly) whose status does not close them; "number - name". */
export function baselineProjects(services: PlanningServices, openOnly = true): ProjectChoice[] {
  const r = reading(services);
  if (!r) return [];
  const root = r.ctx.levels[0]!;
  const status = r.options.projectStatus;
  return r.ctx.reader.table(root.entity).all()
    .filter((rec) => !r.ctx.reader.isHidden(root.entity, rec.id) && !(openOnly && status && services.lists.hasRole(status.list, rec[status.field], 'closed')))
    .map((rec) => {
      const named = (r.options.projectName ?? []).map((field) => textOf(rec[field])).filter((part) => part !== '').join(' - ');
      return { id: rec.id, label: named || projectLabelOf(r, rec.id) };
    });
}

/** C-PLN-21: the approvers offered: the active people of the pack, "First Last" (a typed name is accepted too). */
export function approverNames(services: PlanningServices): string[] {
  const persons = contextOf(services)?.options.people?.persons;
  if (!persons) return [];
  return services.store.table(persons.entity).all().filter((rec) => !services.store.isHidden(persons.entity, rec.id))
    .map((rec) => [persons.fields.firstName, persons.fields.lastName].map((field) => (field ? textOf(rec[field]).trim() : '')).filter((part) => part !== '').join(' ')).filter((name) => name !== '').sort();
}

export interface TakeInput { projectIds: string[] | 'all'; name: string; reason?: string; approvedBy?: string }
export interface TakeResult { taken: { projectId: string; baselineId: string; version: number; lines: number }[]; skipped: string[]; message: string }

/**
 * F-PLN-10, F-PLN-11: takes a version of the projects given (or of every open one). All or nothing, one
 * gesture; a project without any item is skipped and named when several are asked, refused alone.
 */
export function takeBaseline(services: PlanningServices, input: TakeInput): Result<TakeResult> {
  const r = reading(services);
  if (!r) return refused(planRefusal(services, msg('BL_NO_TABLES')));
  const { options } = r;
  const f = options.fields;
  const lf = options.lineFields;
  const def = services.store.entityDef(options.entity)!;
  const labelOf = (field: string | undefined, fallback: string): string => def.fields.find((candidate) => candidate.key === field)?.label ?? fallback;
  const required = (key: 'name' | 'reason' | 'approvedBy', field: string | undefined, fallback: string): string | undefined => (options.required.includes(key) ? labelOf(field, fallback) : undefined);
  const problem = requiredProblem(input.name, input.reason, input.approvedBy, {
    required: { name: required('name', f.name, 'Name'), reason: required('reason', f.reason, 'Reason'), approvedBy: required('approvedBy', f.approvedBy, 'Approved By') },
    maxName: options.maxName, maxApprover: options.maxApprover, maxReason: options.maxReason,
  });
  if (problem) return refused(planRefusal(services, problem));
  const every = input.projectIds === 'all';
  const projects = every ? baselineProjects(services, true).map((project) => project.id) : [...new Set(input.projectIds)];
  const plans = projects.map((projectId) => ({ projectId, label: projectLabelOf(r, projectId), lines: currentLines(r, projectId) }));
  const full = plans.filter((plan) => plan.lines.length > 0);
  const skipped = plans.filter((plan) => plan.lines.length === 0).map((plan) => plan.label);
  if (full.length === 0) return refused(planRefusal(services, projects.length === 1 ? msg('BL_NO_ITEM', { project: skipped[0]! }) : msg('BL_NO_ITEM_ALL')));
  const say = sayer(services);
  const takenOn = services.clock();
  const saved = services.store.tryTx({ label: `${def.label} (${full.length})`, command: BASELINE_COMMAND }, (w) => full.map((plan) => {
    const version = nextVersion([...versionsOf(r, plan.projectId).map((rec) => numberOf(rec[f.version]) ?? 0), ...removedNumbers(r, plan.projectId)]);
    const header = w.insert(options.entity, {
      [f.project]: plan.projectId, ...(f.projectLabel ? { [f.projectLabel]: plan.label } : {}), [f.version]: version, [f.name]: storedText(input.name), [f.takenOn]: takenOn,
      ...(f.takenBy ? { [f.takenBy]: services.user() } : {}), ...(f.approvedBy ? { [f.approvedBy]: storedText(input.approvedBy) } : {}),
      ...(f.reason ? { [f.reason]: storedText(input.reason) } : {}), [f.fingerprint]: `${options.fingerprintPrefix}00000000`,
    });
    const rows = plan.lines.map((line, index) => w.insert(options.lineEntity, {
      ...line, id: `${header.id}-${String(index + 1).padStart(4, '0')}`, [lf.baseline]: header.id,
      ...(lf.projectLabel ? { [lf.projectLabel]: plan.label } : {}), ...(lf.version ? { [lf.version]: version } : {}),
    }));
    w.update(options.entity, header.id, { [f.fingerprint]: fingerprint(headerRow(options, header), rows.map((row) => lineRow(options, row)), options.fingerprintPrefix) });
    return { projectId: plan.projectId, baselineId: header.id, version, lines: rows.length };
  }));
  if (!saved.ok) return saved;
  const count = saved.value.reduce((sum, taken) => sum + taken.lines, 0);
  const message = every || projects.length > 1
    ? [say(msg('BL_TAKEN_ALL', { projects: saved.value.length, count })), ...(skipped.length > 0 ? [say(msg('BL_SKIPPED', { names: skippedNames(skipped) }))] : [])].join(' ')
    : say(msg('BL_TAKEN', { version: saved.value[0]!.version, project: full[0]!.label, count }));
  return ok({ taken: saved.value, skipped, message });
}

/** F-PLN-17: the numbers of the versions whose lines remain without their version: named, never given again. */
function removedNumbers(r: Reading, projectId: string): number[] {
  const lf = r.options.lineFields;
  if (!lf.projectLabel || !lf.version) return [];
  const label = projectLabelOf(r, projectId).toUpperCase();
  const headers = r.ctx.reader.table(r.options.entity);
  const out = new Set<number>();
  for (const line of r.ctx.reader.table(r.options.lineEntity).where((rec) => textOf(rec[lf.projectLabel!]).toUpperCase() === label)) {
    const version = numberOf(line[lf.version]);
    if (version !== null && !headers.get(textOf(line[lf.baseline]))) out.add(version);
  }
  return [...out].sort((a, b) => a - b);
}
export const removedVersions = (services: PlanningServices, projectId: string): number[] => { const r = reading(services); return r ? removedNumbers(r, projectId) : []; };

export interface VersionView {
  id: string; version: number; name: string; takenOn: string; takenBy: string; approvedBy: string; reason: string;
  /** F-PLN-16: false when the version was changed outside the application. */
  intact: boolean;
  lineCount: number;
  /** "Version 3 - Name (2026-11-18)", "- Altered" after it when it is (R-PLN-26). */
  label: string;
}

function viewOf(services: PlanningServices, r: Reading, rec: Rec, lines: Rec[]): VersionView {
  const f = r.options.fields;
  const intact = isIntact(rec[f.fingerprint], fingerprint(headerRow(r.options, rec), lines.map((line) => lineRow(r.options, line)), r.options.fingerprintPrefix));
  const version = numberOf(rec[f.version]) ?? 0;
  const name = textOf(rec[f.name]);
  const days = stampDays(rec[f.takenOn]);
  const params = { version, name, date: days === null ? '' : fromSerial(Math.floor(days)) ?? '' };
  return {
    id: rec.id, version, name, takenOn: textOf(rec[f.takenOn]), takenBy: f.takenBy ? textOf(rec[f.takenBy]) : '', approvedBy: f.approvedBy ? textOf(rec[f.approvedBy]) : '',
    reason: f.reason ? textOf(rec[f.reason]) : '', intact, lineCount: lines.length, label: sayer(services)(msg(intact ? 'BL_LABEL' : 'BL_LABEL_ALTERED', params)),
  };
}

/** F-PLN-12, F-PLN-16: the versions of a project, the oldest first, each with its state read now. */
export function baselineVersions(services: PlanningServices, projectId: string): VersionView[] {
  const r = reading(services);
  return r ? versionsOf(r, projectId).map((rec) => viewOf(services, r, rec, linesOf(r, rec.id))) : [];
}

/** F-PLN-13: a version with what it froze: its lines counted, the statuses of its items ("OPEN 5, COMPLETED 2"). */
export function baselineDetails(services: PlanningServices, baselineId: string): (VersionView & { statuses: string }) | undefined {
  const r = reading(services);
  const rec = r?.ctx.reader.table(r.options.entity).get(baselineId);
  if (!r || !rec) return undefined;
  const lines = linesOf(r, baselineId);
  const lf = r.options.lineFields;
  return { ...viewOf(services, r, rec, lines), statuses: statusCounts(lines.map((line) => ({ isSub: lf.subItem !== undefined && textOf(line[lf.subItem]) !== '', status: lf.status ? textOf(line[lf.status]) : '' }))) };
}

function itemsOf(r: Reading, lines: readonly Record<string, unknown>[], project: string): CompareItem[] {
  const lf = r.options.lineFields;
  const text = (line: Record<string, unknown>, field: string | undefined): string => (field ? textOf(line[field]).trim() : '');
  return lines.map((line) => {
    const isSub = text(line, lf.subItem) !== '';
    return {
      key: itemKey(text(line, lf.item), text(line, lf.subItem)), project, line: text(line, lf.line), label: itemLabel(text(line, lf.type), text(line, lf.subTitle), isSub),
      date: serialOf(line[lf.end]) ?? 0, isSub, status: text(line, lf.status),
    };
  });
}

export interface ComparisonRow extends Omit<CompareRow, 'dateA' | 'dateB'> { dateA: IsoDate | null; dateB: IsoDate | null }
export interface Comparison {
  project: string; labelA: string; labelB: string;
  /** F-PLN-16: a side was changed outside the application: the caller asks before it shows the result. */
  altered: boolean;
  rows: ComparisonRow[];
  summary: Omit<CompareSummary, 'endA' | 'endB'> & { endA: IsoDate | null; endB: IsoDate | null };
}

/** F-PLN-14, F-PLN-15: a version (A) against another one or the current dates (B): one row per item of either side, and the summary. */
export function compareBaselines(services: PlanningServices, projectId: string, a: string, b: string = CURRENT_DATES): Result<Comparison> {
  const r = reading(services);
  if (!r) return refused(planRefusal(services, msg('BL_NO_TABLES')));
  if (a === b) return refused(planRefusal(services, msg('BL_SAME')));
  const project = projectLabelOf(r, projectId);
  const say = sayer(services);
  const side = (id: string): { label: string; intact: boolean; items: CompareItem[] } | null => {
    if (id === CURRENT_DATES) return { label: say(msg('BL_CURRENT')), intact: true, items: itemsOf(r, currentLines(r, projectId), project) };
    const rec = r.ctx.reader.table(r.options.entity).get(id);
    if (!rec) return null;
    const lines = linesOf(r, id);
    const view = viewOf(services, r, rec, lines);
    return { label: view.label, intact: view.intact, items: itemsOf(r, lines, project) };
  };
  const sideA = side(a);
  const sideB = side(b);
  if (!sideA || !sideB) return refused(planRefusal(services, msg('BL_GONE')));
  const rows = compareItems(sideA.items, sideB.items);
  const summary = summaryOf(rows);
  const iso = (serial: number | null): IsoDate | null => (serial !== null && serial > 0 ? fromSerial(serial) : null);
  return ok({
    project, labelA: sideA.label, labelB: sideB.label, altered: !sideA.intact || !sideB.intact,
    rows: rows.map((row) => ({ ...row, dateA: iso(row.dateA), dateB: iso(row.dateB) })), summary: { ...summary, endA: iso(summary.endA), endB: iso(summary.endB) },
  });
}

/** R-PLN-51: the end dates a version froze, by item (the sub-items aside), with its label and state: what the Gantt draws under the bars. */
export function frozenDates(services: PlanningServices, baselineId: string): { label: string; altered: boolean; dates: Map<string, IsoDate> } | undefined {
  const r = reading(services);
  const rec = r?.ctx.reader.table(r.options.entity).get(baselineId);
  if (!r || !rec) return undefined;
  const lf = r.options.lineFields;
  const lines = linesOf(r, baselineId);
  const dates = new Map<string, IsoDate>();
  for (const line of lines) {
    const date = parseDate(line[lf.end]);
    if (date && !(lf.subItem && textOf(line[lf.subItem]) !== '')) dates.set(textOf(line[lf.item]), date);
  }
  const view = viewOf(services, r, rec, lines);
  return { label: view.label, altered: !view.intact, dates };
}

function guardRemoval(services: PlanningServices, entity: string): Refusal | undefined {
  const options = planningOptions(services).baselines;
  return options && (entity === options.entity || entity === options.lineEntity) ? planRefusal(services, msg('BL_IMMUTABLE')) : undefined;
}

/** R-PLN-28: a version and its lines never change once taken: an edit outside the gesture that takes them is refused. */
export function baselineRule(services: PlanningServices): StoreRule {
  return {
    name: 'planning.baselineImmutable',
    onWrite(write) {
      const options = planningOptions(services).baselines;
      if (!options || !write.before || (write.entity !== options.entity && write.entity !== options.lineEntity)) return;
      if (write.gesture.command !== BASELINE_COMMAND) return planRefusal(services, msg('BL_IMMUTABLE'));
    },
    // No Delete either: a version is removed by no screen (undoing the gesture that took it is not a removal).
    // R-IMP-84 (Dat_Archive: tb_schedule_baselines, tb_schedule_baseline_dates): a version leaves with its project
    // when the project is archived, whole and unchanged, and comes back with it.
    onRemove: (removal) => (removal.purge ? undefined : guardRemoval(services, removal.entity)),
    onSoftDelete: (removal) => guardRemoval(services, removal.entity),
  };
}
