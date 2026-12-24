// The generation templates of the projects (Tracker "Phase Templates"): what
// each project follows, what it would receive, follow without creating,
// apply to one project or to all of them with ONE report, duplicate.
// Applying is the shared use case of the work items (create what is missing,
// never change what exists): this file only chooses and reports.
import { isDeleted } from '../../domain/data/deleted';
import { refusal, refused, type Rec, type Result } from '../../domain/model/records';
import { allReport, applySummary, GUIDE_FEATURE, itemsCell, previewText, proposedName, readGuideOptions, templateCell, type AllResult, type Counts, type PreviewLine, type Say } from '../../domain/templates/guide';
import { clean } from '../../domain/util/text';
import { isClosed } from '../../domain/work/status';
import { checklistTitles } from '../../domain/work/items';
import { isTypeActive, itemsOfLine, lineLabel, linesUnder, statusContext, typeLevel, typeName, type WorkContext } from '../../domain/work/model';
import { planApplication, reportText, type TypeInfo } from '../../domain/work/templates';
import type { KernelServices } from '../ports/services';
import { contextOf } from '../work/context';
import { applyTemplate, templateItems } from '../work/templates';

export type TemplateServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user' | 'i18n'>;

const say = (services: TemplateServices): Say => (key, params) => services.i18n.t(key, params as Record<string, string | number>);
const NOTHING = refusal('TEMPLATES_NONE', 'This workspace has no templates.');

interface Setup { ctx: WorkContext; entity: string; nameField: string; projectField: string; rootEntity: string }
function setupOf(services: TemplateServices): Setup | undefined {
  const ctx = contextOf(services);
  const options = ctx?.options.templates;
  const root = ctx?.levels[0];
  return ctx && options && root ? { ctx, entity: options.entity, nameField: options.nameField, projectField: options.projectField, rootEntity: root.entity } : undefined;
}

/** C-CFG-19: the template proposed to a project that follows none: found by the exact name the pack gives. */
export function proposedTemplate(services: TemplateServices): Rec | undefined {
  const setup = setupOf(services);
  const name = readGuideOptions(services.config.feature<unknown>(GUIDE_FEATURE)).proposedName;
  if (!setup || !name) return undefined;
  return setup.ctx.reader.table(setup.entity).all().find((rec) => clean(rec[setup.nameField]).toLowerCase() === name.toLowerCase());
}

const projectLabel = (setup: Setup, project: Rec): string => lineLabel(setup.ctx, { level: setup.ctx.levels[0]!, id: project.id });
const isOpenProject = (setup: Setup, project: Rec): boolean => {
  const field = setup.ctx.reader.entityDef(setup.rootEntity)?.fields.find((candidate) => candidate.list !== undefined && candidate.key === 'status');
  return !field?.list || !isClosed({ lists: setup.ctx.lists, list: field.list }, project[field.key]);
};
const living = (setup: Setup): Rec[] => setup.ctx.reader.table(setup.rootEntity).all().filter((rec) => !isDeleted(rec) && !setup.ctx.reader.isHidden(setup.rootEntity, rec.id));

function itemCount(setup: Setup, projectId: string): number {
  const { ctx } = setup;
  let count = itemsOfLine(ctx, { level: ctx.levels[0]!, id: projectId }).length;
  for (const level of ctx.levels.slice(1)) for (const rec of linesUnder(ctx, level, projectId)) count += itemsOfLine(ctx, { level, id: rec.id }).length;
  return count;
}

export interface OverviewRow { id: string; project: string; open: boolean; templateId: string; template: string; checkpoints: string; items: string; count: number }

/** R-CFG-42: one row per living project: the template it follows (or the one proposed), its checkpoint template, what it holds. */
export function overview(services: TemplateServices): OverviewRow[] {
  const setup = setupOf(services);
  if (!setup) return [];
  const proposed = proposedTemplate(services);
  const name = (entity: string, field: string, id: unknown): string => (clean(id) === '' ? '' : clean(setup.ctx.reader.table(entity).get(clean(id))?.[field]) || clean(id));
  const milestones = setup.ctx.options.milestones?.templates;
  return living(setup).map((project) => {
    const count = itemCount(setup, project.id);
    return {
      id: project.id, project: projectLabel(setup, project), open: isOpenProject(setup, project), templateId: clean(project[setup.projectField]),
      template: templateCell(name(setup.entity, setup.nameField, project[setup.projectField]), proposed ? clean(proposed[setup.nameField]) : '', say(services)),
      checkpoints: milestones ? name(milestones.entity, milestones.nameField, project[milestones.projectField]) || say(services)('templates.guide.none') : '',
      items: itemsCell(count, say(services)), count,
    };
  });
}

function typesOf(ctx: WorkContext): Map<string, TypeInfo> {
  const out = new Map<string, TypeInfo>();
  if (!ctx.options.types) return out;
  for (const rec of ctx.reader.table(ctx.options.types.entity).all()) {
    out.set(rec.id.trim().toUpperCase(), { name: typeName(ctx, rec), root: typeLevel(ctx, rec)?.key === ctx.levels[0]?.key, active: isTypeActive(ctx, rec) });
  }
  return out;
}

/** R-CFG-42: what a project receives from the template it follows (or the one proposed), line by line. */
export function preview(services: TemplateServices, projectId: string): string {
  const setup = setupOf(services);
  const project = setup?.ctx.reader.table(setup.rootEntity).get(projectId);
  if (!setup || !project) return '';
  const { ctx } = setup;
  const own = clean(project[setup.projectField]);
  const template = own !== '' ? ctx.reader.table(setup.entity).get(own) : proposedTemplate(services);
  if (!template) return previewText({ project: projectLabel(setup, project), template: '', proposed: true, root: { items: 0, subItems: 0 }, lines: [] }, say(services));
  const items = templateItems(ctx, template.id);
  const types = typesOf(ctx);
  const separator = ctx.options.types?.checklistSeparator ?? '|';
  const typeTitles = (code: string): unknown => (ctx.options.types?.fields.checklist ? ctx.reader.table(ctx.options.types.entity).get(code)?.[ctx.options.types.fields.checklist] : undefined);
  const counts = (withProject: boolean, subset?: unknown): Counts => {
    const { plan } = planApplication(items, types, withProject ? [] : [{ key: 'L', subsetValue: subset }], withProject, new Set());
    const subItems = plan.reduce((sum, entry) => sum + checklistTitles(clean(entry.item.titles) !== '' ? entry.item.titles : typeTitles(entry.type), separator).length, 0);
    return { items: plan.length, subItems };
  };
  const status = statusContext(ctx);
  const subsetField = ctx.options.templates?.subsetField;
  const lines: PreviewLine[] = [];
  for (const level of ctx.levels.slice(1)) {
    const statusField = ctx.reader.entityDef(level.entity)?.fields.find((field) => field.list === ctx.options.statusList)?.key;
    for (const rec of linesUnder(ctx, level, project.id)) {
      const subset = subsetField ? clean(rec[subsetField]) : '';
      lines.push({ label: lineLabel(ctx, { level, id: rec.id }).split(' / ').pop() ?? rec.id, subset, closed: statusField !== undefined && isClosed(status, rec[statusField]), counts: counts(false, subset) });
    }
  }
  return previewText({ project: projectLabel(setup, project), template: clean(template[setup.nameField]), proposed: own === '', root: counts(true), lines }, say(services));
}

/** R-CFG-30, F-CFG-20: the project follows the template; nothing is created. A blank id means "no template". */
export function assignTemplate(services: TemplateServices, projectId: string, templateId: string, label: string): Result<string> {
  const setup = setupOf(services);
  if (!setup) return refused(NOTHING);
  const template = clean(templateId) === '' ? undefined : setup.ctx.reader.table(setup.entity).get(clean(templateId));
  const done = services.store.tryTx({ label, command: 'templates.assign' }, (w) => w.update(setup.rootEntity, projectId, { [setup.projectField]: template ? template.id : null }));
  if (!done.ok) return done;
  return { ok: true, value: say(services)('templates.guide.assigned', { project: projectLabel(setup, done.value), template: template ? clean(template[setup.nameField]) : say(services)('templates.guide.none') }) };
}

export interface ChangeInput { projectId: string; templateId: string; checkpointTemplateId?: string }
/** F-CFG-33: "Change templates…": both templates of a project in one gesture; nothing is created. */
export function changeTemplates(services: TemplateServices, input: ChangeInput, label: string): Result<Rec> {
  const setup = setupOf(services);
  if (!setup) return refused(NOTHING);
  const milestones = setup.ctx.options.milestones?.templates;
  const patch: Record<string, unknown> = { [setup.projectField]: clean(input.templateId) || null };
  if (milestones && input.checkpointTemplateId !== undefined) patch[milestones.projectField] = clean(input.checkpointTemplateId) || null;
  return services.store.tryTx({ label, command: 'templates.change' }, (w) => w.update(setup.rootEntity, input.projectId, patch));
}

function createOne(services: TemplateServices, setup: Setup, project: Rec): AllResult {
  const name = projectLabel(setup, project);
  const own = clean(project[setup.projectField]);
  const template = own !== '' ? setup.ctx.reader.table(setup.entity).get(own) : proposedTemplate(services);
  const none: AllResult = { project: name, done: false, created: 0, template: '', givenNow: false, skipped: false, message: say(services)('templates.guide.noProposal', { project: name }) };
  if (!template) return none;
  // The template is given and applied in the same gesture: a refusal leaves the project as it was.
  if (own === '') {
    const given = services.store.tryTx({ label: 'follow', command: 'templates.assign' }, (w) => w.update(setup.rootEntity, project.id, { [setup.projectField]: template.id }));
    if (!given.ok) return { ...none, message: given.refusal.message };
  }
  const applied = applyTemplate(services, { projectId: project.id, templateId: template.id });
  if (!applied.ok) return { ...none, message: applied.refusal.message };
  return { project: name, done: true, created: applied.value.created, template: clean(template[setup.nameField]), givenNow: own === '', skipped: applied.value.notes.length > 0, message: reportText(applied.value, nounsOf(services)) };
}

/** The nouns of the application report, in the words of the pack ("Phase Template", "activity", "task(s)", "PN Level"). */
function nounsOf(services: TemplateServices): { template: string; item: string; items: string; subItem: string; line: string } {
  const t = say(services);
  return { template: t('templates.guide.noun.template'), item: t('templates.guide.noun.item'), items: t('templates.guide.noun.items'), subItem: t('templates.guide.noun.subItem'), line: t('templates.guide.noun.line') };
}

/** R-CFG-42: "Create for <project>": gives the proposed template to a project that follows none, then creates what is missing. One history entry. */
export function createFor(services: TemplateServices, projectId: string, label: string): Result<{ summary: string; result: AllResult }> {
  const setup = setupOf(services);
  const project = setup?.ctx.reader.table(setup.rootEntity).get(projectId);
  if (!setup || !project) return refused(NOTHING);
  let result!: AllResult;
  services.store.group({ label, command: 'templates.apply' }, () => { result = createOne(services, setup, project); });
  if (!result.done) return refused(refusal('TEMPLATES_REFUSED', result.message));
  return { ok: true, value: { result, summary: applySummary(result.project, result.template, result.givenNow, result.created, say(services)) } };
}

export interface AllFacts { open: Rec[]; closed: number; untemplated: number; proposed: string }
/** R-CFG-42: the projects "create for all" would do: living, neither completed nor cancelled. */
export function allFacts(services: TemplateServices): AllFacts {
  const setup = setupOf(services);
  if (!setup) return { open: [], closed: 0, untemplated: 0, proposed: '' };
  const all = living(setup);
  const open = all.filter((project) => isOpenProject(setup, project));
  const proposed = proposedTemplate(services);
  return { open, closed: all.length - open.length, untemplated: open.filter((project) => clean(project[setup.projectField]) === '').length, proposed: proposed ? clean(proposed[setup.nameField]) : '' };
}

/** R-CFG-42: every open project receives what it lacks; a refusal goes on with the next project; ONE history entry, ONE report. */
export function createForAll(services: TemplateServices, label: string): { results: AllResult[]; report: string } {
  const setup = setupOf(services);
  const results: AllResult[] = [];
  if (setup) {
    const { open } = allFacts(services);
    services.store.group({ label, command: 'templates.applyAll' }, () => { for (const project of open) results.push(createOne(services, setup, project)); });
  }
  return { results, report: allReport(results, say(services)) };
}

/** F-CFG-20: "Copy of <name>": a new template with the items of its model, each with its own values. */
export function duplicateTemplate(services: TemplateServices, templateId: string, label: string): Result<Rec> {
  const setup = setupOf(services);
  const model = setup?.ctx.reader.table(setup.entity).get(templateId);
  const options = setup?.ctx.options.templates;
  if (!setup || !model || !options) return refused(NOTHING);
  const names = setup.ctx.reader.table(setup.entity).all().map((rec) => clean(rec[setup.nameField]));
  const name = proposedName(names, say(services)('templates.guide.copyName', { name: clean(model[setup.nameField]) }));
  return services.store.tryTx({ label, command: 'templates.duplicate' }, (w) => {
    const { id: _id, ...own } = model;
    const copy = w.insert(setup.entity, { ...stored(setup.ctx, setup.entity, own), [setup.nameField]: name });
    for (const item of templateItems(setup.ctx, templateId)) {
      w.insert(options.items.entity, { ...stored(setup.ctx, options.items.entity, item.rec), [options.items.fields.template]: copy.id });
    }
    return copy;
  });
}

/** The typed values of a record: its declared, stored fields, without its identity. */
function stored(ctx: WorkContext, entity: string, rec: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of ctx.reader.entityDef(entity)?.fields ?? []) {
    if (field.key !== 'id' && !field.derived && field.kind !== 'timestamp' && rec[field.key] !== undefined && rec[field.key] !== null) out[field.key] = rec[field.key];
  }
  return out;
}
