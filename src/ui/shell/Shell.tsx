// The application shell: a 72 px rail (Projets, Tableau de bord, Modèles, Réglages), the top
// bar, the read-only banner and the page of the current route.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { EmptyState } from '../kit/EmptyState';
import { Icon, type IconName } from '../kit/icons';
import { useApp, useDataVersion, useUi } from './app-context';
import { CommandPalette } from './CommandPalette';
import { HISTORY_KEY_COMMANDS, keepsNativeUndo } from './history-model';
import { ProjectPage } from './ProjectPage';
import { LAST_ROUTE_KEY } from './personalise';
import { leavingLosesWork } from './save-follow';
import { rememberView } from './last-view';
import { parseRoute, railEntry, routeHash, sameRoute, type Route } from './routing';
import { TopBar } from './TopBar';

const RAIL: { id: 'projects' | 'dashboard' | 'templates' | 'settings'; icon: IconName; route: Route }[] = [
  { id: 'projects', icon: 'projects', route: { page: 'projects' } },
  { id: 'dashboard', icon: 'dashboard', route: { page: 'dashboard' } },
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

export function Shell(): JSX.Element {
  const app = useApp();
  const { t, ws, plugins } = app;
  useDataVersion();
  const route = useUi((state) => state.route);
  const theme = useUi((state) => state.theme);
  const readOnly = ws.store.readOnly();

  // The address bar and the interface state follow each other.
  useEffect(() => {
    const follow = (): void => {
      const next = parseRoute(window.location.hash);
      if (!sameRoute(next, app.ui.get().route)) app.ui.set({ route: next, drawer: null, selection: null });
      // Where the user is, for the one whose home page is "where I was".
      app.env.memory.set(LAST_ROUTE_KEY, window.location.hash);
      if (next.page === 'project' && next.viewId !== undefined) rememberView(app.env.memory, next.projectId, next.viewId);
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [app]);

  // Global shortcuts: the registry says which command a key runs here.
  useEffect(() => {
    // The text boxes something was typed in since they took the focus: there, Ctrl+Z is the undo of the text.
    const edited = new WeakSet<EventTarget>();
    const onInput = (event: Event): void => {
      if (event.target) edited.add(event.target);
    };
    const onFocusOut = (event: FocusEvent): void => {
      if (event.target) edited.delete(event.target);
    };
    const textOf = (target: EventTarget | null): string => {
      const element = target as (HTMLElement & { value?: unknown }) | null;
      return typeof element?.value === 'string' ? element.value : element?.textContent ?? '';
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return;
      const id = app.registry.commandForKey(event, app.ctx());
      if (!id) return;
      // Under a dialog only the palette key and the keys that say so (the help) work; in a text box, text keys stay text keys.
      const modal = document.querySelector('.scrim') !== null;
      if (modal && id !== 'shell.palette' && app.registry.get(id)?.overDialog !== true) return;
      if (isTyping(event.target) && !(event.ctrlKey || event.metaKey || event.altKey) && !/^F\d{1,2}$/.test(event.key)) return;
      const typing = isTyping(event.target);
      if (typing && id.startsWith('record.')) return;
      // Undo and redo work everywhere, a grid cell just committed included; only a text being typed keeps its own.
      if (HISTORY_KEY_COMMANDS.includes(id) && keepsNativeUndo({
        typing, edited: event.target !== null && edited.has(event.target), empty: textOf(event.target).length === 0,
      })) return;
      event.preventDefault();
      void app.run(id);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('input', onInput, true);
    window.addEventListener('focusout', onFocusOut, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('input', onInput, true);
      window.removeEventListener('focusout', onFocusOut, true);
    };
  }, [app]);

  // What is typed is saved before the page goes away.
  useEffect(() => {
    const flush = (): void => void ws.persistence?.flush();
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    // Leaving while something is not stored (a save that failed, or one a slow storage has not answered yet) is asked first (§ 10.4).
    const onLeave = (event: BeforeUnloadEvent): void => {
      const state = ws.persistence?.state() ?? 'saved';
      if (!leavingLosesWork(state)) return;
      flush();
      event.preventDefault();
      event.returnValue = '';
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [ws]);

  const current = railEntry(route);
  // A page nobody plugged in (its view folder was left out) says so instead of breaking the shell.
  const Page = plugins.pages.get(route.page);
  const missing = <EmptyState title={t('shell.pageMissing')} />;
  return (
    <div class="shell">
      <a class="shell__skip" href="#main">{t('shell.skip')}</a>
      <nav class="rail" aria-label={t('shell.mainNav')}>
        <a class="rail__logo" href={routeHash({ page: 'projects' })} aria-label={t('app.name')} title={t('app.name')}>J</a>
        {RAIL.filter((entry) => plugins.pages.get(entry.route.page) !== undefined).map((entry) => (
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
          {route.page === 'project' ? <ProjectPage route={route} />
            : Page ? <Page route={route} /> : missing}
        </main>
      </div>
      {plugins.overlays.entries().map(([id, Overlay]) => <Overlay key={id} />)}
      <CommandPalette />
    </div>
  );
}
