// Saved views as use cases (architecture § 8 bis D; Tracker F-SMX-14..17,
// R-SMX-76..80, R-SMX-82, R-SMX-83): a user keeps what a screen shows under a name, applies it
// again, shares it with the team, makes it the view he - or everybody - starts
// with. Every change is a gesture of the history. The state of a view is
// opaque: any screen (grid, report, Gantt…) stores what it serialises itself.
import { SAVED_VIEW_ENTITY } from '../../domain/model/kernel';
import { PREFS } from '../../domain/model/preferences';
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import {
  copyName, DELIVERED_VIEW, savedViewOf, selectionProblem, startingView, viewEditProblem, viewNameProblem, visibleViews,
  type SavedView, type ViewScope,
} from '../../domain/personal/saved-views';
import { plainGestureNames, type GestureNamer, type SettingsService } from '../ports/services';
import type { Store } from '../ports/store';
import type { DeviceMemory, UserProvider } from '../ports/system';

export interface SavedViewDeps {
  store: Store;
  settings: SettingsService;
  /** The key of the profile in use. */
  userKey: UserProvider;
  /** Where the view each screen shows now is remembered (C-SMX-14, C-SMX-15): on the device, not in the history. */
  memory?: DeviceMemory;
  name?: GestureNamer;
  /** Names the delivered view bears in the interface: no saved view may take them. */
  reservedNames?: () => readonly string[];
  /** The characters the pack refuses in the name of a view (`features.views.refusedSigns`). */
  refusedSigns?: () => readonly string[];
  /** The word added to the name of a copy. */
  copyWord?: () => string;
}

export interface SavedViewService {
  /** The views the user sees on a screen: his own and the shared ones, by name. */
  list(target: string): SavedView[];
  get(id: string): SavedView | undefined;
  /** Save View As (F-SMX-14): a new view of the user under a name. */
  saveAs(target: string, name: string, state: unknown, scope?: ViewScope): Result<SavedView>;
  /** Save View (F-SMX-15): replaces what a view of the user holds; never the delivered view (R-SMX-76, R-SMX-82). */
  save(id: string, state: unknown): Result<SavedView>;
  rename(id: string, name: string): Result<SavedView>;
  /** Deletes views of the user in one gesture (R-SMX-83). Returns how many. */
  remove(ids: readonly string[]): Result<number>;
  /** A personal copy of any view the user sees, under a new name. */
  duplicate(id: string, name?: string): Result<SavedView>;
  /** Shares a view with the team, or makes it personal again. */
  share(id: string, shared: boolean): Result<SavedView>;
  /** The view the user starts with on a screen (the delivered one when `id` is ""); undefined: follow the workspace. */
  setPersonalDefault(target: string, id: string | undefined): Result<void>;
  personalDefault(target: string): string | undefined;
  /** The view everybody starts with on a screen unless he chose his own; "" for the delivered view. Sharing it if needed. */
  setWorkspaceDefault(target: string, id: string): Result<void>;
  workspaceDefault(target: string): string;
  /** The id of the view a screen opens with for the user; "" is the delivered view. */
  starting(target: string): string;
  /** The view the screen shows now: the one remembered, when the user still sees it; else the starting one. */
  active(target: string): string;
  setActive(target: string, id: string): void;
  /** Reset to delivered: the user starts again with what the workspace gives on this screen. */
  resetToDelivered(target: string): Result<void>;
}

export function createSavedViews(deps: SavedViewDeps): SavedViewService {
  const { store, settings, userKey, memory } = deps;
  const name = deps.name ?? plainGestureNames;
  const gesture = (key: string, fallback: string, label: string): GestureInfo => ({ label: name(`gesture.view.${key}`, `${fallback}: ${label}`, { label }) });
  const all = (): SavedView[] => (store.entityDef(SAVED_VIEW_ENTITY) ? store.table(SAVED_VIEW_ENTITY).all().map(savedViewOf) : []);
  const reserved = (): readonly string[] => deps.reservedNames?.() ?? [];
  const defaults = (): Record<string, string> => {
    const raw = settings.get<unknown>(PREFS.viewDefaults);
    return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? { ...(raw as Record<string, string>) } : {};
  };
  const memoryKey = (target: string): string => `jalons.view.${userKey()}.${target}`;
  const gone = (): Result<never> => refused({ code: 'VIEW_UNKNOWN', message: 'This view no longer exists.' });

  const service: SavedViewService = {
    list: (target) => visibleViews(all(), target, userKey()),
    get: (id) => all().find((view) => view.id === id),

    saveAs(target, viewName, state, scope = 'personal') {
      const problem = viewNameProblem(viewName, service.list(target), { reserved: reserved(), signs: deps.refusedSigns?.() });
      if (problem) return refused(problem);
      const label = viewName.trim();
      const made = store.tryTx(gesture('saveAs', 'Save View As', label), (w) => w.insert(SAVED_VIEW_ENTITY, {
        owner: userKey(), scope, target, name: label, state: state ?? null, workspaceDefault: false,
      }));
      return made.ok ? ok(savedViewOf(made.value)) : made;
    },

    save(id, state) {
      const view = id === DELIVERED_VIEW ? undefined : service.get(id);
      if (id !== DELIVERED_VIEW && !view) return gone();
      const problem = viewEditProblem(view, userKey());
      if (problem) return refused(problem);
      const done = store.tryTx(gesture('save', 'Save View', view!.name), (w) => w.update(SAVED_VIEW_ENTITY, id, { state: state ?? null }));
      return done.ok ? ok(savedViewOf(done.value)) : done;
    },

    rename(id, viewName) {
      const view = id === DELIVERED_VIEW ? undefined : service.get(id);
      if (id !== DELIVERED_VIEW && !view) return gone();
      const problem = viewEditProblem(view, userKey()) ?? viewNameProblem(viewName, service.list(view!.target), { exceptId: id, reserved: reserved(), signs: deps.refusedSigns?.() });
      if (problem) return refused(problem);
      const done = store.tryTx(gesture('rename', 'Rename View', viewName.trim()), (w) => w.update(SAVED_VIEW_ENTITY, id, { name: viewName.trim() }));
      return done.ok ? ok(savedViewOf(done.value)) : done;
    },

    remove(ids) {
      const none = selectionProblem('some', ids.length);
      if (none) return refused(none);
      const views: SavedView[] = [];
      for (const id of ids) {
        const view = id === DELIVERED_VIEW ? undefined : service.get(id);
        if (id !== DELIVERED_VIEW && !view) continue;
        const problem = viewEditProblem(view, userKey());
        if (problem) return refused(problem);
        views.push(view!);
      }
      if (views.length === 0) return ok(0);
      const label = views.length === 1 ? views[0]!.name : String(views.length);
      const done = store.tryTx(gesture('delete', 'Delete View', label), (w) => {
        for (const view of views) w.remove(SAVED_VIEW_ENTITY, view.id);
      });
      return done.ok ? ok(views.length) : done;
    },

    duplicate(id, viewName) {
      const view = service.get(id);
      if (!view || !service.list(view.target).some((seen) => seen.id === id)) return gone();
      return service.saveAs(view.target, viewName ?? copyName(view.name, service.list(view.target), deps.copyWord?.()), view.state, 'personal');
    },

    share(id, shared) {
      const view = id === DELIVERED_VIEW ? undefined : service.get(id);
      if (id !== DELIVERED_VIEW && !view) return gone();
      const problem = viewEditProblem(view, userKey());
      if (problem) return refused(problem);
      // Shared, its name must be free for everybody who will see it.
      if (shared) {
        const twin = all().find((other) => other.id !== id && other.target === view!.target && other.scope === 'shared'
          && other.name.trim().toLowerCase() === view!.name.trim().toLowerCase());
        if (twin) {
          return refused({
            code: 'VIEW_NAME_TAKEN', params: { name: view!.name },
            message: `A view of this screen is already named '${view!.name}'. Choose another name.`,
          });
        }
      }
      const done = store.tryTx(gesture(shared ? 'share' : 'unshare', shared ? 'Share View' : 'Unshare View', view!.name), (w) =>
        w.update(SAVED_VIEW_ENTITY, id, { scope: shared ? 'shared' : 'personal', ...(shared ? {} : { workspaceDefault: false }) }));
      return done.ok ? ok(savedViewOf(done.value)) : done;
    },

    setPersonalDefault(target, id) {
      if (id !== undefined && id !== DELIVERED_VIEW && !service.list(target).some((view) => view.id === id)) return gone();
      const map = defaults();
      if (id === undefined) delete map[target];
      else map[target] = id;
      return Object.keys(map).length === 0 ? settings.reset(PREFS.viewDefaults) : settings.set(PREFS.viewDefaults, map);
    },

    personalDefault(target) {
      const chosen = defaults()[target];
      return typeof chosen === 'string' ? chosen : undefined;
    },

    setWorkspaceDefault(target, id) {
      const view = id === DELIVERED_VIEW ? undefined : service.list(target).find((seen) => seen.id === id);
      if (id !== DELIVERED_VIEW && !view) return gone();
      if (view && view.scope !== 'shared' && view.owner !== userKey()) return refused(viewEditProblem(view, userKey())!);
      return store.tryTx(gesture('workspaceDefault', 'Default View', view?.name ?? 'Standard'), (w) => {
        for (const other of w.table(SAVED_VIEW_ENTITY).find('target', target)) {
          if (other.id === id) w.update(SAVED_VIEW_ENTITY, other.id, { workspaceDefault: true, scope: 'shared' });
          else if (other.workspaceDefault === true) w.update(SAVED_VIEW_ENTITY, other.id, { workspaceDefault: false });
        }
      });
    },

    workspaceDefault: (target) => startingView(service.list(target), undefined),
    starting: (target) => startingView(service.list(target), service.personalDefault(target)),

    active(target) {
      const remembered = memory?.get(memoryKey(target));
      if (remembered !== null && remembered !== undefined
        && (remembered === DELIVERED_VIEW || service.list(target).some((view) => view.id === remembered))) return remembered;
      return service.starting(target);
    },

    setActive(target, id) {
      memory?.set(memoryKey(target), id);
    },

    resetToDelivered(target) {
      service.setActive(target, DELIVERED_VIEW);
      return service.personalDefault(target) === undefined ? ok(undefined) : service.setPersonalDefault(target, undefined);
    },
  };
  return service;
}
