// The date calculation as use cases (R-PLN-13..22): a command computes a
// PREVIEW - the dates it would write, old and new, what it leaves out and
// why, its notes and its question - and writes nothing; `applyPlan` writes
// the dates of a preview the user confirmed in ONE gesture of the history.
// Where the Tracker asked "This calculation cannot be undone", the gesture
// here is undone like any other.
import type { Reader } from '../../domain/model/reading';
import { refusal, refused, ok, type Refusal, type Result } from '../../domain/model/records';
import type { PlanMode } from '../../domain/planning/lines';
import { msg, type PlanCode, type PlanMessage } from '../../domain/planning/messages';
import { countsOf, planAll, planLine, planProject, questionOf, type PlanOutcome } from '../../domain/planning/run';
import { labelOf } from '../../domain/planning/reading';
import { fromSerial, parseDate, type IsoDate } from '../../domain/util/dates';
import { textOf } from '../../domain/util/text';
import { lineKey, lineOf, rootIdOf } from '../../domain/work/model';
import { contextOf } from '../work/context';
import { bookOf, sayer, todaySerial, type PlanningServices } from './context';

export const PLAN_COMMAND = 'planning.update';
const LEVEL_SENTENCES: ReadonlySet<PlanCode> = new Set<PlanCode>(['Q_BOTH', 'Q_UPPER', 'Q_LOWER']);

/** What to calculate: one line (Update Line), a whole project from an anchor type, or every project (Update All). */
export interface PlanRequest {
  scope: 'line' | 'project' | 'all';
  mode: PlanMode;
  projectId?: string;
  /** Update Line: the line the command is run on, as `<level key>:<id>`; the line of the project when absent. */
  lineKey?: string;
  /** From Selected Date: the type (or, without a catalogue, the item) the dates start from. */
  anchorId?: string;
}

export interface PreviewRow {
  itemId: string;
  projectId: string;
  line: string;
  type: string;
  upper: boolean;
  oldDate: IsoDate | null;
  newDate: IsoDate;
  /** Days from the old date to the new one; null when there was none. */
  shift: number | null;
}

export interface PlanPreview {
  request: PlanRequest;
  /** What the dates start from. */
  anchor: string;
  rows: PreviewRow[];
  /** Lines left out, and projects without a date to start from (`noDate`). */
  skips: { label: string; text: string; kind: 'line' | 'noDate' | 'loop' }[];
  notes: string[];
  /** R-PLN-21: the question to confirm. */
  question: string;
  counts: { upper: number; lower: number; lines: number; projects: number };
  /** Said when there is nothing to write. */
  nothing: string;
}

export const planRefusal = (services: Pick<PlanningServices, 'i18n'>, message: PlanMessage): Refusal =>
  refusal(`PLAN_${message.code}`, sayer(services)(message), { params: message.params as Record<string, unknown> | undefined });

function outcomeOf(services: PlanningServices, request: PlanRequest, reader?: Reader): Result<{ outcome: PlanOutcome; project: string }> {
  const book = bookOf(services, reader);
  if (!book) return refused(planRefusal(services, msg('NOTHING_TO_DATE')));
  const today = todaySerial(services, book);
  const anchorId = request.anchorId ?? '';
  if (request.scope === 'all') return ok({ outcome: planAll(book, request.mode, anchorId, today), project: '' });
  const projectId = request.projectId ?? '';
  const root = book.projects.get(projectId)?.lines[0];
  const project = root ? labelOf(book, root) : projectId;
  if (request.scope === 'project') return ok({ outcome: planProject(book, projectId, anchorId, today), project });
  const lineKey = request.lineKey ?? root?.key ?? `${book.ctx.levels[0]?.key ?? ''}:${projectId}`;
  return ok({ outcome: planLine(book, projectId, lineKey, request.mode, anchorId, today), project });
}

/**
 * R-PLN-13: the request a command makes from the item the user is on: its project, its line and, for
 * From Selected Date, what the dates start from (its type; the item itself when the pack has no types).
 */
export function requestForItem(services: PlanningServices, itemId: string, scope: PlanRequest['scope'], mode: PlanMode): PlanRequest | undefined {
  const ctx = contextOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  if (!ctx || !item) return undefined;
  const line = lineOf(ctx, item);
  const typeField = ctx.options.types ? ctx.options.item.fields.type : undefined;
  return { scope, mode, projectId: rootIdOf(ctx, item), lineKey: line ? lineKey(line) : undefined, anchorId: typeField ? textOf(item[typeField]) : item.id };
}

/**
 * R-PLN-18..21: the preview of a calculation. Refused when the command as a whole cannot run (R-PLN-13..15).
 * `reader`: the writer of an open transaction, for a caller that staged dates first (R-SCH-108).
 */
export function previewPlan(services: PlanningServices, request: PlanRequest, reader?: Reader): Result<PlanPreview> {
  const read = outcomeOf(services, request, reader);
  if (!read.ok) return read;
  const { outcome } = read.value;
  const say = sayer(services);
  // A command on one line or one project is refused with its reason; Update All lists it and goes on.
  if (outcome.reason && (request.scope !== 'all' || outcome.updates.length === 0)) return refused(planRefusal(services, outcome.reason));
  const rows = outcome.updates.map((update): PreviewRow => ({
    itemId: update.itemId, projectId: update.projectId, line: update.line, type: update.type, upper: update.upper,
    oldDate: update.oldDate > 0 ? fromSerial(update.oldDate) : null, newDate: fromSerial(update.newDate)!,
    shift: update.oldDate > 0 ? update.newDate - update.oldDate : null,
  }));
  const counts = countsOf(outcome.updates);
  const levels = contextOf(services)?.levels.length ?? 1;
  const everyProject = request.scope === 'all';
  const nothingCode: PlanCode = everyProject ? 'NOTHING' : 'NOTHING_LINE';
  return ok({
    request, anchor: say(outcome.anchor), rows,
    skips: outcome.skips.map((skip) => ({ label: skip.label, text: say(skip.reason), kind: skip.kind })),
    notes: outcome.notes.map(say),
    // A pack with one level has no "upper" and "lower" dates to tell apart: the sentence that counts them is left out.
    question: questionOf(counts.upper, counts.lower, counts.lines, counts.projects, everyProject, true)
      .filter((message) => levels > 1 || !LEVEL_SENTENCES.has(message.code)).map(say).join(' '),
    counts,
    nothing: rows.length > 0 ? '' : say(msg(nothingCode, { project: read.value.project })),
  });
}

/**
 * R-PLN-20, R-PLN-22: writes the dates of a preview: the end of each item, nothing else, in one
 * gesture. Refused as a whole when a date changed since the preview (nothing is written then).
 */
export function applyPlan(services: PlanningServices, preview: PlanPreview, label?: string): Result<{ written: number }> {
  const ctx = contextOf(services);
  if (!ctx) return refused(planRefusal(services, msg('NOTHING_TO_DATE')));
  if (preview.rows.length === 0) return ok({ written: 0 });
  const entity = ctx.options.item.entity;
  const endField = ctx.options.item.fields.end;
  const table = services.store.table(entity);
  for (const row of preview.rows) {
    const item = table.get(row.itemId);
    if (!item || services.store.isHidden(entity, row.itemId) || parseDate(item[endField]) !== row.oldDate) return refused(planRefusal(services, msg('STALE')));
  }
  const say = sayer(services);
  const gesture = { label: label ?? say(msg('UPDATED', { count: preview.rows.length })), command: PLAN_COMMAND };
  const saved = services.store.tryTx(gesture, (w) => {
    for (const row of preview.rows) w.update(entity, row.itemId, { [endField]: row.newDate });
    return preview.rows.length;
  });
  return saved.ok ? ok({ written: saved.value }) : saved;
}

/** F-PLN-09: a calculation run at once, for a caller that asked its own question (another module, an import): the preview, then its dates. */
export function runPlan(services: PlanningServices, request: PlanRequest): Result<{ written: number; preview: PlanPreview }> {
  const preview = previewPlan(services, request);
  if (!preview.ok) return preview;
  const applied = applyPlan(services, preview.value);
  return applied.ok ? ok({ written: applied.value.written, preview: preview.value }) : applied;
}
