// The breakdown of a project in the default pack: the Tasks tree, the WBS
// diagram and the overview a project opens on. Data only: the engine reads
// these names, it knows none of them, and the workspace may change every
// option in the application (WBS codes and roll-ups dialog, dashboards).
import type { ViewDef } from '../../domain/model/schema';

/** The columns of the Tasks tree: the tree is drawn in the title, the predecessors are typed by WBS code. */
export const TASK_COLUMNS: NonNullable<ViewDef['columns']> = [
  { field: 'title', pinned: true, width: 320 }, { field: 'status' }, { field: 'priority', width: 110 }, { field: 'assignee' },
  { field: 'phase', family: 'Planification' }, { field: 'start', family: 'Planification' },
  { field: 'due', family: 'Planification' }, { field: 'estimate', family: 'Planification' },
  { field: 'predecessors', family: 'Planification' },
  { field: 'progress', family: 'Suivi' }, { field: 'notes', family: 'Suivi' },
];

export const OUTLINE_VIEWS: ViewDef[] = [
  // The portfolio: the columns of the Projects page (scope "workspace": it is no tab of a project).
  {
    id: 'projects', label: 'Projets', kind: 'grid', scope: 'workspace', entity: 'project', order: 0,
    columns: [
      { field: 'name', pinned: true, width: 280 }, { field: 'code', width: 110 }, { field: 'status' }, { field: 'owner' },
      { field: 'start', family: 'Planification' }, { field: 'end', family: 'Planification' }, { field: 'budget', family: 'Planification' },
      { field: 'description', width: 320 },
    ],
  },
  { id: 'wbs', label: 'WBS', kind: 'wbs', scope: 'project', entity: 'workItem', order: 1.2 },
  { id: 'overview', label: 'Aperçu', kind: 'dashboard', scope: 'project', entity: 'project', order: 1.4 },
];

/** `features.outline`: project -> phase -> task -> sub-tasks; codes 1, 1.1, 1.1.1; parents show the roll-up of their sub-tasks. */
export const OUTLINE_FEATURE = {
  lines: false,
  group: { via: 'field', field: 'phase', entity: 'phase', showEmpty: true },
  fields: { sort: 'sort', progress: 'progress', effort: 'estimate', assignee: 'assignee' },
  wbs: { styles: ['decimal'], separator: '.', prefix: '', pad: 1, start: 1 },
  rollUp: { dates: true, effort: true, progress: 'effort', parents: 'computed' },
};

/** `features.overview`: what the widgets of the overview read. */
export const OVERVIEW_FEATURE = {
  // The dates of a project that matter, in the order shown.
  keyDates: [{ field: 'start' }, { field: 'end' }],
  // The next gate: the first gate that is not decided, by date.
  gate: { entity: 'gate', project: 'project', date: 'date', status: 'status', statusList: 'GATE_STATUS', step: 'phase' },
};

/** `features.dashboard.project`: the overview as delivered; each user rearranges his own. */
export const PROJECT_DASHBOARD = {
  widgets: [
    { type: 'overview.lifecycle', columns: 12, rows: 1 },
    { type: 'overview.keyDates', columns: 4, rows: 2 }, { type: 'overview.progress', columns: 4, rows: 2 }, { type: 'overview.nextGate', columns: 4, rows: 2 },
    { type: 'upcoming', columns: 4, rows: 2 }, { type: 'late', columns: 4, rows: 2 }, { type: 'overview.history', columns: 4, rows: 2 },
  ],
};

/** `features.portfolio`: a project "from a model" is created by the command of the models when there is one, else from their page. */
export const PORTFOLIO_FEATURE = { templateCommand: 'project.fromTemplate', templatePage: 'templates' };
