// The page of a project: its header, the lifecycle strip, the tabs of its
// views and the view shown. Views come from the pack; each kind of view is
// drawn by the component registered for it.
import type { JSX } from 'preact';
import { recordTitle } from '../../core/records';
import { Button } from '../kit/Button';
import { EmptyState } from '../kit/EmptyState';
import { Pill } from '../kit/Pill';
import { Tabs } from '../kit/Tabs';
import { useApp, useDataVersion } from './app-context';
import type { Route } from './routing';
import type { Slots } from './slots';

export function ProjectPage({ route, slots }: { route: Extract<Route, { page: 'project' }>; slots: Slots }): JSX.Element {
  const app = useApp();
  useDataVersion();
  const { ws, t } = app;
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
  const view = views.find((candidate) => candidate.id === route.viewId) ?? views[0];
  const View = view ? slots.viewKinds.get(view.kind) : undefined;
  const Lifecycle = slots.lifecycle;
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
        <Button icon="edit" onClick={() => app.openRecord(def.key, project.id)} data-testid="project-edit">
          {t(ws.store.readOnly().on ? 'records.open' : 'records.edit')}
        </Button>
      </header>
      {Lifecycle ? <Lifecycle projectId={project.id} /> : null}
      {views.length > 0 ? (
        <Tabs
          tabs={views.map((candidate) => ({ id: candidate.id, label: candidate.label }))} active={view?.id ?? ''} label={t('shell.views')} class="page__tabs"
          onChange={(id) => app.navigate({ page: 'project', projectId: project.id, viewId: id })}
        />
      ) : null}
      <div class="page__body" role="tabpanel" aria-label={view?.label}>
        {view && View ? <View key={`${project.id}:${view.id}`} view={view} projectId={project.id} />
          : <EmptyState icon="list" title={view ? t('shell.viewSoon', { view: view.label }) : t('shell.noViews')} text={view ? t('shell.viewSoonText') : undefined} />}
      </div>
    </div>
  );
}
