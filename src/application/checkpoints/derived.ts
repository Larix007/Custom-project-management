// The derived checkpoints read from the workspace (F-PLN-37..48): every
// project that follows a template has its checkpoints evaluated on its work
// items, at each reading, never stored (R-PLN-63). The same query serves the
// view, the detail, the dashboards and the report of an assignment.
import {
  countDistinct, creatableCodes, derivedDef, evaluateProject, requiredStateOf, sortRows, type DerivedDef, type DerivedRow, type ScopeItem, type DerivedState,
} from '../../domain/checkpoints/derived';
import type { DerivedOptions } from '../../domain/checkpoints/options';
import { refusal, refused, type Rec, type Result } from '../../domain/model/records';
import { isIsoDate, parseDate, type IsoDate } from '../../domain/util/dates';
import { clean, normalizeCode, textOf } from '../../domain/util/text';
import { isTypeActive, lineLabel, lineOf, linesUnder, statusContext, typeLevel, typeName, type WorkContext } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import { contextOf, todayOf } from '../work/context';
import { checkpointOptions, milestoneSetup, type CheckpointServices } from './context';

/** A checkpoint of a project as the screens show it. */
export interface CheckpointRow extends DerivedRow {
  projectId: string;
  /** The id of the line under the project; '' for a checkpoint of the project itself. */
  lineId: string;
  lineLevel: string;
  lineName: string;
  /** What the view writes (Gat_View.SheetValues): "number - name" for the project and for the line, the names of the types. */
  projectText: string;
  lineText: string;
  missingNames: string;
  unjustifiedNames: string;
  key: string;
}
export interface DerivedView { rows: CheckpointRow[]; projects: number; today: IsoDate; options: DerivedOptions }

const dateOf = (value: unknown): IsoDate | null => (isIsoDate(value) ? value : value === null || value === undefined || value === '' ? null : parseDate(value));
const upper = (value: unknown): string => clean(value).toUpperCase();

interface Setup { ctx: WorkContext; options: DerivedOptions; today: IsoDate }
function setup(services: CheckpointServices): Setup | undefined {
  const options = checkpointOptions(services).derived;
  const ctx = contextOf(services);
  return options && ctx && milestoneSetup(ctx) ? { ctx, options, today: todayOf(services, ctx) } : undefined;
}

/** The checkpoints of a template, in their order, with the level each one is evaluated on. */
export function defsOfTemplate(ctx: WorkContext, templateId: string): (DerivedDef & { level: string })[] {
  const milestones = milestoneSetup(ctx);
  if (!milestones || templateId === '') return [];
  const fields = milestones.fields;
  const root = upper(ctx.levels[0]?.key);
  return ctx.reader.table(milestones.entity).find(fields.template, templateId)
    .filter((rec) => !ctx.reader.isHidden(milestones.entity, rec.id))
    .map((rec) => ({ ...derivedDef(rec.id, textOf(rec[fields.name]), upper(rec[fields.level]) === root, rec[fields.closingType], rec[fields.requiredTypes], fields.sort ? rec[fields.sort] : undefined), level: upper(rec[fields.level]) }))
    .sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1));
}

/** The template a project follows; '' when it follows none. */
export function templateOfProject(ctx: WorkContext, project: Rec): string {
  const field = milestoneSetup(ctx)?.templates?.projectField;
  return field ? textOf(project[field]) : '';
}

/** Gat_View.LabelOf: the fields the pack lists for a level, joined ("P-100 - Alpha"); '' when it lists none or they are all empty. */
function namedLine(ctx: WorkContext, fields: readonly string[] | undefined, entity: string, id: string): string {
  const read = (path: string): string => {
    let def = ctx.reader.entityDef(entity);
    let rec = ctx.reader.table(entity).get(id);
    const steps = path.split('.');
    for (const step of steps.slice(0, -1)) {
      const ref = def?.fields.find((field) => field.key === step)?.ref;
      if (!ref || !rec) return '';
      rec = ctx.reader.table(ref).get(textOf(rec[step]));
      def = ctx.reader.entityDef(ref);
    }
    return clean(rec?.[steps[steps.length - 1]!]);
  };
  return (fields ?? []).map(read).filter((part) => part !== '').join(' - ');
}

/** Gat_View.NamesOf: the names of a list of types, in its order; an unknown code shows itself. */
const namesOf = (ctx: WorkContext, codes: readonly string[]): string => codes.map((code) => typeName(ctx, typeRec(ctx, code)) || code).join(', ');

function projectRows({ ctx, options, today }: Setup, project: Rec, templateId: string): CheckpointRow[] {
  const defs = defsOfTemplate(ctx, templateId);
  if (defs.length === 0) return [];
  const root = ctx.levels[0]!;
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const projectLabel = lineLabel(ctx, { level: root, id: project.id });
  const projectText = namedLine(ctx, options.labels?.[root.key], root.entity, project.id) || projectLabel;
  const items = ctx.reader.table(ctx.options.item.entity).find(root.workItemField ?? '', project.id).filter((item) => !ctx.reader.isHidden(ctx.options.item.entity, item.id));
  const rows: CheckpointRow[] = [];
  for (const level of ctx.levels) {
    const mine = defs.filter((def) => def.level === upper(level.key));
    if (mine.length === 0) continue;
    const isRoot = level.key === root.key;
    // The lines of the level under the project, in the order of the store; the root level is the project itself.
    const lines = isRoot ? [] : linesUnder(ctx, level, project.id);
    const scope: ScopeItem[] = items.filter((item) => lineOf(ctx, item)?.level.key === level.key).map((item) => ({
      type: fields.type ? upper(item[fields.type]) : '', closed: isClosed(status, item[fields.status]), cancelled: isCancelled(status, item[fields.status]),
      justified: fields.cancelReason ? clean(item[fields.cancelReason]) !== '' : true, end: dateOf(item[fields.end]),
      completedOn: fields.completedOn ? dateOf(item[fields.completedOn]) : null, line: isRoot ? '' : lineOf(ctx, item)!.id,
    }));
    for (const row of evaluateProject(mine.map((def) => ({ ...def, root: isRoot })), projectLabel, lines.map((line) => line.id), scope, today, options.soonDays)) {
      const full = row.line === '' ? '' : lineLabel(ctx, { level, id: row.line });
      const lineName = full.startsWith(`${projectLabel} / `) ? full.slice(projectLabel.length + 3) : full;
      rows.push({
        ...row, projectId: project.id, lineId: row.line, lineLevel: level.key, lineName, line: lineName, key: `${project.id}|${row.line}|${row.def.id}`,
        projectText, lineText: (row.line === '' ? '' : namedLine(ctx, options.labels?.[level.key], level.entity, row.line)) || lineName,
        missingNames: namesOf(ctx, row.missing), unjustifiedNames: namesOf(ctx, row.unjustified),
      });
    }
  }
  return rows;
}

function livingProjects(ctx: WorkContext): Rec[] {
  const root = ctx.levels[0];
  return root ? ctx.reader.table(root.entity).all().filter((rec) => !ctx.reader.isHidden(root.entity, rec.id)) : [];
}

/** F-PLN-39, R-PLN-54: the checkpoints of every project that follows a template (or of one project), sorted (R-PLN-59). */
export function readDerived(services: CheckpointServices, query: { projectId?: string } = {}): DerivedView | undefined {
  const base = setup(services);
  if (!base) return undefined;
  const rows: CheckpointRow[] = [];
  let projects = 0;
  for (const project of livingProjects(base.ctx)) {
    if (query.projectId !== undefined && project.id !== query.projectId) continue;
    const found = projectRows(base, project, templateOfProject(base.ctx, project));
    if (found.length > 0) projects++;
    rows.push(...found);
  }
  return { rows: sortRows(rows), projects, today: base.today, options: base.options };
}

/**
 * F-PLN-48: the state of one checkpoint on demand (what a Gantt draws): '' when the project follows no
 * template that holds it. The project and the line are named by their id, or by the code the rows show.
 */
export function checkpointState(services: CheckpointServices, project: string, checkpointId: string, line = ''): DerivedState | '' {
  const same = (a: string, b: string): boolean => normalizeCode(a) === normalizeCode(b);
  const row = readDerived(services)?.rows.find((candidate) => candidate.def.id === checkpointId
    && (candidate.projectId === project || same(candidate.project, project))
    && (line === '' ? candidate.lineId === '' : candidate.lineId === line || same(candidate.line, line)));
  return row ? row.state : '';
}

const typeRec = (ctx: WorkContext, code: string): Rec | undefined => (ctx.options.types ? ctx.reader.table(ctx.options.types.entity).all().find((type) => upper(type.id) === code) : undefined);

/** F-PLN-43: the detail of a checkpoint: its project, its state, each required type and how it reads. */
export function detailText(services: CheckpointServices, row: CheckpointRow): string {
  const ctx = contextOf(services);
  const t = services.i18n.t;
  const state = t(`checkpoints.state.${row.state}`) + (row.date ? `, ${row.date}` : '') + (row.state === 'late' ? t('checkpoints.detail.daysLate', { count: row.daysLate }) : '');
  const required = row.def.required.map((code) => `- ${(ctx && typeName(ctx, typeRec(ctx, code))) || code}: ${t(`checkpoints.required.${requiredStateOf(row, code)}`)}`);
  return [
    t('checkpoints.detail.project', { project: row.project }), row.def.name + (row.line === '' ? '' : ` - ${row.line}`), state, '',
    t('checkpoints.detail.required'), ...(required.length > 0 ? required : [t('checkpoints.detail.none')]),
  ].join('\n');
}

/** R-PLN-61: the types "Add Missing" can create from a row: missing, known, active and of the level of the checkpoint. */
export function creatableTypes(services: CheckpointServices, row: CheckpointRow): Rec[] {
  const ctx = contextOf(services);
  if (!ctx) return [];
  const root = ctx.levels[0]?.key;
  const codes = creatableCodes(row, (code) => {
    const type = typeRec(ctx, code);
    return type ? { active: isTypeActive(ctx, type), root: typeLevel(ctx, type)?.key === root } : undefined;
  });
  return codes.map((code) => typeRec(ctx, code)!);
}

export interface AddMissingReport { created: string[]; refused: { type: string; reason: string }[] }

/**
 * F-PLN-44, R-PLN-61: creates the missing required items of a checkpoint, open and without date, in ONE
 * gesture; the rules of the items decide for each one, and what they refuse is reported, not hidden.
 */
export function addMissing(services: CheckpointServices, key: string, label: string): Result<AddMissingReport> {
  const view = readDerived(services);
  const ctx = contextOf(services);
  const row = view?.rows.find((candidate) => candidate.key === key);
  if (!ctx || !row) return refused(refusal('CHECKPOINT_GONE', 'This checkpoint is no longer computed.'));
  if (row.missing.length === 0) return refused(refusal('CHECKPOINT_NOTHING_MISSING', 'No required item of {name} is missing any more.', { params: { name: row.def.name } }));
  const types = creatableTypes(services, row);
  if (types.length === 0) return refused(refusal('CHECKPOINT_NOT_CREATABLE', 'The missing items of {name} cannot be created here: their type is inactive, unknown, or for the other level.', { params: { name: row.def.name } }));
  const fields = ctx.options.item.fields;
  const report: AddMissingReport = { created: [], refused: [] };
  services.store.group({ label, command: 'checkpoints.addMissing' }, () => {
    for (const type of types) {
      const values: Record<string, unknown> = { [fields.type ?? 'type']: type.id };
      const root = ctx.levels[0]!;
      if (root.workItemField) values[root.workItemField] = row.projectId;
      const level = ctx.levels.find((candidate) => candidate.key === row.lineLevel);
      if (row.lineId !== '' && level?.workItemField) values[level.workItemField] = row.lineId;
      const made = services.store.tryTx({ label, command: 'checkpoints.addMissing' }, (w) => w.insert(ctx.options.item.entity, values));
      if (made.ok) report.created.push(typeName(ctx, type));
      else report.refused.push({ type: typeName(ctx, type), reason: services.i18n.has(`refusal.${made.refusal.code}`) ? services.i18n.t(`refusal.${made.refusal.code}`, made.refusal.params ?? {}) : made.refusal.message });
    }
  });
  return { ok: true, value: report };
}

/** R-PLN-61: what "Add Missing" did: how many were created, and those the rules refused, with their reason. */
export function addMissingText(services: CheckpointServices, report: AddMissingReport): string {
  const t = services.i18n.t;
  const lines = [t('checkpoints.addMissing.created', { count: report.created.length })];
  if (report.refused.length > 0) lines.push('', t('checkpoints.addMissing.refused'), ...report.refused.map((entry) => `- ${entry.type}: ${entry.reason}`));
  return lines.join('\n');
}

/** R-PLN-62: how many distinct required items a project would miss with a template (its own when none is given). */
export function missingWithTemplate(services: CheckpointServices, projectId: string, templateId?: string): Result<{ missing: number; template: string; project: string; text: string }> {
  const base = setup(services);
  const root = base?.ctx.levels[0];
  const project = root ? base!.ctx.reader.table(root.entity).get(projectId) : undefined;
  if (!base || !root || !project) return refused(refusal('CHECKPOINT_SELECT_PROJECT', 'Select a row of a project first.'));
  const t = services.i18n.t;
  const projectLabel = lineLabel(base.ctx, { level: root, id: project.id });
  const id = templateId ?? templateOfProject(base.ctx, project);
  if (id === '') return refused(refusal('CHECKPOINT_NO_TEMPLATE', 'The project {project} has no template: it has no checkpoint to check.', { params: { project: projectLabel } }));
  const templates = milestoneSetup(base.ctx)!.templates;
  const template = templates ? base.ctx.reader.table(templates.entity).get(id) : undefined;
  if (templates && !template) return refused(refusal('CHECKPOINT_TEMPLATE_UNKNOWN', "The template '{id}' of the project {project} is not in the list of templates.", { params: { id, project: projectLabel } }));
  const missing = countDistinct(projectRows(base, project, id), 'missing');
  const name = template && templates ? textOf(template[templates.nameField]) || id : id;
  const announce = missing === 0 ? t('checkpoints.announce.none') : t('checkpoints.announce.some', { count: missing });
  const text = [t('checkpoints.detail.project', { project: projectLabel }), t('checkpoints.check.template', { name }), '', announce].join('\n');
  return { ok: true, value: { missing, template: name, project: projectLabel, text } };
}

/** F-PLN-46: the template each living project follows ('' when none), to tell when one was just chosen. */
export function followedTemplates(services: CheckpointServices): Map<string, string> {
  const base = setup(services);
  return new Map(base ? livingProjects(base.ctx).map((project) => [project.id, templateOfProject(base.ctx, project)]) : []);
}

/** F-CFG-19: gives a template to every living project that follows none; one gesture. Returns how many now follow it. */
export function assignToProjectsWithout(services: CheckpointServices, templateId: string, label: string): Result<number> {
  const base = setup(services);
  const templates = milestoneSetup(base?.ctx)?.templates;
  const root = base?.ctx.levels[0];
  if (!base || !templates?.projectField || !root) return refused(refusal('CHECKPOINT_NO_TEMPLATES', 'This workspace has no checkpoint templates.'));
  const field = templates.projectField;
  return services.store.tryTx({ label, command: 'checkpoints.assign' }, (w) => {
    if (!w.table(templates.entity).get(templateId)) return w.refuse('CHECKPOINT_TEMPLATE_UNKNOWN', `The template '${templateId}' is not in the list of templates.`, { params: { id: templateId, project: '' } });
    let assigned = 0;
    for (const project of w.table(root.entity).all()) {
      if (w.isHidden(root.entity, project.id) || textOf(project[field]) !== '') continue;
      w.update(root.entity, project.id, { [field]: templateId });
      assigned++;
    }
    return assigned;
  });
}
