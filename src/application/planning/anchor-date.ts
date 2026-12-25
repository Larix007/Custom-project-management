// R-SCH-108: "Set a start date": the open items of the anchor type of a
// project receive the date, and the project is calculated from it — shown
// first (the anchors, the dates calculated, the question), written in ONE
// gesture once confirmed. The preview is a transaction rolled back: the same
// rules run, nothing is written; answering No leaves everything as it was.
import { isDeleted } from '../../domain/data/deleted';
import { ok, refusal, refused, RefusalError, type Rec, type Refusal, type Result } from '../../domain/model/records';
import { anchorDateText, anchorDay, completedStepDate, type AnchorDateCode } from '../../domain/planning/anchor-date';
import { msg } from '../../domain/planning/messages';
import type { IsoDate } from '../../domain/util/dates';
import { parseDate } from '../../domain/util/dates';
import { clean } from '../../domain/util/text';
import { itemLabel, itemsOfLine, lineLabel, linesUnder, statusContext, typeName, type LineRef, type WorkContext } from '../../domain/work/model';
import { isClosed, isDone } from '../../domain/work/status';
import { contextOf } from '../work/context';
import { levelPastHook } from '../work/level-past';
import { sayer, type PlanningServices } from './context';
import { applyPlan, planRefusal, previewPlan, type PlanPreview } from './plan';

export const ANCHOR_DATE_COMMAND = 'planning.anchorDate';

export interface AnchorDateInput { projectId: string; anchorId: string; date: unknown }

export interface AnchorChange { itemId: string; label: string; oldDate: IsoDate | null; newDate: IsoDate }

export interface AnchorDatePreview {
  input: AnchorDateInput;
  project: string;
  type: string;
  date: IsoDate;
  /** Every open item of the type: each one is an anchor and receives the date. */
  anchors: AnchorChange[];
  /** The date of the completed step the project starts from when it has no open item of the type; it is never written. */
  completedOn: IsoDate | null;
  /** The dates calculated from the anchor; no row when the calculation has nothing to write (its reason is in `skips`). */
  plan: PlanPreview | null;
  skipped: string;
  heading: string;
  question: string;
}

const say = (services: Pick<PlanningServices, 'i18n'>, code: AnchorDateCode, params: Record<string, unknown> = {}): string =>
  (services.i18n.has(`plan.anchorDate.${code}`) ? services.i18n.t(`plan.anchorDate.${code}`, params) : anchorDateText(code, params));
const refuse = (services: Pick<PlanningServices, 'i18n'>, code: AnchorDateCode, params: Record<string, unknown> = {}): Refusal =>
  refusal(`PLAN_ANCHOR_${code}`, say(services, code, params), { params });

function projectLines(ctx: WorkContext, projectId: string): LineRef[] {
  const root = ctx.levels[0]!;
  return [{ level: root, id: projectId }, ...ctx.levels.slice(1).flatMap((level) => linesUnder(ctx, level, projectId).map((rec) => ({ level, id: rec.id })))];
}

/** The living items of the type in the project: the open ones (anchors), and the date of its completed step of the upper line. */
function startOf(services: PlanningServices, ctx: WorkContext, projectId: string, typeId: string): { open: Rec[]; completedOn: IsoDate | null } {
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const past = levelPastHook(services.store);
  const ofType = (line: LineRef): Rec[] => itemsOfLine(ctx, line).filter((item) => clean(item[fields.type!]) === typeId && (!fields.parent || clean(item[fields.parent]) === ''));
  const lines = projectLines(ctx, projectId);
  const open = lines.flatMap(ofType).filter((item) => !isClosed(status, item[fields.status]));
  const completedOn = completedStepDate(ofType(lines[0]!).map((item) => ({
    done: isDone(status, item[fields.status]), deleted: isDeleted(item), kept: past?.isKept(ctx, item) === true,
    completedOn: fields.completedOn ? item[fields.completedOn] : null, end: item[fields.end],
  })));
  return { open, completedOn };
}

/**
 * R-SCH-108: what the gesture would write, or why it cannot run. Refusals, in the order of the
 * original: read-only, no date, the project gone, the type gone, nothing to start from, a
 * completed step whose date is not the one asked.
 */
export function previewAnchorDate(services: PlanningServices, input: AnchorDateInput): Result<AnchorDatePreview> {
  const readOnly = services.store.readOnly();
  if (readOnly.on) return refused(refusal('READ_ONLY', readOnly.reason ?? ''));
  const ctx = contextOf(services);
  const fields = ctx?.options.item.fields;
  if (!ctx || !fields?.type || !ctx.options.types || ctx.levels.length === 0) return refused(planRefusal(services, msg('NOTHING_TO_DATE')));
  const date = anchorDay(input.date);
  if (!date) return refused(refuse(services, 'NO_DATE'));
  const root = ctx.levels[0]!;
  const projectRec = ctx.reader.table(root.entity).get(clean(input.projectId));
  if (!projectRec || isDeleted(projectRec)) return refused(refuse(services, 'PROJECT_GONE'));
  const project = lineLabel(ctx, { level: root, id: projectRec.id });
  const typeRec = ctx.reader.table(ctx.options.types.entity).all().find((rec) => rec.id.toUpperCase() === clean(input.anchorId).toUpperCase());
  if (!typeRec) return refused(refuse(services, 'TYPE_GONE', { type: clean(input.anchorId) }));
  const type = typeName(ctx, typeRec);
  const { open, completedOn } = startOf(services, ctx, projectRec.id, typeRec.id);
  if (open.length === 0) {
    if (!completedOn) return refused(refuse(services, 'NO_START', { project, type }));
    if (completedOn !== date) return refused(refuse(services, 'COMPLETED_KEPT', { project, type, date: completedOn }));
  }
  const anchors: AnchorChange[] = open.map((item) => ({ itemId: item.id, label: itemLabel(ctx, item), oldDate: parseDate(item[fields.end]), newDate: date }));
  // Staged, read, put back: the calculation reads the date of the anchor from the data (Dat_Store.RevertDirty of the original).
  let planned: Result<PlanPreview> | undefined;
  const staged = services.store.tryTx({ label: 'preview', command: ANCHOR_DATE_COMMAND }, (w) => {
    for (const anchor of anchors) if (anchor.oldDate !== date) w.update(ctx.options.item.entity, anchor.itemId, { [fields.end]: date });
    planned = previewPlan(services, { scope: 'project', mode: 'selected', projectId: projectRec.id, anchorId: typeRec.id }, w);
    throw new RefusalError(refusal('PREVIEW_ONLY', ''));
  });
  if (!planned) return refused(staged.ok ? refuse(services, 'NO_DATE') : staged.refusal);
  // Without an open anchor nothing is staged: a calculation refused is the answer.
  if (!planned.ok && open.length === 0) return planned;
  const plan = planned.ok ? planned.value : null;
  const calculated = plan?.rows.length ?? 0;
  const sayPlan = sayer(services);
  const both = plan && plan.counts.upper > 0 && plan.counts.lower > 0 ? ` ${sayPlan(msg('Q_BOTH', { upper: plan.counts.upper, lower: plan.counts.lower, lines: plan.counts.lines }))}` : '';
  const question = open.length === 0
    ? say(services, 'QUESTION_COMPLETED', { count: calculated, project, type, date: completedOn })
    : say(services, 'QUESTION', { count: anchors.length + calculated, project, calculated });
  const changed = anchors.filter((anchor) => anchor.oldDate !== date).map((anchor) => `  ${say(services, 'ANCHOR_LINE', { label: anchor.label, old: anchor.oldDate ?? say(services, 'NO_OLD_DATE'), date })}`);
  const heading = open.length === 0 ? say(services, 'HEADING_COMPLETED', { type, project, date: completedOn })
    : [say(services, 'HEADING', { type, date, count: anchors.length, project }), ...changed].join('\n');
  return ok({
    input, project, type, date, anchors, completedOn: open.length === 0 ? completedOn : null, plan, skipped: planned.ok ? '' : planned.refusal.message,
    heading, question: `${question}${both} ${sayPlan(msg('Q_CONTINUE'))}`,
  });
}

export interface AnchorDateOutcome { anchors: number; dated: number; calculated: number; text: string }

/** R-SCH-108: writes a preview the user confirmed: the anchors, then the dates calculated, in ONE gesture of the history. */
export function applyAnchorDate(services: PlanningServices, preview: AnchorDatePreview, label?: string): Result<AnchorDateOutcome> {
  const ctx = contextOf(services);
  if (!ctx) return refused(planRefusal(services, msg('NOTHING_TO_DATE')));
  const entity = ctx.options.item.entity;
  const endField = ctx.options.item.fields.end;
  const table = services.store.table(entity);
  for (const anchor of preview.anchors) {
    const item = table.get(anchor.itemId);
    if (!item || services.store.isHidden(entity, anchor.itemId) || parseDate(item[endField]) !== anchor.oldDate) return refused(planRefusal(services, msg('STALE')));
  }
  const gesture = { label: label ?? preview.heading.split('\n')[0]!, command: ANCHOR_DATE_COMMAND };
  return services.store.group(gesture, (): Result<AnchorDateOutcome> => {
    const changed = preview.anchors.filter((anchor) => anchor.oldDate !== anchor.newDate);
    const written = changed.length === 0 ? ok(0) : services.store.tryTx(gesture, (w) => {
      // The end alone: the lead time is not adjusted, the start follows the end (unlike a date typed in a cell).
      for (const anchor of changed) w.update(entity, anchor.itemId, { [endField]: anchor.newDate });
      return changed.length;
    });
    if (!written.ok) return written;
    const applied = preview.plan && preview.plan.rows.length > 0 ? applyPlan(services, preview.plan, gesture.label) : ok({ written: 0 });
    if (!applied.ok) return applied;
    const count = preview.anchors.length + applied.value.written;
    return ok({ anchors: preview.anchors.length, dated: written.value, calculated: applied.value.written, text: say(services, 'DONE', { count, project: preview.project }) });
  });
}
