// The commands of a list of records (R-CFG-22): Add, Edit, Delete or
// Activate / Deactivate following the removal policy, Move Up / Down. The
// toolbar, the context menu, the row actions and the palette all run these.
import type { Command, Ctx } from '../../../application/commands';
import type { Rec, Refusal } from '../../../domain/model/records';
import type { ListWindowSpec } from '../../../domain/config/form-windows';
import type { EntityDef } from '../../../domain/model/schema';
import { cascadeText, childPreset, containerField, wordedDeleteQuestion, editTargetProblem, nounOf, isActiveRecord, listPolicy, pickManyOf, selfParentField, type MassReport } from '../../../domain/records';
import { deletionWarningsFor } from '../../../application/plugins/plugins';
import { deleteRecords, moveRecord, setRecordsActive } from '../../../application/records/actions';
import type { App } from '../../shell/app-model';
import { pickManyDialogs } from './pick-state';
import { formsFeature, recordName } from './window';
import { drawerTabs, windowTab } from './window-state';

interface Target {
  def: EntityDef;
  ids: string[];
}

function targetOf(app: App, ctx: Ctx): Target | undefined {
  const entity = typeof ctx.args?.entity === 'string' ? ctx.args.entity : ctx.selection?.entity;
  const def = entity ? app.ws.store.entityDef(entity) : undefined;
  if (!def) return undefined;
  const ids = Array.isArray(ctx.args?.ids) ? (ctx.args.ids as string[]) : ctx.selection?.entity === def.key ? ctx.selection.ids : [];
  return { def, ids };
}

/** The records a record is ordered among: same container, same parent. */
export function siblingsOf(app: App, def: EntityDef, rec: Rec): Rec[] {
  const container = containerField(def, app.projectEntity);
  const parent = selfParentField(def);
  const others = (Array.isArray(def.parent) ? def.parent : def.parent ? [def.parent] : [])
    .map((link) => link.field).filter((field) => field !== container && field !== parent);
  const same = (a: unknown, b: unknown): boolean => (a ?? null) === (b ?? null);
  return app.ws.store.table(def.key).all().filter((other) =>
    !app.ws.store.isHidden(def.key, other.id)
    && (!container || same(other[container], rec[container]))
    && (!parent || same(other[parent], rec[parent]))
    && others.every((field) => same(other[field], rec[field])));
}

export function recordCommands(app: App): Command[] {
  const { t, notifier } = app;
  const store = app.ws.store;
  const reason = (refusal: Refusal): string => app.say(refusal);
  const none = (): string => t('records.noList');
  const some = (target: Target | undefined): true | string =>
    !target ? none() : target.ids.length > 0 ? true : t('records.selectSome', { item: nounOf(target.def.label) });
  const one = (target: Target | undefined): true | string => {
    if (!target) return none();
    const problem = editTargetProblem(target.def, target.ids);
    return problem ? t('records.selectOne', { item: nounOf(target.def.label) }) : true;
  };

  /** The record a list window is opened on: named by the caller, selected, the parent of the row selected, or the project shown. */
  const windowParent = (spec: ListWindowSpec, ctx: Ctx): { entity: string; id?: string } | undefined => {
    const entity = store.entityDef(spec.entity)?.fields.find((field) => field.key === spec.parentField)?.ref;
    if (!entity) return undefined;
    const line = ctx.args?.line as { entity?: string; id?: string } | undefined;
    const picked = ctx.args?.entity === entity && Array.isArray(ctx.args.ids) ? (ctx.args.ids as string[]) : ctx.selection?.entity === entity ? ctx.selection.ids : undefined;
    if (picked) return { entity, id: picked.length === 1 ? picked[0] : undefined };
    if (ctx.selection?.entity === spec.entity && ctx.selection.ids.length === 1) {
      const parent = store.table(spec.entity).get(ctx.selection.ids[0]!)?.[spec.parentField];
      return { entity, id: typeof parent === 'string' ? parent : undefined };
    }
    if (line?.entity === entity && typeof line.id === 'string') return { entity, id: line.id };
    return { entity, id: entity === app.projectEntity ? ctx.project ?? app.currentProject() : undefined };
  };
  // F-SCH-16, F-SCH-26, F-SCH-30: one command per list window of the pack, opened on the record it lists the content of.
  const windowCommands = (formsFeature(app).windows ?? []).map((spec): Command => ({
    id: `window.${spec.id}`, label: () => spec.command ?? t('records.window.open', { title: spec.label ?? spec.id }), writes: false, group: 'records',
    enabled: (ctx) => {
      const parent = windowParent(spec, ctx);
      return parent?.id ? true : spec.messages?.needsParent ?? t('records.window.needsParent', { item: nounOf(parent ? store.entityDef(parent.entity)?.label ?? '' : '') });
    },
    run(ctx) {
      const parent = windowParent(spec, ctx);
      if (!parent?.id) return;
      if (!store.table(parent.entity).get(parent.id) || store.isHidden(parent.entity, parent.id)) {
        notifier.note(spec.messages?.parentGone ?? t('records.window.gone'), { level: 'warning' });
        return;
      }
      drawerTabs.want({ entity: parent.entity, id: parent.id, tab: windowTab(spec.id) });
      app.openRecord(parent.entity, parent.id);
    },
  }));

  /** A mass gesture that went through partly says what was left as it was (R-CFG-22). */
  const report = (result: MassReport, verb: 'changed' | 'deleted'): void => {
    if (result.failures.length === 0) return;
    const lines = result.failures.map((failure) => `- ${failure.label} : ${reason(failure.refusal)}`).join('\n');
    const head = verb === 'deleted'
      ? t('records.deletedPartly', { done: result.done })
      : t('records.changedPartly', { done: result.done, total: result.total });
    void notifier.inform(`${head}\n${lines}`, { level: 'warning' });
  };

  const undoAction = { label: t('shell.undo'), run: () => void app.run('core.undo') };

  return [
    ...windowCommands,
    {
      id: 'record.add', label: (ctx) => { const def = targetOf(app, ctx)?.def; return def ? app.newLabel(def) : t('common.add'); }, writes: true, group: 'records',
      enabled: (ctx) => (targetOf(app, ctx) ? true : none()),
      run(ctx) {
        const target = targetOf(app, ctx);
        if (!target) return;
        // Records made by a gesture of their own (a model is a project kept as one), not typed in a form.
        const own = target.def.options?.addCommand;
        if (typeof own === 'string' && app.registry.get(own)) return void app.run(own);
        const preset = (ctx.args?.preset as Record<string, unknown> | undefined) ?? {};
        // F-CFG-21: an entity whose records are picked several at once (`options.pickMany`) opens its window, in the list of one parent.
        const pick = pickManyOf(target.def);
        const parent = pick ? preset[pick.within] : undefined;
        if (pick && typeof parent === 'string' && parent !== '') return pickManyDialogs.set({ entity: target.def.key, parentId: parent });
        app.openCreate(target.def.key, preset, ctx.args?.hidden as string[] | undefined);
      },
    },
    {
      id: 'record.addChild',
      label: (ctx) => {
        const def = targetOf(app, ctx)?.def;
        return t('records.addChild', { label: typeof def?.options?.subItemLabel === 'string' ? def.options.subItemLabel : def?.label ?? '' });
      },
      writes: true, group: 'records',
      enabled: (ctx) => {
        const target = targetOf(app, ctx);
        if (!target || !selfParentField(target.def)) return t('records.noChildren');
        return one(target);
      },
      run(ctx) {
        const target = targetOf(app, ctx)!;
        const parentField = selfParentField(target.def)!;
        const parent = store.table(target.def.key).get(target.ids[0]!);
        if (!parent) return;
        const preset = childPreset(target.def, parentField, target.def, parent);
        app.openCreate(target.def.key, preset, Object.keys(preset).filter((key) => key !== parentField));
      },
    },
    {
      id: 'record.edit', label: () => t(store.readOnly().on ? 'records.open' : 'records.edit'), writes: false, group: 'records',
      enabled: (ctx) => one(targetOf(app, ctx)),
      run(ctx) {
        const target = targetOf(app, ctx)!;
        app.openRecord(target.def.key, target.ids[0]!, ctx.args?.siblings as string[] | undefined);
      },
    },
    {
      id: 'record.delete', label: () => t('records.delete'), writes: true, group: 'records', shortcut: 'Ctrl+Delete',
      enabled: (ctx) => {
        const target = targetOf(app, ctx);
        if (!target) return none();
        if (!listPolicy(target.def).canDelete) return app.say({ code: 'LIST_NO_DELETE', message: t('refusal.LIST_NO_DELETE'), params: { variant: target.def.key } });
        return some(target);
      },
      async run(ctx) {
        const target = targetOf(app, ctx)!;
        const { def, ids } = target;
        const policy = listPolicy(def);
        const impact = policy.restorable ? store.deleteImpact(def.key, ids) : { total: ids.length, counts: {}, hidden: {} };
        const first = store.table(def.key).get(ids[0]!);
        // What leaves with the selection, kind by kind (Dom_Deleted.CascadeText), in the words of the pack where it has some for this list.
        const cascade = cascadeText(impact, def.key, ids.length, store.schema());
        const params = {
          item: nounOf(def.label), items: nounOf(def.labelPlural), count: ids.length, cascade,
          title: first ? recordName(app, def, first) : '', key: first ? (def.businessKey ?? []).map((field) => String(first[field] ?? '')).join(' ') : '',
        };
        const own = (sentence: string): string | undefined => { const key = `records.${sentence}.${def.key}`; const worded = t(key, params); return worded === key ? undefined : worded; };
        const one = ids.length === 1 && first !== undefined;
        const question = wordedDeleteQuestion(own, {
          ask: one ? t('records.deleteOne', params) : t('records.deleteMany', params),
          withCascade: t('records.deleteWith', params),
          after: t(policy.restorable ? 'records.deleteRestorable' : 'records.deleteForGood'),
          // What the features have to say of what these records carry (R-SCH-62: the budget of a work item).
        }, { one, restorable: policy.restorable, cascade, warnings: deletionWarningsFor(app.plugins, app, def.key, ids) });
        const yes = await notifier.confirm(question, { title: t('records.delete'), destructive: true, yes: t('records.delete'), no: t('kit.cancel') });
        if (!yes) return;
        const result = deleteRecords(store, def.key, ids, app.gesture('delete', def));
        if (!result.ok) {
          void notifier.inform(reason(result.refusal), { level: 'warning' });
          return;
        }
        if (result.value.done > 0) {
          const drawer = app.ui.get().drawer;
          if (drawer?.mode === 'record' && drawer.entity === def.key && ids.includes(drawer.id)) app.ui.set({ drawer: null });
          notifier.note(t('delete.marked', { count: result.value.done }), { action: undoAction });
        }
        report(result.value, 'deleted');
      },
    },
    ...([true, false] as const).map((active): Command => ({
      id: active ? 'record.activate' : 'record.deactivate', label: () => t(active ? 'records.activate' : 'records.deactivate'),
      writes: true, group: 'records',
      enabled: (ctx) => {
        const target = targetOf(app, ctx);
        if (!target) return none();
        if (!listPolicy(target.def).canActivate) return t('refusal.LIST_NO_ACTIVE');
        const ready = some(target);
        if (ready !== true) return ready;
        const recs = target.ids.map((id) => store.table(target.def.key).get(id)).filter((rec): rec is Rec => rec !== undefined);
        // Nothing to do when the whole selection is already in that state.
        return recs.some((rec) => isActiveRecord(target.def, rec) !== active) ? true : t(active ? 'records.allActive' : 'records.allInactive');
      },
      run(ctx) {
        const target = targetOf(app, ctx)!;
        const result = setRecordsActive(store, target.def.key, target.ids, active, app.gesture(active ? 'activate' : 'deactivate', target.def));
        if (!result.ok) {
          void notifier.inform(reason(result.refusal), { level: 'warning' });
          return;
        }
        report(result.value, 'changed');
      },
    })),
    ...([-1, 1] as const).map((direction): Command => ({
      id: direction < 0 ? 'record.moveUp' : 'record.moveDown', label: () => t(direction < 0 ? 'records.moveUp' : 'records.moveDown'),
      // Alt+Down alone opens the list or the filter of a grid cell, as in a spreadsheet.
      writes: true, group: 'records', shortcut: direction < 0 ? 'Alt+Shift+ArrowUp' : 'Alt+Shift+ArrowDown',
      enabled: (ctx) => {
        const target = targetOf(app, ctx);
        if (!target) return none();
        if (!listPolicy(target.def).canMove) return t('refusal.LIST_NO_ORDER');
        return one(target);
      },
      run(ctx) {
        const target = targetOf(app, ctx)!;
        const rec = store.table(target.def.key).get(target.ids[0]!);
        if (!rec) return;
        const moved = moveRecord(store, target.def.key, rec.id, direction, siblingsOf(app, target.def, rec),
          app.gesture(direction < 0 ? 'moveUp' : 'moveDown', target.def));
        // "Already at the top" is said in one discreet line, as the original does.
        if (!moved.ok) notifier.note(reason(moved.refusal), { level: 'info' });
      },
    })),
  ];
}
