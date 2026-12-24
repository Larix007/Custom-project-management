// The root component: opens the storage, asks what to start from when it is
// empty (first run), opens the workspace with the pack it was made with,
// assembles the application and shows the shell; a workspace that cannot be
// opened says why.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createI18n } from '../../core/i18n';
import type { ConfigPack } from '../../core/model/pack';
import { KitContext, type Translate } from '../kit/context';
import { createNotifier, NotifierHost } from '../kit/notify';
import { KIT_TEXTS } from '../kit/texts';
import { AppContext } from './app-context';
import { createApp, type App as AppModel } from './app-model';
import {
  bootWorkspace, emptyStorage, forgetWorkspace, openStorage, pickTextFile, readWorkspaceFile, themeMemory, writeSnapshot,
  type Booted, type WorkspaceStorage,
} from './bootstrap';
import { applyTheme, shellCommands } from './commands';
import { FirstRun } from './FirstRun';
import { findPack, firstRunLocale, resolveOpening, type PackOption } from './pack-choice';
import { HOME, parseRoute, routeHash } from './routing';
import { Shell } from './Shell';
import type { Slots } from './slots';
import { SHELL_TEXTS } from './texts';
import { createUiState } from './ui-state';

export interface AppProps {
  /** The packs a workspace can start from; the first one is the default. */
  packs: readonly PackOption[];
  slots: Slots;
}

type Boot =
  | { state: 'loading' }
  | { state: 'failed'; problem: string }
  | { state: 'choose'; storage: WorkspaceStorage; notice?: string }
  | { state: 'ready'; app: AppModel };

export function App({ packs, slots }: AppProps): JSX.Element {
  const [boot, setBoot] = useState<Boot>({ state: 'loading' });
  const notifier = useMemo(() => createNotifier(), []);
  const ui = useMemo(() => createUiState({ theme: themeMemory.get(), route: parseRoute(window.location.hash) }), []);
  const current = useRef<Booted | null>(null);
  // The screens shown before a pack is chosen speak the language of the browser.
  const locale = useMemo(() => firstRunLocale(typeof navigator === 'undefined' ? undefined : navigator.language), []);
  const t = useMemo<Translate>(() => {
    const i18n = createI18n({ locale, extra: { en: { ...KIT_TEXTS.en, ...SHELL_TEXTS.en }, fr: { ...KIT_TEXTS.fr, ...SHELL_TEXTS.fr } } });
    return (key, params) => i18n.t(key, params);
  }, [locale]);
  const failed = (error: unknown): void => setBoot({ state: 'failed', problem: error instanceof Error ? error.message : String(error) });

  const open = async (pack: ConfigPack, storage: WorkspaceStorage): Promise<void> => {
    const booted = await bootWorkspace({ pack, storage, onSaveState: (saveState) => ui.set({ saveState }) });
    current.current = booted;
    const app = createApp({ booted, notifier, ui, packIds: packs.map((option) => option.pack.id), reload: start, startOver });
    app.registry.registerAll(shellCommands(app));
    for (const commands of slots.commands) app.registry.registerAll(commands(app));
    app.registry.applyOverrides(booted.ws.config.pack().commands ?? []);
    ui.set({ drawer: null, selection: null, palette: false });
    setBoot({ state: 'ready', app });
    // What the opening has to say once (a workspace written by a newer version…).
    for (const notice of booted.ws.notices) void notifier.inform(notice, { level: 'warning' });
  };

  /** Opens what the storage holds, or asks what to start from. */
  const start = async (): Promise<void> => {
    try {
      const { storage, stored } = await openStorage();
      const opening = resolveOpening(packs, stored);
      if (opening.kind === 'open') await open(opening.pack, storage);
      else setBoot({ state: 'choose', storage, notice: opening.kind === 'unknown' ? t('firstRun.unknownPack', { pack: opening.packId }) : undefined });
    } catch (error) {
      failed(error);
    }
  };

  /** Forgets the workspace of this computer: back to the first-run screen. */
  const startOver = async (): Promise<void> => {
    try {
      const booted = current.current;
      current.current = null;
      const storage = booted ? await forgetWorkspace(booted) : (await openStorage()).storage;
      // The address of a record of the workspace left means nothing in the next one.
      window.location.hash = routeHash(HOME);
      ui.set({ route: HOME, drawer: null, selection: null, palette: false, saveState: 'saved' });
      setBoot({ state: 'choose', storage });
    } catch (error) {
      failed(error);
    }
  };

  useEffect(() => {
    applyTheme(ui.get().theme);
    void start();
  }, []);

  if (boot.state === 'loading') return <div class="boot" role="status">{t('firstRun.loading')}</div>;
  if (boot.state === 'failed') {
    return (
      <div class="boot boot--failed" role="alert">
        <strong>{t('firstRun.failed')}</strong>
        <span>{boot.problem}</span>
      </div>
    );
  }
  if (boot.state === 'choose') {
    const storage = boot.storage;
    // A new workspace replaces whatever the storage still holds (a workspace of an unknown pack).
    const begin = async (pack: ConfigPack): Promise<void> => {
      try {
        await open(pack, await emptyStorage(storage));
      } catch (error) {
        failed(error);
      }
    };
    const importFile = async (): Promise<string | void> => {
      const file = await pickTextFile('.json,application/json');
      if (!file) return;
      const read = readWorkspaceFile(file.text);
      if (!read.ok) return t('shell.importUnreadable', { file: file.name, problem: read.refusal.message });
      const pack = findPack(packs, read.value.pack.id);
      if (!pack) return t('shell.importUnknownPack', { file: file.name, pack: read.value.pack.id });
      await writeSnapshot(storage, read.value);
      await open(pack, storage);
    };
    return <FirstRun options={packs} locale={locale} t={t} notice={boot.notice} onStart={begin} onImport={importFile} />;
  }
  const app = boot.app;
  return (
    <AppContext.Provider value={app}>
      <KitContext.Provider value={{ t: app.t }}>
        <Shell slots={slots} />
        <NotifierHost notifier={notifier} />
      </KitContext.Provider>
    </AppContext.Provider>
  );
}
