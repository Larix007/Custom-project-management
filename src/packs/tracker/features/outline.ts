// The breakdown of a Tracker project on the generic engine: project ->
// PN Level -> stage -> activity -> task, as a tree on the shared grid
// ("Activity Tree"), as a WBS diagram, and the overview a project opens on.
// The workbook had none of these three screens: they read the same tables
// with the same rules as the Schedule. Data only: every option may be
// changed in the application.
import type { ViewDef } from '../../../domain/model/schema';

export const outlineViews: ViewDef[] = [
  {
    id: 'activityTree', label: 'Activity Tree', kind: 'tree', scope: 'project', entity: 'activity', order: 40, options: { groups: true },
    columns: [
      { field: 'type', pinned: true, width: 320 }, { field: 'status' }, { field: 'startDate' }, { field: 'forecastedCompletionDate' },
      { field: 'nextMilestoneDate' }, { field: 'completedOn' }, { field: 'forecastedTotalCost' }, { field: 'comments' },
    ],
  },
  { id: 'wbs', label: 'WBS', kind: 'wbs', scope: 'project', entity: 'activity', order: 41 },
  { id: 'overview', label: 'Overview', kind: 'dashboard', scope: 'project', entity: 'project', order: 42 },
];

/** `features.outline`: the PN Levels are nodes of the tree, the stages of the types group the activities, the checklist stays flat. */
export const outlineFeature = {
  lines: true,
  group: { via: 'type', field: 'stage', entity: 'stage', showEmpty: false },
  wbs: { styles: ['decimal'], separator: '.', prefix: '', pad: 1, start: 1 },
  // An activity keeps its own dates (the Schedule computes them): its tasks only give its progress.
  rollUp: { dates: true, effort: false, progress: 'count', parents: 'own' },
};

/** `features.overview`: the two dates of the project; the progress is read stage by stage. */
export const overviewFeature = {
  keyDates: [{ field: 'startDate', label: 'Project Start' }, { field: 'endDate', label: 'Project End' }],
};

/** `features.dashboard.project`: the overview as delivered; each user rearranges his own. */
export const projectDashboard = {
  widgets: [
    { type: 'overview.keyDates', columns: 4, rows: 2 }, { type: 'overview.progress', columns: 4, rows: 2 }, { type: 'overview.history', columns: 4, rows: 2 },
    { type: 'upcoming', columns: 6, rows: 2 }, { type: 'late', columns: 6, rows: 2 },
  ],
};
