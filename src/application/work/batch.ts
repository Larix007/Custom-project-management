// Batch creation of items: the cross of lines and types, reviewed draft by
// draft, then created in ONE gesture (R-SCH-126..131). The checks of a draft
// are those of the form and of the store rules: the same functions.
import type { Rec, Refusal, Result } from '../../domain/model/records';
import { parseDate } from '../../domain/util/dates';
import { parseNumber } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { duplicateProblem, isToCreate, verdictOf, verdictOrder, type Verdict } from '../../domain/work/batch';
import { parseLeadTime, resolveEntry, sameLead, type EntryResult } from '../../domain/work/dates';
import { checkNewItem } from '../../domain/work/items';
import { workRefusal } from '../../domain/work/messages';
import { defaultLeadOf, itemOfType, lineChain, lineLabel, statusContext, typeName, type LineRef, type WorkContext } from '../../domain/work/model';
import { initialStatus, isClosed, resolveStatus } from '../../domain/work/status';
import { contextOf, type WorkServices } from './context';

/** What the user typed once for every draft (step 2 of the wizard). Dates stay as typed: they are resolved at creation (R-SCH-127). */
export interface BatchCommon { status?: unknown; start?: unknown; end?: unknown; completedOn?: unknown; comments?: unknown; extra?: Record<string, unknown> }

export interface Draft {
  key: string;
  line: LineRef;
  typeId: string;
  status: unknown;
  start: unknown;
  end: unknown;
  leadTime: unknown;
  completedOn: unknown;
  comments: unknown;
  extra: Record<string, unknown>;
  edited: boolean;
}

export const draftKey = (line: LineRef, typeId: string): string => `${line.id}|${typeId}`;

/** R-SCH-127: the draft of one line x type pair. */
export function buildDraft(ctx: WorkContext, line: LineRef, type: Rec, common: BatchCommon): Draft {
  const types = ctx.options.types?.fields;
  return {
    key: draftKey(line, type.id), line, typeId: type.id,
    status: isBlank(common.status) ? (types?.defaultStatus ? type[types.defaultStatus] : undefined) ?? '' : common.status,
    start: common.start ?? null, end: common.end ?? null, completedOn: common.completedOn ?? null, comments: common.comments ?? null,
    leadTime: types?.defaultLeadTime ? type[types.defaultLeadTime] ?? null : null, extra: { ...(common.extra ?? {}) }, edited: false,
  };
}

export interface DraftReview { draft: Draft; label: string; verdict: Verdict; problem?: Refusal; dates?: EntryResult; values?: Record<string, unknown> }

const dateProblem = (value: unknown, field: string): Refusal | null => (isBlank(value) || parseDate(value) ? null : workRefusal('WORK_DATE_UNREADABLE', { field }, { field }));

/** R-SCH-130: the dates of a draft, resolved as those of a new item of the form (the G2 arbitration). */
function draftDates(ctx: WorkContext, draft: Draft, defaultLead: unknown, closed: boolean): EntryResult {
  return resolveEntry({
    startGiven: !isBlank(draft.start), endGiven: !isBlank(draft.end), leadGiven: !sameLead(draft.leadTime, defaultLead), start: draft.start, end: draft.end,
    lead: draft.leadTime, endAtOpening: null, defaultLead, closed,
  });
}

/** R-SCH-129: the verdict of each draft, in the order given; `seen` carries the labels met. */
export function reviewDrafts(services: WorkServices, drafts: readonly Draft[]): DraftReview[] {
  const ctx = contextOf(services);
  if (!ctx) return [];
  const item = ctx.options.item;
  const label = (key: string | undefined): string => ctx.reader.entityDef(item.entity)?.fields.find((field) => field.key === key)?.label ?? key ?? '';
  const seen = new Set<string>();
  return drafts.map((draft): DraftReview => {
    const type = ctx.options.types ? ctx.reader.table(ctx.options.types.entity).get(draft.typeId) : undefined;
    const text = `${lineLabel(ctx, draft.line)} - ${typeName(ctx, type) || draft.typeId}`;
    const values: Record<string, unknown> = { ...draft.extra };
    for (const { level, rec } of lineChain(ctx, draft.line)) if (level.workItemField) values[level.workItemField] = rec.id;
    if (item.fields.type) values[item.fields.type] = draft.typeId;
    const exists = itemOfType(ctx, draft.line, draft.typeId, { includeDeleted: true }) !== undefined;
    const status = statusContext(ctx);
    const defaultLead = defaultLeadOf(ctx, values);
    const resolved = isBlank(draft.status) ? initialStatus(status, undefined) : resolveStatus(status, draft.status);
    let problem = duplicateProblem(seen, text) ?? checkNewItem(ctx, values)
      ?? (resolved === undefined ? workRefusal('WORK_STATUS_UNKNOWN', { status: clean(draft.status) }, { field: item.fields.status }) : null)
      ?? dateProblem(draft.start, label(item.fields.start)) ?? dateProblem(draft.end, label(item.fields.end)) ?? dateProblem(draft.completedOn, label(item.fields.completedOn))
      ?? (!isBlank(draft.leadTime) && parseLeadTime(draft.leadTime, ctx.options.maxLeadTime) === null ? workRefusal('WORK_LEAD_NOT_DAYS', { lead: label(item.fields.leadTime) }, { field: item.fields.leadTime }) : null);
    for (const [key, value] of Object.entries(draft.extra)) {
      const field = ctx.reader.entityDef(item.entity)?.fields.find((candidate) => candidate.key === key);
      if (problem || !field || isBlank(value) || !['money', 'number', 'integer'].includes(field.kind)) continue;
      const amount = parseNumber(value);
      if (amount === null) problem = { code: 'NOT_A_NUMBER', message: `${field.label} must be numeric.`, field: key };
      else if (amount < 0) problem = workRefusal('WORK_NOT_NEGATIVE', { field: field.label }, { field: key });
    }
    const closed = resolved !== undefined && isClosed(status, resolved);
    const dates = draftDates(ctx, draft, defaultLead, closed);
    if (!problem && dates.problem !== '') {
      problem = workRefusal(dates.problem, { start: label(item.fields.start), end: label(item.fields.end), lead: label(item.fields.leadTime) }, { field: item.fields.end });
    }
    if (!problem && resolved !== undefined) {
      values[item.fields.status] = resolved;
      values[item.fields.end] = dates.end;
      if (item.fields.leadTime && dates.lead !== null && !sameLead(dates.lead, defaultLead)) values[item.fields.leadTime] = dates.lead;
      // R-SCH-131: a closed item stores its start: the one typed, else end - lead time.
      if (item.fields.start && closed) values[item.fields.start] = dates.writeStart ? dates.start : dates.start ?? null;
      if (item.fields.completedOn && !isBlank(draft.completedOn)) values[item.fields.completedOn] = parseDate(draft.completedOn);
      if (item.fields.comments && !isBlank(draft.comments)) values[item.fields.comments] = clean(draft.comments);
    }
    return { draft, label: text, verdict: verdictOf(exists, problem !== null, draft.edited), problem: problem ?? undefined, dates, values: problem ? undefined : values };
  });
}

/** The review in the order of the wizard: the refused first, what exists last (stable). */
export const sortedReview = (reviews: readonly DraftReview[]): DraftReview[] => reviews.map((review, index) => ({ review, index }))
  .sort((a, b) => verdictOrder(a.review.verdict) - verdictOrder(b.review.verdict) || a.index - b.index).map(({ review }) => review);

export interface BatchOutcome { created: string[]; skipped: number; reviews: DraftReview[] }

/**
 * R-SCH-131: creates the drafts to create, in one gesture (one history entry). The checks are run
 * again on the whole set (safety net): a refused draft stops everything, nothing is written.
 */
export function createBatch(services: WorkServices, drafts: readonly Draft[]): Result<BatchOutcome> {
  const reviews = reviewDrafts(services, drafts);
  const refused = reviews.find((review) => review.verdict === 'refused');
  if (refused?.problem) return { ok: false, refusal: { ...refused.problem, message: `${refused.label}: ${refused.problem.message}` } };
  const todo = reviews.filter((review) => isToCreate(review.verdict) && review.values);
  if (todo.length === 0) return { ok: false, refusal: workRefusal('WORK_NOTHING_TO_DO') };
  const ctx = contextOf(services)!;
  return services.store.tryTx({ label: `New ${ctx.reader.entityDef(ctx.options.item.entity)?.labelPlural ?? 'items'} (${todo.length})`, command: 'work.form' }, (w) => ({
    created: todo.map((review) => w.insert(ctx.options.item.entity, review.values!).id), skipped: reviews.length - todo.length, reviews,
  }));
}
