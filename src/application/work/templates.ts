// Templates of items: the rules of the templates and of their elements, and
// the use case that applies a template to a project, or to its new lines
// (R-SCH-63..73, R-SCH-132..135). Only what is missing is created.
import type { Rec, Refusal, Result } from '../../domain/model/records';
import type { RuleWriter, StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { sameValue } from '../../domain/data/values';
import { clean, isBlank } from '../../domain/util/text';
import { parseLeadTime } from '../../domain/work/dates';
import { acceptOwn, formatPath, predecessorProblem, splitCodes } from '../../domain/work/deps/graph';
import { ownByLineOf, typeNodes } from '../../domain/work/deps/network';
import { checkNewItem, checklistTitles } from '../../domain/work/items';
import { workRefusal } from '../../domain/work/messages';
import { itemOfType, lineKey, lineLabel, lineOwnLabel, linesUnder, statusContext, typeLevel, typeName, isTypeActive, type LineRef, type WorkContext } from '../../domain/work/model';
import { isClosed } from '../../domain/work/status';
import { TEMPLATE_APPLY_TEXTS } from '../../domain/work/template-texts';
import {
  addTypeProblem, countLowerTypes, ownPredecessors, planApplication, planKey, reportText, reservedValues, storedLeadTime, subsetProblem, subsetsOverlap, templateDeleteProblem,
  templateNameProblem, type ApplicationReport, type PlanEntry, type TemplateItem, type TypeInfo,
} from '../../domain/work/templates';
import { contextOf, type WorkServices } from './context';
import { noteLineReport } from './line-reports';
import { sayOf, wordsOf, type SpokenServices } from './say';
import { ownChecklist } from './store-rules';

const code = (value: unknown): string => clean(value).toUpperCase();

/** The elements of a template, in their order (an unreadable order reads 0, stable). */
export function templateItems(ctx: WorkContext, templateId: string): (TemplateItem & { rec: Rec })[] {
  const options = ctx.options.templates!;
  const fields = options.items.fields;
  const sort = (rec: Rec): number => (fields.sort ? Number(rec[fields.sort]) || 0 : 0);
  return ctx.reader.table(options.items.entity).find(fields.template, templateId)
    .map((rec, index) => ({ rec, index })).sort((a, b) => sort(a.rec) - sort(b.rec) || a.index - b.index)
    .map(({ rec }) => ({
      rec, id: rec.id, type: code(rec[fields.type]), titles: fields.titles ? rec[fields.titles] : undefined, leadTime: fields.leadTime ? rec[fields.leadTime] : undefined,
      predecessors: fields.predecessors ? rec[fields.predecessors] : undefined, subset: fields.subset ? rec[fields.subset] : undefined,
    }));
}

function catalogue(ctx: WorkContext): Map<string, TypeInfo & { rec: Rec }> {
  const out = new Map<string, TypeInfo & { rec: Rec }>();
  if (!ctx.options.types) return out;
  for (const rec of ctx.reader.table(ctx.options.types.entity).all()) {
    out.set(code(rec.id), { rec, name: typeName(ctx, rec), root: typeLevel(ctx, rec)?.key === ctx.levels[0]?.key, active: isTypeActive(ctx, rec) });
  }
  return out;
}

const fieldLabel = (ctx: WorkContext, entity: string, key: string | undefined): string => ctx.reader.entityDef(entity)?.fields.find((field) => field.key === key)?.label ?? key ?? '';

/** R-SCH-64..68: the templates and their elements. */
export function templateRule(services: WorkServices): StoreRule {
  return {
    name: 'work.templates',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.templates;
      if (!ctx || !options) return;
      if (write.entity === options.entity) {
        const others = ctx.reader.table(options.entity).all().filter((rec) => rec.id !== write.after.id).map((rec) => clean(rec[options.nameField]));
        const refusal = templateNameProblem(clean(write.after[options.nameField]), others, idPrefixOf(write.after.id));
        return refusal ? { ...refusal, field: options.nameField } : undefined;
      }
      if (write.entity !== options.items.entity) return;
      const fields = options.items.fields;
      const types = catalogue(ctx);
      const type = types.get(code(write.after[fields.type]));
      const others = templateItems(ctx, clean(write.after[fields.template])).filter((item) => item.id !== write.after.id);
      // R-SCH-65: the values of the subset in the spelling of the list; none for a root-level type.
      if (fields.subset) {
        const allowed = options.subsetList ? services.lists.values(options.subsetList).map((value) => value.value) : [];
        const checked = subsetProblem(write.after[fields.subset], allowed, type?.root === true, fieldLabel(ctx, write.entity, fields.subset));
        if (checked.problem) return { ...checked.problem, field: fields.subset };
        if (!isBlank(write.after[fields.subset]) && !sameValue(write.after[fields.subset], checked.stored)) write.set(fields.subset, checked.stored);
      }
      const twice = addTypeProblem(others, code(write.after[fields.type]), fields.subset ? write.after[fields.subset] : '');
      if (twice) return { ...twice, field: fields.type };
      // R-SCH-67: a lead time and predecessors are stored empty while they equal those of the type.
      if (fields.leadTime && !isBlank(write.after[fields.leadTime])) {
        if (parseLeadTime(write.after[fields.leadTime], ctx.options.maxLeadTime) === null) return workRefusal('WORK_TEMPLATE_LEAD', { field: fieldLabel(ctx, write.entity, fields.leadTime) }, { field: fields.leadTime });
        const kept = storedLeadTime(write.after[fields.leadTime], type && ctx.options.types?.fields.defaultLeadTime ? type.rec[ctx.options.types.fields.defaultLeadTime] : null);
        if (!sameValue(write.after[fields.leadTime], kept)) write.set(fields.leadTime, kept);
      }
      if (fields.predecessors && !isBlank(write.after[fields.predecessors]) && ctx.options.types?.fields.predecessors) {
        const typesField = ctx.options.types.fields.predecessors;
        const own = ownPredecessors(write.after[fields.predecessors], type?.rec[typesField]);
        // R-SCH-68: the rule of the catalogue, the other elements that meet this one standing for their types.
        const links = new Map<string, string[]>();
        for (const [typeCode, info] of types) links.set(typeCode, splitCodes(info.rec[typesField]));
        for (const other of others) {
          const theirs = ownPredecessors(other.predecessors, types.get(other.type)?.rec[typesField]);
          if (theirs.length > 0 && subsetsOverlap(other.subset, fields.subset ? write.after[fields.subset] : '')) links.set(other.type, theirs);
        }
        const problem = predecessorProblem(code(write.after[fields.type]), own, links);
        if (problem?.kind === 'self') return workRefusal('WORK_PREDECESSOR_SELF', { code: problem.code }, { field: fields.predecessors });
        if (problem?.kind === 'unknown') return workRefusal('WORK_PREDECESSOR_UNKNOWN', { code: problem.code }, { field: fields.predecessors });
        if (problem) return workRefusal('WORK_PREDECESSOR_LOOP', { path: formatPath(problem.path), code: problem.code, type: code(write.after[fields.type]) }, { field: fields.predecessors });
        if (!sameValue(write.after[fields.predecessors], own)) write.set(fields.predecessors, own);
      }
    },
    onRemove(removal) {
      const ctx = contextOf(services, removal.reader);
      const options = ctx?.options.templates;
      const root = ctx?.levels[0];
      if (!ctx || !options || !root || removal.entity !== options.entity) return;
      const followers = ctx.reader.table(root.entity).find(options.projectField, removal.rec.id, { includeDeleted: true });
      return templateDeleteProblem(clean(removal.rec[options.nameField]), followers.filter((rec) => !isDeleted(rec)).length, followers.filter(isDeleted).length) ?? undefined;
    },
    // R-SCH-112, R-SCH-135: a new line of a project that follows a template receives, in the same commit, the items it misses.
    afterWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.templates;
      const level = ctx?.levels.find((candidate) => candidate.entity === write.entity && candidate.parent !== undefined);
      if (!ctx || !options || !level?.parentField || write.before) return;
      const root = ctx.levels[0]!;
      const project = ctx.reader.table(root.entity).get(clean(write.after[level.parentField]));
      const templateId = project ? clean(project[options.projectField]) : '';
      if (!project || templateId === '') return;
      const line: LineRef = { level, id: write.after.id };
      // A line created closed receives nothing.
      if (!openLines(ctx, project.id).some((open) => open.id === line.id)) return;
      const told = { line: lineLabel(ctx, line), template: templateId, items: 0, subItems: 0, waiting: 0, field: fieldLabel(ctx, level.entity, options.subsetField), problems: [] as string[] };
      if (!ctx.reader.table(options.entity).get(templateId)) {
        noteLineReport(services, line.id, { ...told, problems: [sayOf(services, TEMPLATE_APPLY_TEXTS)('work.template.gone', { template: templateId })] });
        return;
      }
      const done = applyPlan(services, ctx, write.writer, project, templateId, [line], false);
      const untyped = options.subsetField !== undefined && isBlank(write.after[options.subsetField]);
      const waiting = untyped ? countLowerTypes(templateItems(ctx, templateId), catalogue(ctx), true) : 0;
      if (done.created > 0 || waiting > 0 || done.notes.length > 0) noteLineReport(services, line.id, { ...told, template: done.template, items: done.created, subItems: done.subItems, waiting, problems: done.notes });
    },
  };
}

const idPrefixOf = (id: string): string => /^([A-Za-z]+-)\d+$/.exec(id)?.[1] ?? '';

export interface ApplyOutcome extends ApplicationReport { projectId: string }

/** R-SCH-132: the lines that receive items: living, not closed. */
function openLines(ctx: WorkContext, projectId: string): LineRef[] {
  const out: LineRef[] = [];
  const status = statusContext(ctx);
  for (const level of ctx.levels.slice(1)) {
    const statusField = ctx.reader.entityDef(level.entity)?.fields.find((field) => field.list === ctx.options.statusList)?.key;
    for (const rec of linesUnder(ctx, level, projectId)) if (!statusField || !isClosed(status, rec[statusField])) out.push({ level, id: rec.id });
  }
  return out;
}

function applyPlan(
  services: WorkServices, ctx: WorkContext, writer: RuleWriter, project: Rec, templateId: string, lines: readonly LineRef[], withProject: boolean,
): ApplicationReport {
  const options = ctx.options.templates!;
  const item = ctx.options.item;
  const root = ctx.levels[0]!;
  const rootLine: LineRef = { level: root, id: project.id };
  const types = catalogue(ctx);
  const items = templateItems(ctx, templateId);
  const byKey = new Map<string, LineRef>([['', rootLine], ...lines.map((line): [string, LineRef] => [line.id, line])]);
  const subsetOf = (line: LineRef): unknown => (options.subsetField ? ctx.reader.table(line.level.entity).get(line.id)?.[options.subsetField] : undefined);
  const existing = new Set<string>();
  for (const [key, line] of byKey) for (const type of types.keys()) if (itemOfType(ctx, line, types.get(type)!.rec.id)) existing.add(planKey(key, type));
  const { plan, skipped } = planApplication(items, types, lines.map((line) => ({ key: line.id, subsetValue: subsetOf(line) })), withProject, existing);
  const say = sayOf(services, TEMPLATE_APPLY_TEXTS);
  const notes: string[] = [];
  const toCreate = plan.filter((entry) => !entry.exists);
  const typesField = ctx.options.types?.fields.predecessors;
  const own = new Map<PlanEntry, string[]>();
  const valuesOf = (entry: PlanEntry): Record<string, unknown> => {
    const line = byKey.get(entry.line)!;
    const values: Record<string, unknown> = { [item.fields.type!]: types.get(entry.type)!.rec.id };
    if (root.workItemField) values[root.workItemField] = project.id;
    if (line.level.workItemField && line !== rootLine) values[line.level.workItemField] = line.id;
    const lead = parseLeadTime(entry.item.leadTime, ctx.options.maxLeadTime);
    if (item.fields.leadTime && lead !== null) values[item.fields.leadTime] = lead;
    return values;
  };
  for (const entry of toCreate) {
    const mine = typesField ? ownPredecessors(entry.item.predecessors, types.get(entry.type)!.rec[typesField]) : [];
    // An item that is refused is not created: its predecessors are not read (Sch_PhaseApply.ReadOwnTexts).
    if (mine.length > 0 && !checkNewItem(ctx, valuesOf(entry))) own.set(entry, mine);
  }
  const label = (entry: PlanEntry): string => `${lineLabel(ctx, byKey.get(entry.line)!)} - ${types.get(entry.type)!.name}`;
  const refuseOwn = (entry: PlanEntry, reason: string): void => {
    own.delete(entry);
    notes.push(say('work.template.ownRefused', { item: label(entry), reason }));
  };
  // R-SCH-134: the own predecessors of everything to create are checked TOGETHER, on the networks as they will be.
  for (const [entry, mine] of [...own]) {
    const unknown = mine.find((pred) => !types.has(pred));
    if (mine.includes(entry.type)) refuseOwn(entry, say('work.template.ownSelf', { type: entry.type }));
    else if (unknown) refuseOwn(entry, say('work.template.ownUnknown', { type: unknown }));
  }
  if (own.size > 0) {
    // R-SCH-37: of a loop the LAST proposal is refused; one refused is taken back when the links kept no longer loop with it.
    const entries = [...own.keys()];
    const keyOfLine = (entry: PlanEntry): string => lineKey(byKey.get(entry.line)!);
    const { nodes } = typeNodes(ctx, ctx.levels[ctx.levels.length - 1]?.key);
    const proposals = entries.map((entry) => ({ line: keyOfLine(entry), code: entry.type, predecessors: own.get(entry)! }));
    for (const [index, { path, line }] of acceptOwn(proposals, lineKey(rootLine), nodes, ownByLineOf(ctx, rootLine))) {
      const entry = entries[index]!;
      const loop = say('work.template.loop', { path: formatPath(path) });
      const elsewhere = [...byKey.values()].find((candidate) => lineKey(candidate) === line) ?? rootLine;
      refuseOwn(entry, keyOfLine(entry) === line ? loop : say('work.template.loopIn', { loop, line: lineOwnLabel(ctx, elsewhere) }));
    }
  }
  const report: ApplicationReport = { template: clean(ctx.reader.table(options.entity).get(templateId)?.[options.nameField]), target: lineLabel(ctx, rootLine), created: 0, subItems: 0, waiting: 0, createdLines: [], notes, lineNoun: ctx.levels[ctx.levels.length - 1]!.label };
  const sub = ctx.options.subItems;
  for (const entry of toCreate) {
    const values = valuesOf(entry);
    if (item.fields.predecessors && own.has(entry)) values[item.fields.predecessors] = own.get(entry);
    const refusal = checkNewItem(ctx, values);
    if (refusal) { notes.push(`${label(entry)}: ${wordsOf(services, refusal)}`); continue; }
    const created = writer.insert(item.entity, values);
    // R-SCH-133: the checklist of the element IN PLACE of that of the type.
    ownChecklist(services).add(created.id);
    const titles = checklistTitles(entry.item.titles, ctx.options.types?.checklistSeparator);
    if (sub) {
      for (const title of titles) {
        const child: Record<string, unknown> = { [sub.fields.parent]: created.id, [sub.fields.title]: title };
        if (sub.entity === item.entity) for (const level of ctx.levels) if (level.workItemField && values[level.workItemField]) child[level.workItemField] = values[level.workItemField];
        writer.insert(sub.entity, child);
      }
      report.subItems += titles.length;
    }
    report.created += 1;
    report.createdLines.push(label(entry));
  }
  for (const type of skipped) notes.push(type.name === undefined ? say('work.template.unknownType', { type: type.type }) : say('work.template.inactiveType', { type: type.type, name: type.name }));
  if (!withProject) return report;
  // R-SCH-72: what waits for a value of the subset, or for the first line.
  const reserved = countLowerTypes(items, types, true);
  const values = reservedValues(items, types).join(', ');
  if (lines.length === 0) {
    report.waiting = countLowerTypes(items, types);
    if (reserved > 0) notes.push(say('work.template.reserved', { count: reserved, values, line: report.lineNoun }));
  }
  for (const line of lines) {
    if (reserved > 0 && options.subsetField && isBlank(subsetOf(line))) {
      notes.push(say('work.template.untyped', { line: lineLabel(ctx, line), field: fieldLabel(ctx, line.level.entity, options.subsetField), count: reserved, values, level: line.level.label }));
    }
  }
  return report;
}

export interface ApplyInput { projectId: string; templateId?: string }

/** R-SCH-72: the report of an application, in the words of the pack and the language of the interface. */
export const applicationText = (services: SpokenServices, report: ApplicationReport): string => reportText(report, sayOf(services, TEMPLATE_APPLY_TEXTS));

/** F-SCH-38 (Ref_Phases.TemplateChoices, ChooseProject): the templates and the living projects a user applies one to the other, each by its name. */
export interface ApplyChoices { templates: { id: string; name: string }[]; projects: { id: string; label: string; followed: string }[] }
export function applyChoices(services: WorkServices): ApplyChoices {
  const ctx = contextOf(services);
  const options = ctx?.options.templates;
  const root = ctx?.levels[0];
  if (!ctx || !options || !root) return { templates: [], projects: [] };
  return {
    templates: ctx.reader.table(options.entity).all().map((rec) => ({ id: rec.id, name: clean(rec[options.nameField]) || rec.id })),
    projects: ctx.reader.table(root.entity).all().filter((rec) => !isDeleted(rec) && !ctx.reader.isHidden(root.entity, rec.id))
      .map((rec) => ({ id: rec.id, label: lineLabel(ctx, { level: root, id: rec.id }), followed: clean(rec[options.projectField]) })),
  };
}

/** F-SCH-38, R-SCH-70, R-SCH-132..134: applies the template given, that the project follows from then on, or the one it follows: one gesture, one history entry. */
export function applyTemplate(services: WorkServices, input: ApplyInput): Result<ApplyOutcome> {
  const refuse = (refusal: Refusal): Result<ApplyOutcome> => ({ ok: false, refusal });
  const reading = contextOf(services);
  const options = reading?.options.templates;
  const root = reading?.levels[0];
  if (!reading || !options || !root || !reading.options.item.fields.type) return refuse(workRefusal('WORK_NOTHING_TO_DO'));
  const project = reading.reader.table(root.entity).get(input.projectId);
  if (!project || isDeleted(project)) return refuse(workRefusal('WORK_LINE_MISSING', { level: root.label, line: input.projectId }));
  const templateId = clean(input.templateId ?? project[options.projectField]);
  const template = templateId === '' ? undefined : reading.reader.table(options.entity).get(templateId);
  if (templateId === '') return refuse(workRefusal('WORK_TEMPLATE_NONE', { line: lineLabel(reading, { level: root, id: project.id }) }));
  if (!template) return refuse(workRefusal('WORK_TEMPLATE_GONE', { template: templateId }));
  return services.store.tryTx({ label: sayOf(services, TEMPLATE_APPLY_TEXTS)('work.template.gesture', { template: clean(template[options.nameField]) }), command: 'work.applyTemplate' }, (w) => {
    // Sch_PhaseApply.ApplyTemplate: the project follows the template it receives.
    if (clean(project[options.projectField]).toLowerCase() !== template.id.toLowerCase()) w.update(root.entity, project.id, { [options.projectField]: template.id });
    const ctx = contextOf(services, w)!;
    return { ...applyPlan(services, ctx, w, project, templateId, openLines(ctx, project.id), true), projectId: project.id };
  });
}
