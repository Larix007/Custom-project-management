// The Tracker v2 configuration pack: the original Excel/VBA application
// (schema 23, data update 10) described as data (architecture § 4). Entities and
// fields mirror schema/tables.yaml, the settings schema/settings.yaml; lists and
// seeds come from the VBA source. Views, import profiles and feature options are
// the business of the modules that draw and compute: they start empty here.
import type { ConfigPack, PackUpdate } from '../../domain/model/pack';
import { entities, levels } from './entities';
import { agendaFeature, agendaLabels } from './features/agenda';
import { budgetFeature, budgetLabels } from './features/budget';
import { budgetViewLabels, budgetViews } from './features/budget-view';
import { checkpointsFeature, checkpointViews } from './features/checkpoints';
import { checkpointLabels } from './features/checkpoints-messages';
import { templateGuideFeature, templateLabels } from './features/templates';
import { ganttFeature, ganttLabels, ganttViews } from './features/gantt';
import { matrixFeature, matrixViews } from './features/matrix';
import { outlineFeature, outlineViews, overviewFeature, projectDashboard } from './features/outline';
import { planningFeature } from './features/planning';
import { planningLabels } from './features/planning-messages';
import { workFeature } from './features/work';
import { adjustLabels } from './features/budget-adjust';
import { versionLabels } from './features/budget-versions';
import { varianceFeature, varianceLabels, varianceViews } from './features/variance';
import { labels } from './labels';
import { lists } from './lists';
import { seeds, typeRenames } from './seeds';
import { settings } from './settings';

export const TRACKER_PACK_ID = 'tracker';
/** The schema of the Tracker workbook this pack describes (schema/tables.yaml). */
export const TRACKER_SCHEMA_VERSION = 23;

/**
 * Delivered names corrected where a workspace still holds them as delivered
 * (R-APP-58): nothing to do in a new workspace, whose seeds are already right.
 * They are the declarative part of the Tracker data updates 5 and 7 - the eleven
 * type names of the revised eSync list, the stage S06, the QN document type - for
 * a tracker imported from a workbook that predates them. A name the team changed
 * is never rewritten.
 */
const deliveredNames: PackUpdate = {
  number: 1,
  description: 'Delivered names: the revised eSync list, stage Project Take over, document type QN apart from RFA',
  ops: [
    ...typeRenames.map((rename) => ({
      op: 'fixDelivered' as const, entity: 'activityType', match: { id: rename.code }, field: 'name',
      from: [rename.from], to: rename.to,
    })),
    {
      op: 'fixDelivered', entity: 'stage', match: { id: 'S06' }, field: 'name',
      from: ['Production Take-Over'], to: 'Project Take over',
    },
    { op: 'fixDelivered', entity: 'referenceType', match: { id: 'QN' }, field: 'name', from: ['QN / RFA'], to: 'QN' },
  ],
};

export const trackerPack: ConfigPack = {
  id: TRACKER_PACK_ID,
  version: 1,
  locale: 'en',
  labels: { ...labels, ...planningLabels, ...ganttLabels, ...checkpointLabels, ...agendaLabels, ...templateLabels, ...budgetLabels, ...adjustLabels, ...versionLabels, ...budgetViewLabels, ...varianceLabels },
  entities,
  levels,
  lists,
  settings,
  seeds,
  views: [...matrixViews, ...ganttViews, ...checkpointViews, ...outlineViews, ...budgetViews, ...varianceViews],
  importProfiles: [],
  updates: [deliveredNames],
  features: {
    work: workFeature, matrix: matrixFeature, planning: planningFeature, gantt: ganttFeature, checkpoints: checkpointsFeature, agenda: agendaFeature, templateGuide: templateGuideFeature,
    outline: outlineFeature, overview: overviewFeature, dashboard: { project: projectDashboard }, budget: budgetFeature, variance: varianceFeature,
  },
};

export default trackerPack;
export { entities, levels } from './entities';
export { labels } from './labels';
export { lists } from './lists';
export { settings } from './settings';
export * from './seeds';
