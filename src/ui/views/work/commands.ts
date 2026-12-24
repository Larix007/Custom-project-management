// The commands of the work-management engine that the generic record screens
// do not give by themselves: applying the template a project follows, the
// guided change of level of a type, the predecessors in force for an item.
import type { Command } from '../../../application/commands';
import { contextOf } from '../../../application/work/context';
import { predecessorsOf } from '../../../application/work/queries';
import { applyTemplate } from '../../../application/work/templates';
import { reportText } from '../../../domain/work/templates';
import type { App } from '../../shell/app-model';
import { workDialogs } from './state';

/** The command of the complete Dependencies window, when a feature brings one (asked by id: no feature imports another). */
const FULL_WINDOW = 'planning.dependencies';

export function workCommands(app: App): Command[] {
  const ctx = () => contextOf(app.ws);
  const one = (entity: string | undefined, selection: { entity: string; ids: string[] } | undefined): string | undefined =>
    (entity && selection?.entity === entity && selection.ids.length === 1 ? selection.ids[0] : undefined);
  return [
    {
      id: 'work.applyTemplate', label: () => app.t('work.applyTemplate'), writes: true, group: 'work',
      enabled: (c) => (ctx()?.options.templates && (c.project ?? app.currentProject()) ? true : app.t('work.applyTemplate')),
      run: (c) => {
        const projectId = c.project ?? app.currentProject();
        if (!projectId) return;
        const result = applyTemplate(app.ws, { projectId });
        if (!result.ok) { app.notifier.note(app.say(result.refusal), { level: 'warning' }); return; }
        void app.notifier.report(app.t('work.applyTemplate.title'), reportText(result.value));
      },
    },
    {
      id: 'work.levelChange', label: () => app.t('work.levelChange'), writes: true, group: 'work',
      enabled: (c) => (one(ctx()?.options.types?.entity, c.selection) && (ctx()?.levels.length ?? 0) > 1 ? true : app.t('work.levelChange')),
      run: (c) => {
        const typeId = one(ctx()?.options.types?.entity, c.selection);
        if (typeId) workDialogs.set({ levelChange: { typeId } });
      },
    },
    {
      id: 'work.predecessors', label: () => app.t('work.predecessors'), writes: false, group: 'work',
      enabled: (c) => (one(ctx()?.options.item.entity, c.selection) ? true : app.t('work.predecessors.select')),
      run: (c) => {
        const itemId = one(ctx()?.options.item.entity, c.selection);
        if (!itemId) return;
        // F-SCH-34: where the schedule is calculated, the window also tells the float, the critical path and what follows the item.
        if (app.state(FULL_WINDOW, { selection: c.selection }).enabled) { void app.run(FULL_WINDOW, { selection: c.selection }); return; }
        const links = predecessorsOf(app.ws, itemId);
        const text = links.length === 0 ? app.t('work.predecessors.none') : links.map((link) => `${link.label} (${app.t(link.sourceKey)})`).join('\n');
        void app.notifier.report(app.t('work.predecessors'), text);
      },
    },
  ];
}
