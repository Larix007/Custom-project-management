// The help panel: a drawer beside the page (the page stays usable), with a
// search box, the contents of the guide by section, the topic read and its
// links. A topic is rewritten in place — the title and the text of the
// language shown — and comes back to the delivered text in one click; a topic
// of the user's own is added the same way. Every change is one history entry.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { helpOf, newTopicId, restoreTopicText, saveTopicText, type HelpGestureTexts } from '../../../application/help';
import { parseMarkdown, searchHelp, type Help, type HelpTopic } from '../../../domain/help';
import { Button, IconButton } from '../../kit/Button';
import { Drawer } from '../../kit/Drawer';
import { EmptyState } from '../../kit/EmptyState';
import { SearchInput } from '../../kit/inputs';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { Markdown, type MarkdownLinks } from './Markdown';
import { helpPanelOf, type HelpEditing, type HelpPanelValue } from './panel-state';

function usePanel(app: App): HelpPanelValue {
  const state = helpPanelOf(app);
  const [, redraw] = useState(0);
  useEffect(() => state.subscribe(() => redraw((count) => count + 1)), [state]);
  return state.get();
}

function gestureTexts(app: App): HelpGestureTexts {
  const { t } = app;
  // The title is put in by the use case: the placeholder is handed over as it is.
  const keep = { title: '{title}' };
  return { edit: t('help.gesture.edit', keep), restore: t('help.gesture.restore', keep), add: t('help.gesture.add', keep), remove: t('help.gesture.remove', keep), needTitle: t('help.edit.needTitle') };
}

function Contents({ help, open }: { help: Help; open(id: string): void }): JSX.Element {
  const app = useApp();
  return (
    <nav aria-label={app.t('help.contents')} data-testid="help-contents">
      {help.sections.map((section) => (
        <div key={section.id}>
          {section.title !== '' ? <div class="help__section">{section.title}</div> : null}
          <ul class="help__list">
            {section.topics.map((topic) => (
              <li key={topic.id}>
                <button type="button" class="help__item" data-help-topic={topic.id} onClick={() => open(topic.id)}>
                  <span class="help__item-title">{topic.title}</span>
                  {topic.custom ? <span class="help__tag">{app.t(topic.added ? 'help.added' : 'help.custom')}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Editor({ editing, links, onChange, onSave, onCancel }: {
  editing: HelpEditing; links: MarkdownLinks; onChange(next: HelpEditing): void; onSave(): void; onCancel(): void;
}): JSX.Element {
  const app = useApp();
  const { t } = app;
  const preview = useMemo(() => parseMarkdown(editing.body), [editing.body]);
  return (
    <form
      class="help__edit" data-testid="help-editor"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <label>
        {t('help.edit.title')}
        <input type="text" value={editing.title} maxLength={120} data-testid="help-edit-title" onInput={(event) => onChange({ ...editing, title: event.currentTarget.value })} />
      </label>
      <label>
        {t('help.edit.body')}
        <textarea value={editing.body} data-testid="help-edit-body" spellcheck onInput={(event) => onChange({ ...editing, body: event.currentTarget.value })} />
      </label>
      <div class="help__hint">{t('help.edit.hint')} {t('help.edit.language', { language: app.locale })}</div>
      <div class="help__bar">
        <Button variant="primary" type="submit" data-testid="help-edit-save">{t('help.edit.save')}</Button>
        <Button onClick={onCancel} data-testid="help-edit-cancel">{t('help.edit.cancel')}</Button>
      </div>
      <div class="help__section">{t('help.edit.preview')}</div>
      <div class="help__preview"><Markdown tree={preview} links={links} /></div>
    </form>
  );
}

export function HelpPanel(): JSX.Element | null {
  const app = useApp();
  useDataVersion();
  const { t, ws } = app;
  const value = usePanel(app);
  const state = helpPanelOf(app);
  const body = useRef<HTMLDivElement>(null);
  const help = value.open ? helpOf(ws, app.locale) : undefined;
  const topic: HelpTopic | undefined = help?.topics.find((candidate) => candidate.id === value.topic);
  const tree = useMemo(() => (topic ? parseMarkdown(topic.body) : []), [topic?.body]);
  const hits = useMemo(() => (help && value.query.trim() !== '' ? searchHelp(help, value.query) : []), [help, value.query]);
  // Asked from a dialog, the help gives the focus back to the field it was asked from.
  const asker = value.open && value.front ? value.asker : undefined;
  useLayoutEffect(() => () => {
    if (asker?.isConnected) asker.focus();
  }, [asker]);
  // A topic opened from another starts at its top.
  useEffect(() => {
    body.current?.closest('.drawer__body')?.scrollTo?.({ top: 0 });
  }, [value.topic, value.editing === undefined]);
  if (!value.open || !help) return null;

  const locked = ws.store.readOnly().on;
  const links: MarkdownLinks = {
    openTopic: (id) => state.show(id),
    hasTopic: (id) => help.topics.some((candidate) => candidate.id === id),
    runCommand: (id) => void app.run(id),
    commandState(id) {
      if (!app.registry.get(id)) return undefined;
      // Read over a dialog, the help only explains: the window open is finished or closed first.
      if (value.front) return t('help.link.dialog');
      const found = app.state(id);
      return found.enabled ? true : found.reason ?? t('help.link.unavailable');
    },
  };
  const said = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): boolean => {
    if (!result.ok && result.refusal) app.notifier.note(app.say(result.refusal), { level: 'warning' });
    return result.ok;
  };
  const back = (): void => {
    if (value.editing) state.set({ editing: undefined });
    else if (value.query !== '') state.set({ query: '' });
    else if (value.trail.length > 0) state.set({ topic: value.trail[value.trail.length - 1], trail: value.trail.slice(0, -1) });
    else state.set({ topic: undefined });
  };
  const save = (): void => {
    const editing = value.editing;
    if (!editing) return;
    // A topic being added takes its id from the title it is saved with.
    const id = editing.fresh ? newTopicId(help, editing.title) : editing.id;
    if (said(saveTopicText(ws, { id, locale: app.locale, title: editing.title, body: editing.body }, gestureTexts(app)))) {
      state.set({ editing: undefined, topic: id });
    }
  };
  const canGoBack = value.editing !== undefined || value.query !== '' || value.topic !== undefined;
  const title = help.title || t('help.title');

  return (
    <Drawer
      title={value.editing ? (value.editing.fresh ? t('help.new') : t('help.edit')) : topic && value.query === '' ? topic.title : title}
      eyebrow={topic && value.query === '' && !value.editing ? title : undefined} onClose={() => state.close()} wide dock={!value.front} front={value.front} testId="help-panel"
      actions={(
        <>
          {canGoBack ? <IconButton icon="chevronLeft" label={t('help.back')} onClick={back} data-testid="help-back" /> : null}
          <IconButton icon="list" label={t('help.contents')} onClick={() => state.set({ topic: undefined, query: '', trail: [], editing: undefined })} data-testid="help-home" />
          {topic && !value.editing && value.query === '' ? (
            <IconButton
              icon="edit" label={t('help.edit')} disabled={locked ? t('help.readOnly') : value.front ? t('help.link.dialog') : false} data-testid="help-edit"
              onClick={() => state.set({ editing: { id: topic.id, fresh: false, title: topic.title, body: topic.body } })}
            />
          ) : null}
          {!value.editing ? (
            <IconButton
              icon="plus" label={t('help.new')} disabled={locked ? t('help.readOnly') : value.front ? t('help.link.dialog') : false} data-testid="help-new"
              onClick={() => state.set({ query: '', editing: { id: '', fresh: true, title: '', body: '' } })}
            />
          ) : null}
        </>
      )}
    >
      <div class="help" ref={body}>
        {value.editing ? (
          <>
            <Editor editing={value.editing} links={links} onChange={(next) => state.set({ editing: next })} onSave={save} onCancel={() => state.set({ editing: undefined })} />
            {topic?.custom && !value.editing.fresh ? (
              <div class="help__bar">
                <Button
                  icon="restore" data-testid="help-edit-restore"
                  onClick={() => {
                    if (said(restoreTopicText(ws, topic.id, app.locale, gestureTexts(app)))) state.set({ editing: undefined, topic: topic.added ? undefined : topic.id });
                  }}
                >{t(topic.added ? 'help.edit.remove' : 'help.edit.restore')}</Button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div class="help__bar">
              <SearchInput value={value.query} onInput={(text) => state.set({ query: text })} placeholder={t('help.search')} label={t('help.search')} autoFocus name="help-search" />
            </div>
            {help.topics.length === 0 ? <EmptyState icon="info" title={t('help.empty')} text={t('help.emptyText')} />
              : value.query.trim() !== '' ? (
                hits.length === 0 ? <EmptyState icon="search" title={t('help.noResult', { query: value.query.trim() })} text={t('help.noResultText')} /> : (
                  <div data-testid="help-results">
                    <div class="help__count" role="status">{t('help.results', { count: hits.length })}</div>
                    <ul class="help__list">
                      {hits.map((hit) => (
                        <li key={hit.topic.id}>
                          <button type="button" class="help__item" data-help-topic={hit.topic.id} onClick={() => state.show(hit.topic.id)}>
                            <span class="help__item-title">{hit.topic.title}</span>
                            {hit.excerpt !== '' ? <span class="help__item-text">{hit.excerpt}</span> : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              ) : topic ? (
                <article data-testid="help-topic" data-topic={topic.id}>
                  {topic.custom ? <div class="help__count">{t(topic.added ? 'help.added' : 'help.custom')}</div> : null}
                  <Markdown tree={tree} links={links} />
                </article>
              ) : value.topic !== undefined ? <EmptyState icon="info" title={t('help.missing')} />
                : <Contents help={help} open={(id) => state.show(id)} />}
          </>
        )}
      </div>
    </Drawer>
  );
}
