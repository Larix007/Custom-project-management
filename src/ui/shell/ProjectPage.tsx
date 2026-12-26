// The page of a project: its header, the lifecycle strip, the tabs of its
// views and the view shown. Views come from the pack; each kind of view is
// drawn by the component registered for it.
import type { JSX } from 'preact';
import { isFavourite, isPinned } from '../../domain/personal';
import { recordTitle } from '../../domain/records';
import { Button, IconButton } from '../kit/Button';
import { EmptyState } from '../kit/EmptyState';
import { Pill } from '../kit/Pill';
import { tabPanel, Tabs } from '../kit/Tabs';
import { useApp, useDataVersion } from './app-context';
import type { Route } from './routing';

export function ProjectPage({ route }: { route: Extract<Route, { page: 'project' }> }): JSX.Element {
  const app = useApp();
  useDataVersion();
  const { ws, t, plugins } = app;
  const def = ws.store.entityDef(app.projectEntity);
  const project = def ? ws.store.table(def.key).get(route.projectId) : undefined;
  if (!def || !project || ws.store.isHidden(def.key, project.id)) {
    return (
      <EmptyState icon="projects" title={t('shell.projectGone')} text={t('shell.projectGoneText')}>
        <Button variant="primary" onClick={() => app.navigate({ page: 'projects' })}>{t('shell.allProjects')}</Button>
      </EmptyState>
    );
  }
  const views = app.projectViews();
  // The favourites of the user in use: one click from his dashboard.
  const prefs = app.personal.prefs;
  const favourites = prefs.favourites();
  const favourite = isFavourite(favourites, def.key, project.id);
  const pinned = isPinned(favourites, def.key, project.id);
  const locked = ws.store.readOnly().on;
  const said = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): void => {
    if (!result.ok && result.refusal) app.notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const view = views.find((candidate) => candidate.id === route.viewId) ?? views[0];
  const View = view ? plugins.views.get(view.kind) : undefined;
  const statusField = def.fields.find((field) => field.kind === 'list' && field.key === 'status');
  const status = statusField ? ws.lists.values(statusField.list ?? '').find((value) => value.value === project[statusField.key]) : undefined;
  const code = (def.businessKey ?? []).map((key) => project[key]).filter((part) => typeof part === 'string' && part.length > 0).join(' · ');
  return (
    <div class="page page--project" data-testid="project-page">
      <header class="page__header">
        <div class="page__titles">
          <div class="page__eyebrow">{def.label}{code ? ` · ${code}` : ''}</div>
          <h1 class="page__title" data-testid="project-title">{recordTitle(def, project)}</h1>
        </div>
        {status ? <Pill label={status.label ?? status.value} color={status.color} /> : null}
        <IconButton
          icon="star" pressed={favourite} label={t(favourite ? 'favourite.remove' : 'favourite.add')} disabled={locked}
          onClick={() => said(prefs.toggleFavourite(def.key, project.id))} data-testid="project-favourite"
        />
        <IconButton
          icon="pin" pressed={pinned} label={t(pinned ? 'favourite.unpin' : 'favourite.pin')} disabled={locked}
          onClick={() => said(prefs.togglePinned(def.key, project.id))} data-testid="project-pin"
        />
        <Button icon="edit" onClick={() => app.openRecord(def.key, project.id)} data-testid="project-edit">
          {t(ws.store.readOnly().on ? 'records.open' : 'records.edit')}
        </Button>
      </header>
      {plugins.projectStrips.entries().length > 0 ? (
        <div class="page__strips">{plugins.projectStrips.entries().map(([id, Strip]) => <Strip key={id} projectId={project.id} />)}</div>
      ) : null}
      {views.length > 0 ? (
        <div class="page__tabs-row">
          <Tabs
            tabs={views.map((candidate) => ({ id: candidate.id, label: candidate.label }))} active={view?.id ?? ''} label={t('shell.views')} panel="project-view" class="page__tabs"
            onChange={(id) => app.navigate({ page: 'project', projectId: project.id, viewId: id })}
          />
          {/* The "?" of the view shown: drawn only when the help is plugged in. */}
          {view && app.registry.get('help.view') ? (
            <IconButton
              icon="help" label={`${app.registry.label('help.view', app.ctx())} — ${view.label}`} class="page__help" aria-haspopup="dialog"
              onClick={() => void app.run('help.view', { args: { view: view.id } })} data-testid="view-help"
            />
          ) : null}
        </div>
      ) : null}
      <div class="page__body" {...tabPanel('project-view', view?.id ?? '')}>
        {view && View ? <View key={`${project.id}:${view.id}`} view={view} projectId={project.id} />
          : <EmptyState icon="list" title={view ? t('shell.viewSoon', { view: view.label }) : t('shell.noViews')} text={view ? t('shell.viewSoonText') : undefined} />}
      </div>
    </div>
  );
}
