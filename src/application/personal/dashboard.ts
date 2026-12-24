// The dashboards as use cases (architecture § 8 bis D): each user composes
// the home dashboard and the dashboard of a project from the widgets the
// features plugged in; the workspace delivers a default layout, which a user
// goes back to with "reset". The layout of a user is one of his preferences.
import { PREFS } from '../../domain/model/preferences';
import { ok, type GestureInfo, type Result } from '../../domain/model/records';
import {
  addWidget, moveWidget, placeWidget, readLayout, removeWidget, resizeWidget, setWidgetOptions, LAYOUT_VERSION,
  type DashboardLayout, type WidgetSize,
} from '../../domain/personal/dashboard';
import { plainGestureNames, type ConfigService, type GestureNamer, type SettingsService } from '../ports/services';

export type DashboardScope = 'home' | 'project';

/** What the registry of widgets tells of one widget. */
export interface WidgetInfo {
  size?: WidgetSize;
  scopes?: readonly DashboardScope[];
}

/** The feature of a pack (or of the workspace overrides) that gives the default layouts: `features.dashboard.home`, `.project`. */
export const DASHBOARD_FEATURE = 'dashboard';

/** What a workspace starts with when neither its pack nor its overrides say. */
export const KERNEL_LAYOUTS: Record<DashboardScope, { type: string; columns: number; rows: number }[]> = {
  home: [
    { type: 'counts', columns: 4, rows: 2 }, { type: 'upcoming', columns: 4, rows: 2 }, { type: 'late', columns: 4, rows: 2 },
    { type: 'mine', columns: 6, rows: 2 }, { type: 'recent', columns: 6, rows: 2 },
  ],
  project: [
    { type: 'counts', columns: 4, rows: 2 }, { type: 'upcoming', columns: 4, rows: 2 }, { type: 'late', columns: 4, rows: 2 },
  ],
};

export interface DashboardState {
  layout: DashboardLayout;
  /** Widgets stored that no longer exist: left out, and said. */
  dropped: string[];
  /** The user arranged this dashboard himself. */
  personal: boolean;
}

export interface DashboardService {
  /** The widgets a dashboard may hold. */
  available(scope: DashboardScope): string[];
  state(scope: DashboardScope): DashboardState;
  /** The layout the workspace delivers. */
  delivered(scope: DashboardScope): DashboardLayout;
  add(scope: DashboardScope, type: string): Result<void>;
  remove(scope: DashboardScope, id: string): Result<void>;
  move(scope: DashboardScope, id: string, delta: number): Result<void>;
  /** Puts a widget just before or after another one (drag and drop): one gesture, nothing written when it is there already. */
  place(scope: DashboardScope, id: string, targetId: string, side: 'before' | 'after'): Result<void>;
  resize(scope: DashboardScope, id: string, change: Partial<WidgetSize>): Result<void>;
  setOptions(scope: DashboardScope, id: string, options: Record<string, unknown>): Result<void>;
  /** Back to the layout of the workspace. */
  reset(scope: DashboardScope): Result<void>;
  /** Makes the layout the user sees the one everybody starts with. */
  deliver(scope: DashboardScope): Result<void>;
}

export function createDashboards(
  settings: SettingsService, config: ConfigService, widgets: () => ReadonlyMap<string, WidgetInfo>, name: GestureNamer = plainGestureNames,
): DashboardService {
  const key = (scope: DashboardScope): string => (scope === 'home' ? PREFS.dashboardHome : PREFS.dashboardProject);
  const offered = (scope: DashboardScope): Set<string> => {
    const types = new Set<string>();
    for (const [type, info] of widgets()) if (!info.scopes || info.scopes.includes(scope)) types.add(type);
    return types;
  };
  const delivered = (scope: DashboardScope): DashboardLayout => {
    const feature = config.feature<Record<string, unknown>>(DASHBOARD_FEATURE)?.[scope];
    const read = readLayout(feature, offered(scope)) ?? readLayout({ widgets: KERNEL_LAYOUTS[scope] }, offered(scope));
    return read?.layout ?? { version: LAYOUT_VERSION, widgets: [] };
  };
  const state = (scope: DashboardScope): DashboardState => {
    const own = readLayout(settings.get<unknown>(key(scope)), offered(scope));
    return own ? { layout: own.layout, dropped: own.dropped, personal: true } : { layout: delivered(scope), dropped: [], personal: false };
  };
  const write = (scope: DashboardScope, layout: DashboardLayout): Result<void> => settings.set(key(scope), layout);

  return {
    available: (scope) => Array.from(offered(scope)),
    state,
    delivered,
    add(scope, type) {
      if (!offered(scope).has(type)) return { ok: false, refusal: { code: 'WIDGET_UNKNOWN', message: `Unknown widget '${type}'.`, params: { type } } };
      return write(scope, addWidget(state(scope).layout, type, widgets().get(type)?.size));
    },
    remove: (scope, id) => write(scope, removeWidget(state(scope).layout, id)),
    move(scope, id, delta) {
      const before = state(scope).layout;
      const after = moveWidget(before, id, delta);
      return after === before ? ok(undefined) : write(scope, after);
    },
    place(scope, id, targetId, side) {
      const before = state(scope).layout;
      const after = placeWidget(before, id, targetId, side);
      return after === before ? ok(undefined) : write(scope, after);
    },
    resize: (scope, id, change) => write(scope, resizeWidget(state(scope).layout, id, change)),
    setOptions: (scope, id, options) => write(scope, setWidgetOptions(state(scope).layout, id, options)),
    reset: (scope) => settings.reset(key(scope)),
    deliver(scope) {
      const layout = state(scope).layout;
      const gesture: GestureInfo = { label: name('gesture.dashboard.deliver', 'Default Dashboard') };
      return config.updateOverrides((draft) => {
        const features = (draft.features ??= {});
        features[DASHBOARD_FEATURE] = { ...features[DASHBOARD_FEATURE], [scope]: layout };
      }, gesture);
    },
  };
}
