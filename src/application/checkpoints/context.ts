// The checkpoints of the workspace: the options of the pack as the workspace
// changed them, and the services their use cases receive.
import { CHECKPOINTS_FEATURE, readCheckpointOptions, type CheckpointOptions } from '../../domain/checkpoints/options';
import type { WorkContext } from '../../domain/work/model';
import type { KernelServices } from '../ports/services';

export type CheckpointServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user' | 'i18n'>;

export const checkpointOptions = (services: Pick<KernelServices, 'config'>): CheckpointOptions => readCheckpointOptions(services.config.feature<unknown>(CHECKPOINTS_FEATURE));

/** The table of the derived checkpoints as the work options name it, every field the evaluation needs being there. */
export interface MilestoneSetup {
  entity: string;
  fields: { template: string; name: string; level: string; closingType: string; requiredTypes: string; sort?: string };
  templates?: { entity: string; nameField: string; projectField: string };
}
export function milestoneSetup(ctx: WorkContext | undefined): MilestoneSetup | undefined {
  const given = ctx?.options.milestones;
  const { template, level, closingType, requiredTypes } = given?.fields ?? {};
  if (!given || !template || !level || !closingType || !requiredTypes) return undefined;
  return { entity: given.entity, fields: { ...given.fields, template, level, closingType, requiredTypes }, templates: given.templates };
}
