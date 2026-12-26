// The root component: opens the storage, asks what to start from when it is
// empty (first run), opens the workspace with the pack it was made with,
// assembles the application and shows the shell; a workspace that cannot be
// opened says why.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createI18n, refusalText } from '../../application/i18n/i18n';
import { deviceUserName, rememberProfileDraft, type ProfileDraft } from '../../application/personal';
import type { Environment } from '../../application/ports/environment';
import type { WorkspaceStorage } from '../../application/ports/storage';
import { keepBeforeUpgrade, keepStoredWorkspace, leaveWorkspace, listRestorePoints, removeRestorePoint, restoreWorkspace } from '../../application/workspace/restore-points';
import {
  bootWorkspace, emptyStorage, readWorkspaceFile, themeMemory, writeSnapshot, type Booted,
} from '../../application/workspace/session';
import { openingSay, openingTexts, upgradePlan } from '../../application/workspace/upgrade';
import type { ConfigPack } from '../../domain/model/pack';
import type { Snapshot } from '../../domain/model/records';
import { ENGINE_SCHEMA } from '../../domain/workspace/format';
import { KitContext, type Translate } from '../kit/context';
import { createNotifier, NotifierHost } from '../kit/notify';
import { KIT_TEXTS } from '../kit/texts';
import { AppContext, useDataVersion } from './app-context';
import { createApp, type App as AppModel } from './app-model';
import { applyTheme } from './commands';
import { ErrorBoundary } from './ErrorBoundary';
import { FirstRun } from './FirstRun';
import { gridExport, gridStateMemory } from './grid-defaults';
import { followWrites } from './history-actions';
import { findPack, firstRunLocale, resolveOpening, type PackOption } from './pack-choice';
import { followPreferences, LAST_ROUTE_KEY } from './personalise';
import { Button } from '../kit/Button';
import { anchorReplaced, writeReplaced, type Replaced } from './replaced';
import { HOME, homeRoute, parseRoute, routeHash, sameRoute } from './routing';
import { Shell } from './Shell';
import type { ShellPlugins } from './plugins';
import { surfaceCommands } from './surface';
import { SHELL_TEXTS } from './texts';
import { saveFollower } from './save-follow';
import { createUiState } from './ui-state';
import { followUpkeep } from './upkeep';
import { pickWorkspaceIn, putBackIn } from './takeover';

export interface AppProps {
  /** The packs a workspace can start from; the first one is the default. */
  packs: readonly PackOption[];
  /** What the features plugged in: views, pages, commands, calculations… */
  plugins: ShellPlugins;
  /** The adapters of the outside world, assembled by the composition root. */
  env: Environment;
}

type Boot =
  | { state: 'loading' }
  | { state: 'failed'; problem: string }
  | { state: 'choose'; storage: WorkspaceStorage; notice?: string; unopened?: Snapshot }
  | { state: 'ready'; app: AppModel; opened: number };

/** The kit reads the texts and the formats of the user in use; they follow his preferences. */
function KitScope({ app, children }: { app: AppModel; children: ComponentChildren }): JSX.Element {
  useDataVersion();
  const { prefs } = app.personal;
  const grid = useMemo(() => ({ exportTable: gridExport(app), gridStates: gridStateMemory(app) }), [app]);
  const kit = useMemo(() => ({ t: app.t, grids: app.grids, formats: app.formats(), ...grid }), [app, grid, prefs.dateFormat(), prefs.numberFormat(), prefs.weekStart()]);
  return <KitContext.Provider value={kit}>{children}</KitContext.Provider>;
}

export function App({ packs, plugins, env }: AppProps): JSX.Element {
  const [boot, setBoot] = useState<Boot>({ state: 'loading' });
  const notifier = useMemo(() => createNotifier(), []);
  const ui = useMemo(() => createUiState({ theme: themeMemory(env.memory).get(), route: parseRoute(window.location.hash) }), []);
  const current = useRef<Booted | null>(null);
  // Counts the workspaces opened: the screens of one never outlive it (import, restoration).
  const opened = useRef(0);
  const unfollow = useRef<(() => void) | null>(null);
  const unkeep = useRef<(() => void) | null>(null);
  // What the first-run screen asked of the user: the profile the workspace he starts will open with.
  const draft = useRef<ProfileDraft>({ name: deviceUserName(env.memory) });
  // The screens shown before a pack is chosen speak the language of the browser.
  const locale = useMemo(() => firstRunLocale(typeof navigator === 'undefined' ? undefined : navigator.language), []);
  const firstWords = useMemo(() => createI18n({ locale, extra: { en: { ...KIT_TEXTS.en, ...SHELL_TEXTS.en }, fr: { ...KIT_TEXTS.fr, ...SHELL_TEXTS.fr } } }), [locale]);
  const t = useMemo<Translate>(() => (key, params) => firstWords.t(key, params), [firstWords]);
  // The words of the workspace once one is open; those of the first-run screens before.
  const say = useRef<Translate>(t);
  // A save the storage refuses is said once, with its reason and a way to try again now; the use case retries by itself (§ 10.4).
  const followSave = useMemo(() => saveFollower({
    show: (saveState, saveProblem) => ui.set({ saveState, saveProblem }),
    note: (text, options) => notifier.note(text, options),
    t: (key, params) => say.current(key, params),
    retry: () => void current.current?.ws.persistence?.flush(),
  }), []);
  const failed = (error: unknown): void => setBoot({ state: 'failed', problem: error instanceof Error ? error.message : String(error) });

  const open = async (pack: ConfigPack, storage: WorkspaceStorage, stored?: Snapshot | null): Promise<void> => {
    const started = env.host?.now() ?? 0;
    // A workspace of an older schema is converted at the opening: it is set aside first, as it was (R-GAP-02).
    const plan = upgradePlan(stored ?? null);
    const kept = plan.backup && stored ? await keepBeforeUpgrade(env, stored) : null;
    const booted = await bootWorkspace(env, {
      pack, storage, onSaveState: followSave,
      derivations: plugins.derivations.entries(), handlers: Object.fromEntries(plugins.updateHandlers.entries()),
    });
    current.current = booted;
    // The notes of the workspace left offer to undo gestures of a store that is gone.
    for (const note of notifier.notes()) notifier.dismissNote(note.id);
    const app = createApp({ booted, notifier, ui, env, plugins, packIds: packs.map((option) => option.pack.id), reload: start, startOver, restore: (pointId, as) => restore(pointId, { as }) });
    // The replacement that opened this workspace, if one did: Ctrl+Z takes it back.
    anchorReplaced(env.memory, booted.ws.store);
    say.current = app.t;
    followWrites(app);
    // The commands of every feature, in the order the features were plugged in.
    for (const commands of plugins.commands.values()) app.registry.registerAll(commands(app));
    // Then the controls of the command surface of the pack that are not plain commands (F-APP-38).
    app.registry.registerAll(surfaceCommands(app));
    // The shortcuts of the pack then those of the user, his theme, his density, his notes.
    unfollow.current?.();
    unfollow.current = followPreferences(app);
    ui.set({ drawer: null, selection: null, palette: false, history: false, menu: false });
    // A visit that names no page starts on the home page the user chose.
    if (opened.current === 0 && window.location.hash.replace(/^#\/?/, '') === '') {
      const home = homeRoute(app.personal.prefs.home(), env.memory.get(LAST_ROUTE_KEY), (page) => plugins.pages.get(page) !== undefined);
      if (!sameRoute(home, HOME)) {
        window.location.hash = routeHash(home);
        ui.set({ route: home });
      }
    }
    setBoot({ state: 'ready', app, opened: ++opened.current });
    // What the opening has to say, in the words of the pack (R-GAP-01, R-GAP-02): the read-only reason, the notices given once.
    const { ws } = booted;
    const said = openingTexts({
      verdict: ws.verdict, storedSchema: stored?.schemaVersion ?? ENGINE_SCHEMA, minEngine: stored?.minEngineSchema ?? ENGINE_SCHEMA, engine: ENGINE_SCHEMA,
      readOnly: ws.store.readOnly().on ? ws.store.readOnly().reason ?? '' : '', notices: ws.notices, backup: kept ? app.t('history.pointsWhere') : undefined,
    }, openingSay(ws.i18n));
    if (said.reason !== undefined && said.reason !== ws.store.readOnly().reason) app.setReadOnly(said.reason);
    for (const notice of said.notices) void notifier.inform(notice, { level: 'warning' });
    // The activity log, the reports after a save, the backup of the day, the room left in the storage.
    unkeep.current?.();
    unkeep.current = followUpkeep(app, { milliseconds: env.host ? env.host.now() - started : undefined });
  };

  /** Opens what the storage holds, or asks what to start from. */
  const start = async (): Promise<void> => {
    try {
      const { storage, stored } = await env.storage.open();
      const opening = resolveOpening(packs, stored);
      if (opening.kind === 'open') await open(opening.pack, storage, stored);
      else if (opening.kind === 'unknown') setBoot({ state: 'choose', storage, notice: t('firstRun.unknownPack', { pack: opening.packId }), unopened: stored ?? undefined });
      else setBoot({ state: 'choose', storage });
    } catch (error) {
      failed(error);
    }
  };

  /** The address of a record of the workspace left means nothing in the next one: a screen that shows none is kept. */
  const leaveScreens = (next?: Snapshot): void => {
    const { route } = ui.get();
    const kept = next && (route.page !== 'project' || Object.values(next.tables).some((rows) => rows.some((row) => row.id === route.projectId))) ? route : HOME;
    if (!sameRoute(kept, route)) window.location.hash = routeHash(kept);
    ui.set({ route: kept, drawer: null, selection: null, palette: false, history: false, saveState: 'saved', saveProblem: undefined });
  };

  /** Leaves the workspace of this computer, kept as a restore point: back to the first-run screen. */
  const startOver = async (): Promise<void> => {
    try {
      const booted = current.current;
      current.current = null;
      const storage = booted ? (await leaveWorkspace(env, booted)).storage : (await env.storage.open()).storage;
      leaveScreens();
      writeReplaced(env.memory, null);
      setBoot({ state: 'choose', storage });
    } catch (error) {
      failed(error);
    }
  };

  /** Brings back the workspace of a restore point, the running one being set aside first; says what went wrong. */
  const restore = async (
    pointId: string, how: { into?: WorkspaceStorage; before?: () => Promise<void>; as?: Pick<Replaced, 'direction' | 'kind'> } = {},
  ): Promise<string | void> => {
    const point = (await listRestorePoints(env)).find((candidate) => candidate.id === pointId);
    const pack = point ? findPack(packs, point.pack.id) : undefined;
    if (!point) return t('history.pointGone');
    if (!pack) return t('history.pointUnknownPack', { pack: point.pack.id });
    try {
      const booted = current.current;
      const storage = how.into ?? booted ?? (await env.storage.open()).storage;
      await how.before?.();
      const restored = await restoreWorkspace(env, storage, pointId, booted);
      if (!restored.ok) return t('history.pointGone');
      current.current = null;
      leaveScreens(booted?.ws.config.pack().id === pack.id ? restored.value : undefined);
      // The workspace left is the most recent point: Ctrl+Z brings it back, and Ctrl+Y makes the step again.
      const aside = booted ? (await listRestorePoints(env)).find((candidate) => candidate.reason === 'restore') : undefined;
      writeReplaced(env.memory, aside ? { direction: 'undo', kind: 'restore', ...how.as, point: aside.id } : null);
      // Taken back or made again, the workspace of the point is the running one: the point has nothing left to keep.
      if (how.as) await removeRestorePoint(env, pointId);
      await open(pack, storage, restored.value);
    } catch (error) {
      failed(error);
    }
  };

  useEffect(() => {
    applyTheme(ui.get().theme);
    void start();
  }, []);

  // R-APP-22: the document says the language it is written in (screen readers, hyphenation, the calendar), that of the workspace once it is open.
  const spoken = boot.state === 'ready' ? boot.app.locale : locale;
  useLayoutEffect(() => { document.documentElement.lang = spoken; }, [spoken]);

  if (boot.state === 'loading') return <div class="boot" role="status">{t('firstRun.loading')}</div>;
  if (boot.state === 'failed') {
    return (
      <div class="boot boot--failed" role="alert">
        <strong>{t('firstRun.failed')}</strong>
        <span>{boot.problem}</span>
        <Button data-testid="boot-retry" onClick={() => { setBoot({ state: 'loading' }); void start(); }}>{t('firstRun.retry')}</Button>
      </div>
    );
  }
  if (boot.state === 'choose') {
    const storage = boot.storage;
    // A new workspace replaces whatever the storage still holds (a workspace of an unknown pack), set aside first.
    const keepUnopened = async (): Promise<void> => {
      if (boot.unopened) await keepStoredWorkspace(env, boot.unopened);
    };
    const begin = async (pack: ConfigPack): Promise<void> => {
      try {
        await keepUnopened();
        rememberProfileDraft(env.memory, draft.current);
        await open(pack, await emptyStorage(storage));
      } catch (error) {
        failed(error);
      }
    };
    const importFile = async (): Promise<string | void> => {
      const file = await pickWorkspaceIn(env);
      if (!file) return;
      const read = readWorkspaceFile(env, file.text);
      if (!read.ok) return t('shell.importUnreadable', { file: file.name, problem: refusalText(firstWords, read.refusal) });
      const pack = findPack(packs, read.value.pack.id);
      if (!pack) return t('shell.importUnknownPack', { file: file.name, pack: read.value.pack.id });
      await keepUnopened();
      rememberProfileDraft(env.memory, draft.current);
      await writeSnapshot(storage, read.value);
      await putBackIn(env, file.files);
      await open(pack, storage, read.value);
    };
    return (
      <FirstRun
        options={packs} locale={locale} t={t} notice={boot.notice} onStart={begin} onImport={importFile}
        profile={draft.current} onProfile={(next) => { draft.current = next; }}
        env={env} onRestore={(pointId) => restore(pointId, { into: storage, before: keepUnopened })}
      />
    );
  }
  const app = boot.app;
  return (
    <AppContext.Provider value={app}>
      <KitScope app={app}>
        <ErrorBoundary key={boot.opened} app={app}>
          <Shell />
        </ErrorBoundary>
        <NotifierHost notifier={notifier} />
      </KitScope>
    </AppContext.Provider>
  );
}
