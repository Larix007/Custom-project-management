// The commands of the setup assistant: open it (on the step the data calls
// for), and the two dialogs its steps offer — the lines of a project created
// from a referential, the lead times and the start date of a project.
import type { Command, Ctx } from '../../../application/commands';
import { factsOf, guideOf, guideProgress, setGuideState } from '../../../application/guide/context';
import { contextOf } from '../../../application/work/context';
import { firstStep, type GuideOptions } from '../../../domain/guide/model';
import type { App } from '../../shell/app-model';
import { guideUi } from './state';

/** The pack options of the two dialogs, read under the guide feature. */
export interface GuideExtras { lines?: unknown; dates?: unknown }

export function openGuide(app: App, step?: string): void {
  const guide = guideOf(app.ws);
  if (!guide) return;
  const baseline: Record<string, string[]> = {};
  for (const candidate of guide.steps) {
    const entity = candidate.list?.entity;
    if (entity && !baseline[entity] && app.ws.store.entityDef(entity)) baseline[entity] = app.ws.store.table(entity).all().map((rec) => rec.id);
  }
  const first = step ?? firstStep(guide, factsOf(app.ws, guide));
  guideUi.reset();
  guideUi.set({ open: true, step: first, visited: [first], baseline });
  // Opening the guide again brings its progress back in the shell.
  if (!app.ws.store.readOnly().on) setGuideState(app.ws, { later: false }, { label: app.t('guide.gesture.resume') });
}

const idsOf = (ctx: Ctx): string[] => (Array.isArray(ctx.args?.ids) ? (ctx.args.ids as string[]) : ctx.selection?.ids ?? []);

/** Opens the guide where the setup stands: its opening page while nothing is done, else the first step still to do. */
export function resumeGuide(app: App): void {
  const progress = guideProgress(app.ws);
  openGuide(app, progress && progress.done > 0 && progress.current !== '' ? progress.current : undefined);
}

export function guideCommands(app: App): Command[] {
  // TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK: a gesture of the guide is offered only where the pack declares it.
  const has = (key: keyof GuideExtras): boolean => (guideOf(app.ws) as (GuideOptions & GuideExtras) | undefined)?.[key] !== undefined;
  return [
    {
      id: 'guide.open', label: () => guideOf(app.ws)?.title ?? app.t('guide.open'), writes: false, group: 'navigation',
      available: () => guideOf(app.ws) !== undefined,
      run: (ctx) => openGuide(app, typeof ctx.args?.step === 'string' ? ctx.args.step : undefined),
    },
    {
      id: 'guide.continue', label: () => app.t('guide.continue'), writes: false, group: 'navigation', hidden: true,
      enabled: () => (guideOf(app.ws) ? true : app.t('guide.none')),
      run: () => resumeGuide(app),
    },
    {
      id: 'guide.lines', label: () => app.t('guide.lines'), writes: true, group: 'guide',
      available: () => has('lines'),
      run: (ctx) => guideUi.set({ dialog: { kind: 'lines', projectId: ctx.project ?? app.currentProject() } }),
    },
    {
      id: 'guide.suppliers', label: () => app.t('guide.suppliers'), writes: true, group: 'guide',
      available: () => contextOf(app.ws)?.options.sourcing !== undefined,
      enabled: (ctx) => (idsOf(ctx).length > 0 ? true : app.t('guide.suppliers.selectFirst')),
      run: (ctx) => guideUi.set({ dialog: { kind: 'suppliers', ids: idsOf(ctx) } }),
    },
    {
      id: 'guide.dates', label: () => app.t('guide.dates'), writes: true, group: 'guide',
      available: () => has('dates'),
      run: (ctx) => guideUi.set({ dialog: { kind: 'dates', projectId: ctx.project ?? app.currentProject() } }),
    },
  ];
}
