// Plugs the checkpoints into a workspace at opening: the rule that holds a
// step back while the gate before it is not passed, when the pack asks for it,
// and the rule of a decision wherever the status of a gate is written.
import { gateBlockingRule, gateDecisionRule } from './approval';
import { checkpointOptions, type CheckpointServices } from './context';

/** Called once per workspace, before anything is written. */
export function installCheckpoints(services: CheckpointServices): void {
  if (!checkpointOptions(services).approval) return;
  services.store.addRule(gateBlockingRule(services));
  // The decision of a gate is checked wherever its status is written (form, grid, paste, import), not in its drawer alone.
  services.store.addRule(gateDecisionRule(services));
}
