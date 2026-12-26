// The configuration of the workspace (architecture § 8 bis A and D): its
// value lists, the fields it adds, its forms, its names, and the file that
// carries all of it to another workspace. Everything written here goes
// through a use case and is one undoable gesture.
import type { JSX } from 'preact';
import { Segmented } from '../../kit/Segmented';
import { useApp } from '../../shell/app-context';
import type { Route } from '../../shell/routing';
import { EntitiesSection } from './EntitiesSection';
import { FieldsSection } from './FieldsSection';
import { FileSection } from './FileSection';
import { FormsSection } from './FormsSection';
import { LabelsSection } from './LabelsSection';
import { ListsSection } from './ListsSection';
import { OptionsSection } from './OptionsSection';
import { ViewsSection } from './ViewsSection';

const SECTIONS = ['lists', 'entities', 'fields', 'forms', 'views', 'labels', 'options', 'file'] as const;
type Section = (typeof SECTIONS)[number];

export function ConfigurationPage({ route }: { route: Extract<Route, { page: 'configuration' }> }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const section: Section = SECTIONS.includes(route.section as Section) ? (route.section as Section) : 'lists';
  const go = (next: string, item?: string): void => app.navigate({ page: 'configuration', section: next, item });
  const titles: Record<Section, string> = {
    lists: t('config.lists'), entities: t('config.entities'), fields: t('config.fields'), views: t('config.views'), forms: t('config.forms'), labels: t('config.labels'), options: t('config.options'), file: t('config.file'),
  };
  return (
    <div class="page" data-testid="configuration-page">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{t('nav.configuration')}</h1>
          <p class="page__lead">{t('config.lead')}</p>
        </div>
        <div class="page__actions">
          <button type="button" class="link" onClick={() => app.navigate({ page: 'settings' })}>{t('config.toSettings')}</button>
        </div>
      </header>
      <Segmented
        label={t('nav.configuration')} value={section} onChange={(next) => go(next)}
        options={SECTIONS.map((id) => ({ value: id, label: titles[id] }))}
      />
      <section class="config card" aria-label={titles[section]}>
        {section === 'lists' ? <ListsSection item={route.item} onItem={(item) => go('lists', item)} /> : null}
        {section === 'entities' ? <EntitiesSection onFields={(entity) => go('fields', entity)} /> : null}
        {section === 'views' ? <ViewsSection item={route.item} onItem={(item) => go('views', item)} /> : null}
        {section === 'fields' ? <FieldsSection item={route.item} onItem={(item) => go('fields', item)} /> : null}
        {section === 'forms' ? <FormsSection item={route.item} onItem={(item) => go('forms', item)} /> : null}
        {section === 'labels' ? <LabelsSection /> : null}
        {section === 'options' ? <OptionsSection item={route.item} onItem={(item) => go('options', item)} /> : null}
        {section === 'file' ? <FileSection /> : null}
      </section>
    </div>
  );
}
