// "Modèles": the reference lists a project is built from (the entities the
// pack places in the templates area), each one as the generic list.
import type { JSX } from 'preact';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { tabPanel, Tabs } from '../../kit/Tabs';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { Route } from '../../shell/routing';
import { RecordList } from '../records/RecordList';

export function TemplatesPage({ route }: { route: Extract<Route, { page: 'templates' }> }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const entities = ws.store.schema().filter((def) => def.options?.area === 'templates');
  const def = entities.find((candidate) => candidate.key === route.entity) ?? entities[0];
  return (
    <div class="page" data-testid="templates-page">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{t('nav.templates')}</h1>
          <p class="page__lead">{t('templates.lead')}</p>
        </div>
        <div class="page__actions">
          {app.menu(['work.applyTemplate', 'templates.guide', 'templates.addSteps', 'project.fromTemplate']).map((item) => (item.kind === 'command' ? (
            <Button key={item.id} size="sm" disabled={item.enabled ? false : item.reason ?? true} onClick={() => void app.run(item.id)} data-testid={`action-${item.id}`}>{item.label}</Button>
          ) : null))}
        </div>
      </header>
      {!def ? <EmptyState icon="templates" title={t('templates.none')} /> : (
        <>
          {entities.length > 1 ? (
            <Tabs
              tabs={entities.map((candidate) => ({ id: candidate.key, label: candidate.labelPlural }))} active={def.key} label={t('nav.templates')} panel="templates-panel"
              class="page__tabs" onChange={(entity) => app.navigate({ page: 'templates', entity })}
            />
          ) : <h2 class="page__subtitle">{def.labelPlural}</h2>}
          <div class="page__body" {...(entities.length > 1 ? tabPanel('templates-panel', def.key) : {})}><RecordList key={def.key} entity={def.key} /></div>
        </>
      )}
    </div>
  );
}
