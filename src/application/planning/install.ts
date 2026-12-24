// Plugs the planning into a workspace at opening: the rule that keeps a
// version of a baseline as it was taken (R-PLN-28), and the one that keeps the
// lines of an approved revision as they were approved (R-DAT-96).
import { baselineRule } from './baselines';
import { planningOptions, type PlanningServices } from './context';
import { revisionLinesRule } from './revision-rule';

/** Called once per workspace, before anything is written. */
export function installPlanning(services: PlanningServices): void {
  if (planningOptions(services).baselines) services.store.addRule(baselineRule(services));
  // R-DAT-96: the lines of a version that is no longer a draft never change (the options are read at each write).
  services.store.addRule(revisionLinesRule(services));
}
