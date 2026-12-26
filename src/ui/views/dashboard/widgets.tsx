// The widgets delivered with the application (architecture § 8 bis D): they
// work on any pack - the definitions of the entities say what a status, a
// deadline and a person in charge are. Each one opens the record it lists.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import {
  countsByStatus, lateItems, myItems, recentGestures, upcomingDeadlines, workEntities, type WidgetItem, type WidgetScope,
} from '../../../domain/personal';
import { today } from '../../../domain/util/dates';
import { Icon } from '../../kit/icons';
import { Pill } from '../../kit/Pill';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import type { WidgetProps } from '../../shell/plugins';
import { showSavedView } from '../records/GridViews';

function scopeOf(app: App, projectId: string | undefined): WidgetScope {
  return projectId ? { projectEntity: app.projectEntity, projectId } : {};
}

function Empty({ text }: { text: string }): JSX.Element {
  return <p class="widget__empty">{text}</p>;
}

function ItemList({ items, empty, testId }: { items: readonly WidgetItem[]; empty: string; testId: string }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const formats = app.formats();
  if (items.length === 0) return <Empty text={empty} />;
  const open = (item: WidgetItem): void => {
    if (item.entity === app.projectEntity) app.navigate({ page: 'project', projectId: item.id });
    else app.openRecord(item.entity, item.id, items.filter((other) => other.entity === item.entity).map((other) => other.id));
  };
  return (
    <ul class="widget__list" data-testid={testId}>
      {items.map((item) => (
        <li key={`${item.entity}/${item.id}`}>
          <button type="button" class="widget__item" onClick={() => open(item)}>
            <span class="widget__item-title">{item.title}</span>
            <span class="widget__item-meta">
              <span class="muted">{item.entityLabel}</span>
              {item.status ? <Pill label={item.status.label} color={item.status.color} /> : null}
              {item.date ? (
                <span class={item.days !== undefined && item.days < 0 ? 'widget__late' : 'widget__date'} title={formats.date(item.date)}>
                  {item.days === undefined ? formats.date(item.date)
                    : item.days === 0 ? t('dashboard.today')
                      : item.days < 0 ? t('dashboard.daysLate', { count: -item.days }) : t('dashboard.daysLeft', { count: item.days })}
                </span>
              ) : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** How many records of an entity are in each status; the entity is the choice of the user. */
export function CountsWidget({ projectId, options, setOptions }: WidgetProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const entities = workEntities(ws.config.pack().entities).filter((def) => countsByStatus(ws.store, def, ws.lists) !== null
    && (!projectId || def.key !== app.projectEntity));
  const wanted = typeof options?.entity === 'string' ? options.entity : undefined;
  const def = entities.find((entity) => entity.key === wanted) ?? entities.find((entity) => entity.key !== app.projectEntity) ?? entities[0];
  const counts = def ? countsByStatus(ws.store, def, ws.lists, scopeOf(app, projectId)) : null;
  if (!def || !counts) return <Empty text={t('dashboard.nothingToCount')} />;
  const open = counts.counts.filter((count) => !count.closed).reduce((sum, count) => sum + count.count, 0);
  return (
    <div class="widget__counts" data-testid="widget-counts-body">
      {setOptions && entities.length > 1 ? (
        <Select
          label={t('dashboard.countWhat')} choices={entities.map((entity) => ({ value: entity.key, label: entity.labelPlural }))}
          value={def.key} onChange={(next) => next && setOptions({ entity: next })}
        />
      ) : <strong>{counts.entityLabel}</strong>}
      <p class="widget__total"><span class="widget__figure">{counts.total}</span> <span class="muted">{t('dashboard.openOf', { open, total: counts.total })}</span></p>
      {counts.total === 0 ? null : (
        <>
          <div class="widget__bar" role="img" aria-label={counts.counts.map((count) => `${count.label}: ${count.count}`).join(', ')}>
            {counts.counts.map((count) => (
              <span key={count.value} style={{ flexGrow: count.count, background: count.color ?? 'var(--border-strong)' }} title={`${count.label}: ${count.count}`} />
            ))}
          </div>
          <ul class="widget__legend">
            {counts.counts.map((count) => (
              <li key={count.value}><Pill label={count.label} color={count.color} /> <span class="widget__count">{count.count}</span></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function UpcomingWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  useDataVersion();
  const items = upcomingDeadlines(app.ws.store, app.ws.config.pack().entities, app.ws.lists, { today: today(app.ws.clock), limit: 20 }, scopeOf(app, projectId));
  return <ItemList items={items} empty={app.t('dashboard.noUpcoming')} testId="widget-upcoming-body" />;
}

export function LateWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  useDataVersion();
  const items = lateItems(app.ws.store, app.ws.config.pack().entities, app.ws.lists, { today: today(app.ws.clock), limit: 20 }, scopeOf(app, projectId));
  return <ItemList items={items} empty={app.t('dashboard.noLate')} testId="widget-late-body" />;
}

export function MineWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  useDataVersion();
  const me = app.personal.profiles.current().name;
  const items = myItems(app.ws.store, app.ws.config.pack().entities, app.ws.lists, me, { today: today(app.ws.clock), limit: 20 }, scopeOf(app, projectId));
  return <ItemList items={items} empty={app.t('dashboard.noMine', { name: me })} testId="widget-mine-body" />;
}

export function RecentWidget(): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const lines = recentGestures(app.ws.store.exportHistory(), 8);
  const formats = app.formats();
  if (lines.length === 0) return <Empty text={t('dashboard.noRecent')} />;
  return (
    <ul class="widget__list" data-testid="widget-recent-body">
      {lines.map((line) => (
        <li key={line.id} class="widget__line">
          <span class="widget__item-title">{app.gestureName(line.label)}</span>
          <span class="widget__item-meta muted">
            <span>{line.by}</span>
            <span>{formats.date(line.at.replace('T', ' ').replace(/(:\d\d)(\.\d+)?Z$/, '$1'))}</span>
          </span>
        </li>
      ))}
      <li><button type="button" class="widget__more" onClick={() => void app.run('history.open')}>{t('dashboard.openHistory')}</button></li>
    </ul>
  );
}

/** The favourites and pinned records of the user, and his saved views: one click to be back in them. */
export function ShortcutsWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const favourites = app.personal.prefs.favourites()
    .map((item) => ({ item, def: ws.store.entityDef(item.entity), rec: ws.store.entityDef(item.entity) ? ws.store.table(item.entity).get(item.id) : undefined }))
    .filter((entry) => entry.def && entry.rec && !ws.store.isHidden(entry.item.entity, entry.item.id));
  const pinnedFirst = [...favourites.filter((entry) => entry.item.pinned), ...favourites.filter((entry) => !entry.item.pinned)];
  // The saved views of the lists of a project: applied, they are what the list shows the next time it opens.
  const views = app.allProjectViews()
    .filter((view) => view.entity !== undefined)
    .flatMap((view) => app.personal.views.list(`grid:${view.entity}@${containerOf(app, view.entity!)}`).map((saved) => ({ view, saved })));
  if (pinnedFirst.length === 0 && views.length === 0) return <Empty text={t('dashboard.noShortcuts')} />;
  return (
    <ul class="widget__list" data-testid="widget-shortcuts-body">
      {pinnedFirst.map(({ item, def, rec }) => (
        <li key={`${item.entity}/${item.id}`}>
          <button
            type="button" class="widget__item"
            onClick={() => (item.entity === app.projectEntity ? app.navigate({ page: 'project', projectId: item.id }) : app.openRecord(item.entity, item.id))}
          >
            <span class="widget__item-title"><Icon name={item.pinned ? 'pin' : 'star'} size="sm" /> {titleOf(def!, rec!)}</span>
            <span class="widget__item-meta muted">{def!.label}</span>
          </button>
        </li>
      ))}
      {views.map(({ view, saved }) => (
        <li key={saved.id}>
          <button
            type="button" class="widget__item"
            onClick={() => {
              showSavedView(app, saved.target, saved.id);
              // In a project the list opens at once; from the home page it opens with this view the next time.
              if (projectId) app.navigate({ page: 'project', projectId, viewId: view.id });
              else app.notifier.note(t('dashboard.viewChosen', { name: saved.name, screen: view.label }));
            }}
          >
            <span class="widget__item-title">{saved.name}</span>
            <span class="widget__item-meta muted">{t('dashboard.viewOf', { screen: view.label })}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function containerOf(app: App, entity: string): string {
  const def = app.ws.store.entityDef(entity);
  const links = !def?.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
  return links.find((link) => link.entity === app.projectEntity)?.field ?? '';
}

function titleOf(def: { titleField?: string }, rec: Record<string, unknown>): string {
  const title = def.titleField ? rec[def.titleField] : undefined;
  return typeof title === 'string' && title.length > 0 ? title : String(rec.id);
}

/** A free text the user keeps in front of him; saved when he leaves the box. */
export function NoteWidget({ options, setOptions }: WidgetProps): JSX.Element {
  const app = useApp();
  const stored = typeof options?.text === 'string' ? options.text : '';
  const [text, setText] = useState(stored);
  const [seen, setSeen] = useState(stored);
  // The note changed elsewhere (an undo): the box follows.
  if (stored !== seen) {
    setSeen(stored);
    setText(stored);
  }
  return (
    <textarea
      class="widget__note" value={text} placeholder={app.t('dashboard.notePlaceholder')} aria-label={app.t('widget.note')} readOnly={!setOptions}
      data-testid="widget-note-text"
      onInput={(event) => setText(event.currentTarget.value)}
      onBlur={() => {
        if (text !== stored) setOptions?.({ text });
      }}
    />
  );
}
