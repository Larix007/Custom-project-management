// Two tabs every drawer of a record gets, whatever the pack: its comments
// (written, changed and removed like any record, hence undone like any
// gesture) and its history (what each gesture of the history changed on it).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { addComment, editComment, recordComments, recordHistory, removeComment } from '../../../application/comments/comments';
import { commentCount, type Comment, type FieldChange } from '../../../domain/comments/comments';
import { COMMENT_ENTITY } from '../../../domain/model/kernel';
import type { FieldDef } from '../../../domain/model/schema';
import { formatValue, recordTitle } from '../../../domain/records';
import { Button, IconButton } from '../../kit/Button';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import type { RecordPanelProps } from '../../shell/plugins';

/** Any record can be commented, except what the application keeps for itself (settings, saved views, the comments). */
export function canComment(app: App, entity: string): boolean {
  const def = app.ws.store.entityDef(entity);
  return def !== undefined && def.class !== 'system' && entity !== COMMENT_ENTITY;
}

export const countComments = (app: App, entity: string, id: string): number | undefined => commentCount(app.ws.store, entity, id) || undefined;

const stamp = (app: App, at: string): string => app.formats().date(at.replace('T', ' ').replace(/(:\d\d)(:\d\d)?(\.\d+)?Z$/, '$1'));

function titleOf(app: App, entity: string, id: string): string {
  const def = app.ws.store.entityDef(entity);
  const rec = app.ws.store.table(entity).get(id);
  return def && rec ? recordTitle(def, rec) : id;
}

export function CommentsPanel({ entity, id }: RecordPanelProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [problem, setProblem] = useState('');
  const comments = recordComments(app.ws, entity, id);
  const readOnly = app.ws.store.readOnly().on;
  const me = app.ws.user();
  const title = titleOf(app, entity, id);
  const done = (result: { ok: true } | { ok: false; refusal: Parameters<App['say']>[0] }, then: () => void): void => {
    if (!result.ok) return setProblem(app.say(result.refusal));
    setProblem('');
    then();
  };
  const add = (): void => done(addComment(app.ws, entity, id, draft, t('comments.gesture.add', { title })), () => setDraft(''));
  const save = (): void => {
    if (editing) done(editComment(app.ws, editing.id, editing.text, t('comments.gesture.edit', { title })), () => setEditing(null));
  };
  const remove = (comment: Comment): void => done(removeComment(app.ws, comment.id, t('comments.gesture.remove', { title })), () => undefined);
  const onKey = (action: () => void) => (event: KeyboardEvent): void => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); action(); }
  };
  return (
    <div class="comments" data-testid="comments-panel">
      {comments.length === 0 ? <p class="comments__empty">{t('comments.none')}</p> : (
        <ol class="comments__list">
          {comments.map((comment) => (
            <li key={comment.id} class="comments__item" data-testid="comment">
              <div class="comments__head">
                <span class="comments__author">{comment.author}</span>
                <span class="muted">{stamp(app, comment.at)}</span>
                {comment.editedAt ? <span class="muted">· {t('comments.edited', { date: stamp(app, comment.editedAt) })}</span> : null}
                {!readOnly && comment.author === me && editing?.id !== comment.id ? (
                  <span class="comments__actions">
                    <IconButton size="sm" icon="edit" label={t('comments.edit')} onClick={() => { setEditing({ id: comment.id, text: comment.text }); setProblem(''); }} data-testid="comment-edit" />
                    <IconButton size="sm" icon="trash" label={t('comments.remove')} onClick={() => remove(comment)} data-testid="comment-remove" />
                  </span>
                ) : null}
              </div>
              {editing?.id === comment.id ? (
                <div class="comments__form">
                  <textarea
                    class="input comments__input" rows={3} value={editing.text} aria-label={t('comments.edit')} data-testid="comment-edit-input"
                    onInput={(event) => setEditing({ id: comment.id, text: event.currentTarget.value })} onKeyDown={onKey(save)}
                  />
                  <div class="comments__buttons">
                    <Button size="sm" variant="secondary" onClick={() => { setEditing(null); setProblem(''); }}>{t('common.cancel')}</Button>
                    <Button size="sm" variant="primary" onClick={save} data-testid="comment-save">{t('comments.save')}</Button>
                  </div>
                </div>
              ) : <p class="comments__text">{comment.text}</p>}
            </li>
          ))}
        </ol>
      )}
      {readOnly ? null : (
        <div class="comments__form">
          <textarea
            class="input comments__input" rows={3} value={draft} placeholder={t('comments.placeholder')} aria-label={t('comments.placeholder')} data-testid="comment-input"
            onInput={(event) => { setDraft(event.currentTarget.value); setProblem(''); }} onKeyDown={onKey(add)}
          />
          <div class="comments__buttons">
            <Button size="sm" variant="primary" onClick={add} disabled={draft.trim() === ''} data-testid="comment-add">{t('comments.add')}</Button>
          </div>
        </div>
      )}
      {problem ? <p class="field__error" role="alert" data-testid="comment-problem">{problem}</p> : null}
    </div>
  );
}

export function HistoryPanel({ entity, id }: RecordPanelProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const events = recordHistory(app.ws, entity, id, 100);
  const def = app.ws.store.entityDef(entity);
  const formats = app.formats();
  const shown = (change: FieldChange, value: unknown): string => {
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) return t('comments.history.empty');
    const field: FieldDef | undefined = def?.fields.find((candidate) => candidate.key === change.key);
    if (!field) return String(value);
    if (field.kind === 'ref') return app.refLabel(field, String(value));
    if (field.kind === 'multiref') return (Array.isArray(value) ? value : [value]).map((one) => app.refLabel(field, String(one))).join('; ');
    return formatValue(field, value, { lists: app.ws.lists, kinds: (kind) => app.plugins.fieldKinds.get(kind), group: formats.group, decimal: formats.decimal, date: formats.date, yes: t('kit.yes'), no: t('kit.no') });
  };
  if (events.length === 0) return <p class="comments__empty" data-testid="record-history">{t('comments.history.none')}</p>;
  return (
    <div class="comments" data-testid="record-history">
      <ol class="comments__list">
        {events.map((event) => (
          <li key={event.id} class={`comments__item${event.undone ? ' comments__item--undone' : ''}`} data-testid="record-event" data-op={event.op}>
            <div class="comments__head">
              <span class="comments__author">{t(`comments.history.${event.op}`)}</span>
              <span>{event.label}</span>
              {event.undone ? <span class="muted">({t('comments.history.undone')})</span> : null}
            </div>
            <div class="muted">{[event.by, event.at ? stamp(app, event.at) : ''].filter(Boolean).join(' · ')}</div>
            {event.fields.length > 0 ? (
              <ul class="comments__changes">
                {event.fields.map((change) => (
                  <li key={change.key}>
                    <span class="comments__field">{change.label}</span>{' '}
                    {event.op === 'update' ? <><span class="comments__before">{shown(change, change.before)}</span> → </> : null}
                    <span class="comments__after">{shown(change, change.after)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      <button type="button" class="widget__more" onClick={() => void app.run('history.open')}>{t('comments.history.open')}</button>
    </div>
  );
}
