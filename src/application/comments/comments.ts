// The comments of a record as the application writes them: each comment
// added, changed or removed is one gesture of the history, undone like any
// other. The comment names its record by entity and id: any kind of record
// of any pack can be commented, nothing is declared for it.
import { cleanComment, commentProblem, commentRefusal, commentsOf, ownershipProblem, recordEvents, type Comment, type RecordEvent } from '../../domain/comments/comments';
import { COMMENT_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import type { KernelServices } from '../ports/services';
import { createRecord, deleteRecords, updateRecord } from '../records/actions';

export type CommentServices = Pick<KernelServices, 'store' | 'user'>;

export const COMMENT_COMMANDS = { add: 'comment.add', edit: 'comment.edit', remove: 'comment.remove' } as const;

export const recordComments = (services: Pick<KernelServices, 'store'>, entity: string, id: string): Comment[] => commentsOf(services.store, entity, id);

/** What happened to a record: its changes in the history and its comments, the most recent first. */
export function recordHistory(services: Pick<KernelServices, 'store'>, entity: string, id: string, limit?: number): RecordEvent[] {
  return recordEvents(services.store.exportHistory(), services.store.entityDef(entity), entity, id, limit);
}

/** Adds a comment on a record, signed by the current user. */
export function addComment(services: CommentServices, entity: string, id: string, text: unknown, label: string): Result<Rec> {
  const clean = cleanComment(text);
  const problem = commentProblem(clean);
  if (problem) return refused(problem);
  if (!services.store.entityDef(entity) || !services.store.table(entity).get(id)) return refused(commentRefusal('COMMENT_NO_RECORD'));
  return createRecord(services.store, COMMENT_ENTITY, { entity, record: id, text: clean, author: services.user() }, { label, command: COMMENT_COMMANDS.add, coalesce: false });
}

function owned(services: CommentServices, commentId: string): Result<Rec> {
  const comment = services.store.table(COMMENT_ENTITY).get(commentId);
  if (!comment) return refused(commentRefusal('COMMENT_UNKNOWN'));
  const problem = ownershipProblem(comment, services.user());
  return problem ? refused(problem) : ok(comment);
}

/** Changes the text of a comment; only its author may. */
export function editComment(services: CommentServices, commentId: string, text: unknown, label: string): Result<Rec> {
  const comment = owned(services, commentId);
  if (!comment.ok) return comment;
  const clean = cleanComment(text);
  const problem = commentProblem(clean);
  if (problem) return refused(problem);
  if (clean === comment.value.text) return comment;
  return updateRecord(services.store, COMMENT_ENTITY, commentId, { text: clean }, { gesture: { label, command: COMMENT_COMMANDS.edit, coalesce: false } });
}

/** Removes a comment; only its author may. Undo brings it back. */
export function removeComment(services: CommentServices, commentId: string, label: string): Result<true> {
  const comment = owned(services, commentId);
  if (!comment.ok) return refused(comment.refusal);
  const removed = deleteRecords(services.store, COMMENT_ENTITY, [commentId], { label, command: COMMENT_COMMANDS.remove, coalesce: false });
  return removed.ok ? ok(true) : refused(removed.refusal);
}
