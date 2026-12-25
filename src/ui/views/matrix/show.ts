// F-PLN-56: "Show in Schedule", asked from another view (the agenda, the
// milestones, the Dependencies window): the matrix of the item is shown and
// its cell selected; the view says so when the cell is filtered out or its
// column hidden, and when the item is in no matrix.
import type { Command } from '../../../application/commands';
import { matrixOptions } from '../../../application/matrix/context';
import { scheduleTargetOf, type ScheduleTarget } from '../../../application/matrix/show';
import type { App } from '../../shell/app-model';

export interface ShowRequest extends ScheduleTarget { token: number }

let pending: ShowRequest | null = null;
let counter = 0;
const listeners = new Set<() => void>();

/** The request a matrix view answers when it shows the sheet named. */
export const scheduleShow = {
  get: (): ShowRequest | null => pending,
  set(next: ShowRequest | null): void {
    pending = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

export const SHOW_COMMAND = 'matrix.show';

/** `matrix.show`: args `{ item, sub? }`, else the work item selected. */
export function matrixCommands(app: App): Command[] {
  const itemOf = (args: Record<string, unknown> | undefined, selection: { entity: string; ids: readonly string[] } | null | undefined): string | undefined => {
    if (typeof args?.item === 'string') return args.item;
    return selection && selection.ids.length === 1 ? selection.ids[0] : undefined;
  };
  return [{
    id: SHOW_COMMAND, label: () => app.t('matrix.show'), writes: false, group: 'navigate', hidden: !matrixOptions(app.ws),
    enabled: (ctx) => (!matrixOptions(app.ws) ? app.t('matrix.noConfig') : itemOf(ctx.args, ctx.selection) ? true : app.t('matrix.show.select')),
    run(ctx) {
      const itemId = itemOf(ctx.args, ctx.selection);
      const target = itemId ? scheduleTargetOf(app.ws, itemId, typeof ctx.args?.sub === 'string' ? ctx.args.sub : undefined) : undefined;
      const view = target ? app.allProjectViews().find((candidate) => candidate.kind === 'matrix' && candidate.options?.sheet === target.sheet) : undefined;
      if (!target || !view) { void app.notifier.inform(app.t('matrix.show.absent'), { level: 'warning' }); return; }
      counter += 1;
      scheduleShow.set({ ...target, token: counter });
      app.navigate({ page: 'project', projectId: target.projectId, viewId: view.id });
    },
  }];
}
