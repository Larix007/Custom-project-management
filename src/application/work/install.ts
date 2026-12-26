// Plugs the work rules into a workspace at opening: the store rules that run
// in every transaction and the calculations of the derived fields the pack
// names (the start of an item, the supplier facade of a line).
import type { StoreRule } from '../../domain/model/rules';
import { workOptions, type WorkServices } from './context';
import { milestoneRule, ownPredecessorRule, stageRule, typeCatalogueRule } from './catalogue-rules';
import { peopleRule } from './people-rules';
import { facadeDerivations, sourcingRule } from './sourcing-rules';
import { startDerivation, typeFollowRule, workItemRule } from './store-rules';
import { eventRule } from './events';
import { installUpdateHandler } from '../config/updates';
import { levelRestoreRule } from './level-change';
import { levelQuestionRule } from './level-question';
import { LEVEL_MOVE_HANDLER, levelMoveHandler } from './level-update';
import { lineRule } from './line-rules';
import { itemLinkRule } from './link-rule';
import { templateRule } from './templates';

export function workRules(services: WorkServices): StoreRule[] {
  return [
    workItemRule(services), typeFollowRule(services), typeCatalogueRule(services), ownPredecessorRule(services), milestoneRule(services),
    stageRule(services), peopleRule(services), sourcingRule(services), templateRule(services), levelRestoreRule(services), levelQuestionRule(services), eventRule(services), lineRule(services), itemLinkRule(services),
  ];
}

/** Called once per workspace, before anything is written. */
export function installWork(services: WorkServices): void {
  const { store } = services;
  const options = workOptions(services);
  if (!options) return;
  for (const rule of workRules(services)) store.addRule(rule);
  const start = options.item.fields.start;
  const derived = start ? store.entityDef(options.item.entity)?.fields.find((field) => field.key === start)?.derived : undefined;
  if (derived) store.registerDerivation(derived, startDerivation(services));
  for (const [name, derivation] of facadeDerivations(services)) store.registerDerivation(name, derivation);
  // F-CFG-41: the data update a pack names when types of its catalogue change level.
  installUpdateHandler(store, LEVEL_MOVE_HANDLER, levelMoveHandler(services));
}
