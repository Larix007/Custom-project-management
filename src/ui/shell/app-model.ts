// The application as the interface sees it: the workspace, the command
// registry, the notifier and the interface state, assembled once at start.
import { createCommandRegistry, type CommandRegistry, type CommandState, type Ctx, type MenuItem } from '../../application/commands';
import type { Environment } from '../../application/ports/environment';
import {
  createDashboards, createPreferences, createSavedViews, createShortcutEditor,
  type DashboardService, type Preferences, type ProfileService, type SavedViewService, type ShortcutEditor,
} from '../../application/personal';
import { arrangeTabs, firstWeekday, formatDate } from '../../domain/personal';
import type { Identity } from '../../application/ports/system';
import type { Workspace } from '../../application/workspace/open';
import { deviceIdentity, type Booted } from '../../application/workspace/session';
import { createI18n, refusalText } from '../../application/i18n/i18n';
import type { GestureInfo, Refusal } from '../../domain/model/records';
import { settingsWordedIn } from '../../domain/config/effective-pack';
import { SURFACE_PREFIX } from '../../domain/maintenance/surface';
import type { EntityDef, FieldDef, SettingDef, ViewDef } from '../../domain/model/schema';
import { containerField, refOptions, refTitle, type DraftProblem, type RefOption } from '../../domain/records';
import type { DisplayFormats, Translate } from '../kit/context';
import { createGridHub, type GridHub } from '../kit/grid/hub';
import type { Notifier } from '../kit/notify';
import { AGENDA_TEXTS } from '../../application/agenda/texts';
import { ARCHIVE_TEXTS } from '../../application/archive/texts';
import { DOCUMENT_TEXTS } from '../../application/documents/texts';
import { BUDGET_TEXTS } from '../../application/budget/texts';
import { ADJUST_TEXTS } from '../../application/budget-adjust/texts';
import { VERSION_TEXTS } from '../../application/budget-versions/texts';
import { CHECKPOINT_TEXTS } from '../../application/checkpoints/texts';
import { GANTT_TEXTS } from '../../application/gantt/texts';
import { GUIDE_TEXTS } from '../../application/guide/texts';
import { HELP_TEXTS } from '../../application/help/texts';
import { IMPORT_TEXTS } from '../../application/imports/texts';
import { MAINTENANCE_TEXTS } from '../../application/maintenance/texts';
import { MATRIX_TEXTS } from '../../application/matrix/texts';
import { COMMENT_TEXTS } from '../../application/comments/texts';
import { OUTLINE_TEXTS } from '../../application/outline/texts';
import { OVERVIEW_TEXTS } from '../../application/overview/texts';
import { PROJECTS_TEXTS } from '../../application/projects/texts';
import { PLANNING_TEXTS } from '../../application/planning/texts';
import { REFERENTIALS_TEXTS } from '../../application/referentials/texts';
import { TEMPLATE_TEXTS } from '../../application/templates/texts';
import { WORK_TEXTS } from '../../application/work/texts';
import { VARIANCE_TEXTS } from '../../application/variance/texts';
import { KIT_TEXTS } from '../kit/texts';
import type { ShellPlugins } from './plugins';
import { routeHash, type Route } from './routing';
import { SHELL_TEXTS } from './texts';
import type { DrawerState, UiState } from './ui-state';

/** What each user arranges for himself (architecture § 8 bis D), stored under the profile in use. */
export interface Personal {
  profiles: ProfileService;
  prefs: Preferences;
  views: SavedViewService;
  shortcuts: ShortcutEditor;
  dashboards: DashboardService;
}

/** The kind of view a dashboard feature registers; the shell names no view folder, only this extension point. */
const DASHBOARD_VIEW = 'dashboard';

export interface App {
  ws: Workspace;
  personal: Personal;
  /** How the user in use reads dates and numbers. */
  formats(): DisplayFormats;
  /** Makes this device use another profile: every screen is drawn again for it. */
  switchProfile(id: string): Promise<void>;
  /** Every view of a project, whatever the user shows of them. */
  allProjectViews(): ViewDef[];
  booted: Booted;
  /** The adapters of the outside world (files, storage, the memory of the device). */
  env: Environment;
  /** What the features plugged in. */
  plugins: ShellPlugins;
  /** The name of the user of this device. */
  identity: Identity;
  registry: CommandRegistry;
  notifier: Notifier;
  ui: UiState;
  t: Translate;
  /** The language of the interface: the one the user chose, else the one of the pack. */
  locale: 'fr' | 'en';
  /** The settings as the screens name them: those of the application itself in the language of the interface. */
  settingDefs(): SettingDef[];
  /** The entity whose records are the projects (the root level of the pack). */
  projectEntity: string;
  /** The context commands receive: services, where the user is, what is selected. */
  ctx(extra?: Partial<Ctx>): Ctx;
  /** Runs a command; a refusal is shown to the user. Resolves true when it ran. */
  run(id: string, extra?: Partial<Ctx>): Promise<boolean>;
  /** Whether a command can run now; the reason of a read-only refusal is said in the language of the interface. */
  state(id: string, extra?: Partial<Ctx>): CommandState;
  /** Command ids as the lines of a toolbar or of a menu, reasons translated as in `state`. */
  menu(ids: readonly string[], extra?: Partial<Ctx>): MenuItem[];
  /** A refusal or a problem in the language of the interface. */
  say(refusal: Pick<Refusal, 'code' | 'message' | 'params'>): string;
  problemText(problem: DraftProblem): string;
  /** How creating a record of this entity is named: the pack's own wording ("new.<entity>") when it gives one. */
  newLabel(def: EntityDef): string;
  /** The label of a gesture in the history: "Ajout : Tâche". */
  gesture(kind: 'create' | 'edit' | 'delete' | 'restore' | 'activate' | 'deactivate' | 'moveUp' | 'moveDown' | 'paste' | 'clear' | 'fill' | 'cut', def: EntityDef): GestureInfo;
  /** Which grid the commands of the grid act upon: the one the user works in. */
  grids: GridHub;
  navigate(route: Route): void;
  openRecord(entity: string, id: string, siblings?: readonly string[]): void;
  openCreate(entity: string, preset?: Record<string, unknown>, hidden?: readonly string[]): void;
  closeDrawer(): void;
  /** The id of the project shown, if any. */
  currentProject(): string | undefined;
  /** The views of a project the user shows, in his order. */
  projectViews(): ViewDef[];
  /** What a reference field of a record offers. */
  refs(def: EntityDef, field: FieldDef, record: Record<string, unknown> | undefined): RefOption[];
  refLabel(field: FieldDef, id: string): string;
  /** The ids of the packs this application delivers: a workspace of another pack cannot be opened. */
  packIds: readonly string[];
  /** Reopens the workspace from its storage (after an import). */
  reload(): Promise<void>;
  /** Leaves the workspace of this computer, kept as a restore point, and shows the first-run screen. */
  startOver(): Promise<void>;
  /** Brings back the workspace of a restore point; resolves with what went wrong, if anything. */
  restore(pointId: string): Promise<string | void>;
  /** Locks or unlocks the workspace; every screen follows at once. */
  setReadOnly(reason: string | null): void;
  /** Called when something the store does not announce changed (the read-only state). */
  onRefresh(listener: () => void): () => void;
  /** How many times that happened: a screen drawn before it listens sees what it missed. */
  refreshes(): number;
}

export interface AppParts {
  booted: Booted;
  notifier: Notifier;
  ui: UiState;
  env: Environment;
  plugins: ShellPlugins;
  packIds: readonly string[];
  reload(): Promise<void>;
  startOver(): Promise<void>;
  restore(pointId: string): Promise<string | void>;
}

export function createApp(parts: AppParts): App {
  const { booted, notifier, ui, env, plugins } = parts;
  const ws = booted.ws;
  const registry = createCommandRegistry();
  const pack = () => ws.config.pack();
  // The texts of the interface over those of the kernel; the labels of the pack win over both.
  const prefs = createPreferences(ws.settings);
  const language = prefs.language();
  const i18n = createI18n({
    locale: language === 'auto' ? pack().locale : language, labels: () => pack().labels,
    extra: {
      en: { ...DOCUMENT_TEXTS.en, ...ARCHIVE_TEXTS.en, ...KIT_TEXTS.en, ...SHELL_TEXTS.en, ...MAINTENANCE_TEXTS.en, ...REFERENTIALS_TEXTS.en, ...GUIDE_TEXTS.en, ...HELP_TEXTS.en, ...WORK_TEXTS.en, ...MATRIX_TEXTS.en, ...PLANNING_TEXTS.en, ...GANTT_TEXTS.en, ...IMPORT_TEXTS.en, ...CHECKPOINT_TEXTS.en, ...BUDGET_TEXTS.en, ...ADJUST_TEXTS.en, ...VERSION_TEXTS.en, ...AGENDA_TEXTS.en, ...TEMPLATE_TEXTS.en, ...OUTLINE_TEXTS.en, ...OVERVIEW_TEXTS.en, ...COMMENT_TEXTS.en, ...PROJECTS_TEXTS.en, ...VARIANCE_TEXTS.en },
      fr: { ...DOCUMENT_TEXTS.fr, ...ARCHIVE_TEXTS.fr, ...KIT_TEXTS.fr, ...SHELL_TEXTS.fr, ...MAINTENANCE_TEXTS.fr, ...REFERENTIALS_TEXTS.fr, ...GUIDE_TEXTS.fr, ...HELP_TEXTS.fr, ...WORK_TEXTS.fr, ...MATRIX_TEXTS.fr, ...PLANNING_TEXTS.fr, ...GANTT_TEXTS.fr, ...IMPORT_TEXTS.fr, ...CHECKPOINT_TEXTS.fr, ...BUDGET_TEXTS.fr, ...ADJUST_TEXTS.fr, ...VERSION_TEXTS.fr, ...AGENDA_TEXTS.fr, ...TEMPLATE_TEXTS.fr, ...OUTLINE_TEXTS.fr, ...OVERVIEW_TEXTS.fr, ...COMMENT_TEXTS.fr, ...PROJECTS_TEXTS.fr, ...VARIANCE_TEXTS.fr },
    },
  });
  const t: Translate = (key, params) => i18n.t(key, params);
  const projectEntity = pack().levels.find((level) => !level.parent)?.entity ?? pack().entities[0]?.key ?? '';
  let drawerGuard: (() => Promise<boolean>) | null = null;
  const refreshListeners = new Set<() => void>();
  let refreshCount = 0;
  // The kernel words the read-only refusal in English; a command that writes is refused for that reason first.
  const lockedReason = (id: string): string | undefined => {
    const readOnly = ws.store.readOnly();
    return readOnly.on && registry.get(id)?.writes ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  };

  // The services name their gestures in the language of the pack, as the kernel does: the history reads them.
  const named = (key: string, fallback: string, params?: Record<string, unknown>): string => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fallback);
  const userKey = (): string => booted.profiles.current().id;
  const personal: Personal = {
    profiles: booted.profiles,
    prefs,
    views: createSavedViews({
      store: ws.store, settings: ws.settings, userKey, memory: env.memory, name: named,
      reservedNames: () => [t('views.standard')], copyWord: () => t('views.copyWord'),
    }),
    shortcuts: createShortcutEditor(registry, prefs, () => pack().commands ?? []),
    dashboards: createDashboards(
      ws.settings, ws.config,
      () => new Map(Array.from(plugins.widgets.entries()).map(([id, widget]) => [id, { size: widget.size, scopes: widget.scopes }])), named,
    ),
  };

  const app: App = {
    personal,
    locale: i18n.locale,
    settingDefs: () => settingsWordedIn(pack().settings, pack().locale, i18n.locale),
    formats() {
      const signs = prefs.numberSigns();
      const format = prefs.dateFormat();
      return { group: signs.group, decimal: signs.decimal, date: (iso) => formatDate(iso, format), monthFirst: format === 'mdy', firstWeekday: firstWeekday(prefs.weekStart()) };
    },
    async switchProfile(id) {
      const switched = booted.profiles.switchTo(id);
      if (!switched.ok) {
        notifier.note(app.say(switched.refusal), { level: 'warning' });
        return;
      }
      // Everything is saved, then the workspace is opened again for the other profile.
      await ws.persistence?.flush();
      await parts.reload();
    },
    allProjectViews() {
      const views = pack().views.filter((view) => (view.scope ?? 'project') === 'project').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      // A project has its dashboard as soon as the feature is plugged in: last of the tabs unless the pack
      // places one itself; the user moves or hides it like any other tab.
      if (plugins.views.has(DASHBOARD_VIEW) && !views.some((view) => view.kind === DASHBOARD_VIEW)) {
        views.push({ id: DASHBOARD_VIEW, label: t('nav.dashboard'), kind: DASHBOARD_VIEW, scope: 'project' });
      }
      return views;
    },
    ws, booted, env, plugins, identity: deviceIdentity(env.memory), registry, notifier, ui, t, projectEntity, packIds: parts.packIds,
    grids: createGridHub(),
    ctx(extra = {}) {
      const state = ui.get();
      const route = state.route;
      return {
        services: ws,
        view: route.page === 'project' ? route.viewId ?? app.projectViews()[0]?.id : route.page,
        project: app.currentProject(),
        selection: state.selection ?? undefined,
        ...extra,
      };
    },
    state(id, extra) {
      const state = registry.state(id, app.ctx(extra));
      return state.enabled ? state : { enabled: false, reason: lockedReason(id) ?? state.reason };
    },
    menu(ids, extra) {
      return registry.menu(ids, app.ctx(extra)).map((item) => {
        if (item.kind !== 'command') return item;
        // A control of the command surface reads by its own name in a menu, not by its place ("Home › Data › Parts": the palette).
        const label = item.id.startsWith(SURFACE_PREFIX) ? item.label.split(' › ').pop() ?? item.label : item.label;
        return item.enabled ? { ...item, label } : { ...item, label, reason: lockedReason(item.id) ?? item.reason };
      });
    },
    async run(id, extra) {
      // A gesture that cannot be undone says so, and waits for a yes, before it runs (architecture § 8 bis A).
      const result = await registry.run(id, app.ctx(extra), (warning) => notifier.confirm(warning, {
        title: t('history.irreversibleTitle'), level: 'warning', destructive: true, yes: t('history.irreversibleYes'), no: t('kit.cancel'),
      }));
      if (result.ok) return true;
      const text = app.say(result.refusal);
      // A greyed command that is run anyway (shortcut) says why in one line.
      if (text.length > 0) notifier.note(text, { level: 'warning' });
      return false;
    },
    say(refusal) {
      return refusalText(i18n, { code: refusal.code, message: refusal.message, params: refusal.params });
    },
    problemText(problem) {
      return app.say(problem);
    },
    newLabel(def) {
      return i18n.has(`new.${def.key}`) ? t(`new.${def.key}`) : t('records.add', { label: def.label });
    },
    gesture(kind, def) {
      return { label: t(`gesture.${kind}`, { label: def.label }) };
    },
    navigate(route) {
      const hash = routeHash(route);
      if (window.location.hash === hash) ui.set({ route });
      else window.location.hash = hash;
    },
    openRecord(entity, id, siblings) {
      setDrawer({ mode: 'record', entity, id, siblings });
    },
    openCreate(entity, preset = {}, hidden) {
      setDrawer({ mode: 'create', entity, preset, hidden });
    },
    closeDrawer() {
      setDrawer(null);
    },
    currentProject() {
      const route = ui.get().route;
      return route.page === 'project' ? route.projectId : undefined;
    },
    projectViews() {
      return arrangeTabs(app.allProjectViews(), prefs.tabs());
    },
    refs(def, field, record) {
      const container = containerField(def, projectEntity);
      const containerId = container && typeof record?.[container] === 'string' ? (record[container] as string) : app.currentProject();
      const self = typeof record?.id === 'string' && record.id.length > 0 ? { entity: def.key, id: record.id } : undefined;
      return refOptions(ws.store, field, { containerEntity: projectEntity, containerId, self });
    },
    refLabel(field, id) {
      return refTitle(ws.store, field.ref, id, t('common.inactive'));
    },
    reload: parts.reload,
    startOver: parts.startOver,
    restore: parts.restore,
    setReadOnly(reason) {
      ws.store.setReadOnly(reason);
      refreshCount += 1;
      for (const listener of Array.from(refreshListeners)) listener();
    },
    onRefresh(listener) {
      refreshListeners.add(listener);
      return () => refreshListeners.delete(listener);
    },
    refreshes: () => refreshCount,
  };

  /** The drawer changes only when what it holds is saved or given up. */
  function setDrawer(next: DrawerState | null): void {
    const guard = drawerGuard;
    if (!guard || ui.get().drawer === null) {
      ui.set({ drawer: next });
      return;
    }
    void guard().then((leave) => {
      if (leave) ui.set({ drawer: next });
    });
  }
  drawerGuards.set(app, (guard) => {
    drawerGuard = guard;
  });
  return app;
}

const drawerGuards = new WeakMap<App, (guard: (() => Promise<boolean>) | null) => void>();

/** The open drawer says how to ask before its unsaved entries are left. */
export function setDrawerGuard(app: App, guard: (() => Promise<boolean>) | null): void {
  drawerGuards.get(app)?.(guard);
}
