// Comments on any record, and what happened to a record: the two tabs every
// drawer gets whatever the pack. Pure: who may change a comment, what a
// comment must hold, and the changes of one record read from the history.
import { COMMENT_ENTITY } from '../model/kernel';
import type { Reader } from '../model/reading';
import { refusal, SYSTEM_FIELDS, type History, type Rec, type Refusal } from '../model/records';
import type { EntityDef } from '../model/schema';
import { fillTemplate, textOf } from '../util/text';

export const MAX_COMMENT_LENGTH = 4000;

const MESSAGES = {
  COMMENT_EMPTY: 'A comment needs a text.',
  COMMENT_TOO_LONG: 'A comment holds at most {max} characters ({length} typed).',
  COMMENT_NO_RECORD: 'The record this comment is about no longer exists.',
  COMMENT_UNKNOWN: 'This comment no longer exists.',
  COMMENT_NOT_YOURS: "Only {author} can change or remove this comment.",
} as const;

export type CommentCode = keyof typeof MESSAGES;
export const COMMENT_MESSAGES: Readonly<Record<CommentCode, string>> = MESSAGES;

export function commentRefusal(code: CommentCode, params: Record<string, string | number> = {}): Refusal {
  return refusal(code, fillTemplate(MESSAGES[code], params), { params });
}

export interface Comment {
  id: string;
  text: string;
  author: string;
  /** Instant it was written, and of its last change when it was changed since. */
  at: string;
  editedAt: string | null;
}

/** The text as kept: trimmed at both ends, line ends made alike. */
export const cleanComment = (text: unknown): string => textOf(text).replace(/\r\n?/g, '\n').trim();

/** Why a text cannot be kept as a comment; null when it can. */
export function commentProblem(text: string): Refusal | null {
  if (text === '') return commentRefusal('COMMENT_EMPTY');
  if (text.length > MAX_COMMENT_LENGTH) return commentRefusal('COMMENT_TOO_LONG', { max: MAX_COMMENT_LENGTH, length: text.length });
  return null;
}

/** A comment belongs to who wrote it: the others read it. One without an author (imported) belongs to everyone. */
export function ownershipProblem(comment: Rec, user: string): Refusal | null {
  const author = textOf(comment.author);
  return author !== '' && author !== user ? commentRefusal('COMMENT_NOT_YOURS', { author }) : null;
}

/** The comments of a record, the oldest first. */
export function commentsOf(reader: Reader, entity: string, id: string): Comment[] {
  if (!reader.entityDef(COMMENT_ENTITY)) return [];
  return reader.table(COMMENT_ENTITY).find('record', id)
    .filter((rec) => rec.entity === entity)
    .map((rec) => {
      const at = textOf(rec.createdOn);
      const edited = textOf(rec.updatedOn);
      return { id: rec.id, text: textOf(rec.text), author: textOf(rec.author) || textOf(rec.createdBy), at, editedAt: edited !== '' && edited !== at ? edited : null };
    })
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export const commentCount = (reader: Reader, entity: string, id: string): number =>
  (reader.entityDef(COMMENT_ENTITY) ? reader.table(COMMENT_ENTITY).find('record', id).filter((rec) => rec.entity === entity).length : 0);

export interface FieldChange {
  key: string;
  label: string;
  before: unknown;
  after: unknown;
}

export interface RecordEvent {
  id: string;
  /** The label of the gesture ("Indent a row", "Paste 12 cells"). */
  label: string;
  by: string;
  at: string;
  op: 'insert' | 'update' | 'remove' | 'comment';
  /** The fields the gesture changed on this record; on a creation, those it filled. */
  fields: FieldChange[];
  /** True once the gesture was undone: it is in the list of what can be redone. */
  undone: boolean;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

function changedFields(def: EntityDef | undefined, before: Rec | undefined, after: Rec | undefined): FieldChange[] {
  const out: FieldChange[] = [];
  const keys = def ? def.fields.map((field) => field.key) : Object.keys({ ...before, ...after }).filter((key) => !SYSTEM_FIELDS.includes(key));
  for (const key of keys) {
    const was = before?.[key];
    const is = after?.[key];
    if (same(was, is) || (isEmpty(was) && isEmpty(is))) continue;
    out.push({ key, label: def?.fields.find((field) => field.key === key)?.label ?? key, before: was, after: is });
  }
  return out;
}

/**
 * What happened to one record, the most recent first: the gestures of the history that wrote it
 * (applied or undone), with the fields each one changed, and the comments written on it.
 */
export function recordEvents(history: Pick<History, 'undo' | 'redo'>, def: EntityDef | undefined, entity: string, id: string, limit = 100): RecordEvent[] {
  const events: RecordEvent[] = [];
  const read = (entries: History['undo'], undone: boolean): void => {
    entries.forEach((entry, index) => {
      for (const change of entry.changes) {
        const rec = change.after ?? change.before;
        const about = change.entity === COMMENT_ENTITY && rec?.entity === entity && rec.record === id;
        if (!about && !(change.entity === entity && change.id === id)) continue;
        events.push({
          id: `${undone ? 'r' : 'u'}${index}:${change.entity}:${change.id}`, label: entry.gesture.label, by: entry.gesture.by ?? '', at: entry.gesture.at ?? '',
          op: about ? 'comment' : change.op, undone,
          fields: about ? [] : change.op === 'remove' ? [] : changedFields(def, change.before, change.after),
        });
      }
    });
  };
  read(history.undo, false);
  read(history.redo, true);
  return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
