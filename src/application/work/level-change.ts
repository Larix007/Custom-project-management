// The change of level of a type, as a guided and fully undoable use case
// (F-SCH-41, R-SCH-52..56, R-SCH-58): an impact memo per project, then ONE gesture that saves the
// type and converts, deletes or leaves the items of the old level, with a
// report per project. A project that cannot be converted is left as it is,
// its reason said; the others are done.
import type { Writer } from '../ports/store';
import type { Rec, Refusal, Result } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { parseNumber } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { splitCodes } from '../../domain/work/deps/graph';
import {
  amountsAddUp, commentsWithNote, convertedNote, deletedByConversion, equalParts, levelChangeLog, mergedComments, mergedDates, needsQuestion, reopenedNote,
  NOTE_HEAD, type LevelChoice,
} from '../../domain/work/levelchange';
import { workRefusal } from '../../domain/work/messages';
import { itemOfType, levelByKey, lineLabel, linesUnder, rootIdOf, statusContext, subItemsOf, typeLevel, typeName, type LineRef, type WorkContext } from '../../domain/work/model';
import type { LevelDef } from '../../domain/model/schema';
import { isCancelled, isClosed } from '../../domain/work/status';
import { contextOf, FORM_COMMAND, type WorkServices } from './context';

export interface ProjectImpact {
  projectId: string;
  label: string;
  /** Living items of the type on the lines of the level it leaves. */
  items: Rec[];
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
  /** Milestones of the old level that cite the type: they will read it missing. */
  milestones: string[];
  /** Template elements that reserve the type to values of the subset: an upper-level step ignores them. */
  reservedElements: number;
  /** Items that name the type among their own predecessors: they keep it. */
  ownLinks: number;
  choices: LevelChoice[];
  needsQuestion: boolean;
}

const head = (ctx: WorkContext): string => ctx.options.levelChange?.noteHead ?? NOTE_HEAD;

/** R-SCH-52: the living items of a type that are on lines of another level than `level`. */
function offLevelItems(ctx: WorkContext, typeId: string, level: LevelDef): Rec[] {
  const fields = ctx.options.item.fields;
  if (!fields.type) return [];
  return ctx.reader.table(ctx.options.item.entity).find(fields.type, typeId).filter((item) => {
    if (isDeleted(item) || (fields.parent && !isBlank(item[fields.parent]))) return false;
    const line = lineOfItem(ctx, item);
    return line !== undefined && line.level.key !== level.key;
  });
}

function lineOfItem(ctx: WorkContext, item: Rec): LineRef | undefined {
  for (const level of [...ctx.levels].reverse()) {
    const id = level.workItemField ? clean(item[level.workItemField]) : '';
    if (id !== '') return { level, id };
  }
  return undefined;
}

const isOpenLine = (ctx: WorkContext, level: LevelDef, rec: Rec): boolean => {
  const field = ctx.reader.entityDef(level.entity)?.fields.find((candidate) => candidate.list === ctx.options.statusList)?.key;
  return !field || !isClosed(statusContext(ctx), rec[field]);
};

const amountOf = (ctx: WorkContext, item: Rec): number => (ctx.options.levelChange?.amounts ?? []).reduce((sum, field) => sum + (parseNumber(item[field]) ?? 0), 0);

/** Why a project cannot be converted, or '' (R-SCH-55, R-SCH-56). */
function convertRefusal(ctx: WorkContext, impact: Pick<LevelImpact, 'typeId' | 'to' | 'merge'>, projectId: string, items: readonly Rec[]): string {
  const root = ctx.levels[0]!;
  const status = statusContext(ctx);
  if (projectId === '') return `these items have no ${root.label}. Give them one first`;
  if (impact.merge) {
    const holder = itemOfType(ctx, { level: impact.to, id: projectId }, impact.typeId, { includeDeleted: true });
    if (holder && isDeleted(holder) && !deletedByConversion(holder[ctx.options.item.fields.comments ?? ''], head(ctx))) {
      return `an item of this type deleted by hand holds the place on the ${impact.to.label} line. Restore it once the type is a ${impact.to.label} step, then save the type again`;
    }
    const counted = items.filter((item) => !isCancelled(status, item[ctx.options.item.fields.status]));
    if (!amountsAddUp(counted.map((item) => ({ amount: amountOf(ctx, item), same: (ctx.options.levelChange?.sameFields ?? []).map((field) => item[field]) })))) {
      return 'their amounts cannot be added up: they do not share the same values. Give them the same values first';
    }
    return '';
  }
  if (items.length > 1) return `${items.length} items of this type are on the ${root.label} line. Delete the extra ones first`;
  const lines = linesUnder(ctx, impact.to, projectId).filter((rec) => isOpenLine(ctx, impact.to, rec));
  if (lines.length === 0) return `it has no open ${impact.to.label} (living, not closed): its item stays as it is. Add a ${impact.to.label}, then save the type again; or delete the item`;
  for (const line of lines) {
    const holder = itemOfType(ctx, { level: impact.to, id: line.id }, impact.typeId, { includeDeleted: true });
    if (holder && isDeleted(holder) && !deletedByConversion(holder[ctx.options.item.fields.comments ?? ''], head(ctx))) {
      return `an item of this type deleted by hand holds the place on ${impact.to.label} ${lineLabel(ctx, { level: impact.to, id: line.id })}. Restore it once the type is a ${impact.to.label} step, then save the type again`;
    }
  }
  return '';
}

/** R-SCH-53: what changing the level of a type to `newLevel` entails, project by project. Reads only. */
export function levelImpact(services: WorkServices, typeId: string, newLevel: string): Result<LevelImpact> {
  const ctx = contextOf(services);
  const type = ctx?.options.types ? ctx.reader.table(ctx.options.types.entity).get(typeId) : undefined;
  const to = ctx ? levelByKey(ctx, newLevel) : undefined;
  if (!ctx || !type) return { ok: false, refusal: workRefusal('WORK_TYPE_UNKNOWN', { type: typeId }) };
  if (!to) return { ok: false, refusal: workRefusal('WORK_LEVEL_UNKNOWN', { level: newLevel }) };
  const current = typeLevel(ctx, type) ?? ctx.levels[0]!;
  const items = offLevelItems(ctx, type.id, to);
  const from = current.key !== to.key ? current : (items[0] ? lineOfItem(ctx, items[0])!.level : current);
  const merge = ctx.levels.indexOf(to) < ctx.levels.indexOf(from);
  const root = ctx.levels[0]!;
  const byProject = new Map<string, Rec[]>();
  for (const item of items) {
    const id = rootIdOf(ctx, item);
    byProject.set(id, [...(byProject.get(id) ?? []), item]);
  }
  const base = { typeId: type.id, to, merge };
  const projects = [...byProject].map(([projectId, mine]): ProjectImpact => {
    const label = projectId === '' ? `(no ${root.label})` : lineLabel(ctx, { level: root, id: projectId });
    const refusal = convertRefusal(ctx, base, projectId, mine);
    const openLines = merge ? 0 : linesUnder(ctx, to, projectId).filter((rec) => isOpenLine(ctx, to, rec)).length;
    const plan = refusal !== '' ? `${label}: not converted: ${refusal}.`
      : merge ? `${label}: ${mine.length} item(s) become one item of the ${to.label} line.` : `${label}: the item is copied on ${openLines} open ${to.label} line(s).`;
    return { projectId, label, items: mine, subItems: mine.reduce((sum, item) => sum + subItemsOf(ctx, item.id).length, 0), plan, refusal: refusal || undefined };
  });
  const milestones = ctx.options.milestones;
  const cites = (value: unknown): boolean => splitCodes(value).includes(type.id.toUpperCase());
  const citing = milestones ? ctx.reader.table(milestones.entity).all().filter((rec) => !isDeleted(rec)
    && (!milestones.fields.level || levelByKey(ctx, rec[milestones.fields.level])?.key === from.key)
    && (cites(milestones.fields.closingType ? rec[milestones.fields.closingType] : '') || cites(milestones.fields.requiredTypes ? rec[milestones.fields.requiredTypes] : ''))) : [];
  const templates = ctx.options.templates;
  const reserved = templates?.items.fields.subset && merge ? ctx.reader.table(templates.items.entity).find(templates.items.fields.type, type.id)
    .filter((rec) => !isDeleted(rec) && !isBlank(rec[templates.items.fields.subset!])).length : 0;
  const own = ctx.options.item.fields.predecessors;
  const ownLinks = own ? ctx.reader.table(ctx.options.item.entity).all().filter((rec) => !isDeleted(rec) && cites(rec[own])).length : 0;
  const levelChanges = current.key !== to.key;
  return { ok: true, value: {
    typeId: type.id, typeName: typeName(ctx, type), from, to, levelChanges, merge, projects, itemCount: items.length,
    subItemCount: projects.reduce((sum, project) => sum + project.subItems, 0), milestones: citing.map((rec) => clean(rec[milestones!.fields.name])),
    reservedElements: reserved, ownLinks, choices: levelChanges ? ['convert', 'delete'] : ['convert', 'delete', 'leave'], needsQuestion: needsQuestion(levelChanges, items.length),
  } };
}

export interface LevelChangeInput { typeId: string; newLevel: string; choice: LevelChoice; /** Other values of the type saved in the same gesture (the type form). */ values?: Record<string, unknown> }
export interface LevelChangeReport { converted: number; created: number; deleted: number; lines: string[]; refused: string[]; log: string }

function copyValues(ctx: WorkContext, source: Rec, keys: readonly (string | undefined)[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) if (key && !isBlank(source[key])) out[key] = source[key];
  return out;
}

function moveSubItems(ctx: WorkContext, w: Writer, from: Rec, to: Rec): number {
  const sub = ctx.options.subItems;
  if (!sub) return 0;
  const children = subItemsOf(ctx, from.id);
  for (const child of children) {
    const values: Record<string, unknown> = { [sub.fields.parent]: to.id };
    if (sub.entity === ctx.options.item.entity) for (const level of ctx.levels) if (level.workItemField) values[level.workItemField] = to[level.workItemField] ?? null;
    w.update(sub.entity, child.id, values);
  }
  return children.length;
}

function retire(ctx: WorkContext, w: Writer, item: Rec, goneTo: string): void {
  const comments = ctx.options.item.fields.comments;
  if (comments) w.update(ctx.options.item.entity, item.id, { [comments]: commentsWithNote(item[comments], convertedNote(goneTo, head(ctx)), ctx.options.maxComments) });
  w.softDelete(ctx.options.item.entity, [item.id]);
}

function mergeProject(ctx: WorkContext, w: Writer, impact: LevelImpact, project: ProjectImpact, report: LevelChangeReport): void {
  const item = ctx.options.item;
  const f = item.fields;
  const status = statusContext(ctx);
  const targetLine: LineRef = { level: impact.to, id: project.projectId };
  const members = project.items.map((rec) => ({ rec, label: lineLabel(ctx, lineOfItem(ctx, rec)!).split(' / ').pop() ?? '' }));
  const dates = mergedDates(status, members.map(({ rec }) => ({
    status: rec[f.status], start: f.start ? rec[f.start] : null, end: rec[f.end], completedOn: f.completedOn ? rec[f.completedOn] : null, cancelledOn: f.cancelledOn ? rec[f.cancelledOn] : null,
  })));
  let target = itemOfType(ctx, targetLine, impact.typeId);
  const created = !target;
  const values: Record<string, unknown> = {};
  if (!target || !isClosed(status, target[f.status]) || isCancelled(status, target[f.status])) {
    // A cancelled target the merge reopens keeps a note of what it was (R-SCH-58).
    if (target && isCancelled(status, target[f.status]) && !isCancelled(status, dates.status) && f.comments) {
      values[f.comments] = commentsWithNote(target[f.comments], reopenedNote(f.cancelledOn ? target[f.cancelledOn] : null, f.cancelledBy ? target[f.cancelledBy] : null, f.cancelReason ? target[f.cancelReason] : null, head(ctx)), ctx.options.maxComments);
    }
    values[f.status] = dates.status;
    if (dates.end) values[f.end] = dates.end;
    if (f.start && dates.start && isClosed(status, dates.status)) values[f.start] = dates.start;
    if (f.leadTime && dates.start && dates.end && dates.start <= dates.end) values[f.leadTime] = Math.round((Date.parse(dates.end) - Date.parse(dates.start)) / 86400000);
    if (f.completedOn && dates.completedOn) values[f.completedOn] = dates.completedOn;
    if (f.cancelledOn && dates.cancelledOn) values[f.cancelledOn] = dates.cancelledOn;
  }
  if (f.comments) values[f.comments] = mergedComments(values[f.comments] ?? target?.[f.comments], members.map(({ rec, label }) => ({ label, comments: rec[f.comments!] })), ctx.options.maxComments) || null;
  const counted = project.items.filter((rec) => !isCancelled(status, rec[f.status]));
  for (const field of ctx.options.levelChange?.amounts ?? []) {
    const sum = counted.reduce((total, rec) => total + (parseNumber(rec[field]) ?? 0), 0);
    if (sum !== 0) values[field] = (parseNumber(target?.[field]) ?? 0) + sum;
  }
  const first = counted.find((rec) => amountOf(ctx, rec) !== 0);
  for (const field of ctx.options.levelChange?.sameFields ?? []) if (first && isBlank(target?.[field]) && !isBlank(first[field])) values[field] = first[field];
  if (!target) {
    const root = ctx.levels[0]!;
    target = w.insert(item.entity, { [f.type!]: impact.typeId, ...(root.workItemField ? { [root.workItemField]: rootIdOf(ctx, project.items[0]!) } : {}),
      ...(impact.to.workItemField ? { [impact.to.workItemField]: project.projectId } : {}), ...values });
  } else if (Object.keys(values).length > 0) w.update(item.entity, target.id, values);
  let moved = 0;
  for (const { rec } of members) { moved += moveSubItems(ctx, w, rec, target!); retire(ctx, w, rec, `the ${impact.to.label} line`); }
  report.converted += members.length;
  if (created) report.created++;
  report.lines.push(`${project.label}: ${members.length} item(s) merged into one ${created ? 'new ' : ''}item of the ${impact.to.label} line (${dates.status}${dates.end ? `, ${dates.end}` : ''})${moved > 0 ? `; ${moved} sub-item(s) moved` : ''}.`);
}

function splitProject(ctx: WorkContext, w: Writer, impact: LevelImpact, project: ProjectImpact, report: LevelChangeReport): void {
  const item = ctx.options.item;
  const f = item.fields;
  const source = project.items[0]!;
  const root = ctx.levels[0]!;
  const lines = linesUnder(ctx, impact.to, project.projectId).filter((rec) => isOpenLine(ctx, impact.to, rec));
  const amounts = ctx.options.levelChange?.amounts ?? [];
  const parts = new Map(amounts.map((field) => [field, equalParts(parseNumber(source[field]) ?? 0, lines.length)]));
  let made = 0;
  let firstTarget: Rec | undefined;
  lines.forEach((line, index) => {
    const lineRef: LineRef = { level: impact.to, id: line.id };
    let target = itemOfType(ctx, lineRef, impact.typeId);
    const share: Record<string, unknown> = {};
    for (const field of amounts) { const part = parts.get(field)![index]!; if (part !== 0) share[field] = (parseNumber(target?.[field]) ?? 0) + part; }
    if (target) { if (Object.keys(share).length > 0) w.update(item.entity, target.id, share); } else {
      target = w.insert(item.entity, {
        ...copyValues(ctx, source, [f.status, f.end, f.start, f.leadTime, f.completedOn, f.comments, f.predecessors, f.cancelReason, f.cancelledBy, f.cancelledOn, f.followUp, ...(ctx.options.levelChange?.sameFields ?? [])]),
        [f.type!]: impact.typeId, ...(root.workItemField ? { [root.workItemField]: project.projectId } : {}), [impact.to.workItemField!]: line.id, ...share,
      });
      made++;
    }
    firstTarget ??= target;
  });
  // R-SCH-56: the sub-items go to the FIRST line.
  const moved = firstTarget ? moveSubItems(ctx, w, source, firstTarget) : 0;
  retire(ctx, w, source, `${lines.length} ${impact.to.label} line(s)`);
  report.converted++;
  report.created += made;
  report.lines.push(`${project.label}: the item copied on ${lines.length} ${impact.to.label} line(s), ${made} created${moved > 0 ? `; its ${moved} sub-item(s) moved to the first` : ''}.`);
}

/**
 * R-SCH-53..56: saves the level of the type and applies the choice to the items of the old level,
 * project by project, in ONE gesture: one undo brings everything back, the level included.
 */
export function changeTypeLevel(services: WorkServices, input: LevelChangeInput): Result<LevelChangeReport> {
  const before = levelImpact(services, input.typeId, input.newLevel);
  if (!before.ok) return before;
  const impact = before.value;
  const refuse = (refusal: Refusal): Result<LevelChangeReport> => ({ ok: false, refusal });
  if (!impact.choices.includes(input.choice)) return refuse(workRefusal('WORK_NOTHING_TO_DO'));
  const reading = contextOf(services)!;
  const levelField = reading.options.types!.fields.level;
  const gesture = { label: `${impact.typeName}: ${impact.from.label} → ${impact.to.label}`, command: FORM_COMMAND };
  const entity = reading.options.item.entity;
  return services.store.group(gesture, (): Result<LevelChangeReport> => {
    const saved = services.store.tryTx(gesture, (w) => { w.update(reading.options.types!.entity, impact.typeId, { ...(input.values ?? {}), ...(levelField ? { [levelField]: impact.to.key } : {}) }); });
    if (!saved.ok) return saved;
    // R-SCH-55, R-SCH-58: an item deleted by an earlier conversion that holds the place comes back.
    if (input.choice === 'convert') {
      const ctx = contextOf(services)!;
      for (const project of impact.projects.filter((candidate) => !candidate.refusal)) {
        const lines: LineRef[] = impact.merge ? [{ level: impact.to, id: project.projectId }]
          : linesUnder(ctx, impact.to, project.projectId).filter((rec) => isOpenLine(ctx, impact.to, rec)).map((rec) => ({ level: impact.to, id: rec.id }));
        for (const line of lines) {
          const holder = itemOfType(ctx, line, impact.typeId, { includeDeleted: true });
          if (holder && isDeleted(holder)) services.store.restore({ entity, id: holder.id }, gesture);
        }
      }
    }
    return services.store.tryTx(gesture, (w) => {
      const report: LevelChangeReport = { converted: 0, created: 0, deleted: 0, lines: [], refused: [], log: '' };
      const perProject: string[] = [];
      for (const project of impact.projects) {
        const ctx = contextOf(services, w)!;
        if (input.choice === 'delete') {
          w.softDelete(entity, project.items.map((rec) => rec.id));
          report.deleted += project.items.length;
          perProject.push(`${project.label}: ${project.items.length}`);
        } else if (input.choice === 'convert') {
          if (project.refusal) { report.refused.push(project.plan); continue; }
          if (impact.merge) mergeProject(ctx, w, impact, project, report); else splitProject(ctx, w, impact, project, report);
        }
      }
      report.log = input.choice === 'delete' ? levelChangeLog(impact.typeName, impact.from.label, impact.to.label, report.deleted, perProject)
        : `Type '${impact.typeName}' moved from ${impact.from.label} to ${impact.to.label}: ${report.converted} item(s) converted, ${report.created} created${report.refused.length > 0 ? `, ${report.refused.length} project(s) left as they are` : ''}.`;
      return report;
    });
  });
}

/** R-SCH-59: a deleted item does not come back on a level its type no longer has. */
export function levelRestoreRule(services: WorkServices): StoreRule {
  return {
    name: 'work.levelRestore',
    onRestore(restore) {
      const ctx = contextOf(services, restore.reader);
      if (!ctx || restore.entity !== ctx.options.item.entity || !ctx.options.types || !ctx.options.item.fields.type) return;
      const type = ctx.reader.table(ctx.options.types.entity).get(clean(restore.rec[ctx.options.item.fields.type]));
      const line = lineOfItem(ctx, restore.rec);
      const level = typeLevel(ctx, type);
      if (!type || !line || !level || level.key === line.level.key) return;
      // Coming back with its line (a project or a lower line restored): the restoration is not refused for it.
      if ((restore.restoring.get(line.level.entity) ?? []).some((rec) => rec.id === line.id)) return;
      return workRefusal('WORK_LEVEL_RESTORE', { label: `${lineLabel(ctx, line)} - ${typeName(ctx, type)}`, level: level.label, variant: level.key });
    },
  };
}
