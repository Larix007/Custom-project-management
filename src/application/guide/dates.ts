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
import { applyAnchorDate, previewAnchorDate } from '../planning/anchor-date';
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

/**
 * R-CFG-43 (Set_GuideDates.NamesOf, Tst_Guide.TestLeadTimes LT_AFTER): "Name, Name" - the TYPES an item comes after, each by
 * its name: its own predecessors, else those of its type. A row stands for every line of the project, so it never names the
 * item of one line; the step an item only follows for want of a predecessor (the first of the line, the order of the
 * columns) is not one it was given, and is not named. Without a catalogue of types, the items it names itself.
 */
function afterNames(ctx: WorkContext, services: DateServices, itemId: string): string {
  const names = predecessorsOf(services, itemId).filter((link) => link.source !== 'first' && link.source !== 'order')
    .map((link) => (link.type ? typeName(ctx, link.type) : link.label)).filter((name) => name !== '');
  return [...new Set(names)].join(', ');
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
      after: afterNames(ctx, services, item.id), root, date: textOf(item[fields.end]),
    };
  });
  entries.sort((a, b) => rank(a.code) - rank(b.code));
  return groupLeadTimes(entries);
}

export interface ProjectDates {
  id: string; activities: string; start: string; rows: LeadRow[]; anchor: string;
  /** The types a start date can be set on: those of the open items, and the anchor of the pack even when its step is completed (R-SCH-108: its date is kept). */
  anchors: { value: string; label: string }[];
}

/** The line of a project on the page: its open items, its start date, the anchor proposed. */
export function projectDates(services: DateServices, projectId: string, options: DateOptions = {}): ProjectDates {
  const rows = leadRows(services, projectId);
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const dated = rows.reduce((sum, row) => sum + row.dated, 0);
  const anchors = rows.map((row) => ({ value: row.code, label: row.name }));
  const ctx = contextOf(services);
  const packAnchor = options.anchor && ctx?.options.types ? ctx.reader.table(ctx.options.types.entity).get(options.anchor) : undefined;
  if (ctx && packAnchor && !anchors.some((choice) => choice.value === packAnchor.id)) anchors.push({ value: packAnchor.id, label: typeName(ctx, packAnchor) });
  return { id: projectId, activities: activitiesCell(count, dated), start: startCell(rows, options.anchor), rows, anchor: proposedAnchor(rows, options.anchor), anchors };
}

/** "Edit lead time…": the open items of these types, in this project only; blank = back to the default of the type. */
export function setLeadTimes(services: DateServices, projectId: string, typeIds: readonly string[], leadTime: number | null, label?: string): Result<MassLeadOutcome> {
  return massLeadTime(services, { projectId, typeIds, leadTime, label });
}

export interface StartOutcome { dated: number; calculated: number }

/**
 * "Set a start date…" run at once, for a caller that asked its own question (R-SCH-108): the open
 * items of the anchor type receive the date — or the project starts from its completed step, whose
 * date is kept — then the project is calculated from it: ONE gesture, undone as one.
 */
export function setStartDate(services: DateServices, input: { projectId: string; anchorId: string; date: string }, label = 'Set a start date'): Result<StartOutcome> {
  const ctx = contextOf(services);
  const fields = ctx?.options.item.fields;
  if (!ctx || !fields?.type) return refused({ code: 'GUIDE_NO_DATES', message: 'This workspace has no dated items.' });
  const anchor = clean(input.anchorId).toUpperCase();
  const known = ctx.options.types ? ctx.reader.table(ctx.options.types.entity).all().some((type) => type.id.toUpperCase() === anchor) : false;
  if (!known) return refused({ code: 'GUIDE_NO_ANCHOR', message: 'The project has no open item of this type.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return refused({ code: 'GUIDE_BAD_DATE', message: 'Type a date.' });
  const preview = previewAnchorDate(services, input);
  if (!preview.ok) return preview;
  const applied = applyAnchorDate(services, preview.value, label);
  return applied.ok ? ok({ dated: applied.value.dated, calculated: applied.value.calculated }) : applied;
}
