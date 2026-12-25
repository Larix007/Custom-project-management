// The planning of the default pack (`features.planning`): tasks linked by
// their predecessors, a duration in working days (Monday to Friday; the
// holidays are typed in the configuration), and baselines of the schedule of
// a project. Data only: the engine reads these names, it knows none of them.
import type { EntityDef } from '../../domain/model/schema';
import type { PlanningOptions } from '../../domain/planning/options';

/** A frozen version of the schedule of a project: taken once, never changed. */
export const SCHEDULE_BASELINE: EntityDef = {
  key: 'scheduleBaseline', label: 'Référence du planning', labelPlural: 'Références du planning', class: 'system', removal: 'hard', undo: true,
  idSpec: { kind: 'sequence', prefix: 'REF', pad: 4 }, titleField: 'name',
  parent: [{ entity: 'project', field: 'project' }],
  options: { itemName: 'référence', appendOnly: true },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'projectName', label: 'Nom du projet', kind: 'text' },
    { key: 'version', label: 'Version', kind: 'integer', required: true, min: 1 },
    { key: 'name', label: 'Nom', kind: 'text', required: true },
    { key: 'takenOn', label: 'Prise le', kind: 'timestamp', required: true },
    { key: 'takenBy', label: 'Prise par', kind: 'user' },
    { key: 'approvedBy', label: 'Approuvée par', kind: 'text' },
    { key: 'reason', label: 'Motif', kind: 'longtext' },
    { key: 'fingerprint', label: 'Empreinte', kind: 'text', required: true },
  ],
};

/** A task as it was when the version was taken. */
export const SCHEDULE_BASELINE_LINE: EntityDef = {
  key: 'scheduleBaselineLine', label: 'Ligne de référence', labelPlural: 'Lignes de référence', class: 'system', removal: 'hard', undo: true,
  idSpec: { kind: 'derived', parentField: 'baseline', pad: 4 },
  parent: [{ entity: 'scheduleBaseline', field: 'baseline' }],
  options: { itemName: 'ligne', appendOnly: true },
  fields: [
    { key: 'baseline', label: 'Référence', kind: 'ref', ref: 'scheduleBaseline', required: true },
    { key: 'item', label: 'Tâche', kind: 'text', required: true },
    { key: 'title', label: 'Titre', kind: 'text' },
    { key: 'due', label: 'Échéance', kind: 'date' },
    { key: 'completedOn', label: 'Terminée le', kind: 'date' },
    { key: 'status', label: 'Statut', kind: 'text' },
    { key: 'projectName', label: 'Nom du projet', kind: 'text' },
    { key: 'version', label: 'Version', kind: 'integer' },
  ],
};

export const PLANNING_ENTITIES: EntityDef[] = [SCHEDULE_BASELINE, SCHEDULE_BASELINE_LINE];

export const PLANNING_FEATURE: Partial<PlanningOptions> = {
  // A duration is a number of working days: Monday to Friday, the days off below aside.
  calendar: { mode: 'working', week: [1, 2, 3, 4, 5], holidays: [] },
  modes: ['selected', 'first', 'last'],
  maxPasses: 15,
  criticalFloat: 0,
  bounds: { start: 'start', end: 'end' },
  // A task has no type: its duration is its estimated load, one day when it has none; its predecessors are other tasks.
  fields: { leadTime: 'estimate', predecessors: 'predecessors' },
  emptyLeadTime: 1,
  baselines: {
    entity: 'scheduleBaseline',
    fields: { project: 'project', projectLabel: 'projectName', version: 'version', name: 'name', takenOn: 'takenOn', takenBy: 'takenBy', approvedBy: 'approvedBy', reason: 'reason', fingerprint: 'fingerprint' },
    lineEntity: 'scheduleBaselineLine',
    lineFields: { baseline: 'baseline', item: 'item', type: 'title', end: 'due', completedOn: 'completedOn', status: 'status', projectLabel: 'projectName', version: 'version' },
    required: ['name'],
    maxName: 80,
    maxApprover: 120,
    maxReason: 2000,
    fingerprintPrefix: 'F1-',
    projectStatus: { field: 'status', list: 'PROJECT_STATUS' },
    projectName: ['code', 'name'],
  },
  // The versions of the plan of the budget: a draft, the version in force, those it replaced.
  revisions: {
    entity: 'budgetVersion',
    fields: { project: 'project', version: 'version', status: 'status', approvedBy: 'approvedBy', appliedOn: 'appliedOn', comments: 'comments', reference: 'reference', createdOn: 'createdOn' },
    statusList: 'BUDGET_VERSION_STATUS',
    roles: { draft: 'draft', current: 'current', superseded: 'superseded' },
    // Only the amounts of the draft are rewritten; they leave with a draft that is discarded.
    lines: { entity: 'budgetEntry', fields: { project: 'project', version: 'version' }, where: { scenario: 'PLAN' } },
  },
  gantt: { nearDays: 14, baselineSetting: 'ganttBaseline', criticalSetting: 'ganttCritical', criticalHidden: 'HIDDEN' },
};
