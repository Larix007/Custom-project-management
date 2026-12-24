// What the Tracker says of its planning (`features.planning`): calendar days
// (R-PLN-06), the three modes of its menus, the bounds of a project, the
// tables of its Schedule baselines and of its Budget baseline versions.
// Every value here may be changed in the application.
import type { PlanningOptions } from '../../../domain/planning/options';

export const planningFeature: Partial<PlanningOptions> = {
  // C-PLN-13, C-SCH-12, C-SCH-13: finish-to-start, no lag, calendar days: no working calendar, no holiday.
  calendar: { mode: 'calendar', week: [1, 2, 3, 4, 5], holidays: [] },
  // C-PLN-11: From Selected Date, From First Date, From Last Date.
  modes: ['selected', 'first', 'last'],
  // C-PLN-14: 15 passes to land on the last date. C-PLN-15: critical at a float of 0 day or less.
  maxPasses: 15,
  criticalFloat: 0,
  // C-PLN-09: Project Start date (Handoff de WATS), Project End Date.
  bounds: { start: 'startDate', end: 'endDate' },
  keptHead: 'Change of level (V-299): closed',
  catalogueName: 'Activity Types',
  // C-PLN-18..22: a Schedule baseline.
  baselines: {
    entity: 'scheduleBaseline',
    fields: {
      project: 'project', projectLabel: 'projectNumber', version: 'version', name: 'versionName', takenOn: 'takenOn', takenBy: 'takenBy',
      approvedBy: 'approvedBy', reason: 'reason', fingerprint: 'fingerprint',
    },
    lineEntity: 'scheduleBaselineLine',
    lineFields: {
      baseline: 'baseline', item: 'activityId', subItem: 'taskId', line: 'partNumber', type: 'activityType', subTitle: 'taskTitle',
      end: 'forecastedCompletionDate', completedOn: 'completedOn', status: 'status', projectLabel: 'projectNumber', version: 'version',
    },
    required: ['name', 'reason', 'approvedBy'],
    maxName: 80,
    maxApprover: 120,
    maxReason: 2000,
    fingerprintPrefix: 'F1-',
    projectStatus: { field: 'status', list: 'PROJECT_STATUS' },
    projectName: ['number', 'name'],
  },
  // C-PLN-25: DRAFT, CURRENT, SUPERSEDED by the roles of BASELINE_STATUS.
  revisions: {
    entity: 'baselineVersion',
    fields: { project: 'project', version: 'version', status: 'status', approvedBy: 'approvedBy', appliedOn: 'appliedOn', comments: 'comments', reference: 'changeReference', createdOn: 'createdOn' },
    statusList: 'BASELINE_STATUS',
    roles: { draft: 'draft', current: 'current', superseded: 'superseded' },
    // R-DAT-96: the rows of a version: only those of the DRAFT are rewritten.
    lines: { entity: 'budgetEntry', fields: { project: 'project', version: 'baselineVersion' }, where: { entryType: 'BASELINE' } },
  },
  gantt: { baselineSetting: 'Tracker_GanttBaseline', criticalSetting: 'Tracker_GanttCriticalPath', criticalHidden: 'HIDDEN', nearDays: 14 },
};
