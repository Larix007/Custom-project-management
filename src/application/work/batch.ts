// Batch creation of items: the cross of lines and types, reviewed draft by
// draft, then created in ONE gesture (R-SCH-126..131). The checks of a draft
// are those of the form and of the store rules: the same functions.
import type { Rec, Refusal, Result } from '../../domain/model/records';
import { parseDate, type IsoDate } from '../../domain/util/dates';
import { readField } from '../../domain/records/validate';
import { parseNumber } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { duplicateProblem, isToCreate, verdictOf, verdictOrder, type Verdict } from '../../domain/work/batch';
import { derivedStart, parseLeadTime, resolveEntry, sameLead, type EntryResult } from '../../domain/work/dates';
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

/** R-SCH-130: what the review and the row editor show of a draft: its dates as the creation will write them. */
export interface DraftShown {
  start: string;
  end: string;
  /** The lead time that applies: the own one, else the default of the type; '' when neither reads. */
  lead: string;
  /** The deadline of the new item: its end; null while it has none ("Missing"). */
  deadline: IsoDate | null;
  /** The default lead time of the type, as a text: a blank lead time is this one again. */
  typeLead: string;
}

export interface DraftReview { draft: Draft; label: string; verdict: Verdict; problem?: Refusal; dates?: EntryResult; values?: Record<string, unknown>; shown: DraftShown }

const typedText = (value: unknown): string => (value === null || value === undefined ? '' : clean(value));

/**
 * R-SCH-130 (Sch_Batch.DraftDates): the start, the end and the lead time of a draft as the creation will
 * write them - the end resolved, the start typed when it is stored, else the end minus the lead time; a
 * draft whose dates are refused shows them as typed.
 */
export function draftShown(draft: Draft, dates: EntryResult | undefined, defaultLead: unknown): DraftShown {
  const typeLead = typedText(defaultLead);
  const typed = { start: typedText(draft.start), end: typedText(draft.end), lead: typedText(draft.leadTime) };
  if (!dates || dates.problem !== '') return { ...typed, deadline: parseDate(draft.end), typeLead };
  const start = dates.writeStart ? dates.start : derivedStart(dates.end, dates.lead, defaultLead);
  return { start: start ?? '', end: dates.end ?? '', lead: dates.lead === null ? typeLead : String(dates.lead), deadline: dates.end, typeLead };
}

/**
 * R-SCH-130 (Sch_Batch.PutEditedDates): the dates of the row editor back into the draft, as the screen shows
 * them: the end and the lead time as shown (a blank lead time is the one of the type again), the start only
 * when the user typed it - one the engine showed is the end minus the lead time, which the creation gives back.
 */
export function editedDates(shown: DraftShown, draft: Draft, typed: { start: unknown; end: unknown; leadTime: unknown }): Pick<Draft, 'start' | 'end' | 'leadTime'> {
  const startShown = isBlank(draft.start) ? shown.start : '';
  const startTyped = typedText(typed.start) !== startShown;
  return { start: startTyped && !isBlank(typed.start) ? typed.start : null, end: isBlank(typed.end) ? null : typed.end, leadTime: isBlank(typed.leadTime) ? (shown.typeLead === '' ? null : shown.typeLead) : typed.leadTime };
}

const dateProblem = (value: unknown, field: string): Refusal | null => (isBlank(value) || parseDate(value) ? null : workRefusal('WORK_DATE_UNREADABLE', { field }, { field }));

/** R-SCH-130: the dates of a draft, resolved as those of a new item of the form (the G2 arbitration). */
function draftDates(ctx: WorkContext, draft: Draft, defaultLead: unknown, closed: boolean): EntryResult {
  return resolveEntry({
    startGiven: !isBlank(draft.start), endGiven: !isBlank(draft.end), leadGiven: !sameLead(draft.leadTime, defaultLead), start: draft.start, end: draft.end,
    lead: draft.leadTime, endAtOpening: null, defaultLead, closed,
  });
}

/** R-SCH-129: the verdict of each draft, in the order given; `seen` carries the labels met. */
export function reviewDrafts(services: WorkServices, drafts: readonly Draft[], captions: Readonly<Record<string, string>> = {}): DraftReview[] {
  const ctx = contextOf(services);
  if (!ctx) return [];
  const item = ctx.options.item;
  const def = ctx.reader.entityDef(item.entity);
  // `captions`: the name a field goes by where the batch is typed, when it is not its label (the Tracker: "Forecasted Cost").
  const label = (key: string | undefined): string => captions[key ?? ''] ?? def?.fields.find((field) => field.key === key)?.label ?? key ?? '';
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
      const field = def?.fields.find((candidate) => candidate.key === key);
      if (isBlank(value)) delete values[key];
      if (problem || !def || !field || isBlank(value) || !['money', 'number', 'integer'].includes(field.kind)) continue;
      const amount = parseNumber(value);
      // What is written is what the form would write of the same entry (an amount in cents): the same reading.
      const read = amount === null ? undefined : readField(def, key, value, { lists: ctx.lists });
      if (amount === null || !read?.ok) problem = { code: 'NOT_A_NUMBER', message: `${label(key)} must be numeric.`, field: key, params: { field: label(key) } };
      else if (amount < 0) problem = workRefusal('WORK_NOT_NEGATIVE', { field: label(key), variant: key }, { field: key });
      else values[key] = read.value;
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
    return { draft, label: text, verdict: verdictOf(exists, problem !== null, draft.edited), problem: problem ?? undefined, dates, values: problem ? undefined : values, shown: draftShown(draft, dates, defaultLead) };
  });
}

/** R-SCH-128: a draft edited in the review keeps its values through Back and Next; its verdict reads "New (edited)". */
export function editDraft(draft: Draft, patch: Partial<Pick<Draft, 'status' | 'start' | 'end' | 'leadTime' | 'completedOn' | 'comments' | 'extra'>>): Draft {
  return { ...draft, ...patch, extra: { ...draft.extra, ...(patch.extra ?? {}) }, edited: true };
}

export type CommonDate = 'start' | 'end' | 'completedOn';

/**
 * R-SCH-126 (Sch_Batch.DefaultsProblem): the first of the dates of step 2 that cannot make a draft, on its
 * field, in order: the start reads; the end reads; both typed give a lead time (a start after the end, or too
 * far before it, is refused); the completion date reads.
 */
export function commonDatesProblem(services: WorkServices, common: Pick<BatchCommon, CommonDate>): { key: CommonDate; refusal: Refusal } | null {
  const ctx = contextOf(services);
  if (!ctx) return null;
  const fields = ctx.options.item.fields;
  const label = (key: string | undefined): string => ctx.reader.entityDef(ctx.options.item.entity)?.fields.find((field) => field.key === key)?.label ?? key ?? '';
  const start = dateProblem(common.start, label(fields.start));
  if (start) return { key: 'start', refusal: start };
  const end = dateProblem(common.end, label(fields.end));
  if (end) return { key: 'end', refusal: end };
  if (!isBlank(common.start) && !isBlank(common.end)) {
    const dates = resolveEntry({ startGiven: true, endGiven: true, leadGiven: false, start: common.start, end: common.end, lead: null, endAtOpening: null, defaultLead: null, closed: false });
    if (dates.problem !== '') {
      return { key: 'end', refusal: workRefusal(dates.problem, { start: label(fields.start), end: label(fields.end), lead: label(fields.leadTime) }, { field: fields.end }) };
    }
  }
  const done = dateProblem(common.completedOn, label(fields.completedOn));
  return done ? { key: 'completedOn', refusal: done } : null;
}

/** The review in the order of the wizard: the refused first, what exists last (stable). */
export const sortedReview = (reviews: readonly DraftReview[]): DraftReview[] => reviews.map((review, index) => ({ review, index }))
  .sort((a, b) => verdictOrder(a.review.verdict) - verdictOrder(b.review.verdict) || a.index - b.index).map(({ review }) => review);

export interface BatchOutcome { created: string[]; skipped: number; reviews: DraftReview[] }

/**
 * R-SCH-131: creates the drafts to create, in one gesture (one history entry). The checks are run
 * again on the whole set (safety net): a refused draft stops everything, nothing is written.
 */
export function createBatch(services: WorkServices, drafts: readonly Draft[], captions: Readonly<Record<string, string>> = {}): Result<BatchOutcome> {
  const reviews = reviewDrafts(services, drafts, captions);
  const refused = reviews.find((review) => review.verdict === 'refused');
  if (refused?.problem) return { ok: false, refusal: { ...refused.problem, message: `${refused.label}: ${refused.problem.message}` } };
  const todo = reviews.filter((review) => isToCreate(review.verdict) && review.values);
  if (todo.length === 0) return { ok: false, refusal: workRefusal('WORK_NOTHING_TO_DO') };
  const ctx = contextOf(services)!;
  return services.store.tryTx({ label: `New ${ctx.reader.entityDef(ctx.options.item.entity)?.labelPlural ?? 'items'} (${todo.length})`, command: 'work.form' }, (w) => ({
    created: todo.map((review) => w.insert(ctx.options.item.entity, review.values!).id), skipped: reviews.length - todo.length, reviews,
  }));
}
