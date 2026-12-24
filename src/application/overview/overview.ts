// The overview of a project as the widgets read it: the options of the pack
// as the workspace changed them, and each block of the overview computed
// from the records. Built on demand: nothing is stored.
import { keyDates, nextGate, projectGestures, projectOfRecord, stepProgress, type KeyDate, type NextGate, type ProjectGesture, type StepProgress } from '../../domain/overview/data';
import { OVERVIEW_FEATURE, readOverviewOptions, type OverviewOptions } from '../../domain/overview/options';
import type { KernelServices } from '../ports/services';
import { contextOf, todayOf, type WorkServices } from '../work/context';
import { today, type IsoDate } from '../../domain/util/dates';

export type OverviewServices = WorkServices;

const rootEntity = (services: Pick<KernelServices, 'config'>): string => services.config.pack().levels[0]?.entity ?? '';

/** The options of the overview: those of the pack, as changed in the application. */
export function overviewOptions(services: OverviewServices): OverviewOptions {
  const ctx = contextOf(services);
  const pack = services.config.pack();
  const outline = services.config.feature<{ group?: unknown }>('outline');
  return readOverviewOptions(services.config.feature<unknown>(OVERVIEW_FEATURE), ctx?.options, pack.entities, rootEntity(services), outline?.group);
}

const day = (services: OverviewServices): IsoDate => {
  const ctx = contextOf(services);
  return ctx ? todayOf(services, ctx) : today(services.clock);
};

export function projectKeyDates(services: OverviewServices, projectId: string): KeyDate[] {
  return keyDates(contextOf(services), services.store, overviewOptions(services), rootEntity(services), projectId, day(services));
}

/** The progress step by step; empty when the pack has no work items. */
export function projectProgress(services: OverviewServices, projectId: string): { steps: StepProgress[]; total: number; done: number; late: number; percent: number | null } {
  const ctx = contextOf(services);
  const steps = ctx ? stepProgress(ctx, overviewOptions(services), projectId, day(services)) : [];
  const total = steps.reduce((sum, step) => sum + step.total, 0);
  const done = steps.reduce((sum, step) => sum + step.done, 0);
  return { steps, total, done, late: steps.reduce((sum, step) => sum + step.late, 0), percent: total > 0 ? Math.round((done / total) * 100) : null };
}

/** The next gate to decide; null when the pack has no gates or the project has none; `id` empty when all are decided. */
export function projectNextGate(services: OverviewServices, projectId: string): NextGate | null {
  const spec = overviewOptions(services).gate;
  return spec ? nextGate(services.store, services.lists, spec, projectId, day(services)) : null;
}

/** The last gestures that wrote a record of the project. */
export function projectHistory(services: OverviewServices, projectId: string, limit = 8): ProjectGesture[] {
  const root = rootEntity(services);
  const { store } = services;
  return projectGestures(store.exportHistory(), (entity, rec) =>
    projectOfRecord((key) => store.entityDef(key), (key, id) => store.table(key).get(id), root, entity, rec) === projectId, limit);
}
