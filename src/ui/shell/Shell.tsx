// The application shell: a 72 px rail (Projets, Modèles, Réglages), the top
// bar, the read-only banner and the page of the current route.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { EmptyState } from '../kit/EmptyState';
import { Icon, type IconName } from '../kit/icons';
import { useApp, useDataVersion, useUi } from './app-context';
import { CommandPalette } from './CommandPalette';
import { ProjectPage } from './ProjectPage';
import { parseRoute, railEntry, routeHash, sameRoute, type Route } from './routing';
import type { Slots } from './slots';
import { TopBar } from './TopBar';

const RAIL: { id: 'projects' | 'templates' | 'settings'; icon: IconName; route: Route }[] = [
  { id: 'projects', icon: 'projects', route: { page: 'projects' } },
  { id: 'templates', icon: 'templates', route: { page: 'templates' } },
  { id: 'settings', icon: 'settings', route: { page: 'settings' } },
];

function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || !element.tagName) return false;
  // A check box takes no text: the shortcuts of the list it belongs to keep working.
  if (element instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'range'].includes(element.type);
  return element.tagName === 'TEXTAREA' || element.tagName === 'SELECT' || element.isContentEditable;
}

export function Shell({ slots }: { slots: Slots }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const route = useUi((state) => state.route);
  const theme = useUi((state) => state.theme);
  const readOnly = ws.store.readOnly();

  // The address bar and the interface state follow each other.
  useEffect(() => {
    const follow = (): void => {
      const next = parseRoute(window.location.hash);
      if (!sameRoute(next, app.ui.get().route)) app.ui.set({ route: next, drawer: null, selection: null });
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [app]);

  // Global shortcuts: the registry says which command a key runs here.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return;
      const id = app.registry.commandForKey(event, app.ctx());
      if (!id) return;
      // Under a dialog only the palette key works; in a text box, text keys stay text keys.
      const modal = document.querySelector('.scrim') !== null;
      if (modal && id !== 'shell.palette') return;
      if (isTyping(event.target) && !(event.ctrlKey || event.metaKey || event.altKey)) return;
      if (isTyping(event.target) && (id === 'core.undo' || id === 'core.redo' || id.startsWith('record.'))) return;
      event.preventDefault();
      void app.run(id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [app]);

  // What is typed is saved before the page goes away.
  useEffect(() => {
    const flush = (): void => void ws.persistence?.flush();
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [ws]);

  const current = railEntry(route);
  const Projects = slots.pages.projects;
  const Templates = slots.pages.templates;
  const Settings = slots.pages.settings;
  const missing = <EmptyState title={t('shell.pageMissing')} />;
  return (
    <div class="shell">
      <a class="shell__skip" href="#main">{t('shell.skip')}</a>
      <nav class="rail" aria-label={t('shell.mainNav')}>
        <a class="rail__logo" href={routeHash({ page: 'projects' })} aria-label={t('app.name')} title={t('app.name')}>J</a>
        {RAIL.map((entry) => (
          <a
            key={entry.id} class="rail__entry" href={routeHash(entry.route)} aria-current={current === entry.id ? 'page' : undefined}
            data-testid={`rail-${entry.id}`}
            onClick={(event) => {
              event.preventDefault();
              app.navigate(entry.route);
            }}
          >
            <Icon name={entry.icon} size="lg" />
            <span>{t(`nav.${entry.id}`)}</span>
          </a>
        ))}
        <span class="rail__spacer" />
        <button type="button" class="rail__entry rail__entry--button" onClick={() => void app.run('shell.theme')} title={app.registry.label('shell.theme', app.ctx())} aria-label={app.registry.label('shell.theme', app.ctx())}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size="lg" />
        </button>
      </nav>
      <div class="shell__main">
        <TopBar />
        {readOnly.on ? (
          <div class="shell__banner" role="status" data-testid="read-only-banner">
            <Icon name="lock" size="sm" />
            <span>{t('readOnly.banner', { reason: readOnly.reason ?? '' })}</span>
          </div>
        ) : null}
        <main class="shell__content" id="main" tabIndex={-1}>
          {route.page === 'project' ? <ProjectPage route={route} slots={slots} />
            : route.page === 'projects' ? (Projects ? <Projects /> : missing)
              : route.page === 'templates' ? (Templates ? <Templates route={route} /> : missing)
                : Settings ? <Settings route={route} /> : missing}
        </main>
      </div>
      {slots.overlays.map((Overlay, index) => <Overlay key={index} />)}
      <CommandPalette />
    </div>
  );
}
