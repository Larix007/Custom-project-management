// The menu of a row of the Gantt chart (F-PLN-35), built from what the row
// IS in the configuration of the pack, never from names: the records it
// stands for (item, sub-item, line, the records a line refers to, project)
// each get their "Edit…", an open item its gestures, then the view (scope,
// settings, baseline), the commands the pack adds, and Undo. The double click
// runs the first entry: the quick action of the row.
import type { MenuItem } from '../../../application/commands';
import { closeItem, ownLinksOf, unlinkItems } from '../../../application/gantt/edits';
import type { GanttModel } from '../../../application/gantt/model';
import { contextOf } from '../../../application/work/context';
import type { GanttRow } from '../../../domain/gantt/rows';
import { containerField } from '../../../domain/records/refs';

import type { App } from '../../shell/app-model';
import { servicesOf } from './state';

export interface MenuHost {
  projectId: string;
  all: boolean;
  /** F-PLN-26: the chart of one project, or of all of them. */
  scope(all: boolean, projectId?: string): void;
  openSettings(): void;
  openBaseline(projectId: string): void;
}

export interface RowMenu { items: MenuItem[]; run(id: string): void }

interface Target { entity: string; id: string }

/** The records a row stands for, the closest first. */
export function targetsOf(app: App, model: GanttModel, row: GanttRow): Target[] {
  const ctx = contextOf(app.ws);
  const out: Target[] = [];
  const add = (entity: string | undefined, id: string | undefined): void => {
    if (entity && id && app.ws.store.table(entity).get(id) && !out.some((target) => target.entity === entity && target.id === id)) out.push({ entity, id });
  };
  if (row.subId) add(model.subEntity, row.subId);
  if (row.itemId) add(model.itemEntity, row.itemId);
  if (ctx && row.lineKey && row.level !== 'root') {
    const [levelKey, ...rest] = row.lineKey.split(':');
    const level = ctx.levels.find((candidate) => candidate.key === levelKey);
    const id = rest.join(':');
    if (level && level !== ctx.levels[0]) {
      add(level.entity, id);
      const def = app.ws.store.entityDef(level.entity);
      const rec = app.ws.store.table(level.entity).get(id);
      // The records the line refers to (the part of a level) open from the row too.
      for (const field of model.options.lineRefs) {
        const target = def?.fields.find((candidate) => candidate.key === field)?.ref;
        if (rec && typeof rec[field] === 'string') add(target, rec[field] as string);
      }
    }
  }
  add(model.rootEntity, row.projectId);
  return out;
}

/** The quick action of a row (double click, Enter): the form of the record it stands for. */
export function openRow(app: App, model: GanttModel, row: GanttRow): void {
  const target = targetsOf(app, model, row)[0];
  if (target) app.openRecord(target.entity, target.id);
  else app.notifier.note(app.say({ code: 'GANTT_NO_ITEM', message: '' }), { level: 'warning' });
}

export function rowMenu(app: App, model: GanttModel, row: GanttRow | null, host: MenuHost): RowMenu {
  const { t } = app;
  const services = servicesOf(app);
  const ctx = contextOf(app.ws);
  const items: MenuItem[] = [];
  const runs = new Map<string, () => void>();
  const locked = app.ws.store.readOnly();
  const add = (id: string, label: string, run: () => void, writes = false, reason?: string): void => {
    const off = reason ?? (writes && locked.on ? t('readOnly.banner', { reason: locked.reason ?? '' }) : undefined);
    items.push({ kind: 'command', id, label, enabled: off === undefined, ...(off ? { reason: off } : {}) });
    runs.set(id, run);
  };
  const separate = (): void => { if (items.length > 0 && items[items.length - 1]!.kind !== 'separator') items.push({ kind: 'separator' }); };
  const labelOf = (entity: string): string => app.ws.store.entityDef(entity)?.label ?? entity;
  const said = (result: { ok: true } | { ok: false; refusal: { code: string; message: string; params?: Record<string, unknown> } }, done: string): void => {
    if (result.ok) app.notifier.note(done, { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    else app.notifier.note(app.say(result.refusal), { level: 'warning' });
  };

  if (row) {
    for (const target of targetsOf(app, model, row)) {
      add(`edit:${target.entity}`, t('gantt.menu.edit', { entity: labelOf(target.entity) }), () => app.openRecord(target.entity, target.id));
    }
    if (row.level === 'item' && row.itemId) {
      const itemId = row.itemId;
      const item = labelOf(model.itemEntity);
      separate();
      add('close', t('gantt.menu.close', { entity: item }), () => said(closeItem(services, itemId, t('gantt.gesture.close', { item: row.label })), t('gantt.closed.done')), true, row.closed ? t('refusal.GANTT_CLOSED') : undefined);
      add('delete', t('gantt.menu.delete', { entity: item }), () => void app.run('record.delete', { args: { entity: model.itemEntity, ids: [itemId] } }), true);
      const sub = ctx?.options.subItems;
      if (sub) {
        const def = app.ws.store.entityDef(sub.entity);
        const container = def ? containerField(def, model.rootEntity) : undefined;
        const preset = { [sub.fields.parent]: itemId, ...(container ? { [container]: row.projectId } : {}) };
        add('addSub', t('gantt.menu.addSub', { entity: sub.entity === model.itemEntity ? t('gantt.level.subItems') : labelOf(sub.entity) }), () => app.openCreate(sub.entity, preset, Object.keys(preset)), true);
      }
      const selection = { entity: model.itemEntity, ids: [itemId] };
      const follow = app.menu(['planning.line.selected'], { selection, project: row.projectId });
      for (const entry of follow) {
        if (entry.kind !== 'command') continue;
        items.push({ ...entry, label: t('gantt.menu.follow') });
        runs.set(entry.id, () => void app.run(entry.id, { selection, project: row.projectId }));
      }
      for (const link of ownLinksOf(services, itemId)) {
        add(`unlink:${link.fromId}`, t('gantt.menu.unlink', { from: link.label }), () => said(unlinkItems(services, link.fromId, itemId, t('gantt.gesture.unlink', { item: row.label })), t('gantt.unlink.done')), true);
      }
    }
    // The commands the pack adds to the rows (its budget, its documents, its lists).
    const selection = row.itemId ? { entity: model.itemEntity, ids: [row.itemId] } : undefined;
    // F-PLN-35: the line of the row is what the windows of a line open on (its suppliers), whatever the row selects.
    const line = ctx ? targetsOf(app, model, row).find((target) => ctx.levels.some((level, index) => index > 0 && level.entity === target.entity)) : undefined;
    const scope = { project: row.projectId, ...(selection ? { selection } : {}), ...(line ? { args: { line } } : {}) };
    const extra = app.menu(model.options.menu, scope);
    if (extra.length > 0) separate();
    for (const entry of extra) {
      items.push(entry);
      if (entry.kind === 'command') runs.set(entry.id, () => void app.run(entry.id, scope));
    }
  }
  separate();
  // F-PLN-26: one project or all of them; only the scope the chart does not have yet is offered.
  const project = row?.projectId ?? host.projectId;
  if (host.all || project !== host.projectId) add('scope:project', t('gantt.menu.thisProject'), () => host.scope(false, project));
  if (!host.all) add('scope:all', t('gantt.menu.allProjects'), () => host.scope(true));
  separate();
  add('settings', t('gantt.settings.open'), host.openSettings);
  add('baseline', t('gantt.baseline.open'), () => host.openBaseline(project));
  const undo = app.menu(['core.undo']);
  if (undo.length > 0) separate();
  for (const entry of undo) {
    items.push(entry);
    if (entry.kind === 'command') runs.set(entry.id, () => void app.run(entry.id));
  }
  return { items, run: (id) => runs.get(id)?.() };
}
