// The setup assistant of a workspace: the guide its pack declares, the facts
// its predicates are judged on, and what the user answered or set aside —
// kept in the workspace, written as a gesture like everything else.
import { ok, type GestureInfo, type Result } from '../../domain/model/records';
import { metricIds, metricValues } from '../../domain/guide/metrics';
import {
  answersOf, GUIDE_FEATURE, progressOf, type GuideFacts, type GuideOptions, type GuideProgress,
} from '../../domain/guide/model';
import type { KernelServices } from '../ports/services';

export type GuideServices = Pick<KernelServices, 'store' | 'config'>;

/** What the workspace remembers of its guide. */
export interface GuideState {
  /** The answers given to the questions of the guide, by key. */
  answers: Record<string, string>;
  /** Steps the user set aside: they no longer count as "to do". */
  skipped: string[];
  /** "Not now": the progress is no longer shown in the shell until the guide is opened again. */
  later: boolean;
}

export const GUIDE_STATE_KEY = 'guide.state';
const EMPTY_STATE: GuideState = { answers: {}, skipped: [], later: false };

export function guideOf(services: Pick<KernelServices, 'config'>): GuideOptions | undefined {
  const guide = services.config.feature<GuideOptions>(GUIDE_FEATURE);
  return guide && Array.isArray(guide.steps) && guide.steps.length > 0 ? guide : undefined;
}

export function guideState(services: Pick<KernelServices, 'store'>): GuideState {
  const stored = services.store.getMeta<Partial<GuideState>>(GUIDE_STATE_KEY);
  return { answers: { ...stored?.answers }, skipped: [...(stored?.skipped ?? [])], later: stored?.later === true };
}

/** Changes what the workspace remembers of its guide: one gesture, undone like any other. */
export function setGuideState(services: Pick<KernelServices, 'store'>, change: Partial<GuideState>, gesture: GestureInfo): Result<GuideState> {
  const before = guideState(services);
  const next: GuideState = { ...EMPTY_STATE, ...before, ...change };
  if (JSON.stringify(next) === JSON.stringify(before)) return ok(before);
  const written = services.store.tryTx(gesture, (w) => w.setMeta(GUIDE_STATE_KEY, next));
  return written.ok ? ok(next) : written;
}

/** What happened in one opening of the guide; nothing of it is stored. */
export interface GuideSession { flags: readonly string[]; visited: readonly string[] }

/** The facts of the moment: the metrics read from the data, the answers kept, the session. */
export function factsOf(services: GuideServices, guide: GuideOptions, session: GuideSession = { flags: [], visited: [] }): GuideFacts {
  return {
    metrics: metricValues(services.store, guide.metrics), answers: answersOf(guide, guideState(services).answers),
    flags: session.flags, visited: session.visited,
  };
}

/** The ids a metric of the guide counts (to show which records a sentence speaks of). */
export function metricRecords(services: GuideServices, guide: GuideOptions, name: string): string[] {
  const metric = guide.metrics?.[name];
  return metric ? metricIds(services.store, metric) : [];
}

/** Where the setup stands; undefined when the pack declares no guide. */
export function guideProgress(services: GuideServices): (GuideProgress & { later: boolean; title: string }) | undefined {
  const guide = guideOf(services);
  if (!guide) return undefined;
  const state = guideState(services);
  return { ...progressOf(guide, factsOf(services, guide), state.skipped), later: state.later, title: guide.title };
}
