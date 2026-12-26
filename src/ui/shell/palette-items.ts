// What the command palette offers, read from the application: things to
// create, places to go, commands, and every record by its name.
import { createdAnywhere } from '../../application/records/quick-create';
import type { Rec } from '../../domain/model/records';
import type { EntityDef } from '../../domain/model/schema';
import { containerField, isActiveRecord, listPolicy, recordTitle, selfParentField } from '../../domain/records';
import { textOf } from '../../domain/util/text';
import type { App } from './app-model';
import type { PaletteItem } from './palette-model';

/** What running an item does. */
export type PaletteAction =
  | { type: 'command'; id: string; args?: Record<string, unknown> }
  | { type: 'navigate'; run(): void }
  | { type: 'record'; entity: string; id: string };

export interface PaletteEntry extends PaletteItem {
  action: PaletteAction;
}

/** Shows a record wherever it lives: a project on its page, anything else in the drawer over its list. */
export function openAnywhere(app: App, entity: string, id: string): void {
  const store = app.ws.store;
  const def = store.entityDef(entity);
  const rec = def ? store.table(entity).get(id) : undefined;
  if (!def || !rec) return;
  if (entity === app.projectEntity) {
    app.navigate({ page: 'project', projectId: id });
    return;
  }
  const container = containerField(def, app.projectEntity);
  const projectId = container ? rec[container] : undefined;
  if (typeof projectId === 'string' && projectId.length > 0) {
    const view = app.projectViews().find((candidate) => candidate.entity === entity);
    if (app.currentProject() !== projectId || (view && app.ui.get().route.page === 'project' && app.ctx().view !== view.id)) {
      app.navigate({ page: 'project', projectId, viewId: view?.id });
    }
  } else if (def.options?.area === 'templates') {
    app.navigate({ page: 'templates', entity });
  } else if (def.class === 'reference') {
    app.navigate({ page: 'settings', section: 'records', entity });
  }
  app.openRecord(entity, id);
}

function searchable(app: App, def: EntityDef): boolean {
  return !def.key.startsWith('_') && (def.titleField !== undefined || (def.businessKey ?? []).length > 0);
}

/** Everything the palette offers when it opens. */
export function paletteEntries(app: App): PaletteEntry[] {
  const { t, ws, registry } = app;
  const store = ws.store;
  const ctx = app.ctx();
  const entries: PaletteEntry[] = [];
  const readOnly = store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const projectDef = store.entityDef(app.projectEntity);
  const projectId = app.currentProject();

  // Create: a project, and inside a project whatever its views list.
  if (projectDef) {
    entries.push({
      id: 'create:project', kind: 'create', title: app.newLabel(projectDef), shortcut: 'Alt+N', disabled: locked,
      action: { type: 'command', id: 'project.create' },
    });
  }
  if (projectId) {
    const seen = new Set<string>();
    for (const view of app.projectViews()) {
      const def = view.entity ? store.entityDef(view.entity) : undefined;
      const container = def ? containerField(def, app.projectEntity) : undefined;
      if (!def || !container || seen.has(def.key)) continue;
      seen.add(def.key);
      entries.push({
        id: `create:${def.key}`, kind: 'create', title: app.newLabel(def), disabled: locked,
        action: { type: 'command', id: 'record.add', args: { entity: def.key, preset: { [container]: projectId }, hidden: [container] } },
      });
    }
    for (const view of app.projectViews()) {
      entries.push({
        id: `view:${view.id}`, kind: 'navigate', title: t('shell.goTo', { page: view.label }), keywords: view.id,
        action: { type: 'navigate', run: () => app.navigate({ page: 'project', projectId, viewId: view.id }) },
      });
    }
  }

  for (const def of createdAnywhere(store)) {
    entries.push({
      id: `create:${def.key}`, kind: 'create', title: app.newLabel(def), disabled: locked,
      action: { type: 'command', id: 'record.add', args: { entity: def.key } },
    });
  }

  // Commands of the registry, with the reason of those that cannot run now.
  for (const command of registry.list({ view: ctx.view })) {
    if (command.id === 'project.create' || command.id === 'record.add') continue;
    const state = app.state(command.id);
    // A command about a selection is offered only when there is one.
    if (command.group === 'records' && !state.enabled) continue;
    entries.push({
      id: `command:${command.id}`, kind: command.group === 'navigate' ? 'navigate' : 'command', title: registry.label(command.id, ctx),
      shortcut: command.shortcut, disabled: state.enabled ? undefined : state.reason ?? '', keywords: command.id,
      action: { type: 'command', id: command.id },
    });
  }

  // Records, by their title; the project they belong to is said after it.
  for (const def of store.schema()) {
    if (!searchable(app, def)) continue;
    const container = containerField(def, app.projectEntity);
    for (const rec of store.table(def.key).all()) {
      if (store.isHidden(def.key, rec.id)) continue;
      const owner = container && projectDef && typeof rec[container] === 'string' ? store.table(projectDef.key).get(rec[container] as string) : undefined;
      entries.push({
        id: `record:${def.key}:${rec.id}`, kind: 'record', title: recordTitle(def, rec, store),
        subtitle: [def.label, owner && projectDef ? recordTitle(projectDef, owner) : '', isActiveRecord(def, rec) ? '' : t('kit.inactive')].filter(Boolean).join(' · '),
        keywords: [rec.id, ...(def.businessKey ?? []).map((key) => textOf(rec[key]))].join(' '),
        action: { type: 'record', entity: def.key, id: rec.id },
      });
    }
  }
  return entries;
}

/** The commands that can run on one record (second step of the palette). */
export function recordActions(app: App, entity: string, id: string): PaletteEntry[] {
  const { t, registry } = app;
  const def = app.ws.store.entityDef(entity);
  const rec: Rec | undefined = def ? app.ws.store.table(entity).get(id) : undefined;
  if (!def || !rec) return [];
  const args = { entity, ids: [id] };
  const ctx = app.ctx({ args });
  const policy = listPolicy(def);
  const ids = [
    selfParentField(def) ? 'record.addChild' : '', policy.canActivate ? (isActiveRecord(def, rec) ? 'record.deactivate' : 'record.activate') : '',
    policy.canMove ? 'record.moveUp' : '', policy.canMove ? 'record.moveDown' : '', policy.canDelete ? 'record.delete' : '',
  ].filter((command) => command.length > 0);
  const entries: PaletteEntry[] = [{
    id: 'action:open', kind: 'command', title: t('records.open'), action: { type: 'record', entity, id },
  }];
  for (const command of ids) {
    const state = app.state(command, { args });
    entries.push({
      id: `action:${command}`, kind: 'command', title: registry.label(command, ctx), shortcut: registry.get(command)?.shortcut,
      disabled: state.enabled ? undefined : state.reason ?? '', action: { type: 'command', id: command, args },
    });
  }
  return entries;
}
