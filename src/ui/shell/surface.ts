// The command surface of the pack as commands of the shell (Tracker ribbon,
// F-APP-38): each control of `features.shell.surface` that opens a view, a
// list or a page, or that passes arguments to a command, becomes a command of
// its own ("menu.<control>") - found in the palette, given a shortcut like
// any other, greyed with its reason when what it names is not there. The
// "All commands" panel draws the same surface, tab by tab.
import type { Command, Ctx } from '../../application/commands';
import {
  controlCommandId, controlLabel, controlTarget, SURFACE_PREFIX, surfaceControls, type CommandSurface, type ShellFeature, type SurfaceControl,
} from '../../domain/maintenance';
import type { App } from './app-model';
import type { Route } from './routing';

export function surfaceOf(app: App): CommandSurface | undefined {
  return app.ws.config.feature<ShellFeature>('shell')?.surface;
}

/** Where the list of the records of an entity is shown: the projects page, the referentials, else the records of the settings. */
export function listRoute(entity: string, facts: { projectEntity: string; reference: boolean; referentials: boolean }): Route {
  if (entity === facts.projectEntity) return { page: 'projects' };
  if (facts.reference && facts.referentials) return { page: 'referentials', entity };
  return { page: 'settings', section: 'records', entity };
}

/** The project a view opens for: the one shown, else the first one of the workspace. */
function projectFor(app: App, ctx: Ctx): string | undefined {
  if (ctx.project) return ctx.project;
  const { store } = app.ws;
  return store.entityDef(app.projectEntity) ? store.table(app.projectEntity).all().find((rec) => !store.isHidden(app.projectEntity, rec.id))?.id : undefined;
}

/** The label of the view in front, for the controls whose name follows it ("Refresh Gantt Chart", C-APP-72). */
export function viewLabel(app: App, viewId: string | undefined): string | undefined {
  return viewId === undefined ? undefined : app.allProjectViews().find((view) => view.id === viewId)?.label;
}

/** Whether a control can run now: true, or why not. */
export function controlState(app: App, control: SurfaceControl, ctx: Ctx): true | string {
  const { t, ws } = app;
  switch (controlTarget(control)) {
    case 'replaced': return control.replacedBy ?? t('maintenance.menu.missing');
    case 'command': {
      if (!app.registry.get(control.command!)) return t('maintenance.menu.missing');
      const state = app.state(control.command!, { ...ctx, args: control.args });
      return state.enabled ? true : state.reason ?? t('maintenance.menu.missing');
    }
    case 'view':
      if (!app.allProjectViews().some((view) => view.id === control.view)) return t('maintenance.menu.missing');
      return projectFor(app, ctx) ? true : t('maintenance.menu.needsProject');
    case 'list': return ws.store.entityDef(control.list!) ? true : t('maintenance.menu.missing');
    case 'page': return app.plugins.pages.get(control.page!) !== undefined ? true : t('maintenance.menu.missing');
    default: return t('maintenance.menu.missing');
  }
}

/** Runs a control: the command it names, or the screen it opens. */
export async function runControl(app: App, control: SurfaceControl, ctx: Ctx): Promise<void> {
  switch (controlTarget(control)) {
    case 'command':
      await app.run(control.command!, { args: control.args });
      break;
    case 'view': {
      const projectId = projectFor(app, ctx);
      if (projectId) app.navigate({ page: 'project', projectId, viewId: control.view });
      break;
    }
    case 'list': {
      const def = app.ws.store.entityDef(control.list!);
      if (def) app.navigate(listRoute(def.key, { projectEntity: app.projectEntity, reference: def.class === 'reference', referentials: app.plugins.pages.get('referentials') !== undefined }));
      break;
    }
    case 'page':
      app.navigate({ page: control.page, ...(control.section ? { section: control.section } : {}) } as Route);
      break;
    default:
      break;
  }
}

/** The command id that runs a control from a menu, the palette or a shortcut. */
export { controlCommandId };

/** The commands the surface adds: one per control that is not a plain registered command. */
export function surfaceCommands(app: App): Command[] {
  const surface = surfaceOf(app);
  if (!surface) return [];
  const commands: Command[] = [];
  const seen = new Set<string>();
  for (const { tab, group, control } of surfaceControls(surface)) {
    const id = controlCommandId(control);
    if (!id.startsWith(SURFACE_PREFIX) || seen.has(id)) continue;
    seen.add(id);
    const target = control.command ? app.registry.get(control.command) : undefined;
    commands.push({
      id,
      // The place of the control reads in the palette: "Home › Navigate › Agenda".
      label: (ctx) => `${tab.label} › ${group.label} › ${controlLabel(control, viewLabel(app, ctx.view), ctx.view)}`,
      writes: target?.writes ?? false, group: 'menu',
      views: tab.views,
      enabled: (ctx) => controlState(app, control, ctx),
      run: (ctx) => runControl(app, control, ctx),
    });
  }
  return commands;
}
