// The saved views of a generic list (architecture § 8 bis D; Tracker
// F-SMX-14..17): what the grid shows is kept for the visit, compared with the
// view it applied ("(modified)", R-SMX-80), saved under a name, applied again
// with the columns that no longer exist ignored and reported (R-SMX-79).
// The arrangement of the visit is also remembered for the user on this device, like the one of a grid
// without saved views: the page loaded again shows the list as he left it, "(modified)" included.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { DELIVERED_VIEW, isViewModified } from '../../../domain/personal';
import { EMPTY_VIEW, sanitizeViewState, type GridViewState } from '../../kit/grid';
import { ViewSwitcher, type SwitcherView } from '../../kit/ViewSwitcher';
import { useApp } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { viewHistoryOf } from '../../shell/view-history';

interface Live {
  viewId: string;
  state: GridViewState;
}

/** What each screen shows during the visit, by workspace opened: going to another tab and back loses nothing. */
const LIVE = new WeakMap<App, Map<string, Live>>();

function liveOf(app: App): Map<string, Live> {
  let map = LIVE.get(app);
  if (!map) {
    map = new Map();
    LIVE.set(app, map);
  }
  return map;
}

/** Where the arrangement a screen was left on is remembered, for the user in use. */
const leftKey = (app: App, target: string): string => `jalons.grid.${app.personal.profiles.current().id}.left:${target}`;

/** The arrangement the user left the screen on, when it was made from the view it opens with. */
function leftOn(app: App, target: string, viewId: string): GridViewState | undefined {
  const text = app.env.memory.get(leftKey(app, target));
  if (!text) return undefined;
  try {
    const left = JSON.parse(text) as Partial<Live> | null;
    return left && left.viewId === viewId && typeof left.state === 'object' && left.state !== null ? left.state : undefined;
  } catch {
    return undefined;
  }
}

/** Makes a list open with a saved view the next time it is shown (a shortcut of the dashboard). */
export function showSavedView(app: App, target: string, id: string): void {
  liveOf(app).delete(target);
  app.env.memory.set(leftKey(app, target), '');
  app.personal.views.setActive(target, id);
}

export interface GridViews {
  state: GridViewState;
  onChange(state: GridViewState, spelled?: GridViewState): void;
  /** The menu of the views, to place in the bar of the list. */
  switcher: JSX.Element;
  /** The name of the view shown ("" for the delivered one) and whether what is shown differs from it (R-SMX-80). */
  name: string;
  modified: boolean;
}

/** The key saved views are stored under for the list of an entity: the same views in every project. */
export function gridTarget(entity: string, scopeField?: string): string {
  return scopeField ? `grid:${entity}@${scopeField}` : `grid:${entity}`;
}

export function useGridViews(target: string, columnIds: readonly string[], columnTitle: (id: string) => string = (id) => id): GridViews {
  const app = useApp();
  const { t, notifier } = app;
  const views = app.personal.views;
  const [, redraw] = useState(0);
  const live = liveOf(app);
  const read = (id: string): { state: GridViewState; dropped: string[] } => {
    const saved = id === DELIVERED_VIEW ? undefined : views.get(id);
    return saved ? sanitizeViewState(saved.state, columnIds) : { state: { ...EMPTY_VIEW }, dropped: [] };
  };
  const visible = views.list(target);
  let current = live.get(target);
  if (!current || (current.viewId !== DELIVERED_VIEW && !visible.some((view) => view.id === current!.viewId))) {
    // First showing: the view the user left this screen on, else the one he starts with. A view deleted
    // while it was shown gives way to the delivered one (R-SMX-83).
    const id = current ? DELIVERED_VIEW : views.active(target);
    const left = current ? undefined : leftOn(app, target, id);
    current = { viewId: id, state: left ? sanitizeViewState(left, columnIds).state : read(id).state };
    live.set(target, current);
  }
  const shown = current;
  const set = (next: Live): void => {
    live.set(target, next);
    app.env.memory.set(leftKey(app, target), JSON.stringify(next));
    views.setActive(target, next.viewId);
    redraw((n) => n + 1);
  };
  // VIEW-STATE-GESTURES-NOT-IN-HISTORY: an arrangement of the table (sort, filter, columns, grouping, a view applied)
  // is a gesture Ctrl+Z undoes; the screen says how to put one back while it is shown.
  const arrangements = viewHistoryOf(app);
  useEffect(() => arrangements.attach(target, set), [target]);
  const arrange = (next: Live, spelled?: GridViewState): void => {
    arrangements.record(target, shown, next, spelled);
    set(next);
  };
  const me = app.personal.profiles.current().id;
  const say = <T,>(result: { ok: true; value: T } | { ok: false; refusal: { code: string; message: string; params?: Record<string, unknown> } }): string | undefined =>
    (result.ok ? undefined : app.say(result.refusal));
  const nameOf = (id: string): string => visible.find((view) => view.id === id)?.name ?? t('views.standard');
  const locked = app.ws.store.readOnly();

  const apply = (id: string): void => {
    const { state, dropped } = read(id);
    arrange({ viewId: id, state });
    const applied = t('views.applied', { name: nameOf(id) });
    // Columns the view names and the list no longer has are ignored, and said (R-SMX-79).
    if (dropped.length > 0) notifier.note(`${applied} ${t('views.ignored', { columns: dropped.map(columnTitle).join(', ') })}`, { level: 'warning' });
    else notifier.note(applied);
  };

  const switcherViews: SwitcherView[] = visible.map((view) => ({
    id: view.id, name: view.name, shared: view.scope === 'shared', mine: view.owner === me,
    personalDefault: views.personalDefault(target) === view.id, workspaceDefault: view.workspaceDefault && view.scope === 'shared',
  }));

  const switcher = (
    <ViewSwitcher
      views={switcherViews} activeId={shown.viewId} modified={isViewModified(shown.state, read(shown.viewId).state)}
      personalDefault={views.personalDefault(target)} workspaceDefault={views.workspaceDefault(target)}
      locked={locked.on ? t('readOnly.banner', { reason: locked.reason ?? '' }) : undefined}
      onApply={apply}
      onSave={() => {
        // Replacing what a view holds is asked first (F-SMX-15).
        void notifier.confirm(t('views.replaceConfirm', { name: nameOf(shown.viewId) }), { title: t('views.save'), yes: t('views.replaceYes'), no: t('kit.cancel') })
          .then((yes) => {
            if (!yes) return;
            const refused = say(views.save(shown.viewId, shown.state));
            if (refused) notifier.note(refused, { level: 'warning' });
            else {
              notifier.note(t('views.saved', { name: nameOf(shown.viewId) }));
              redraw((n) => n + 1);
            }
          });
      }}
      onSaveAs={(name, shared) => {
        const saved = views.saveAs(target, name, shown.state, shared ? 'shared' : 'personal');
        if (!saved.ok) return app.say(saved.refusal);
        set({ viewId: saved.value.id, state: shown.state });
        notifier.note(t('views.saved', { name: saved.value.name }));
      }}
      onRename={(id, name) => say(views.rename(id, name))}
      onDelete={(ids) => {
        void notifier.confirm(t('views.deleteConfirm', { count: ids.length }), { title: t('views.delete'), destructive: true, yes: t('views.delete'), no: t('kit.cancel') })
          .then((yes) => {
            if (!yes) return;
            const refused = say(views.remove(ids));
            if (refused) notifier.note(refused, { level: 'warning' });
            redraw((n) => n + 1);
          });
      }}
      onDuplicate={(id) => say(views.duplicate(id))}
      onShare={(id, shared) => say(views.share(id, shared))}
      onPersonalDefault={(id) => say(views.setPersonalDefault(target, id))}
      onWorkspaceDefault={(id) => say(views.setWorkspaceDefault(target, id))}
      onReset={() => {
        const refused = say(views.resetToDelivered(target));
        if (refused) notifier.note(refused, { level: 'warning' });
        arrange({ viewId: DELIVERED_VIEW, state: { ...EMPTY_VIEW } });
        notifier.note(t('views.applied', { name: t('views.standard') }));
      }}
    />
  );

  return {
    state: shown.state, onChange: (state, spelled) => arrange({ viewId: shown.viewId, state }, spelled), switcher,
    name: shown.viewId === DELIVERED_VIEW ? '' : nameOf(shown.viewId), modified: isViewModified(shown.state, read(shown.viewId).state),
  };
}
