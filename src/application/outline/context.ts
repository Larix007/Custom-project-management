// The breakdown of a project as the screens read it: the options of the pack
// as the workspace changed them, the tree with its WBS codes and the roll-up
// of every node. Built on demand: the data and the configuration may change
// while the application runs.
import type { Reader } from '../../domain/model/reading';
import { OUTLINE_FEATURE, readOutlineOptions, type OutlineOptions } from '../../domain/outline/options';
import { rollUps, type NodeRollUp } from '../../domain/outline/rollup';
import { buildOutline, type Outline } from '../../domain/outline/tree';
import type { WorkContext } from '../../domain/work/model';
import type { KernelServices } from '../ports/services';
import { contextOf, todayOf, type WorkServices } from '../work/context';

export type OutlineServices = WorkServices & Pick<KernelServices, 'i18n'>;

export interface OutlineModel {
  ctx: WorkContext;
  options: OutlineOptions;
  outline: Outline;
  rollUps: Map<string, NodeRollUp>;
}

/** The options of the breakdown: those of the pack, as changed in the application. Undefined when the pack has no work items. */
export function outlineOptions(services: WorkServices, ctx: WorkContext | undefined = contextOf(services)): OutlineOptions | undefined {
  if (!ctx || !ctx.levels[0]) return undefined;
  const pack = services.config.pack();
  return readOutlineOptions(services.config.feature<unknown>(OUTLINE_FEATURE), ctx.options, pack.entities, ctx.levels[0].entity, ctx.levels.length);
}

/** The breakdown of one project, read through `reader` (the store, or the writer of a transaction). */
/**
 * The breakdown of a project. `numbering.tiers` false: the screen hides the groups and the lines, so they take no
 * number: the rows it shows read 1, 2, 3 and not "3" for the first one after two hidden phases.
 */
export function outlineModel(services: WorkServices, projectId: string, reader: Reader = services.store, numbering?: { tiers?: boolean }): OutlineModel | undefined {
  const ctx = contextOf(services, reader);
  const read = outlineOptions(services, ctx);
  const options = read && numbering?.tiers === false ? { ...read, numberTiers: false } : read;
  if (!ctx || !options) return undefined;
  const outline = buildOutline(ctx, options, projectId);
  if (!outline) return undefined;
  return { ctx, options, outline, rollUps: rollUps(ctx, options, outline, todayOf(services, ctx)) };
}
