// The delivered content of the Tracker, by entity (written once into an empty
// table, R-DAT-98). What the Tracker delivers after its ten data updates: a new
// workspace starts at that level.
import {
  activityTypeSeeds, currencySeeds, milestoneSeeds, milestoneTemplateSeeds, referenceTypeSeeds, roleSeeds, stageSeeds,
} from './catalogue';
import { phaseTemplateItemSeeds, phaseTemplateSeeds } from './esync';

/** The level of the delivered data: Set_DataUpdates.LAST_DATA_UPDATE of the Tracker. */
export const TRACKER_DATA_UPDATE_LEVEL = 10;

export const seeds: Record<string, unknown[]> = {
  currency: currencySeeds,
  stage: stageSeeds,
  referenceType: referenceTypeSeeds,
  activityType: activityTypeSeeds,
  role: roleSeeds,
  milestoneTemplate: milestoneTemplateSeeds,
  milestone: milestoneSeeds,
  phaseTemplate: phaseTemplateSeeds,
  phaseTemplateItem: phaseTemplateItemSeeds,
};

export { activityTypeCodesInOrder, chainedPredecessors, splitCodes } from './catalogue';
export {
  esyncItems, esyncTypeCodes, formerTaskLists, storedItems, typeRenames, withDefaultPredecessors,
  ESYNC_TEMPLATE_ID, ESYNC_TEMPLATE_NAME,
} from './esync';
