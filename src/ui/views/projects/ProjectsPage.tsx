// The portfolio: the projects of the workspace on the shared grid, with the
// columns the pack gives them, saved views, the favourites of the user (a
// star on each row, a filter on them) and two ways to start a project: an
// empty one, or one built from a model. A project opens its own page; an
// empty workspace says what to do first.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { favouriteCount, favouriteIds, PORTFOLIO_FEATURE, portfolioColumns, readPortfolioOptions } from '../../../domain/projects/portfolio';
import { Button, IconButton } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import type { GridColumn } from '../../kit/grid';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { Row } from '../records/columns';
import { RecordList } from '../records/RecordList';

export const FAVOURITE_COLUMN = '_favourite';

/** The filter on the favourites stays as the user left it while he moves between the pages. */
let favouritesOnly = false;

export function ProjectsPage(): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const [onlyFavourites, setOnly] = useState(favouritesOnly);
  const def = ws.store.entityDef(app.projectEntity);
  const prefs = app.personal.prefs;
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false;
  const favourites = useMemo(() => favouriteIds(prefs.favourites(), app.projectEntity), [version, app.projectEntity]);
  const viewColumns = useMemo(() => portfolioColumns(ws.config.pack().views, app.projectEntity), [version, app.projectEntity]);

  // The star of each row: a mark of the user, not a field of the project.
  const extraColumns = useMemo((): GridColumn<Row>[] => [{
    id: FAVOURITE_COLUMN, title: t('projects.favourite'), kind: 'bool', width: 76, align: 'center', aggregate: false,
    value: (row) => favourites.has(row.rec.id),
    text: (row) => (favourites.has(row.rec.id) ? t('kit.yes') : t('kit.no')),
    render: (row) => {
      const marked = favourites.has(row.rec.id);
      return (
        <IconButton
          size="sm" icon="star" pressed={marked} disabled={locked} label={t(marked ? 'favourite.remove' : 'favourite.add')} data-testid="project-star"
          onClick={() => {
            const done = prefs.toggleFavourite(app.projectEntity, row.rec.id);
            if (!done.ok) app.notifier.note(app.say(done.refusal), { level: 'warning' });
          }}
        />
      );
    },
  }], [favourites, locked]);
  const only = useMemo(() => (onlyFavourites ? (rec: { id: string }) => favourites.has(rec.id) : undefined), [onlyFavourites, favourites]);

  if (!def) return <EmptyState title={t('shell.noProjectEntity')} />;
  const projects = ws.store.table(def.key).all().filter((rec) => !ws.store.isHidden(def.key, rec.id));
  const count = ws.store.table(def.key).count();
  const demo = app.state('workspace.demo');
  const options = readPortfolioOptions(ws.config.feature<unknown>(PORTFOLIO_FEATURE));
  // A project from a model: the command of the feature that keeps the models when the workspace offers one (a hidden command is not
  // offered), else the page where the models are kept.
  const offered = app.menu([options.templateCommand]).find((item) => item.kind === 'command');
  const fromTemplate = (testId: string): JSX.Element | null => (offered?.kind === 'command' ? (
    <Button icon="templates" disabled={offered.enabled ? false : offered.reason ?? true} title={t('projects.fromTemplateHelp')} onClick={() => void app.run(offered.id)} data-testid={testId}>
      {t('projects.fromTemplate')}
    </Button>
  ) : options.templatePage === 'templates' ? (
    <Button icon="templates" title={t('projects.fromTemplateHelp')} onClick={() => app.navigate({ page: 'templates' })} data-testid={testId}>{t('projects.fromTemplate')}</Button>
  ) : null);
  const marked = favouriteCount(projects, favourites);
  const toggleOnly = (): void => {
    favouritesOnly = !onlyFavourites;
    setOnly(favouritesOnly);
  };
  return (
    <div class="page" data-testid="projects-page">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{def.labelPlural}</h1>
          <p class="page__lead">{t('projects.lead')}</p>
        </div>
        {fromTemplate('project-from-template')}
        <Button variant="primary" icon="plus" disabled={locked} onClick={() => void app.run('project.create')} data-testid="new-project">
          {app.newLabel(def)}
        </Button>
      </header>
      {count === 0 ? (
        <EmptyState icon="projects" title={t('projects.empty')} text={t('projects.emptyText')}>
          <Button variant="primary" icon="plus" disabled={locked} onClick={() => void app.run('project.create')} data-testid="empty-new-project">
            {app.newLabel(def)}
          </Button>
          {fromTemplate('empty-from-template')}
          {demo.enabled ? <Button icon="database" onClick={() => void app.run('workspace.demo')} data-testid="load-demo">{t('shell.loadDemo')}</Button> : null}
        </EmptyState>
      ) : (
        <div class="page__body">
          <RecordList
            entity={def.key} viewColumns={viewColumns} onOpen={(rec) => app.navigate({ page: 'project', projectId: rec.id })} testId="projects-list"
            extraColumns={extraColumns} only={only}
            tools={(
              <Button size="sm" icon="star" pressed={onlyFavourites} title={marked === 0 && !onlyFavourites ? t('projects.noFavourite') : t('projects.favouritesOnlyHelp')} onClick={toggleOnly} data-testid="projects-favourites">
                {t('projects.favouritesOnly', { count: marked })}
              </Button>
            )}
          />
        </div>
      )}
    </div>
  );
}
