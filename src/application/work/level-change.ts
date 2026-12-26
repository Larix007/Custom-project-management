// The change of level of a type, as a guided and fully undoable use case
// (F-SCH-41, R-SCH-52..56, R-SCH-58): an impact memo per project, then ONE gesture that saves the
// type and converts, deletes or leaves the items of the old level, with a
// report per project. A project that cannot be converted is left as it is,
// its reason said; the others are done.
import type { Writer } from '../ports/store';
import type { Rec, Refusal, Result } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { parseNumber } from '../../domain/util/numbers';
import { formatCents } from '../../domain/util/money';
import { clean, isBlank } from '../../domain/util/text';
import { commentsWithNote, convertedNote, equalParts, mergedComments, mergedDates, reopenedNote, LEVEL_QUESTION, type LevelChoice, type MergedDates } from '../../domain/work/levelchange';
import type { LevelSay } from '../../domain/work/level-texts';
import { workRefusal } from '../../domain/work/messages';
import { itemOfType, lineLabel, lineOf, rootIdOf, statusContext, subItemsOf, typeLevel, typeName, type LineRef, type WorkContext } from '../../domain/work/model';
import type { EntityDef, LevelDef } from '../../domain/model/schema';
import { namedLines } from '../../domain/work/off-level';
import { isCancelled, isClosed } from '../../domain/work/status';
import { contextOf, FORM_COMMAND, type WorkServices } from './context';
import { amountOf, broughtOf, levelImpact, noteHead, openLines, speakerOf, type LevelImpact, type LevelServices, type ProjectImpact } from './level-impact';
import { levelPastHook, sumPasts, type ItemPast, type LevelPastHook, type LevelTotals } from './level-past';
import { deletedLog, mergeReport, refusedReport, reportHead, splitReport, stayingText, type Speaker } from './level-report';
import { levelNoteSay, levelPlaces, type LevelPlaces } from './level-say';

export { levelImpact, type LevelImpact, type LevelServices, type ProjectImpact } from './level-impact';

export interface LevelChangeInput { typeId: string; newLevel: string; choice: LevelChoice; /** Other values of the type saved in the same gesture (the type form). */ values?: Record<string, unknown> }
export interface LevelChangeReport {
  converted: number; created: number; deleted: number;
  /** Old items kept, closed, with their past (R-SCH-57). */
  kept: number;
  /** What was done: how many projects were converted, then a sentence each. */
  head: string;
  lines: string[];
  refused: string[];
  /** The line of the log (R-SCH-54). */
  log: string;
}

/** One project being converted: the words, the notes written in the data, the past, the items an earlier conversion deleted that are back. */
interface Conversion {
  schema: readonly EntityDef[];
  ctx: WorkContext; w: Writer; impact: LevelImpact; report: LevelChangeReport; speaker: Speaker; note: LevelSay; noted: LevelPlaces; past?: LevelPastHook; restored: ReadonlySet<string>;
}

/** The comments with a line added last, within the cap: what does not fit of the comments is cut, never the line. */
function commentsWithNoteLine(current: unknown, line: string, max: number): string {
  const text = isBlank(current) ? '' : String(current);
  if (text.trim() === '') return line.slice(0, max);
  const room = Math.max(0, max - line.length - 1);
  return `${text.length > room ? text.slice(0, room) : text}\n${line}`;
}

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

function retire({ ctx, w, note }: Conversion, item: Rec, goneTo: string): void {
  const comments = ctx.options.item.fields.comments;
  const values: Record<string, unknown> = {};
  // Its amounts are carried by where it went: taken off it, a restoration (a way back) never counts them twice (Ref_LevelWrite.TakeCostOff).
  const amount = isCancelled(statusContext(ctx), item[ctx.options.item.fields.status]) ? 0 : amountOf(ctx, item);
  if (amount !== 0) for (const field of ctx.options.levelChange?.amounts ?? []) if ((parseNumber(item[field]) ?? 0) !== 0) values[field] = 0;
  const gone = amount === 0 ? goneTo : `${goneTo}${note('work.level.note.moved', { amount: formatCents(Math.round(amount), { group: '', decimal: '.' }) })}`;
  if (comments) values[comments] = commentsWithNote(item[comments], convertedNote(gone, noteHead(ctx)), ctx.options.maxComments);
  if (Object.keys(values).length > 0) w.update(ctx.options.item.entity, item.id, values);
  w.softDelete(ctx.options.item.entity, [item.id]);
}

/** R-SCH-57: the old items once the new ones are written: one with a past keeps it, closed; the others are deleted. Returns how many are kept. */
function dispose(run: Conversion, sources: readonly Rec[], cuts: Map<string, ItemPast> | undefined, goneTo: string): number {
  let kept = 0;
  for (const rec of sources) {
    const cut = cuts?.get(rec.id);
    if (run.past && cut?.kept) { run.w.update(run.ctx.options.item.entity, rec.id, run.past.keepSource(run.ctx, rec, cut, goneTo)); kept++; } else retire(run, rec, goneTo);
  }
  return kept;
}

/** The totals of the type in a project: every living item of it, on both levels (Dom_LevelConvert.TotalsAgree). */
function totalsOf({ ctx, impact, past }: Pick<Conversion, 'ctx' | 'impact' | 'past'>, projectId: string): LevelTotals | undefined {
  if (!past) return undefined;
  const type = ctx.options.item.fields.type!;
  return past.totals(ctx, ctx.reader.table(ctx.options.item.entity).find(type, impact.typeId).filter((item) => !isDeleted(item) && rootIdOf(ctx, item) === projectId));
}

/** The status and the dates of the merged item (Ref_LevelWrite.WriteMergedDates); one with a past of its own keeps its window. */
function mergedValues({ ctx, impact, note }: Conversion, target: Rec | undefined, dates: MergedDates, keepWindow: boolean): Record<string, unknown> {
  const f = ctx.options.item.fields;
  const status = statusContext(ctx);
  const values: Record<string, unknown> = { [f.status]: dates.status };
  if (dates.end && !keepWindow) values[f.end] = dates.end;
  if (f.completedOn && dates.completedOn) values[f.completedOn] = dates.completedOn;
  else if (f.completedOn && !isBlank(target?.[f.completedOn])) values[f.completedOn] = null;
  if (isCancelled(status, dates.status)) {
    if (f.cancelledOn && dates.cancelledOn && isBlank(target?.[f.cancelledOn])) values[f.cancelledOn] = dates.cancelledOn;
    if (f.cancelReason && isBlank(target?.[f.cancelReason])) {
      values[f.cancelReason] = `${noteHead(ctx)}: ${note('work.level.note.allCancelled', { from: impact.from.label, cancelled: dates.status })}`;
    }
  } else for (const field of [f.cancelledOn, f.cancelledBy, f.cancelReason]) if (field && !isBlank(target?.[field])) values[field] = null;
  if (keepWindow || !dates.start) return values;
  if (f.start && (isClosed(status, dates.status) || !dates.end)) values[f.start] = dates.start;
  if (f.leadTime && dates.end && dates.start <= dates.end) values[f.leadTime] = Math.round((Date.parse(dates.end) - Date.parse(dates.start)) / 86400000);
  return values;
}

function mergeProject(run: Conversion, project: ProjectImpact): void {
  const { ctx, w, impact, report, speaker, note, noted, past } = run;
  const item = ctx.options.item;
  const f = item.fields;
  const status = statusContext(ctx);
  const targetLine: LineRef = { level: impact.to, id: project.projectId };
  const members = project.items.map((rec, index) => ({ rec, label: project.lines[index] ?? '' }));
  let target = itemOfType(ctx, targetLine, impact.typeId);
  const made = !target ? 'created' : run.restored.has(target.id) ? 'restored' : 'existing';
  // The item in place counts among them (Ref_LevelStage.StageMerge): its status and its dates are merged with theirs.
  const dates = mergedDates(status, [...project.items, ...(target ? [target] : [])].map((rec) => ({
    status: rec[f.status], start: f.start ? rec[f.start] : null, end: rec[f.end], completedOn: f.completedOn ? rec[f.completedOn] : null, cancelledOn: f.cancelledOn ? rec[f.cancelledOn] : null,
  })));
  const values: Record<string, unknown> = {};
  const cuts = past ? new Map(project.items.map((rec) => [rec.id, past.pastOf(ctx, rec)] as const)) : undefined;
  const sums = cuts ? sumPasts([...cuts.values()]) : undefined;
  // R-SCH-58: one kept by an earlier change of level takes the forecast again: its note no longer heads its comments.
  const reopened = !!(target && past?.isKept(ctx, target));
  if (target && reopened) Object.assign(values, past!.reopen(ctx, target, ''));
  // R-SCH-57: one with a past of its own keeps its window (the project was refused when it would take a part).
  const ownPast = target && past ? past.ownPast(ctx, target) : 0;
  // A cancelled target the merge reopens keeps a note of what it was (R-SCH-58).
  const back = target && isCancelled(status, target[f.status]) && !isCancelled(status, dates.status)
    ? reopenedNote(f.cancelledOn ? target[f.cancelledOn] : null, f.cancelledBy ? target[f.cancelledBy] : null, f.cancelReason ? target[f.cancelReason] : null, noteHead(ctx)) : '';
  Object.assign(values, mergedValues(run, target, dates, ownPast !== 0));
  const counted = project.items.filter((rec) => !isCancelled(status, rec[f.status]));
  for (const field of ctx.options.levelChange?.amounts ?? []) {
    const sum = counted.reduce((total, rec) => total + broughtOf(rec, field, past, cuts?.get(rec.id)), 0);
    if (sum !== 0) values[field] = (parseNumber(target?.[field]) ?? 0) + sum;
  }
  // Its forecast starts at the current month.
  if (past && sums && sums.converted !== 0 && ownPast === 0 && !isCancelled(status, values[f.status] ?? target?.[f.status])) {
    Object.assign(values, past.startAtMonth(ctx, { ...(target ?? {}), [f.type!]: impact.typeId, ...values }, null));
  }
  // What it takes has the currency and the kind of what was on the old items; said when it had others (Ref_LevelWrite.AlignCost).
  const first = counted.find((rec) => amountOf(ctx, rec) !== 0);
  const aligned: string[] = [];
  for (const field of ctx.options.levelChange?.sameFields ?? []) {
    if (!first || isBlank(first[field]) || clean(target?.[field]).toLowerCase() === clean(first[field]).toLowerCase()) continue;
    if (target && !isBlank(target[field])) aligned.push(`${(ctx.reader.entityDef(item.entity)?.fields.find((def) => def.key === field)?.label ?? field).toLowerCase()} ${clean(target[field])} -> ${clean(first[field])}`);
    values[field] = first[field];
  }
  if (f.comments) {
    // Ref_LevelStage.MergeHead: its own comments, how it was made, what it took and what stays on the old items; then the comments of the members.
    const own = clean(values[f.comments] ?? target?.[f.comments]) === '' ? '' : String(values[f.comments] ?? target?.[f.comments]);
    const keptCount = sums?.kept ?? 0;
    const lead = `${noteHead(ctx)}: ${note(`work.level.note.${made}`, { count: members.length, from: impact.from.label })}: ${fate(note, members.length - keptCount, keptCount)}.`;
    const changes = aligned.length > 0 ? `${noteHead(ctx)}: ${note('work.level.note.aligned', { changes: aligned.join(', '), many: noted.many(impact.from) })}` : '';
    const took = past && sums ? past.targetNote(`${noted.many(impact.from)} ${namedLines(project.lines)}`, members.length, sums) : '';
    values[f.comments] = mergedComments([own, lead, back, changes, took].filter((part) => part !== '').join('\n'), members.map(({ rec, label }) => ({ label, comments: rec[f.comments!] })), ctx.options.maxComments, ctx.options.levelChange?.noteOverflow) || null;
  }
  if (!target) {
    const root = ctx.levels[0]!;
    target = w.insert(item.entity, { [f.type!]: impact.typeId, ...(root.workItemField ? { [root.workItemField]: rootIdOf(ctx, project.items[0]!) } : {}),
      ...(impact.to.workItemField ? { [impact.to.workItemField]: project.projectId } : {}), ...values });
  } else if (Object.keys(values).length > 0) w.update(item.entity, target.id, values);
  let moved = 0;
  for (const { rec } of members) moved += moveSubItems(ctx, w, rec, target!);
  const staying = stayingText(speaker, ctx, run.schema, project.items, true);
  const kept = dispose(run, project.items, cuts, noted.one(impact.to));
  report.converted += members.length;
  report.kept += kept;
  if (made === 'created') report.created++;
  report.lines.push(mergeReport(speaker, {
    project: project.label, from: impact.from, count: members.length, lines: project.lines, made, status: ctx.lists.label(ctx.options.statusList, dates.status), start: dates.start, end: dates.end,
    sums, kept, subItems: moved, staying, totals: totalsOf(run, project.projectId),
  }));
}

function splitProject(run: Conversion, project: ProjectImpact): void {
  const { ctx, w, impact, report, speaker, noted, past } = run;
  const item = ctx.options.item;
  const f = item.fields;
  const source = project.items[0]!;
  const root = ctx.levels[0]!;
  const lines = openLines(ctx, impact.to, project.projectId);
  const amounts = ctx.options.levelChange?.amounts ?? [];
  const cut = past?.pastOf(ctx, source);
  const parts = new Map(amounts.map((field) => [field, equalParts(broughtOf(source, field, past, cut), lines.length)]));
  const note = past && cut && f.comments ? past.targetNote(noted.one(root), 1, cut) : '';
  const max = ctx.options.maxComments;
  let made = 0;
  let restored = 0;
  let firstTarget: Rec | undefined;
  lines.forEach((lineRef, index) => {
    let target = itemOfType(ctx, lineRef, impact.typeId);
    const share: Record<string, unknown> = {};
    for (const field of amounts) { const part = parts.get(field)![index]!; if (part !== 0) share[field] = (parseNumber(target?.[field]) ?? 0) + part; }
    const takes = past !== undefined && Object.keys(share).some((field) => field === past.costField);
    if (target) {
      if (run.restored.has(target.id)) restored++;
      if (past) {
        // R-SCH-58: kept there by an earlier change of level (a way back): reopened with the status of the source.
        if (past.isKept(ctx, target)) Object.assign(share, { [f.status]: source[f.status] }, past.reopen(ctx, target, clean(source[f.status])));
        if (takes && past.ownPast(ctx, target) === 0) Object.assign(share, past.startAtMonth(ctx, { ...target, ...share }, source[f.end]));
        if (note !== '') share[f.comments!] = commentsWithNoteLine(share[f.comments!] ?? target[f.comments!], note, max);
      }
      if (Object.keys(share).length > 0) w.update(item.entity, target.id, share);
    } else {
      const values: Record<string, unknown> = {
        ...copyValues(ctx, source, [f.status, f.end, f.start, f.leadTime, f.completedOn, f.comments, f.predecessors, f.cancelReason, f.cancelledBy, f.cancelledOn, f.followUp, ...(ctx.options.levelChange?.sameFields ?? [])]),
        [f.type!]: impact.typeId, ...(root.workItemField ? { [root.workItemField]: project.projectId } : {}), [impact.to.workItemField!]: lineRef.id, ...share,
      };
      if (past && takes) Object.assign(values, past.startAtMonth(ctx, values, source[f.end]));
      if (note !== '') values[f.comments!] = commentsWithNoteLine(values[f.comments!], note, max);
      target = w.insert(item.entity, values);
      made++;
    }
    firstTarget ??= target;
  });
  // R-SCH-56: the sub-items go to the FIRST line.
  const moved = firstTarget ? moveSubItems(ctx, w, source, firstTarget) : 0;
  const staying = stayingText(speaker, ctx, run.schema, [source], false);
  const kept = dispose(run, [source], cut ? new Map([[source.id, cut]]) : undefined, noted.many(impact.to));
  report.converted++;
  report.kept += kept;
  report.created += made;
  const share = (index: number): number => amounts.reduce((sum, field) => sum + (parts.get(field)![index] ?? 0), 0);
  report.lines.push(splitReport(speaker, {
    project: project.label, from: impact.from, to: impact.to, count: lines.length, created: made, completed: lines.length - made - restored, restored, sums: cut ? sumPasts([cut]) : undefined,
    firstShare: share(0), lastShare: share(lines.length - 1), subItems: moved, staying, first: lines[0], kept: kept > 0, totals: totalsOf(run, project.projectId),
  }));
}

/** "2 deleted the same day, 1 closed with the past" (Dom_LevelPast.FateText), in the words of a note. */
const fate = (say: LevelSay, deleted: number, kept: number): string =>
  [deleted > 0 ? say('work.level.past.deleted', { count: deleted }) : '', kept > 0 ? say('work.level.past.closed', { count: kept }) : ''].filter((part) => part !== '').join(', ');

/** The totals of a project that did not agree once converted: it is put back, its reason said (Dom_LevelConvert.TotalsRefusal). */
class TotalsProblem extends Error {
  constructor(readonly projectId: string, readonly refusal: string) { super(refusal); }
}

const newReport = (): LevelChangeReport => ({ converted: 0, created: 0, deleted: 0, kept: 0, head: '', lines: [], refused: [], log: '' });

/** Converts the projects of an impact inside a transaction; `excluded`: those left as they are, with their reason. */
function convertProjects(services: LevelServices, w: Writer, impact: LevelImpact, excluded: ReadonlyMap<string, string>, restored: ReadonlySet<string>, onMismatch: (problem: TotalsProblem) => void): LevelChangeReport {
  const report = newReport();
  const reading = contextOf(services, w)!;
  const speaker = speakerOf(services, reading);
  const note = levelNoteSay(services);
  let converted = 0;
  for (const project of impact.projects) {
    const refusal = project.refusal ?? excluded.get(project.projectId);
    if (refusal !== undefined) { report.refused.push(refusedReport(speaker, project.label, project.items.length, impact.from, refusal)); continue; }
    const ctx = contextOf(services, w)!;
    const run: Conversion = { schema: services.store.schema(), ctx, w, impact, report, speaker: { ...speaker, places: levelPlaces(ctx, speaker.say) }, note, noted: levelPlaces(ctx, note), past: speaker.past, restored };
    const before = totalsOf(run, project.projectId);
    if (impact.merge) mergeProject(run, project); else splitProject(run, project);
    converted++;
    const done = totalsOf(run, project.projectId);
    if (speaker.past && before && done && (before.forecast !== done.forecast || before.actual !== done.actual || before.baseline !== done.baseline)) {
      const text = (totals: LevelTotals): string => speaker.past!.totalsText(totals);
      onMismatch(new TotalsProblem(project.projectId, speaker.say('work.level.no.totals', { root: ctx.levels[0]!.label, before: text(before), after: text(done) })));
    }
  }
  report.head = reportHead(speaker, impact.typeName, impact.to, reading.levels[0]!, converted, report.refused.length);
  report.log = [report.head, ...report.lines, ...report.refused].join(' ');
  return report;
}

/**
 * R-SCH-53..56: saves the level of the type and applies the choice to the items of the old level,
 * project by project, in ONE gesture: one undo brings everything back, the level included.
 */
export function changeTypeLevel(services: LevelServices, input: LevelChangeInput): Result<LevelChangeReport> {
  const before = levelImpact(services, input.typeId, input.newLevel);
  if (!before.ok) return before;
  const impact = before.value;
  const refuse = (refusal: Refusal): Result<LevelChangeReport> => ({ ok: false, refusal });
  if (!impact.choices.includes(input.choice)) return refuse(workRefusal('WORK_NOTHING_TO_DO'));
  const reading = contextOf(services)!;
  const levelField = reading.options.types!.fields.level;
  const gesture = { label: `${impact.typeName}: ${impact.from.label} → ${impact.to.label}`, command: FORM_COMMAND, answered: LEVEL_QUESTION };
  const entity = reading.options.item.entity;
  const speaker = speakerOf(services, reading);
  return services.store.group(gesture, (): Result<LevelChangeReport> => {
    const saved = services.store.tryTx(gesture, (w) => { w.update(reading.options.types!.entity, impact.typeId, { ...(input.values ?? {}), ...(levelField ? { [levelField]: impact.to.key } : {}) }); });
    if (!saved.ok) return saved;
    if (input.choice === 'leave' || impact.itemCount === 0) {
      const params = { type: impact.typeName, from: impact.from.label, to: impact.to.label };
      return { ok: true, value: { ...newReport(), head: speaker.say('work.level.done.none', params), log: impact.levelChanges ? speaker.say('work.level.log.changed', params) : '' } };
    }
    if (input.choice === 'delete') {
      return services.store.tryTx(gesture, (w) => {
        const report = newReport();
        for (const project of impact.projects) w.softDelete(entity, project.items.map((rec) => rec.id));
        report.deleted = impact.itemCount;
        report.log = deletedLog(speaker, { type: impact.typeName, from: impact.from, to: impact.to, count: impact.itemCount, levelChanges: impact.levelChanges, perProject: impact.projects.map((project) => `${project.label}: ${project.items.length}`) });
        report.head = report.log;
        return report;
      });
    }
    const back = restoreHolders(services, impact, gesture);
    // A project whose totals would not agree is put back with the whole, and the others converted again, until a round passes.
    const excluded = new Map<string, string>();
    for (;;) {
      try {
        return services.store.tryTx(gesture, (w) => {
          for (const [id, projectId] of back) if (excluded.has(projectId)) w.softDelete(entity, [id]);
          return convertProjects(services, w, impact, excluded, new Set(back.keys()), (problem) => { throw problem; });
        });
      } catch (error) {
        if (!(error instanceof TotalsProblem) || excluded.has(error.projectId)) throw error;
        excluded.set(error.projectId, error.refusal);
      }
    }
    // Refused by a rule halfway: the level is put back with the items, nothing was changed.
  }, { atomic: true });
}

/** R-SCH-55, R-SCH-58: the items an earlier conversion deleted that hold the places come back; their ids, with their project. */
function restoreHolders(services: LevelServices, impact: LevelImpact, gesture: { label: string }): Map<string, string> {
  const back = new Map<string, string>();
  const ctx = contextOf(services)!;
  const entity = ctx.options.item.entity;
  for (const project of impact.projects.filter((candidate) => !candidate.refusal)) {
    for (const line of impact.merge ? [{ level: impact.to, id: project.projectId }] : openLines(ctx, impact.to, project.projectId)) {
      const holder = itemOfType(ctx, line, impact.typeId, { includeDeleted: true });
      if (holder && isDeleted(holder) && services.store.restore({ entity, id: holder.id }, gesture).ok) back.set(holder.id, project.projectId);
    }
  }
  return back;
}

/**
 * The conversion inside a transaction already open (a data update, F-CFG-41): the level of the type is
 * saved and its items converted project by project, as `changeTypeLevel` does for the choice "convert".
 * No item deleted by an earlier conversion is brought back: the update runs once.
 */
export function convertLevelIn(services: LevelServices, w: Writer, typeId: string, newLevel: string): Result<LevelChangeReport> {
  const before = levelImpact(services, typeId, newLevel);
  if (!before.ok) return before;
  const impact = before.value;
  const reading = contextOf(services, w)!;
  const levelField = reading.options.types!.fields.level;
  if (levelField && impact.levelChanges) w.update(reading.options.types!.entity, impact.typeId, { [levelField]: impact.to.key });
  const problems: string[] = [];
  const report = convertProjects(services, w, impact, new Map(), new Set(), (problem) => problems.push(problem.refusal));
  report.refused.push(...problems);
  return { ok: true, value: report };
}

/** R-SCH-59: the level a deleted item would come back on that its type no longer has; undefined when it is at its place, or kept there (R-SCH-58). */
function leftLevel(services: WorkServices, ctx: WorkContext, rec: Rec): { label: string; level: LevelDef } | undefined {
  if (!ctx.options.types || !ctx.options.item.fields.type) return undefined;
  const type = ctx.reader.table(ctx.options.types.entity).get(clean(rec[ctx.options.item.fields.type]));
  const line = lineOf(ctx, rec);
  const level = typeLevel(ctx, type);
  if (!type || !line || !level || level.key === line.level.key) return undefined;
  // R-SCH-58: one a change of level kept closed with its past comes back where it was.
  if (levelPastHook(services.store)?.isKept(ctx, rec)) return undefined;
  return { label: `${lineLabel(ctx, line)} - ${typeName(ctx, type)}`, level };
}

/**
 * R-SCH-59: a deleted item does not come back on a level its type no longer has: asked for itself it
 * is refused; deleted with its project or its line, it stays deleted (with its sub-items) when they come back.
 */
export function levelRestoreRule(services: WorkServices): StoreRule {
  const reading = (reader: Reader, entity: string): WorkContext | undefined => {
    const ctx = contextOf(services, reader);
    return ctx && entity === ctx.options.item.entity ? ctx : undefined;
  };
  return {
    name: 'work.levelRestore',
    onRestore(restore) {
      const ctx = reading(restore.reader, restore.entity);
      const left = ctx ? leftLevel(services, ctx, restore.rec) : undefined;
      return left ? workRefusal('WORK_LEVEL_RESTORE', { label: left.label, level: left.level.label, variant: left.level.key }) : undefined;
    },
    staysDeleted(restore) {
      const ctx = reading(restore.reader, restore.entity);
      return ctx ? leftLevel(services, ctx, restore.rec)?.label : undefined;
    },
  };
}
