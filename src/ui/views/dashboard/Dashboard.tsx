// A composable dashboard (architecture § 8 bis D): the widgets the features
// plugged in, laid in reading order on a grid of twelve columns. The user
// adds, removes, moves and resizes them with buttons - every control works
// from the keyboard - and reorders them by dragging a widget by its header
// onto another one; his layout is one of his preferences, over the layout
// the workspace delivers, which "reset" brings back.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { DashboardScope } from '../../../application/personal';
import { DASHBOARD_COLUMNS, dropSide, widgetMoves } from '../../../domain/personal';
import { Button, IconButton } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import type { IconName } from '../../kit/icons';
import { MenuButton } from '../../kit/Menu';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { PageProps, ViewProps } from '../../shell/plugins';

export interface DashboardProps {
  scope: DashboardScope;
  projectId?: string;
}

export function Dashboard({ scope, projectId }: DashboardProps): JSX.Element {
  const app = useApp();
  const { t, plugins, notifier } = app;
  useDataVersion();
  const [arranging, setArranging] = useState(false);
  // The widget being dragged and the one it is over, with the side it would be dropped on.
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; side: 'before' | 'after' } | null>(null);
  const dashboards = app.personal.dashboards;
  const { layout, dropped, personal } = dashboards.state(scope);
  const readOnly = app.ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  /** A refusal is said; nothing else to do: the layout shown is the one stored. */
  const done = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): void => {
    if (!result.ok && result.refusal) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const titleOf = (type: string): string => {
    const key = plugins.widgets.get(type)?.title;
    return key ? t(key) : type;
  };
  const addable = () => dashboards.available(scope).map((type) => ({ kind: 'command' as const, id: type, label: titleOf(type), enabled: true }));

  return (
    <section class="dashboard" data-testid={`dashboard-${scope}`} data-personal={personal ? 'true' : 'false'} aria-label={t('nav.dashboard')}>
      <div class="dashboard__bar" role="toolbar" aria-label={t('dashboard.arrange')}>
        <span class="muted">{personal ? t('dashboard.personal') : t('dashboard.delivered')}</span>
        <span class="grow" />
        {arranging ? (
          <>
            <MenuButton items={addable} onRun={(type) => done(dashboards.add(scope, type))} label={t('dashboard.add')} text={t('dashboard.add')} icon="plus" size="sm" testId="dashboard-add" />
            <Button size="sm" icon="restore" disabled={locked ?? (personal ? false : t('dashboard.isDelivered'))} onClick={() => done(dashboards.reset(scope))} data-testid="dashboard-reset">{t('dashboard.reset')}</Button>
            <Button
              size="sm" disabled={locked ?? false} data-testid="dashboard-deliver"
              onClick={() => {
                void notifier.confirm(t('dashboard.deliverConfirm'), { title: t('dashboard.deliver'), yes: t('dashboard.deliver'), no: t('kit.cancel') }).then((yes) => {
                  if (yes) done(dashboards.deliver(scope));
                });
              }}
            >
              {t('dashboard.deliver')}
            </Button>
          </>
        ) : null}
        <Button size="sm" icon="edit" pressed={arranging} disabled={locked ?? false} onClick={() => setArranging(!arranging)} data-testid="dashboard-arrange">
          {arranging ? t('dashboard.done') : t('dashboard.arrange')}
        </Button>
      </div>
      {dropped.length > 0 ? <p class="page__notice" role="status">{t('dashboard.dropped', { widgets: dropped.join(', ') })}</p> : null}
      {layout.widgets.length === 0 ? <EmptyState title={t('dashboard.empty')} text={t('dashboard.emptyText')} icon="dashboard" /> : null}
      <div class="dashboard__grid" style={{ gridTemplateColumns: `repeat(${DASHBOARD_COLUMNS}, minmax(0, 1fr))` }}>
        {layout.widgets.map((widget) => {
          const plugin = plugins.widgets.get(widget.type);
          if (!plugin) return null;
          const Body = plugin.component;
          const title = titleOf(widget.type);
          const can = widgetMoves(layout, widget.id);
          const control = (icon: IconName, label: string, enabled: boolean, run: () => void, id: string) => (
            <IconButton size="sm" icon={icon} label={`${label} — ${title}`} disabled={!enabled} onClick={run} data-testid={`widget-${id}`} />
          );
          return (
            <article
              key={widget.id} data-testid="widget" data-widget={widget.type} data-id={widget.id}
              class={`widget${arranging ? ' widget--arranging' : ''}${dragged === widget.id ? ' widget--dragged' : ''}${over?.id === widget.id ? ` widget--drop-${over.side}` : ''}`}
              data-columns={widget.columns} data-rows={widget.rows} aria-label={title}
              style={{ gridColumn: `span ${widget.columns}`, gridRow: `span ${widget.rows}` }}
              // Drag and drop beside the buttons: a widget dropped on another one takes the place before or after it.
              onDragOver={arranging && dragged && dragged !== widget.id ? (event) => {
                event.preventDefault();
                const box = event.currentTarget.getBoundingClientRect();
                const side = dropSide(event.clientX, box.left, box.width);
                if (over?.id !== widget.id || over.side !== side) setOver({ id: widget.id, side });
              } : undefined}
              onDrop={arranging && dragged ? (event) => {
                event.preventDefault();
                const box = event.currentTarget.getBoundingClientRect();
                const moved = dragged;
                setDragged(null);
                setOver(null);
                if (moved !== widget.id) done(dashboards.place(scope, moved, widget.id, dropSide(event.clientX, box.left, box.width)));
              } : undefined}
            >
              <header
                class="widget__head" draggable={arranging && !locked} title={arranging ? t('dashboard.dragHint') : undefined}
                onDragStart={(event) => {
                  event.dataTransfer?.setData('text/plain', widget.id);
                  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                  setDragged(widget.id);
                }}
                onDragEnd={() => { setDragged(null); setOver(null); }}
              >
                <h2 class="widget__title">{title}</h2>
                {arranging ? (
                  <div class="widget__controls" role="group" aria-label={t('dashboard.controlsOf', { widget: title })}>
                    {control('arrowUp', t('dashboard.moveEarlier'), can.earlier, () => done(dashboards.move(scope, widget.id, -1)), 'earlier')}
                    {control('arrowDown', t('dashboard.moveLater'), can.later, () => done(dashboards.move(scope, widget.id, 1)), 'later')}
                    {control('chevronLeft', t('dashboard.narrower'), can.narrower, () => done(dashboards.resize(scope, widget.id, { columns: -1 })), 'narrower')}
                    {control('chevronRight', t('dashboard.wider'), can.wider, () => done(dashboards.resize(scope, widget.id, { columns: 1 })), 'wider')}
                    {control('chevronUp', t('dashboard.shorter'), can.shorter, () => done(dashboards.resize(scope, widget.id, { rows: -1 })), 'shorter')}
                    {control('chevronDown', t('dashboard.taller'), can.taller, () => done(dashboards.resize(scope, widget.id, { rows: 1 })), 'taller')}
                    {control('close', t('dashboard.remove'), true, () => done(dashboards.remove(scope, widget.id)), 'remove')}
                  </div>
                ) : null}
              </header>
              <div class="widget__body">
                <Body projectId={projectId} options={widget.options} setOptions={locked ? undefined : (options) => done(dashboards.setOptions(scope, widget.id, options))} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** The home dashboard: a page of the rail. */
export function DashboardPage(_props: PageProps): JSX.Element {
  const { t, personal } = useApp();
  return (
    <div class="page" data-testid="dashboard-page">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{t('nav.dashboard')}</h1>
          <p class="page__lead">{t('dashboard.lead', { name: personal.profiles.current().name })}</p>
        </div>
      </header>
      <Dashboard scope="home" />
    </div>
  );
}

/** The dashboard of a project: a view of kind "dashboard" a pack places among the tabs of a project. */
export function ProjectDashboardView({ projectId }: ViewProps): JSX.Element {
  return <Dashboard scope="project" projectId={projectId} />;
}
