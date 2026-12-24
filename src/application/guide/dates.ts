// The Dates step of a guide (F-SCH-23, R-CFG-43): the lead times of the open
// items of a project by type, the anchor a start date is proposed on, and the
// two gestures — give the types one lead time in this project, set a start
// date and calculate the project from it.
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import { groupLeadTimes, proposedAnchor, startCell, activitiesCell, type LeadEntry, type LeadRow } from '../../domain/guide/leads';
import { defaultLeadOf, itemsOfLine, linesUnder, statusContext, typeName, type LineRef, type WorkContext } from '../../domain/work/model';
import { isClosed } from '../../domain/work/status';
import { clean, isBlank, textOf } from '../../domain/util/text';
import type { PlanningServices } from '../planning/context';
import { runPlan } from '../planning/plan';
import { contextOf } from '../work/context';
import { massLeadTime, type MassLeadOutcome } from '../work/mass';
import { predecessorsOf } from '../work/queries';

export type DateServices = PlanningServices;

/** What the pack says of the Dates step (feature "guide", key `dates`). */
export interface DateOptions {
  /** The type a start date is proposed on when the project has it at the root level (C-CFG-45). */
  anchor?: string;
  /** What the schedule shows for an item without a date (C-CFG-46). */
  missingWord?: string;
}

function linesOf(ctx: WorkContext, projectId: string): LineRef[] {
  const root = ctx.levels[0]!;
  return [{ level: root, id: projectId }, ...ctx.levels.slice(1).flatMap((level) => linesUnder(ctx, level, projectId).map((rec) => ({ level, id: rec.id })))];
}

function openItems(ctx: WorkContext, projectId: string): { item: Rec; root: boolean }[] {
  const fields = ctx.options.item.fields;
  return linesOf(ctx, projectId).flatMap((line, index) => itemsOfLine(ctx, line).filter((item) => !isClosed(statusContext(ctx), item[fields.status])).map((item) => ({ item, root: index === 0 })));
}

/** One row per type of the open items of the project, in the order of the catalogue. */
export function leadRows(services: DateServices, projectId: string): LeadRow[] {
  const ctx = contextOf(services);
  const fields = ctx?.options.item.fields;
  if (!ctx || !fields?.type || ctx.levels.length === 0) return [];
  const types = ctx.options.types ? ctx.reader.table(ctx.options.types.entity) : undefined;
  const sortField = ctx.options.types?.fields.sort;
  const rank = (code: string): number => { const value = sortField ? types?.get(code)?.[sortField] : undefined; return typeof value === 'number' ? value : Number.MAX_SAFE_INTEGER; };
  const entries: LeadEntry[] = openItems(ctx, projectId).map(({ item, root }) => {
    const code = clean(item[fields.type!]);
    const own = fields.leadTime ? item[fields.leadTime] : undefined;
    const lead = isBlank(own) ? defaultLeadOf(ctx, item) : own;
    return {
      code, name: typeName(ctx, types?.get(code)) || code, lead: typeof lead === 'number' && lead >= 0 ? lead : -1,
      after: predecessorsOf(services, item.id).map((link) => link.label).join(', '), root, date: textOf(item[fields.end]),
    };
  });
  entries.sort((a, b) => rank(a.code) - rank(b.code));
  return groupLeadTimes(entries);
}

export interface ProjectDates { id: string; activities: string; start: string; rows: LeadRow[]; anchor: string }

/** The line of a project on the page: its open items, its start date, the anchor proposed. */
export function projectDates(services: DateServices, projectId: string, options: DateOptions = {}): ProjectDates {
  const rows = leadRows(services, projectId);
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const dated = rows.reduce((sum, row) => sum + row.dated, 0);
  return { id: projectId, activities: activitiesCell(count, dated), start: startCell(rows, options.anchor), rows, anchor: proposedAnchor(rows, options.anchor) };
}

/** "Edit lead time…": the open items of these types, in this project only; blank = back to the default of the type. */
export function setLeadTimes(services: DateServices, projectId: string, typeIds: readonly string[], leadTime: number | null): Result<MassLeadOutcome> {
  return massLeadTime(services, { projectId, typeIds, leadTime });
}

export interface StartOutcome { dated: number; calculated: number }

/**
 * "Set a start date…": the open items of the anchor type receive the date,
 * then the project is calculated from it — ONE gesture, undone as one.
 */
export function setStartDate(services: DateServices, input: { projectId: string; anchorId: string; date: string }, label = 'Set a start date'): Result<StartOutcome> {
  const ctx = contextOf(services);
  const fields = ctx?.options.item.fields;
  if (!ctx || !fields?.type) return refused({ code: 'GUIDE_NO_DATES', message: 'This workspace has no dated items.' });
  const anchor = clean(input.anchorId).toUpperCase();
  const targets = openItems(ctx, input.projectId).filter(({ item }) => clean(item[fields.type!]).toUpperCase() === anchor);
  if (targets.length === 0) return refused({ code: 'GUIDE_NO_ANCHOR', message: 'The project has no open item of this type.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return refused({ code: 'GUIDE_BAD_DATE', message: 'Type a date.' });
  const gesture = { label, command: 'guide.startDate' };
  return services.store.group(gesture, () => {
    const written = services.store.tryTx(gesture, (w) => {
      let count = 0;
      for (const { item } of targets) {
        if (textOf(item[fields.end]) === input.date) continue;
        w.update(ctx.options.item.entity, item.id, { [fields.end]: input.date });
        count += 1;
      }
      return count;
    });
    if (!written.ok) return written;
    const planned = runPlan(services, { scope: 'project', mode: 'selected', projectId: input.projectId, anchorId: targets[0]!.item[fields.type!] as string });
    // A project with nothing to calculate keeps the date it was given: the calculation refusing is not a failure of the gesture.
    return ok({ dated: written.value, calculated: planned.ok ? planned.value.written : 0 });
  });
}
