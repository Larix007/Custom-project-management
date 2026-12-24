// Plugs the planning into a workspace at opening: the rule that keeps a
// version of a baseline as it was taken (R-PLN-28).
import { baselineRule } from './baselines';
import { planningOptions, type PlanningServices } from './context';

/** Called once per workspace, before anything is written. */
export function installPlanning(services: PlanningServices): void {
  if (planningOptions(services).baselines) services.store.addRule(baselineRule(services));
}
