// Plugs the checkpoints into a workspace at opening: the rule that holds a
// step back while the gate before it is not passed, when the pack asks for it.
import { gateBlockingRule } from './approval';
import { checkpointOptions, type CheckpointServices } from './context';

/** Called once per workspace, before anything is written. */
export function installCheckpoints(services: CheckpointServices): void {
  if (checkpointOptions(services).approval) services.store.addRule(gateBlockingRule(services));
}
