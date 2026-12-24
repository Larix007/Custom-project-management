// The application as the interface sees it: the workspace, the command
// registry, the notifier and the interface state, assembled once at start.
import { createCommandRegistry, type CommandRegistry, type CommandState, type Ctx, type MenuItem } from '../../core/commands';
import type { Workspace } from '../../core/config';
import { createI18n, refusalText } from '../../core/i18n';
import type { GestureInfo, Refusal } from '../../core/model/records';
import type { EntityDef, FieldDef, ViewDef } from '../../core/model/schema';
import { containerField, refOptions, refTitle, type DraftProblem, type RefOption } from '../../core/records';
import type { Translate } from '../kit/context';
import type { Notifier } from '../kit/notify';
import { KIT_TEXTS } from '../kit/texts';
import type { Booted } from './bootstrap';
import { routeHash, type Route } from './routing';
import { SHELL_TEXTS } from './texts';
import type { DrawerState, UiState } from './ui-state';

export interface App {
  ws: Workspace;
  booted: Booted;
  registry: CommandRegistry;
  notifier: Notifier;
  ui: UiState;
  t: Translate;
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
  gesture(kind: 'create' | 'edit' | 'delete' | 'activate' | 'deactivate' | 'moveUp' | 'moveDown' | 'paste' | 'clear', def: EntityDef): GestureInfo;
  navigate(route: Route): void;
  openRecord(entity: string, id: string, siblings?: readonly string[]): void;
  openCreate(entity: string, preset?: Record<string, unknown>, hidden?: readonly string[]): void;
  closeDrawer(): void;
  /** The id of the project shown, if any. */
  currentProject(): string | undefined;
  /** The views of a project, in order. */
  projectViews(): ViewDef[];
  /** What a reference field of a record offers. */
  refs(def: EntityDef, field: FieldDef, record: Record<string, unknown> | undefined): RefOption[];
  refLabel(field: FieldDef, id: string): string;
  /** The ids of the packs this application delivers: a workspace of another pack cannot be opened. */
  packIds: readonly string[];
  /** Reopens the workspace from its storage (after an import). */
  reload(): Promise<void>;
  /** Forgets the workspace of this computer and shows the first-run screen. */
  startOver(): Promise<void>;
  /** Locks or unlocks the workspace; every screen follows at once. */
  setReadOnly(reason: string | null): void;
  /** Called when something the store does not announce changed (the read-only state). */
  onRefresh(listener: () => void): () => void;
}

export interface AppParts {
  booted: Booted;
  notifier: Notifier;
  ui: UiState;
  packIds: readonly string[];
  reload(): Promise<void>;
  startOver(): Promise<void>;
}

export function createApp(parts: AppParts): App {
  const { booted, notifier, ui } = parts;
  const ws = booted.ws;
  const registry = createCommandRegistry();
  const pack = () => ws.config.pack();
  // The texts of the interface over those of the kernel; the labels of the pack win over both.
  const i18n = createI18n({
    locale: pack().locale, labels: () => pack().labels,
    extra: { en: { ...KIT_TEXTS.en, ...SHELL_TEXTS.en }, fr: { ...KIT_TEXTS.fr, ...SHELL_TEXTS.fr } },
  });
  const t: Translate = (key, params) => i18n.t(key, params);
  const projectEntity = pack().levels.find((level) => !level.parent)?.entity ?? pack().entities[0]?.key ?? '';
  let drawerGuard: (() => Promise<boolean>) | null = null;
  const refreshListeners = new Set<() => void>();
  // The kernel words the read-only refusal in English; a command that writes is refused for that reason first.
  const lockedReason = (id: string): string | undefined => {
    const readOnly = ws.store.readOnly();
    return readOnly.on && registry.get(id)?.writes ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  };

  const app: App = {
    ws, booted, registry, notifier, ui, t, projectEntity, packIds: parts.packIds,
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
      return registry.menu(ids, app.ctx(extra)).map((item) =>
        (item.kind === 'command' && !item.enabled ? { ...item, reason: lockedReason(item.id) ?? item.reason } : item));
    },
    async run(id, extra) {
      const result = await registry.run(id, app.ctx(extra));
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
      return pack().views.filter((view) => (view.scope ?? 'project') === 'project').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },
    refs(def, field, record) {
      const container = containerField(def, projectEntity);
      const containerId = container && typeof record?.[container] === 'string' ? (record[container] as string) : app.currentProject();
      const self = typeof record?.id === 'string' && record.id.length > 0 ? { entity: def.key, id: record.id } : undefined;
      return refOptions(ws.store, field, { containerEntity: projectEntity, containerId, self });
    },
    refLabel(field, id) {
      return refTitle(ws.store, field.ref, id);
    },
    reload: parts.reload,
    startOver: parts.startOver,
    setReadOnly(reason) {
      ws.store.setReadOnly(reason);
      for (const listener of Array.from(refreshListeners)) listener();
    },
    onRefresh(listener) {
      refreshListeners.add(listener);
      return () => refreshListeners.delete(listener);
    },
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
