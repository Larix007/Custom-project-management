// The commands of the planning (F-PLN-01..07, F-PLN-10..12; F-SCH-20, F-SCH-21, C-SCH-46 on the Schedule): Update Line and
// Update All in each mode the pack offers, the baselines of the schedule. A
// calculation never writes by itself: it opens its preview, the user confirms.
import { lineKeyOfRecord } from '../../../application/planning/dependency-lines';
import type { Command, Ctx } from '../../../application/commands';
import { planningOptions } from '../../../application/planning/context';
import { previewPlan, requestForItem, type PlanRequest } from '../../../application/planning/plan';
import { contextOf } from '../../../application/work/context';
import type { PlanMode } from '../../../domain/planning/lines';
import type { App } from '../../shell/app-model';
import { planningDialogs, servicesOf } from './state';

const MODES: readonly PlanMode[] = ['selected', 'first', 'last', 'forward'];

export function planningCommands(app: App): Command[] {
  const ctx = () => contextOf(app.ws);
  const selected = (c: Ctx): string | undefined => {
    const entity = ctx()?.options.item.entity;
    return entity && c.selection?.entity === entity && c.selection.ids.length === 1 ? c.selection.ids[0] : undefined;
  };
  const offered = (mode: PlanMode): boolean => planningOptions(app.ws).modes.includes(mode);
  const open = (heading: string, request: PlanRequest): void => {
    const preview = previewPlan(servicesOf(app), request);
    if (!preview.ok) { void app.notifier.inform(preview.refusal.message, { title: heading, level: 'warning' }); return; }
    // Nothing to write: said at once, no question (R-PLN-19).
    if (preview.value.rows.length === 0 && preview.value.skips.length === 0) { void app.notifier.inform(preview.value.nothing, { title: heading }); return; }
    planningDialogs.set({ preview: { heading, preview: preview.value } });
  };
  const update = (scope: 'line' | 'all', mode: PlanMode): Command => {
    const label = (): string => app.t(scope === 'line' ? 'planning.updateLine' : 'planning.updateAll', { mode: app.t(`planning.mode.${mode}`) });
    // A line is the line of the item selected (else the project shown); every project from a selected date needs its item.
    const needsItem = scope === 'line' || mode === 'selected';
    return {
      id: `planning.${scope}.${mode}`, label, writes: true, group: 'planning', hidden: !offered(mode),
      // TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK: not offered where the pack plans nothing this way.
      available: () => ctx() !== undefined && offered(mode),
      enabled: (c) => {
        const reachable = selected(c) !== undefined || (!needsItem) || (mode !== 'selected' && (c.project ?? app.currentProject()) !== undefined);
        return reachable ? true : app.t('planning.selectFirst');
      },
      run: (c) => {
        const itemId = selected(c);
        const projectId = c.project ?? app.currentProject();
        const request = itemId ? requestForItem(servicesOf(app), itemId, scope, mode) : scope === 'all' ? { scope, mode } : projectId ? { scope, mode, projectId } : undefined;
        if (!request) { app.notifier.note(app.t('planning.selectFirst'), { level: 'warning' }); return; }
        open(label(), scope === 'all' ? { scope, mode, anchorId: request.anchorId } : request);
      },
    };
  };
  const hasBaselines = (): boolean => planningOptions(app.ws).baselines !== undefined;
  return [
    ...MODES.flatMap((mode) => [update('line', mode), update('all', mode)]),
    {
      // F-SCH-34, R-SCH-125: Dependencies...: read-only; the item, what it waits for and what waits for it, with float and critical path.
      id: 'planning.dependencies', label: () => app.t('planning.dependencies'), writes: false, group: 'planning',
      // It opens on the item selected, else on the line of the row (`args.line`), else on the list of the lines.
      available: () => ctx() !== undefined,
      run: (c) => {
        const itemId = selected(c);
        const row = c.args?.line as { entity?: string; id?: string } | undefined;
        const line = !itemId && row?.entity && row.id ? lineKeyOfRecord(servicesOf(app), row.entity, row.id) : undefined;
        planningDialogs.set({ deps: { itemId, line } });
      },
    },
    {
      id: 'planning.options', label: () => app.t('planning.options'), writes: true, group: 'planning',
      available: () => ctx() !== undefined,
      run: () => planningDialogs.set({ options: true }),
    },
    {
      id: 'planning.baseline.take', label: () => app.t('planning.baseline.take'), writes: true, group: 'planning',
      available: hasBaselines,
      run: (c) => planningDialogs.set({ take: { projectId: c.project ?? app.currentProject() } }),
    },
    {
      id: 'planning.baseline.list', label: () => app.t('planning.baseline.list'), writes: false, group: 'planning',
      available: hasBaselines,
      enabled: (c) => ((c.project ?? app.currentProject()) ? true : app.t('planning.needsProject')),
      run: (c) => {
        const projectId = c.project ?? app.currentProject();
        if (projectId) planningDialogs.set({ versions: { projectId } });
      },
    },
  ];
}
