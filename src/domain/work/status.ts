// The status workflow of work items, driven by the semantic roles of the
// status list (architecture § 4, principle 2): a rule asks "is it closed?",
// never "is it COMPLETED?". What a change of status or of end date entails for
// the item itself is decided here; what it entails for other records
// (sub-items) is in cascade.ts.
import type { ListLookup } from '../model/reading';
import type { Rec } from '../model/records';
import { sameValue } from '../data/values';
import { clean, isBlank } from '../util/text';
import type { IsoDate } from '../util/dates';

export interface StatusContext {
  lists: ListLookup;
  /** Id of the status list. */
  list: string;
}

/** R-SCH-81: a closing status carries the role `closed` (done or cancelled). */
export function isClosed(ctx: StatusContext, status: unknown): boolean {
  return ctx.lists.hasRole(ctx.list, status, 'closed');
}

export function isCancelled(ctx: StatusContext, status: unknown): boolean {
  return ctx.lists.hasRole(ctx.list, status, 'cancelled');
}

export function isDone(ctx: StatusContext, status: unknown): boolean {
  return ctx.lists.hasRole(ctx.list, status, 'done');
}

export function isBlocked(ctx: StatusContext, status: unknown): boolean {
  return ctx.lists.hasRole(ctx.list, status, 'blocked');
}

/** R-SCH-81: the list's own spelling of a status (case, blanks and historical spellings aside). */
export function resolveStatus(ctx: StatusContext, value: unknown): string | undefined {
  return ctx.lists.resolve(ctx.list, value);
}

/** C-SCH-05: the status of a new item when its type gives none. */
export function defaultStatus(ctx: StatusContext): string {
  return (ctx.lists.withRole(ctx.list, 'default')[0] ?? ctx.lists.values(ctx.list)[0])?.value ?? '';
}

/** C-SCH-04: the status a closed item takes when it is reopened. */
export function reopenStatus(ctx: StatusContext): string {
  return ctx.lists.withRole(ctx.list, 'reopen-target')[0]?.value ?? defaultStatus(ctx);
}

/** R-SCH-87: the default status of the type when it is one of the list, else the default of the list. */
export function initialStatus(ctx: StatusContext, typeDefault: unknown): string {
  return resolveStatus(ctx, typeDefault) ?? defaultStatus(ctx);
}

/** R-SCH-102: the closing status a sub-item takes with its parent: done with done, cancelled with cancelled. */
export function closingLike(ctx: StatusContext, parentStatus: unknown): string | undefined {
  const role = isCancelled(ctx, parentStatus) ? 'cancelled' : 'done';
  return (ctx.lists.withRole(ctx.list, role).find((value) => value.roles.includes('closed')) ?? ctx.lists.withRole(ctx.list, 'closed')[0])?.value;
}

/** The first status that says "done": what a parent takes when all its sub-items are done. */
export function doneStatus(ctx: StatusContext): string | undefined {
  return ctx.lists.withRole(ctx.list, 'done')[0]?.value;
}

export interface SelfFields {
  status: string;
  end?: string;
  completedOn?: string;
  cancelReason?: string;
  cancelledBy?: string;
  cancelledOn?: string;
}

export interface SelfEffectInput {
  ctx: StatusContext;
  fields: SelfFields;
  before: Rec | undefined;
  after: Rec;
  today: IsoDate;
  user: string;
  /** Which closing statuses stamp the completion date: all of them (items) or only "done" (R-SCH-101). */
  stamps: 'closed' | 'done';
  /** R-SCH-90: an end date written on a closed record reopens it. */
  endDateReopens: boolean;
}

/**
 * R-SCH-88..90: what a write entails for the record itself. Returns the fields to set.
 * - a closing status stamps the completion date when it is empty, never over a date;
 * - any status but a cancellation clears the justification, its author and its date;
 * - a justification that changes is trimmed and signed; emptied, the three fields are cleared;
 * - an end date written on a closed record reopens it and keeps its completion date.
 */
export function selfEffects(input: SelfEffectInput): Record<string, unknown> {
  const { ctx, fields, before, after } = input;
  const out: Record<string, unknown> = {};
  const read = (field: string | undefined): unknown => (field ? (field in out ? out[field] : after[field]) : undefined);
  const set = (field: string | undefined, value: unknown): void => { if (field && !sameValue(after[field], value)) out[field] = value; };

  const canonical = resolveStatus(ctx, after[fields.status]);
  if (canonical !== undefined) set(fields.status, canonical);
  else if (isBlank(after[fields.status])) set(fields.status, defaultStatus(ctx));

  const statusChanged = !before || !sameValue(before[fields.status], after[fields.status]);
  const endChanged = fields.end !== undefined && before !== undefined && !sameValue(before[fields.end], after[fields.end]);
  if (input.endDateReopens && endChanged && !statusChanged && !isBlank(after[fields.end!]) && isClosed(ctx, read(fields.status))) {
    set(fields.status, reopenStatus(ctx));
  }

  const status = read(fields.status);
  const stamping = input.stamps === 'done' ? isDone(ctx, status) : isClosed(ctx, status);
  if (stamping && isBlank(after[fields.completedOn ?? ''])) set(fields.completedOn, input.today);

  if (fields.cancelReason) {
    if (!isCancelled(ctx, status)) {
      set(fields.cancelReason, null);
      set(fields.cancelledBy, null);
      set(fields.cancelledOn, null);
    } else {
      const text = clean(after[fields.cancelReason]);
      const previous = before && isCancelled(ctx, before[fields.status]) ? clean(before[fields.cancelReason]) : '';
      if (text === '') {
        set(fields.cancelReason, null);
        set(fields.cancelledBy, null);
        set(fields.cancelledOn, null);
      } else if (text !== previous) {
        set(fields.cancelReason, text);
        set(fields.cancelledBy, input.user);
        set(fields.cancelledOn, input.today);
      } else {
        set(fields.cancelReason, text);
      }
    }
  }
  return out;
}

/** True when the write moves the record from an open status to a closing one (R-SCH-88, the transition). */
export function isClosingTransition(ctx: StatusContext, statusField: string, before: Rec | undefined, after: Rec): boolean {
  return isClosed(ctx, after[statusField]) && (!before || !isClosed(ctx, before[statusField]));
}

/** True when the write moves the record from a closing status back to an open one. */
export function isReopening(ctx: StatusContext, statusField: string, before: Rec | undefined, after: Rec): boolean {
  return before !== undefined && isClosed(ctx, before[statusField]) && !isClosed(ctx, after[statusField]);
}
