// The form of a work item while it is typed (F-SCH-14, R-SCH-25): the three
// fields that depend on each other (start, end, lead time) follow the one
// that was just left, the lead time of the type is proposed to a new item,
// and the save goes through the arbitration of the form (saveItemForm,
// R-SCH-27). The window is generic: these functions read its entries.
import type { Rec, Result } from '../../domain/model/records';
import { isBlank } from '../../domain/util/text';
import { shownDates } from '../../domain/work/dates';
import { defaultLeadOf } from '../../domain/work/model';
import { contextOf, type WorkServices } from './context';
import { saveItemForm } from './item-form';
import { shownStart } from './store-rules';

/** What the form holds: the record edited, the entries now, those it opened with, the fields typed. */
export interface FormEntries {
  record?: Rec;
  draft: Readonly<Record<string, unknown>>;
  opening: Readonly<Record<string, unknown>>;
  typed: ReadonlySet<string>;
}

const textOf = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

/** True when the window edits the work items of the pack. */
export function isItemEntity(services: WorkServices, entity: string): boolean {
  return contextOf(services)?.options.item.entity === entity;
}

/** The fields the three dates of the form are: start, end, lead time (undefined when the pack has no such field). */
export function dateFields(services: WorkServices): { start?: string; end: string; leadTime?: string; type?: string } | undefined {
  const fields = contextOf(services)?.options.item.fields;
  return fields ? { start: fields.start, end: fields.end, leadTime: fields.leadTime, type: fields.type } : undefined;
}

/**
 * F-SCH-14: the entries that follow the field just left. A start typed computes the end (or the lead time when the
 * end is fixed), an end or a lead time typed moves the start shown; picking the type of a new item proposes its
 * default lead time while none was typed. Nothing is refused here: the save says what is wrong.
 */
export function liveDates(services: WorkServices, entries: FormEntries, changed: string): Record<string, unknown> | undefined {
  const ctx = contextOf(services);
  if (!ctx) return undefined;
  const fields = ctx.options.item.fields;
  const merged = { ...(entries.record ?? {}), ...entries.draft };
  const defaultLead = defaultLeadOf(ctx, merged);
  const draft = entries.draft;
  if (fields.type && changed === fields.type) {
    // The lead time of the type picked, while the user typed none (a new item only: an existing one keeps its own).
    if (entries.record || !fields.leadTime || entries.typed.has(fields.leadTime) || isBlank(defaultLead)) return undefined;
    const patch: Record<string, unknown> = { [fields.leadTime]: String(defaultLead) };
    return { ...patch, ...liveDates(services, { ...entries, draft: { ...draft, ...patch } }, fields.leadTime) };
  }
  const which = changed === fields.start ? 'start' : changed === fields.end ? 'end' : changed === fields.leadTime ? 'lead' : undefined;
  if (!which || !fields.start || !fields.leadTime) return undefined;
  const shown = shownDates({
    changed: which,
    startTyped: entries.typed.has(fields.start), endTyped: entries.typed.has(fields.end), leadTyped: entries.typed.has(fields.leadTime),
    startAtOpening: entries.record ? shownStart(ctx, entries.record) : null, endAtOpening: entries.record ? entries.record[fields.end] : null,
    defaultLead, start: textOf(draft[fields.start]), end: textOf(draft[fields.end]), lead: textOf(draft[fields.leadTime]),
  });
  const patch: Record<string, unknown> = {};
  if (shown.start !== textOf(draft[fields.start])) patch[fields.start] = shown.start;
  if (shown.end !== textOf(draft[fields.end])) patch[fields.end] = shown.end;
  if (shown.lead !== textOf(draft[fields.leadTime])) patch[fields.leadTime] = shown.lead;
  return Object.keys(patch).length > 0 ? patch : undefined;
}

/** The start typed in the form, which the form does not read by itself (the engine derives the field). */
export function typedStart(services: WorkServices, entries: FormEntries): Record<string, unknown> | undefined {
  const start = dateFields(services)?.start;
  if (!start || !entries.typed.has(start) || textOf(entries.draft[start]) === textOf(entries.opening[start])) return undefined;
  return { [start]: textOf(entries.draft[start]) || null };
}

/** F-SCH-12, F-SCH-13: saves the form of an item: the three dates as the form shows them, arbitrated by what was typed. */
export function saveLive(services: WorkServices, entries: FormEntries, values: Record<string, unknown>, label: string): Result<Rec> {
  const fields = dateFields(services)!;
  const shown = (key: string | undefined): unknown => (key === undefined ? undefined : key in values && key !== fields.start ? values[key] : textOf(entries.draft[key]) || null);
  const all: Record<string, unknown> = { ...values, [fields.end]: shown(fields.end) };
  if (fields.start) all[fields.start] = textOf(entries.draft[fields.start]) || null;
  if (fields.leadTime) {
    const lead = shown(fields.leadTime);
    all[fields.leadTime] = typeof lead === 'string' && /^\d+$/.test(lead) ? Number(lead) : lead;
  }
  return saveItemForm(services, {
    id: entries.record?.id, values: all, label, expectedVersion: entries.record?._v,
    typed: { start: fields.start ? entries.typed.has(fields.start) : false, end: entries.typed.has(fields.end), leadTime: fields.leadTime ? entries.typed.has(fields.leadTime) : false },
  });
}
