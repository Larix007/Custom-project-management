// The list of projects: the generic list of the project entity; a project
// opens its own page. An empty workspace says what to do first.
import type { JSX } from 'preact';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { useApp, useDataVersion } from '../../shell/app-context';
import { RecordList } from '../records/RecordList';

export function ProjectsPage(): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const def = ws.store.entityDef(app.projectEntity);
  if (!def) return <EmptyState title={t('shell.noProjectEntity')} />;
  const count = ws.store.table(def.key).count();
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false;
  const demo = app.state('workspace.demo');
  return (
    <div class="page" data-testid="projects-page">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{def.labelPlural}</h1>
          <p class="page__lead">{t('projects.lead')}</p>
        </div>
        <Button variant="primary" icon="plus" disabled={locked} onClick={() => void app.run('project.create')} data-testid="new-project">
          {app.newLabel(def)}
        </Button>
      </header>
      {count === 0 ? (
        <EmptyState icon="projects" title={t('projects.empty')} text={t('projects.emptyText')}>
          <Button variant="primary" icon="plus" disabled={locked} onClick={() => void app.run('project.create')} data-testid="empty-new-project">
            {app.newLabel(def)}
          </Button>
          {demo.enabled ? <Button icon="database" onClick={() => void app.run('workspace.demo')} data-testid="load-demo">{t('shell.loadDemo')}</Button> : null}
        </EmptyState>
      ) : (
        <div class="page__body">
          <RecordList entity={def.key} onOpen={(rec) => app.navigate({ page: 'project', projectId: rec.id })} testId="projects-list" />
        </div>
      )}
    </div>
  );
}
