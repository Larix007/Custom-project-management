// The referential screens: every reference entity of the pack, gathered in the
// groups the pack declares, each shown on the shared grid with the gestures of
// the lists (add, edit, deactivate, move) and those of the referentials (where
// used, replace everywhere, paste a list, import / export, verify).
import type { JSX } from 'preact';
import { referentialGroups } from '../../../application/referentials/context';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { routeHash, type Route } from '../../shell/routing';
import { RecordList } from '../records/RecordList';
import { REFERENTIAL_COMMANDS } from './commands';

export function ReferentialsPage({ route }: { route: Extract<Route, { page: 'referentials' }> }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  // The lines selected in the list: "Where used" and "Replace everywhere" follow them as they change.
  const selection = useUi((state) => state.selection);
  const groups = referentialGroups(ws, t('referentials.group.other'));
  const all = groups.flatMap((group) => group.entities);
  const shown = all.find((def) => def.key === route.entity) ?? all[0];
  if (!shown) return <div class="page" data-testid="referentials-page"><EmptyState title={t('referentials.title')} text={t('referentials.none')} /></div>;
  const ids = selection?.entity === shown.key ? selection.ids : [];
  const tools = app.menu(REFERENTIAL_COMMANDS, { args: { entity: shown.key, ids } }).map((item) => (item.kind === 'separator' ? null : (
    <Button key={item.id} size="sm" variant="ghost" disabled={item.enabled ? false : item.reason ?? true} onClick={() => void app.run(item.id, { args: { entity: shown.key, ids } })} data-testid={`ref-${item.id.split('.')[1]}`}>
      {item.label}
    </Button>
  )));
  return (
    <div class="page referentials" data-testid="referentials-page">
      <header class="page__header"><div class="page__titles"><h1 class="page__title">{t('referentials.title')}</h1><p class="page__lead">{t('referentials.intro')}</p></div></header>
      <div class="referentials__body">
        <nav class="referentials__nav" aria-label={t('referentials.title')}>
          {groups.map((group) => (
            <section key={group.id}>
              <h2 class="referentials__group">{group.label}</h2>
              <ul>
                {group.entities.map((def) => (
                  <li key={def.key}>
                    <a href={routeHash({ page: 'referentials', entity: def.key })} class={`referentials__link${def.key === shown.key ? ' referentials__link--on' : ''}`} aria-current={def.key === shown.key ? 'page' : undefined} data-testid={`ref-nav-${def.key}`}>
                      <span>{def.labelPlural ?? def.label}</span><span class="referentials__count">{ws.store.table(def.key).all().filter((rec) => !ws.store.isHidden(def.key, rec.id)).length}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <section class="referentials__list" aria-label={shown.labelPlural ?? shown.label}>
          <h2 class="referentials__heading">{shown.labelPlural ?? shown.label}</h2>
          <RecordList key={shown.key} entity={shown.key} tools={<>{tools}</>} testId="referential-list" />
        </section>
      </div>
    </div>
  );
}
