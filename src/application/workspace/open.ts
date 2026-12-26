// Opening a workspace: snapshot → compatibility verdict → store with the
// effective schema → seeding → pack updates → persistence (R-APP-02, R-DAT-13).
// A use case over the ports: the store engine, the clock and the storage are
// handed in by the composition root.
import { applyOverrides, settingsWordedIn, storeEntities } from '../../domain/config/effective-pack';
import { DEFAULT_COALESCE_SECONDS, DEFAULT_HISTORY_CHANGES, HISTORY_SETTINGS, META, SETTING_ENTITY } from '../../domain/model/kernel';
import type { ConfigPack } from '../../domain/model/pack';
import type { Snapshot, Verdict } from '../../domain/model/records';
import type { Derivation } from '../../domain/model/rules';
import type { SettingDef } from '../../domain/model/schema';
import { compatibility, ENGINE_SCHEMA, MIN_ENGINE_SCHEMA } from '../../domain/workspace/format';
import { createConfigService } from '../config/config-service';
import { seedWorkspace, type SeedReport } from '../config/seed';
import { createSettingsService } from '../config/settings';
import { runPackUpdates, type UpdateHandler, type UpdateReport } from '../config/updates';
import { installBudget } from '../budget/install';
import { installCheckpoints } from '../checkpoints/install';
import { installDocuments } from '../documents/rules';
import { createI18n, wordedRefusal, type Dictionary, type Locale } from '../i18n/i18n';
import { installPlanning } from '../planning/install';
import { installInUseGuard } from '../records/in-use';
import { installPlacement } from '../records/placement';
import { installStoredForm } from '../records/stored-form';
import { installWork } from '../work/install';
import { createListService, listFieldRule, type ListEditor } from '../lists/service';
import type { ConfigService, GestureNamer, I18n, KernelServices, SettingsService } from '../ports/services';
import type { StorageAdapter } from '../ports/storage';
import type { Store, StoreFactory } from '../ports/store';
import type { Clock, IdGenerator, UserProvider } from '../ports/system';
import { attachPersistence, type Persistence, type SaveState } from './persist';
import { applySnapshot } from './snapshot';

const MS_PER_SECOND = 1000;

/** A conversion step that brings a workspace to the storage schema `to`. */
export interface Migration {
  to: number;
  description: string;
  run(store: Store): void;
}

export interface OpenOptions {
  pack: ConfigPack;
  adapter: StorageAdapter;
  /** The store engine the workspace runs on. */
  createStore: StoreFactory;
  clock: Clock;
  /** Generator of the ids of the records and of the gestures. */
  newId: IdGenerator;
  user?: UserProvider;
  /** The key what is personal is stored under (the id of the profile in use); the name of the user when absent. */
  userKey?: UserProvider;
  handlers?: Record<string, UpdateHandler>;
  /** The calculations of derived fields plugged in by the features, by name (FieldDef.derived). */
  derivations?: Iterable<readonly [string, Derivation]>;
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
  /** The language of the user and the texts of the interface: `i18n` words everything with them from now on. */
  speak(locale: Locale, texts: Record<Locale, Dictionary>): void;
  /** CURRENT for a workspace just created. */
  verdict: Verdict;
  created: boolean;
  /** Notices to show once (a workspace written by a newer version…). */
  notices: string[];
  seed: SeedReport;
  updates: UpdateReport;
  persistence: Persistence | null;
}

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

/**
 * The history follows its settings, now and each time they change: how many
 * gestures are kept (all of them unless a number is set, within the size of the
 * history in record changes, § 8 bis A) and within
 * which delay two edits of the same cell become one entry.
 */
function followHistorySettings(store: Store, settings: SettingsService): void {
  const apply = (): void => {
    const limit = settings.getNumber(HISTORY_SETTINGS.limit, 0);
    store.setUndoLimit(limit >= 1 ? limit : Number.POSITIVE_INFINITY, settings.getNumber(HISTORY_SETTINGS.maxChanges, DEFAULT_HISTORY_CHANGES));
    store.setCoalesceWindow(settings.getNumber(HISTORY_SETTINGS.coalesceSeconds, DEFAULT_COALESCE_SECONDS) * MS_PER_SECOND);
  };
  apply();
  store.subscribe((change) => {
    if (change.entities.includes(SETTING_ENTITY)) apply();
  });
}

/** Opens the workspace held by the adapter, or creates it from the pack when there is none. */
export async function openWorkspace(options: OpenOptions): Promise<Workspace> {
  const clock = options.clock;
  const user = options.user ?? (() => '');
  const engine = options.engineSchema ?? ENGINE_SCHEMA;
  const snapshot = await options.adapter.load();
  // The services name their gestures and word their texts through this one object; the interface tells it the language of the user (`speak`).
  let texts: I18n | undefined;
  const store = options.createStore({
    entities: storeEntities(applyOverrides(options.pack, snapshot?.overrides ?? {})), clock, user, newUuid: options.newId,
    word: (refusal) => (texts ? wordedRefusal(texts, refusal) : refusal),
  });
  for (const [name, derive] of options.derivations ?? []) store.registerDerivation(name, derive);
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

  const name: GestureNamer = (key, fallback, params) => (texts?.has(key) ? texts.t(key, params) : fallback);
  const config = createConfigService(store, options.pack, name);
  const i18n = createI18n({ locale: config.pack().locale, labels: () => config.pack().labels });
  texts = i18n;
  const lists = createListService(store, () => config.pack().lists, name, () => config.reference().lists);
  // The settings of the application itself are named in the language spoken; worded again only when it or the pack changes.
  let worded: { pack: ConfigPack; locale: Locale; settings: readonly SettingDef[] } | undefined;
  const settingDefs = (): readonly SettingDef[] => {
    const pack = config.pack();
    if (worded?.pack !== pack || worded.locale !== i18n.locale) worded = { pack, locale: i18n.locale, settings: settingsWordedIn(pack.settings, pack.locale, i18n.locale) };
    return worded.settings;
  };
  const settings = createSettingsService(store, settingDefs, options.userKey ?? user, name, lists);
  store.addRule(listFieldRule(() => config.pack().lists));
  // The work rules of the pack run in every transaction, whatever writes (form, grid, paste, import).
  installWork({ store, config, settings, lists, clock, user });
  installPlanning({ store, config, settings, lists, clock, user, i18n });
  installCheckpoints({ store, config, settings, lists, clock, user, i18n });
  installBudget({ store, config, settings, lists, clock, user, i18n });
  installDocuments({ store, config, settings, lists, clock, user, i18n });
  // An ordered catalogue that places its new records itself (entity option `autoPlace`).
  installPlacement(store);
  installStoredForm(store);
  // A record that others still use is not deleted (entity option `keptWhileUsed`).
  installInUseGuard(store);
  followHistorySettings(store, settings);

  let seed: SeedReport = { lists: {}, records: {} };
  let updates: UpdateReport = { done: [], labels: [], warnings: [], kept: [], refused: [], journal: [], summary: '' };
  if (readOnly) {
    store.setReadOnly(readOnly);
  } else {
    const seeded = seedWorkspace(store, config.pack(), name);
    if (seeded.ok) seed = seeded.value;
    else options.log?.('WARN', `Seeding refused: ${seeded.refusal.message}`);
    updates = runPackUpdates(
      { store, pack: config.pack(), settings, handlers: options.handlers, name, log: options.log },
      { fromZero: !snapshot, schemaCurrent: verdict !== 'NEWER' },
    );
    const packMark = { id: options.pack.id, version: options.pack.version };
    const storedPack = store.getMeta<{ id?: string; version?: number }>(META.pack);
    if (storedPack?.id !== packMark.id || storedPack?.version !== packMark.version) store.setMeta(META.pack, packMark);
  }
  // A new workspace is stored at once: closing the page loses nothing.
  await persistence?.flush();

  return {
    store, config, settings, lists, i18n,
    speak(locale, words) {
      for (const known of ['en', 'fr'] as const) i18n.register(known, words[known]);
      i18n.speak(locale);
    },
    clock, user, verdict, created: !snapshot, notices, seed, updates, persistence,
  };
}
