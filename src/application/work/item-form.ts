// Saving an item from its form (R-SCH-25..27, the "G2" arbitration): the user
// edits three fields that depend on each other (start, end, lead time); what
// is written is decided from the fields the user actually typed. The store
// rules then run as on every write path: the form adds no rule of its own.
import type { Rec, Result } from '../../domain/model/records';
import { isBlank } from '../../domain/util/text';
import { resolveEntry, type EntryResult } from '../../domain/work/dates';
import { workRefusal } from '../../domain/work/messages';
import { defaultLeadOf, statusContext, type WorkContext } from '../../domain/work/model';
import { initialStatus, isClosed, resolveStatus } from '../../domain/work/status';
import { contextOf, FORM_COMMAND, type WorkServices } from './context';
import { shownStart } from './store-rules';

export interface ItemFormInput {
  /** The item edited; absent for a new one. */
  id?: string;
  /** The values of the form, the three dated fields as the form shows them. */
  values: Record<string, unknown>;
  /** The fields the user typed in this session of the form. */
  typed: { start?: boolean; end?: boolean; leadTime?: boolean };
  /** The name of the gesture in the history, when the window has its own ("Edit Activity"). */
  label?: string;
  /** The version of the item the form was opened on: a save over a newer one is refused. */
  expectedVersion?: number;
}

/** R-SCH-27: what the form would write of the three fields, or the problem; also what the form shows while typing (R-SCH-25). */
export function resolveForm(ctx: WorkContext, input: ItemFormInput, before?: Rec): EntryResult {
  const fields = ctx.options.item.fields;
  const merged = { ...(before ?? {}), ...input.values };
  const status = statusContext(ctx);
  const resolved = isBlank(merged[fields.status]) ? initialStatus(status, undefined) : resolveStatus(status, merged[fields.status]);
  const defaultLead = defaultLeadOf(ctx, merged);
  const lead = fields.leadTime ? input.values[fields.leadTime] : undefined;
  return resolveEntry({
    startGiven: input.typed.start === true && fields.start !== undefined, endGiven: input.typed.end === true,
    // A lead time is "given" when the user typed one that is not the default the form pre-filled.
    leadGiven: input.typed.leadTime === true && !isBlank(lead), leadTyped: input.typed.leadTime === true,
    start: fields.start ? input.values[fields.start] : null, end: input.values[fields.end], lead: isBlank(lead) ? (before && fields.leadTime ? before[fields.leadTime] : null) : lead,
    endAtOpening: before ? before[fields.end] : null, startAtOpening: before ? shownStart(ctx, before) : undefined, defaultLead,
    closed: resolved !== undefined && isClosed(status, resolved),
  });
}

/** F-SCH-12, F-SCH-13, R-SCH-27: creates or updates an item from its form: one gesture, one history entry. */
export function saveItemForm(services: WorkServices, input: ItemFormInput): Result<Rec> {
  const ctx = contextOf(services);
  if (!ctx) return { ok: false, refusal: workRefusal('WORK_NOTHING_TO_DO') };
  const item = ctx.options.item;
  const fields = item.fields;
  const def = ctx.reader.entityDef(item.entity);
  const label = (key: string | undefined): string => def?.fields.find((field) => field.key === key)?.label ?? key ?? '';
  const before = input.id ? ctx.reader.table(item.entity).get(input.id) : undefined;
  const dates = resolveForm(ctx, input, before);
  if (dates.problem !== '') {
    return { ok: false, refusal: workRefusal(dates.problem, { start: label(fields.start), end: label(fields.end), lead: label(fields.leadTime) }, { field: input.typed.start ? fields.start : fields.end }) };
  }
  const values: Record<string, unknown> = { ...input.values, [fields.end]: dates.end };
  if (fields.leadTime) values[fields.leadTime] = dates.lead;
  // Only a closed item stores the start typed; an open one derives it (R-SCH-24).
  if (fields.start) { if (dates.writeStart) values[fields.start] = dates.start; else delete values[fields.start]; }
  const saved = services.store.tryTx({ label: input.label ?? `${before ? 'Edit' : 'New'} ${def?.label ?? 'item'}`, command: FORM_COMMAND }, (w) => {
    if (before) { w.update(item.entity, before.id, values, { expectedVersion: input.expectedVersion }); return before.id; }
    return w.insert(item.entity, values).id;
  });
  // Read after the commit: the derived fields (the start) are computed when the transaction closes.
  return saved.ok ? { ok: true, value: services.store.table(item.entity).get(saved.value)! } : saved;
}
