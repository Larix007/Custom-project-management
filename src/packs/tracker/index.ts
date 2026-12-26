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
import { archiveFeature, archiveLabels } from './features/archive';
import { documentViews, documentsFeature } from './features/documents';
import { documentLabels } from './features/documents-messages';
import { guideFeature, guideLabels } from './features/guide';
import { referentialLabels, referentialsFeature } from './features/referentials';
import { templateGuideFeature, templateLabels } from './features/templates';
import { ganttFeature, ganttLabels, ganttViews } from './features/gantt';
import { importsFeature } from './features/imports';
import { matrixFeature, matrixViews } from './features/matrix';
import { outlineFeature, outlineViews, overviewFeature, projectDashboard } from './features/outline';
import { planningFeature } from './features/planning';
import { planningLabels } from './features/planning-messages';
import { shellFeature } from './features/shell';
import { HELP_FEATURE as helpFeature } from './help';
import { trackerDemo } from './features/shell-demo';
import { levelLabels, TRACKER_FRENCH_LEVEL } from './features/level-messages';
import { templateApplyLabels, TRACKER_FRENCH_TEMPLATE } from './features/template-messages';
import { shellLabels } from './features/shell-messages';
import { workFeature } from './features/work';
import { adjustLabels } from './features/budget-adjust';
import { versionLabels } from './features/budget-versions';
import { varianceFeature, varianceLabels, varianceViews } from './features/variance';
import { formsFeature, formsLabels } from './features/forms';
import { labels } from './labels';
import { TRACKER_FRENCH_1 } from './french-1';
import { TRACKER_FRENCH_2 } from './french-2';
import { TRACKER_FRENCH_3, TRACKER_FRENCH_KEYS } from './french-3';
import { TRACKER_FRENCH_MATRIX } from './french-matrix';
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
      from: [rename.from], to: rename.to, wording: 'update.typeName',
    })),
    {
      op: 'fixDelivered', entity: 'stage', match: { id: 'S06' }, field: 'name',
      from: ['Production Take-Over'], to: 'Project Take over',
    },
    { op: 'fixDelivered', entity: 'referenceType', match: { id: 'QN' }, field: 'name', from: ['QN / RFA'], to: 'QN' },
  ],
};

/** C-GAP-01 (Dom_ESyncList.DeliveredGateRow1, index 5): the codes the delivered Milestone "Gate C" required before the revised list. */
const FORMER_GATE_C = 'TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SUPPLIER_RM;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;SUBSTANTIATION_FAIR_SUB;SUBSTANTIATION_FAIR;SUBSTANTIATION_LRS_LAIR;SUBSTANTIATION_SXS;'
  + 'SUBSTANTIATION_SBS_APPRO;SUBSTANTIATION_KCC;SUBSTANTIATION_TF;SUBSTANTIATION_OJQC;SUBSTANTIATION_OJFC;SUBSTANTIATION_SPT;SUBSTANTIATION_FTAB;SUBSTANTIATION_ETAB;SUBSTANTIATION_PETAB;'
  + 'SUBSTANTIATION_3DOWTC;SUBSTANTIATION_PTC;SUBSTANTIATION_WC;SUBSTANTIATION_ABETITC;SUBSTANTIATION_FPV;SUBSTANTIATION_PRI;SUBSTANTIATION_FORM3;TAKEOVER_UPPAP_INTERIM;TAKEOVER_PPAPIA;DEV_DVPM;DEV_RISK_RELEASE';

/**
 * Tracker data update 8 (Set_LevelUpdate; F-CFG-41, R-CFG-47, C-CFG-52): in a tracker taken over from a
 * workbook that predates it, CRAM/CR Approval and Gate B Completion become project steps - their PN Level
 * activities are converted project by project, their budget follows -, the Milestone Gate B closes with
 * Gate B Completion while no Gate B Approval exists, and the Milestone Gate C still as delivered takes the
 * revised list of its required types (C-GAP-01). Nothing to do in a new workspace.
 */
const projectSteps: PackUpdate = {
  number: 2,
  description: 'CRAM/CR Approval and Gate B Completion become project steps (Tracker data update 8)',
  ops: [
    {
      op: 'custom', handler: 'work.levelMove',
      args: {
        types: ['LAUNCH_CRAM_CR_APPRO', 'LAUNCH_GATE_B'], level: 'PROJECT',
        closings: [{ id: 'DEFAULT-04', from: 'GB_GATE_B', to: 'LAUNCH_GATE_B', fromRequired: ['GB_GATE_B', 'GB_WBS_IO', 'GB_SUPPLIER_KICKOFF'], toRequired: ['LAUNCH_GATE_B'] }],
      },
    },
    {
      op: 'fixDelivered', entity: 'milestone', match: { id: 'DEFAULT-05' }, field: 'requiredTypes',
      from: [FORMER_GATE_C.split(';')], to: ['TAKEOVER_GCA', 'DEV_RM_ALLOC', 'DEV_SHD', 'DEV_PPAP', 'DEV_HPOD', 'DEV_DVP', 'TAKEOVER_PPAPIA'],
      label: 'Milestone Gate C: the revised list of its required types',
    },
  ],
};

// The home dashboard starts with the progress of the Getting Started guide, then the widgets of the kernel.
const HOME_DASHBOARD = { widgets: [{ type: 'guide.progress', columns: 4, rows: 2 }, { type: 'counts', columns: 4, rows: 2 }, { type: 'upcoming', columns: 4, rows: 2 }, { type: 'late', columns: 4, rows: 2 }, { type: 'mine', columns: 6, rows: 2 }, { type: 'recent', columns: 6, rows: 2 }] };

export const trackerPack: ConfigPack = {
  id: TRACKER_PACK_ID,
  version: 1,
  locale: 'en',
  // § 8 bis D: the exact words of the Tracker are the reference (English); a user who reads French gets these labels.
  translations: { fr: { texts: { ...TRACKER_FRENCH_1, ...TRACKER_FRENCH_2, ...TRACKER_FRENCH_3, ...TRACKER_FRENCH_MATRIX, ...TRACKER_FRENCH_LEVEL, ...TRACKER_FRENCH_TEMPLATE }, keys: TRACKER_FRENCH_KEYS } },
  labels: { ...labels, ...planningLabels, ...ganttLabels, ...checkpointLabels, ...agendaLabels, ...templateLabels, ...budgetLabels, ...adjustLabels, ...versionLabels, ...budgetViewLabels, ...varianceLabels, ...shellLabels, ...guideLabels, ...referentialLabels, ...documentLabels, ...archiveLabels, ...formsLabels, ...levelLabels, ...templateApplyLabels },
  entities,
  levels,
  lists,
  settings,
  seeds,
  views: [...matrixViews, ...ganttViews, ...checkpointViews, ...outlineViews, ...budgetViews, ...varianceViews, ...documentViews],
  importProfiles: [],
  updates: [deliveredNames, projectSteps],
  features: {
    documents: documentsFeature, archive: archiveFeature,
    work: workFeature, matrix: matrixFeature, planning: planningFeature, gantt: ganttFeature, checkpoints: checkpointsFeature, agenda: agendaFeature, templateGuide: templateGuideFeature, guide: guideFeature, referentials: referentialsFeature,
    outline: outlineFeature, overview: overviewFeature, dashboard: { project: projectDashboard, home: HOME_DASHBOARD }, budget: budgetFeature, variance: varianceFeature,
    // The ribbon as a command surface, what Verify and Reset read, and the demonstration (Set_Demo).
    shell: shellFeature, demo: trackerDemo, forms: formsFeature,
    // R-SMX-77, C-SMX-19 (Dom_Views.NameProblem): the character a view name cannot hold.
    views: { refusedSigns: ['|'] },
    // The user guide (F1, the "?" of each view): topics in English and in French, rewritten in the application.
    help: helpFeature,
    // The import profiles (From WATS, From ECE), read by the generic import engine.
    imports: importsFeature,
  },
};

export default trackerPack;
export { entities, levels } from './entities';
export { labels } from './labels';
export { lists } from './lists';
export { settings } from './settings';
export * from './seeds';
