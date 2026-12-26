// What a change of level of a type entails (R-SCH-52, R-SCH-53, R-SCH-55,
// R-SCH-56): the items on the level the type leaves, project by project, what
// converting would do with them or why it cannot be done, and who else cites
// the type. Reads only: the question - of the form, of the grid, of the
// command - is made of it; `level-change` writes.
import type { Rec, Result } from '../../domain/model/records';
import type { LevelDef } from '../../domain/model/schema';
import { isDeleted } from '../../domain/data/deleted';
import { parseNumber } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { splitCodes } from '../../domain/work/deps/graph';
import { amountsAddUp, deletedByConversion, mergedStatus, needsQuestion, NOTE_HEAD, type LevelChoice } from '../../domain/work/levelchange';
import { workRefusal } from '../../domain/work/messages';
import { itemOfType, levelByKey, lineLabel, lineOf, lineOwnLabel, linesUnder, rootIdOf, statusContext, subItemsOf, typeLevel, typeName, type LineRef, type WorkContext } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import { contextOf, type WorkServices } from './context';
import { levelPastHook, sumPasts, type ItemPast, type LevelPastHook, type PastSums } from './level-past';
import { mergePlan, otherFacts, questionFoot, splitPlan, type Speaker } from './level-report';
import { levelPlaces, levelSayOf, type SpokenServices } from './level-say';

export type LevelServices = WorkServices & SpokenServices;

export interface ProjectImpact {
  projectId: string;
  label: string;
  /** Living items of the type on the lines of the level it leaves. */
  items: Rec[];
  /** Their lines, each by its own name ("0332417130"). */
  lines: string[];
  subItems: number;
  /** What converting would do, or why it cannot be done for this project. */
  plan: string;
  refusal?: string;
}

export interface LevelImpact {
  typeId: string;
  typeName: string;
  from: LevelDef;
  to: LevelDef;
  levelChanges: boolean;
  merge: boolean;
  projects: ProjectImpact[];
  itemCount: number;
  subItemCount: number;
  /** Milestones of the old level that cite the type, each with its template: they will read it missing. */
  milestones: string[];
  /** Template elements that reserve the type to values of the subset: an upper-level step ignores them. */
  reservedElements: number;
  /** Items that name the type among their own predecessors: they keep it. */
  ownLinks: number;
  /** The question in words: its head, what else it tells, what the answers do. */
  question: string;
  facts: string[];
  foot: string[];
  choices: LevelChoice[];
  needsQuestion: boolean;
}

export const noteHead = (ctx: WorkContext): string => ctx.options.levelChange?.noteHead ?? NOTE_HEAD;

export function speakerOf(services: LevelServices, ctx: WorkContext, past = levelPastHook(services.store)): Speaker {
  const say = levelSayOf(services);
  return { say, places: levelPlaces(ctx, say), past, amounts: (ctx.options.levelChange?.amounts ?? []).length > 0 };
}

/** R-SCH-52: the living items of a type that are on lines of another level than `level`. */
export function offLevelItems(ctx: WorkContext, typeId: string, level: LevelDef, past?: LevelPastHook): Rec[] {
  const fields = ctx.options.item.fields;
  if (!fields.type) return [];
  return ctx.reader.table(ctx.options.item.entity).find(fields.type, typeId).filter((item) => {
    if (isDeleted(item) || (fields.parent && !isBlank(item[fields.parent]))) return false;
    // R-SCH-58: an item an earlier change of level kept closed with its past is not left over.
    if (past?.isKept(ctx, item)) return false;
    const line = lineOf(ctx, item);
    return line !== undefined && line.level.key !== level.key;
  });
}

const isOpenLine = (ctx: WorkContext, level: LevelDef, rec: Rec): boolean => {
  const field = ctx.reader.entityDef(level.entity)?.fields.find((candidate) => candidate.list === ctx.options.statusList)?.key;
  return !field || !isClosed(statusContext(ctx), rec[field]);
};

/** The open lines of a level under a root: those a split copies its item on. */
export const openLines = (ctx: WorkContext, level: LevelDef, rootId: string): LineRef[] =>
  linesUnder(ctx, level, rootId).filter((rec) => isOpenLine(ctx, level, rec)).map((rec) => ({ level, id: rec.id }));

/** The amount of a field an item brings to the new level: with a past, only what is not past (R-SCH-57). */
export const broughtOf = (item: Rec, field: string, past?: LevelPastHook, cut?: ItemPast): number => (past && cut && field === past.costField ? cut.converted : parseNumber(item[field]) ?? 0);
export const amountOf = (ctx: WorkContext, item: Rec, past?: LevelPastHook): number =>
  (ctx.options.levelChange?.amounts ?? []).reduce((sum, field) => sum + broughtOf(item, field, past, past?.pastOf(ctx, item)), 0);
const sameOf = (ctx: WorkContext, item: Rec): unknown[] => (ctx.options.levelChange?.sameFields ?? []).map((field) => item[field]);

type Asked = Pick<LevelImpact, 'typeId' | 'to' | 'from' | 'merge'>;

const isConverted = (ctx: WorkContext, item: Rec): boolean => deletedByConversion(ctx.options.item.fields.comments ? item[ctx.options.item.fields.comments] : '', noteHead(ctx));

/** Why a project cannot be converted, or '' (R-SCH-55, R-SCH-56; Dom_LevelConvert.MergeRefusal, SplitRefusal). */
function convertRefusal(ctx: WorkContext, impact: Asked, projectId: string, items: readonly Rec[], { say, places, past }: Speaker): string {
  const root = ctx.levels[0]!;
  const status = statusContext(ctx);
  const field = ctx.options.item.fields;
  const cancelled = ctx.lists.withRole(ctx.options.statusList, 'cancelled')[0];
  const to = impact.to.label;
  const why = { root: root.label, to, at: places.where(impact.merge ? impact.to : root), cancelled: cancelled?.label ?? cancelled?.value ?? '' };
  if (projectId === '') return say('work.level.no.root', why);
  if (impact.merge) {
    const line: LineRef = { level: impact.to, id: projectId };
    const holder = itemOfType(ctx, line, impact.typeId, { includeDeleted: true });
    if (holder && isDeleted(holder) && !isConverted(ctx, holder)) return say('work.level.no.upperHeld', why);
    const target = holder && !isDeleted(holder) ? holder : undefined;
    // What is already there counts with what comes: one currency, one kind of cost, no typed spread (Dom_LevelChange.MergedCost).
    const counted = [...items, ...(target ? [target] : [])].filter((item) => !isCancelled(status, item[field.status]));
    const manual = past !== undefined && counted.some((item) => amountOf(ctx, item, past) !== 0 && past.isManual(ctx, item));
    if (manual || !amountsAddUp(counted.map((item) => ({ amount: amountOf(ctx, item, past), same: sameOf(ctx, item) })))) return say('work.level.no.sum', why);
    // One cancelled with an amount of its own: the merge would reopen it and count that amount again.
    if (target && isCancelled(status, target[field.status]) && !past?.isKept(ctx, target) && amountOf(ctx, target) !== 0
      && !isCancelled(status, mergedStatus(status, [...items, target].map((item) => item[field.status])))) return say('work.level.no.cancelled', why);
    if (!past) return '';
    // R-SCH-57: the item in place takes nothing that would change its past months; a window that cannot be cut refuses the project.
    const cuts = items.map((item) => ({ item, cut: past.pastOf(ctx, item) }));
    let refusal = target ? past.targetRefusal(ctx, target, places.where(impact.to), sumPasts(cuts.map((entry) => entry.cut)).converted, false) : '';
    for (const { item, cut } of cuts) if (refusal === '') refusal = past.sourceRefusal(ctx, item, places.line(lineOf(ctx, item)!), cut, false);
    return refusal;
  }
  if (items.length > 1) return say('work.level.no.several', { ...why, count: items.length });
  const lines = openLines(ctx, impact.to, projectId);
  if (lines.length === 0) return say('work.level.no.openLine', why);
  const source = items[0]!;
  const cut = past?.pastOf(ctx, source);
  // R-SCH-57: the source is cut at the current month; an item already on a line takes a part only when its own past months stay as they are.
  let refusal = past ? past.sourceRefusal(ctx, source, places.where(root), cut!, true) : '';
  for (const line of lines) {
    const holder = itemOfType(ctx, line, impact.typeId, { includeDeleted: true });
    if (!holder) continue;
    if (isDeleted(holder)) {
      if (!isConverted(ctx, holder)) return say('work.level.no.lowerHeld', { ...why, line: places.line(line) });
      continue;
    }
    if (past && refusal === '') refusal = past.targetRefusal(ctx, holder, places.line(line), cut!.converted, true, source);
    // Dom_LevelConvert.CanShareCost: neither cancelled, nor typed month by month, nor of other values.
    const takes = amountOf(ctx, source, past) !== 0;
    const own = amountOf(ctx, holder) !== 0;
    const shares = !isCancelled(status, holder[field.status]) && !isCancelled(status, source[field.status]) && past?.isManual(ctx, holder) !== true
      && (!own || amountsAddUp([source, holder].map((item) => ({ amount: 1, same: sameOf(ctx, item) }))));
    if (refusal === '' && takes && !past?.isKept(ctx, holder) && !shares) refusal = say('work.level.no.conflict', { ...why, line: places.line(line) });
  }
  return refusal;
}

/** The item of the new level a merge completes: living, or deleted by an earlier conversion (it comes back). */
export const isTaken = (ctx: WorkContext, line: LineRef, typeId: string): boolean => itemOfType(ctx, line, typeId, { includeDeleted: true }) !== undefined;

/** R-SCH-53: what changing the level of a type to `newLevel` entails, project by project. Reads only. */
export function levelImpact(services: LevelServices, typeId: string, newLevel: string): Result<LevelImpact> {
  const ctx = contextOf(services);
  const type = ctx?.options.types ? ctx.reader.table(ctx.options.types.entity).get(typeId) : undefined;
  const to = ctx ? levelByKey(ctx, newLevel) : undefined;
  if (!ctx || !type) return { ok: false, refusal: workRefusal('WORK_TYPE_UNKNOWN', { type: typeId }) };
  if (!to) return { ok: false, refusal: workRefusal('WORK_LEVEL_UNKNOWN', { level: newLevel }) };
  const speaker = speakerOf(services, ctx);
  const { say, places, past } = speaker;
  const current = typeLevel(ctx, type) ?? ctx.levels[0]!;
  const items = offLevelItems(ctx, type.id, to, past);
  const from = current.key !== to.key ? current : (items[0] ? lineOf(ctx, items[0])!.level : current);
  const merge = ctx.levels.indexOf(to) < ctx.levels.indexOf(from);
  const root = ctx.levels[0]!;
  const byProject = new Map<string, Rec[]>();
  for (const item of items) {
    const id = rootIdOf(ctx, item);
    byProject.set(id, [...(byProject.get(id) ?? []), item]);
  }
  const base = { typeId: type.id, to, from, merge };
  const projects = [...byProject].map(([projectId, mine]): ProjectImpact => {
    const project = projectId === '' ? say('work.level.noRoot', { level: root.label }) : lineLabel(ctx, { level: root, id: projectId });
    const refusal = convertRefusal(ctx, base, projectId, mine, speaker);
    const lines = mine.map((item) => lineOwnLabel(ctx, lineOf(ctx, item)!));
    const targets = merge ? [] : openLines(ctx, to, projectId);
    const sums: PastSums | undefined = past ? sumPasts(mine.map((item) => past.pastOf(ctx, item))) : undefined;
    const cost = mine.filter((item) => !isCancelled(statusContext(ctx), item[ctx.options.item.fields.status])).reduce((sum, item) => sum + amountOf(ctx, item), 0);
    const subItems = mine.reduce((sum, item) => sum + subItemsOf(ctx, item.id).length, 0);
    const plan = merge
      ? mergePlan(speaker, { project, from, to, count: mine.length, lines, cost, targetExists: isTaken(ctx, { level: to, id: projectId }, type.id), refusal, sums })
      : splitPlan(speaker, { project, from, to, count: targets.length, cost, subItems, first: targets[0], refusal, sums });
    return { projectId, label: project, items: mine, lines, subItems, plan, refusal: refusal || undefined };
  });
  const cites = (value: unknown): boolean => splitCodes(value).includes(type.id.toUpperCase());
  const levelChanges = current.key !== to.key;
  const milestones = levelChanges ? citingMilestones(ctx, from, cites) : [];
  const templates = ctx.options.templates;
  const reservedElements = levelChanges && templates?.items.fields.subset && merge ? ctx.reader.table(templates.items.entity).find(templates.items.fields.type, type.id)
    .filter((rec) => !isDeleted(rec) && !isBlank(rec[templates.items.fields.subset!])).length : 0;
  const own = ctx.options.item.fields.predecessors;
  const leaving = new Set(items.map((item) => item.id));
  const ownLinks = levelChanges && own ? ctx.reader.table(ctx.options.item.entity).all().filter((rec) => !isDeleted(rec) && !leaving.has(rec.id) && cites(rec[own])).length : 0;
  const name = typeName(ctx, type);
  const subItemCount = projects.reduce((sum, project) => sum + project.subItems, 0);
  const counted = past !== undefined && items.some((item) => { const cut = past.pastOf(ctx, item); return cut.recorded === true || cut.past + cut.converted !== 0; });
  const params = { type: name, from: from.label, to: to.label, count: items.length, projects: projects.length, root: root.label };
  return { ok: true, value: {
    typeId: type.id, typeName: name, from, to, levelChanges, merge, projects, itemCount: items.length, subItemCount, milestones, reservedElements, ownLinks,
    question: items.length === 0 ? say('work.level.ask.none', { ...params, where: places.where(from, true) })
      : say(levelChanges ? 'work.level.ask.change' : 'work.level.ask.left', { ...params, where: places.where(from) }),
    facts: otherFacts(speaker, ctx, services.store.schema(), { items, subItems: subItemCount, milestones, reserved: reservedElements, links: ownLinks, counted, where: places.where(from) }),
    foot: items.length === 0 ? [] : questionFoot(speaker, from, to, root, merge, levelChanges),
    choices: levelChanges ? ['convert', 'delete'] : ['convert', 'delete', 'leave'], needsQuestion: needsQuestion(items.length, milestones.length + reservedElements),
  } };
}

/** "Gate C (Default)": the living milestones of a level that cite the type, with the template they belong to. */
function citingMilestones(ctx: WorkContext, from: LevelDef, cites: (value: unknown) => boolean): string[] {
  const options = ctx.options.milestones;
  if (!options) return [];
  const { fields } = options;
  return ctx.reader.table(options.entity).all()
    .filter((rec) => !isDeleted(rec) && (!fields.level || levelByKey(ctx, rec[fields.level])?.key === from.key)
      && (cites(fields.closingType ? rec[fields.closingType] : '') || cites(fields.requiredTypes ? rec[fields.requiredTypes] : '')))
    .map((rec) => {
      const template = options.templates ? ctx.reader.table(options.templates.entity).get(clean(fields.template ? rec[fields.template] : '')) : undefined;
      const owner = template && options.templates ? clean(template[options.templates.nameField]) : '';
      return owner === '' ? clean(rec[fields.name]) : `${clean(rec[fields.name])} (${owner})`;
    });
}
