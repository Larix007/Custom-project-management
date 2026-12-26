// The change of level of a type (port of the pure parts of Dom_LevelChange and
// Dom_LevelConvert): what the items of the old level become. Merge = the items
// of the lower lines become ONE item of the upper line; split = the item of
// the upper line is copied on each open lower line. Statuses are read by
// their semantic roles; dates are ISO days.
import { parseDate, type IsoDate } from '../util/dates';
import { clean, isBlank } from '../util/text';
import { defaultStatus, doneStatus, isBlocked, isCancelled, isDone, resolveStatus, type StatusContext } from './status';

export const NOTE_HEAD = 'Change of level';
export const MAX_NOTE_COMMENTS = 30000;
/** What the capped comments of a merge end with; a pack says it in its words (`levelChange.noteOverflow`). */
export const NOTE_OVERFLOW = '(more comments: on the deleted items)';

export interface MergeMember { status: unknown; start?: unknown; end?: unknown; completedOn?: unknown; cancelledOn?: unknown }

const day = (value: unknown): IsoDate | null => (isBlank(value) ? null : parseDate(value));
const later = (a: IsoDate | null, b: IsoDate | null): IsoDate | null => (b !== null && (a === null || b > a) ? b : a);
const earlier = (a: IsoDate | null, b: IsoDate | null): IsoDate | null => (b !== null && (a === null || b < a) ? b : a);

/**
 * R-SCH-55: the status of the merged item, the cancelled ones aside: blocked if one is, else the
 * most advanced open status (an empty or unknown status reads as the default one), else done;
 * cancelled only when all are; the default when there is none.
 */
export function mergedStatus(ctx: StatusContext, statuses: readonly unknown[]): string {
  const initial = defaultStatus(ctx);
  const order = ctx.lists.values(ctx.list).map((value) => value.value);
  let counted = 0;
  let blocked: string | undefined;
  let open: string | undefined;
  for (const status of statuses) {
    if (isCancelled(ctx, status)) continue;
    counted++;
    const value = resolveStatus(ctx, status) ?? initial;
    if (isDone(ctx, value)) continue;
    if (isBlocked(ctx, value)) blocked = value;
    else if (open === undefined || order.indexOf(value) > order.indexOf(open)) open = value;
  }
  if (statuses.length === 0) return initial;
  if (counted === 0) return ctx.lists.withRole(ctx.list, 'cancelled')[0]?.value ?? initial;
  return blocked ?? open ?? doneStatus(ctx) ?? initial;
}

export interface MergedStep { state: 'open' | 'done' | 'cancelled'; end: IsoDate | null; completedOn: IsoDate | null; cancelledOn: IsoDate | null }

/** R-SCH-55: the latest end of those not cancelled (a done one without end: its completion), and what closes the step. */
export function mergedStep(ctx: StatusContext, members: readonly MergeMember[]): MergedStep {
  let counted = 0;
  let allDone = true;
  let latest: IsoDate | null = null;
  let latestDone: IsoDate | null = null;
  let latestCancelled: IsoDate | null = null;
  let cancelledOn: IsoDate | null = null;
  for (const member of members) {
    let own = day(member.end);
    if (isCancelled(ctx, member.status)) {
      latestCancelled = later(latestCancelled, own);
      cancelledOn = later(cancelledOn, day(member.cancelledOn));
      continue;
    }
    counted++;
    if (isDone(ctx, member.status)) {
      const completed = day(member.completedOn);
      if (completed) { own ??= completed; latestDone = later(latestDone, completed); } else latestDone = later(latestDone, own);
    } else allDone = false;
    latest = later(latest, own);
  }
  if (counted === 0) return members.length === 0 ? { state: 'open', end: null, completedOn: null, cancelledOn: null } : { state: 'cancelled', end: latestCancelled, completedOn: null, cancelledOn };
  return allDone ? { state: 'done', end: latest, completedOn: latestDone ?? latest, cancelledOn: null } : { state: 'open', end: latest, completedOn: null, cancelledOn: null };
}

/** R-SCH-55: the earliest start of those not cancelled; of all when all are cancelled. */
export function mergedStart(ctx: StatusContext, members: readonly MergeMember[]): IsoDate | null {
  let living = 0;
  let ofLiving: IsoDate | null = null;
  let ofAll: IsoDate | null = null;
  for (const member of members) {
    const cancelled = isCancelled(ctx, member.status);
    if (!cancelled) living++;
    ofAll = earlier(ofAll, day(member.start));
    if (!cancelled) ofLiving = earlier(ofLiving, day(member.start));
  }
  return living === 0 ? ofAll : ofLiving;
}

export interface MergedDates { status: string; start: IsoDate | null; end: IsoDate | null; completedOn: IsoDate | null; cancelledOn: IsoDate | null }

/** R-SCH-55: status and dates of the merged item. */
export function mergedDates(ctx: StatusContext, members: readonly MergeMember[]): MergedDates {
  const step = mergedStep(ctx, members);
  const status = mergedStatus(ctx, members.map((member) => member.status));
  return {
    status, start: mergedStart(ctx, members), end: step.end,
    completedOn: isDone(ctx, status) ? step.completedOn : null, cancelledOn: isCancelled(ctx, status) ? step.cancelledOn : null,
  };
}

function headHolds(head: string, comment: string): boolean {
  if (head === '') return false;
  if (comment.includes('\n')) return head.toLowerCase().includes(comment.toLowerCase());
  const wanted = comment.toLowerCase();
  return head.replace(/\r/g, '').split('\n').some((line) => {
    const one = line.trim().toLowerCase();
    return one === wanted || (one.length > wanted.length + 2 && one.endsWith(`: ${wanted}`));
  });
}

/**
 * R-SCH-55: the comments of the merged item: its own first, then one line per comment of the
 * members, "<line>: <comment>"; the same comment carried by several lines comes once; blank ones
 * and those already there are left out; capped, the last line saying so.
 */
export function mergedComments(head: unknown, members: readonly { label: string; comments: unknown }[], max = MAX_NOTE_COMMENTS, overflow = NOTE_OVERFLOW): string {
  let result = isBlank(head) ? '' : String(head).trim();
  const texts = new Map<string, { comment: string; labels: string[] }>();
  for (const member of members) {
    const comment = isBlank(member.comments) ? '' : String(member.comments).trim();
    if (comment === '' || headHolds(result, comment)) continue;
    const entry = texts.get(comment.toLowerCase()) ?? { comment, labels: [] };
    const label = clean(member.label);
    if (label !== '' && !entry.labels.some((known) => known.toLowerCase() === label.toLowerCase())) entry.labels.push(label);
    texts.set(comment.toLowerCase(), entry);
  }
  for (const entry of texts.values()) {
    const line = entry.labels.length > 0 ? `${entry.labels.join(', ')}: ${entry.comment}` : entry.comment;
    if (result.length + 1 + line.length + 1 + overflow.length > max) { result += (result === '' ? '' : '\n') + overflow; break; }
    result += (result === '' ? '' : '\n') + line;
  }
  return result;
}

/** R-SCH-56: equal parts in whole cents that add up to the total: the remainder on the last one. */
export function equalParts(total: number, count: number): number[] {
  if (count <= 0) return [];
  const part = Math.trunc(total / count);
  return Array.from({ length: count }, (_, index) => (index === count - 1 ? total - part * (count - 1) : part));
}

/** R-SCH-55: amounts add up when every non-zero one shares the same values of the fields named. */
export function amountsAddUp(members: readonly { amount: number; same: readonly unknown[] }[]): boolean {
  const withAmount = members.filter((member) => member.amount !== 0);
  return withAmount.every((member) => member.same.every((value, index) => clean(value).toLowerCase() === clean(withAmount[0]!.same[index]).toLowerCase()));
}

const convertedHead = (head: string): string => `${head}: converted to `;

/** R-SCH-58: the note a converted (deleted) item ends with. */
export const convertedNote = (goneTo: string, head = NOTE_HEAD): string => `${convertedHead(head)}${goneTo}.`;

/** R-SCH-58: the comments END with the conversion note: the item was deleted by a conversion, a reverse one may restore it. */
export function deletedByConversion(comments: unknown, head = NOTE_HEAD): boolean {
  const text = isBlank(comments) ? '' : String(comments);
  const at = text.lastIndexOf(convertedHead(head));
  if (at < 0 || text.indexOf(' | ', at) >= 0 || text.indexOf('\n', at) >= 0) return false;
  return at === 0 || text.slice(Math.max(0, at - 3), at) === ' | ' || text[at - 1] === '\n';
}

/** R-SCH-58: the note of a cancelled item that a merge reopens. */
export function reopenedNote(cancelledOn: unknown, cancelledBy: unknown, justification: unknown, head = NOTE_HEAD): string {
  const on = day(cancelledOn);
  return `${head}: reopened; it was Cancelled${on ? ` on ${on}` : ''}${isBlank(cancelledBy) ? '' : ` by ${clean(cancelledBy)}`}${isBlank(justification) ? '' : `: ${clean(justification)}`}.`;
}

/** The comments with a note added at their end, within the cap. */
export function commentsWithNote(current: unknown, note: string, max = MAX_NOTE_COMMENTS): string {
  const text = isBlank(current) ? '' : String(current).trim();
  if (text === '') return note.slice(0, max);
  const room = max - note.length - 3;
  return `${room < text.length ? text.slice(0, Math.max(0, room)) : text} | ${note}`;
}

export type LevelChoice = 'convert' | 'delete' | 'leave';

/** R-SCH-53: a change is asked about only when the level changes or when items still live on the other level. */
export const needsQuestion = (levelChanges: boolean, offLevelItems: number): boolean => levelChanges || offLevelItems > 0;

/** R-SCH-54: the entry of the log of a deletion by change of level. */
export function levelChangeLog(typeName: string, oldLevel: string, newLevel: string, deleted: number, perProject: readonly string[]): string {
  return `Type '${typeName}' moved from ${oldLevel} to ${newLevel}: ${deleted} item(s) on the ${oldLevel} lines deleted (Restore Deleted brings them back)${perProject.length > 0 ? `; by project: ${perProject.join(', ')}` : ''}.`;
}
