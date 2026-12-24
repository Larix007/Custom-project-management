// Opening a workspace: snapshot → compatibility verdict → store with the
// effective schema → seeding → pack updates → persistence (R-APP-02, R-DAT-13).
import { META } from '../model/kernel';
import type { ConfigPack } from '../model/pack';
import type { Snapshot, Verdict } from '../model/records';
import type {
  Clock, ConfigService, I18n, KernelServices, SettingsService, StorageAdapter, Store, UserProvider,
} from '../model/services';
import { createI18n } from '../i18n';
import { createListService, listFieldRule, type ListEditor } from '../lists/service';
import { attachPersistence, type Persistence, type SaveState } from '../storage/persist';
import { applySnapshot, compatibility, ENGINE_SCHEMA, MIN_ENGINE_SCHEMA } from '../storage/snapshot';
import { createStore } from '../store/store';
import { createConfigService } from './config-service';
import { applyOverrides, storeEntities } from './effective-pack';
import { seedWorkspace, type SeedReport } from './seed';
import { createSettingsService } from './settings';
import { runPackUpdates, type UpdateHandler, type UpdateReport } from './updates';

/** A conversion step that brings a workspace to the storage schema `to`. */
export interface Migration {
  to: number;
  description: string;
  run(store: Store): void;
}

export interface OpenOptions {
  pack: ConfigPack;
  adapter: StorageAdapter;
  clock?: Clock;
  user?: UserProvider;
  handlers?: Record<string, UpdateHandler>;
  migrations?: Migration[];
  /** Storage schema of the engine; the current one by default (tests of the verdicts). */
  engineSchema?: number;
  /** `false`: nothing is saved by itself (tests, read-only inspection). */
  persist?: boolean;
  debounceMs?: number;
  onSaveState?: (state: SaveState, error?: unknown) => void;
  log?: (level: 'INFO' | 'WARN', message: string) => void;
}

export interface Workspace extends KernelServices {
  store: Store;
  config: ConfigService;
  settings: SettingsService;
  lists: ListEditor;
  i18n: I18n;
  /** CURRENT for a workspace just created. */
  verdict: Verdict;
  created: boolean;
  /** Notices to show once (a workspace written by a newer version…). */
  notices: string[];
  seed: SeedReport;
  updates: UpdateReport;
  persistence: Persistence | null;
}

const systemClock: Clock = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

function migrate(store: Store, snapshot: Snapshot, engine: number, options: OpenOptions): string {
  const steps = (options.migrations ?? [])
    .filter((step) => step.to > snapshot.schemaVersion && step.to <= engine)
    .sort((a, b) => a.to - b.to);
  for (const step of steps) {
    try {
      step.run(store);
      // The version is written step by step: a failed conversion resumes at the next opening.
      store.setMeta(META.schemaVersion, step.to);
    } catch (error) {
      const problem = error instanceof Error ? error.message : String(error);
      options.log?.('WARN', `Conversion to schema ${step.to} (${step.description}) failed: ${problem}`);
      return `the conversion to schema ${step.to} failed (${problem})`;
    }
  }
  store.setMeta(META.minEngineSchema, Math.max(snapshot.minEngineSchema, MIN_ENGINE_SCHEMA));
  store.setMeta(META.schemaVersion, engine);
  return '';
}

/** Opens the workspace held by the adapter, or creates it from the pack when there is none. */
export async function openWorkspace(options: OpenOptions): Promise<Workspace> {
  const clock = options.clock ?? systemClock;
  const user = options.user ?? (() => '');
  const engine = options.engineSchema ?? ENGINE_SCHEMA;
  const snapshot = await options.adapter.load();
  const store = createStore({
    entities: storeEntities(applyOverrides(options.pack, snapshot?.overrides ?? {})), clock, user,
  });
  const notices: string[] = [];
  let verdict: Verdict = 'CURRENT';
  let readOnly = '';
  if (snapshot) applySnapshot(store, snapshot);
  // Attached before anything is written: what the opening itself changes (seeds,
  // updates, counters, the notice given once) is saved like any other change.
  const persistence = options.persist === false
    ? null
    : attachPersistence(store, options.adapter, { clock, debounceMs: options.debounceMs, onState: options.onSaveState });

  if (snapshot) {
    verdict = compatibility(snapshot.schemaVersion, snapshot.minEngineSchema, engine);
    if (snapshot.pack.id && snapshot.pack.id !== options.pack.id) {
      readOnly = `this workspace was made with the configuration '${snapshot.pack.id}', not '${options.pack.id}'`;
    } else if (verdict === 'TOO_OLD') {
      readOnly = 'this workspace was written by a newer version of the application: update the application to change it';
    } else if (verdict === 'MIGRATE') {
      readOnly = migrate(store, snapshot, engine, options);
    } else if (verdict === 'NEWER' && store.getMeta(META.newerNoticeShown) !== snapshot.schemaVersion) {
      // Writes are allowed; the notice is given once (R-DAT-13).
      notices.push('This workspace was written by a newer version of the application: some of its data may not show here.');
      store.setMeta(META.newerNoticeShown, snapshot.schemaVersion);
    }
  } else {
    store.setMeta(META.schemaVersion, engine);
    store.setMeta(META.minEngineSchema, Math.min(MIN_ENGINE_SCHEMA, engine));
    store.setMeta(META.createdOn, clock());
    store.setMeta(META.createdBy, user());
  }

  const config = createConfigService(store, options.pack);
  const lists = createListService(store, () => config.pack().lists);
  const settings = createSettingsService(store, () => config.pack().settings, user);
  store.addRule(listFieldRule(() => config.pack().lists));
  // The depth of the history is a choice of the pack: a number, or "unlimited" (§ 8 bis A).
  const core = config.feature<{ undoLimit?: number | 'unlimited' }>('core');
  if (core?.undoLimit === 'unlimited') store.setUndoLimit(Number.POSITIVE_INFINITY);
  else if (typeof core?.undoLimit === 'number') store.setUndoLimit(core.undoLimit);

  let seed: SeedReport = { lists: {}, records: {} };
  let updates: UpdateReport = { done: [], labels: [], warnings: [], kept: [], summary: '' };
  if (readOnly) {
    store.setReadOnly(readOnly);
  } else {
    const seeded = seedWorkspace(store, config.pack());
    if (seeded.ok) seed = seeded.value;
    else options.log?.('WARN', `Seeding refused: ${seeded.refusal.message}`);
    updates = runPackUpdates(
      { store, pack: config.pack(), settings, handlers: options.handlers, log: options.log },
      { fromZero: !snapshot, schemaCurrent: verdict !== 'NEWER' },
    );
    const packMark = { id: options.pack.id, version: options.pack.version };
    const storedPack = store.getMeta<{ id?: string; version?: number }>(META.pack);
    if (storedPack?.id !== packMark.id || storedPack?.version !== packMark.version) store.setMeta(META.pack, packMark);
  }
  // A new workspace is stored at once: closing the page loses nothing.
  await persistence?.flush();

  const i18n = createI18n({ locale: config.pack().locale, labels: () => config.pack().labels });
  return {
    store, config, settings, lists, i18n, clock, user, verdict, created: !snapshot, notices, seed, updates, persistence,
  };
}
