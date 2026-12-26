// The commands of the work-management engine that the generic record screens
// do not give by themselves: applying the template a project follows, the
// guided change of level of a type, the predecessors in force for an item.
import type { Command } from '../../../application/commands';
import { contextOf } from '../../../application/work/context';
import { predecessorsOf } from '../../../application/work/queries';
import { applyChoices } from '../../../application/work/templates';
import type { App } from '../../shell/app-model';
import { workDialogs } from './state';

/** The command of the complete Dependencies window, when a feature brings one (asked by id: no feature imports another). */
const FULL_WINDOW = 'planning.dependencies';

export function workCommands(app: App): Command[] {
  const ctx = () => contextOf(app.ws);
  const one = (entity: string | undefined, selection: { entity: string; ids: string[] } | undefined): string | undefined =>
    (entity && selection?.entity === entity && selection.ids.length === 1 ? selection.ids[0] : undefined);
  const itemLabel = (): string => { const work = ctx(); return work ? app.ws.store.entityDef(work.options.item.entity)?.label ?? '' : ''; };
  const lowest = () => { const work = ctx(); return work && work.levels.length > 1 ? work.levels[work.levels.length - 1] : undefined; };
  const subsetLabel = (): string => {
    const field = ctx()?.options.templates?.subsetField;
    return app.ws.store.entityDef(lowest()?.entity ?? '')?.fields.find((candidate) => candidate.key === field)?.label ?? field ?? '';
  };
  /** The lines a mass gesture acts upon: those named by the caller, else the selection when it is made of lines. */
  const lineIds = (c: { args?: Record<string, unknown>; selection?: { entity: string; ids: string[] } }): string[] =>     {
    if (Array.isArray(c.args?.ids)) return c.args.ids as string[];
    if (c.selection && c.selection.entity === lowest()?.entity) return c.selection.ids;
    // The row of a schedule names its line (`args.line`).
    const line = c.args?.line as { entity?: string; id?: string } | undefined;
    return line?.entity === lowest()?.entity && typeof line?.id === 'string' ? [line.id] : [];
  };
  return [
    {
      id: 'work.applyTemplate', label: () => app.t('work.applyTemplate'), writes: true, group: 'work',
      // TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK: not offered where the pack has no templates of work items.
      available: () => ctx()?.options.templates !== undefined,
      enabled: () => {
        const choices = applyChoices(app.ws);
        return choices.templates.length === 0 ? app.t('work.applyTemplate.noTemplate') : choices.projects.length === 0 ? app.t('work.applyTemplate.noProject') : true;
      },
      // F-SCH-38 (Ref_Phases.ApplyToProject): both are chosen in the window; the template selected in its list, the project shown and the template it follows are there already.
      run: (c) => workDialogs.set({ applyTemplate: { templateId: one(ctx()?.options.templates?.entity, c.selection), projectId: one(ctx()?.levels[0]?.entity, c.selection) ?? c.project ?? app.currentProject() } }),
    },
    {
      id: 'work.levelChange', label: () => app.t('work.levelChange'), writes: true, group: 'work',
      available: () => ctx()?.options.types !== undefined && (ctx()?.levels.length ?? 0) > 1,
      enabled: (c) => (one(ctx()?.options.types?.entity, c.selection) ? true : app.t('work.levelChange.select')),
      run: (c) => {
        const typeId = one(ctx()?.options.types?.entity, c.selection);
        if (typeId) workDialogs.set({ levelChange: { typeId } });
      },
    },
    // F-SCH-08: a work item of the upper level itself (a step of the project, on no lower line): its window opens on the project shown.
    {
      id: 'work.addRootItem', writes: true, group: 'work',
      label: () => app.t('work.addRootItem', { item: itemLabel(), root: ctx()?.levels[0]?.label ?? '' }),
      enabled: (c) => (ctx()?.levels[0]?.workItemField && (c.project ?? app.currentProject()) ? true : app.t('work.addRootItem.needsRoot', { root: ctx()?.levels[0]?.label ?? '' })),
      run: (c) => {
        const work = ctx();
        const projectId = c.project ?? app.currentProject();
        const rootField = work?.levels[0]?.workItemField;
        if (!work || !projectId || !rootField) return;
        // The lower lines are left out of the form: the item belongs to the upper line alone.
        const lower = work.levels.slice(1).map((level) => level.workItemField).filter((field): field is string => field !== undefined);
        app.openCreate(work.options.item.entity, { [rootField]: projectId }, [rootField, ...lower]);
      },
    },
    // F-SCH-40: the subset value (the kind of line a template filters on) of the lines selected, in one gesture.
    {
      id: 'work.subset', writes: true, group: 'work',
      label: () => app.t('work.subset', { field: subsetLabel() }),
      available: () => ctx()?.options.templates?.subsetField !== undefined,
      enabled: (c) => (lineIds(c).length > 0 ? true : app.t('work.subset.selectFirst')),
      run: (c) => workDialogs.set({ subset: { ids: lineIds(c) } }),
    },
    {
      id: 'work.predecessors', label: () => app.t('work.predecessors'), writes: false, group: 'work',
      // F-SCH-34: where the schedule is calculated, the window opens whatever is selected: on the item, on the line of the row, or on the list of the lines.
      enabled: (c) => (one(ctx()?.options.item.entity, c.selection) || app.registry.get(FULL_WINDOW) !== undefined && app.state(FULL_WINDOW, { selection: c.selection, args: c.args }).enabled ? true : app.t('work.predecessors.select')),
      run: (c) => {
        const itemId = one(ctx()?.options.item.entity, c.selection);
        // The window also tells the float, the critical path and what follows the item.
        if (app.registry.get(FULL_WINDOW) !== undefined && app.state(FULL_WINDOW, { selection: c.selection, args: c.args }).enabled) { void app.run(FULL_WINDOW, { selection: c.selection, args: c.args, project: c.project }); return; }
        if (!itemId) return;
        const links = predecessorsOf(app.ws, itemId);
        const text = links.length === 0 ? app.t('work.predecessors.none') : links.map((link) => `${link.label} (${app.t(link.sourceKey)})`).join('\n');
        void app.notifier.report(app.t('work.predecessors'), text);
      },
    },
  ];
}
