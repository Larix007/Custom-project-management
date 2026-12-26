// The Gantt chart of the Tracker (Gnt_*, Dom_GanttBar, Dom_GanttBaseline): the
// words its settings hold (C-PLN-29..33), its levels (project, part,
// activity, stages, milestones, tasks), its columns and its exact wording, as
// options and labels of the generic chart.
import type { ViewDef } from '../../../domain/model/schema';

export const ganttFeature = {
  // C-PLN-32: Tracker_GanttLevels holds these words joined by "|".
  levelWords: { root: 'PROJECT', line: 'PART', item: 'ACTIVITY', stages: 'STAGES', markers: 'GATES', subItems: 'TASKS' },
  levelSeparator: '|',
  defaultLevels: ['root', 'line', 'item'],
  // C-PLN-30: an unknown word reads WEEKS.
  scaleWords: { week: 'WEEKS', month: 'MONTHS', quarter: 'QUARTERS', year: 'YEARS' },
  defaultScale: 'week',
  settings: {
    scope: 'Tracker_GanttScope', scale: 'Tracker_GanttScale', showClosed: 'Tracker_GanttShowClosed', levels: 'Tracker_GanttLevels',
    critical: 'Tracker_GanttCriticalPath',
  },
  // C-PLN-29, C-PLN-33.
  allWord: '*ALL*',
  criticalWords: { shown: 'SHOWN', hidden: 'HIDDEN' },
  // R-PLN-49: a milestone is "Due Soon" within 28 days (Dom_Gates.SOON_DAYS).
  markers: { soonDays: 28 },
  // "P-100 - Alpha": how a project is named in the scope and on its row.
  rootName: ['number', 'name'],
  // The part of a PN Level opens from the rows of the level (Edit Part...).
  lineRefs: ['part'],
  columns: ['item', 'root', 'line', 'stage', 'status', 'start', 'end'],
  itemOrder: 'type',
  // F-PLN-35 (Gnt_Menu): the entries of the other subsystems, by their command id: Tasks of Activity..., Suppliers...
  // (the PN Level of the row), the baselines, Open Budget, Documents... and Quotes..., then the lists (All Projects,
  // Parts, All PN Levels..., Activities).
  menu: [
    'work.predecessors', 'work.levelChange', 'window.tasks', 'window.suppliers', '-', 'planning.baseline.take', 'planning.baseline.list', '-',
    'budget.open', 'menu.Doc_References', 'menu.Doc_Quotes', '-', 'nav.projects', 'menu.Sch_EntityPart', 'window.pnLevels', 'menu.Sch_EntityActivity',
  ],
};

export const ganttViews: ViewDef[] = [
  { id: 'gantt', label: 'Gantt Chart', kind: 'gantt', scope: 'project', order: 20 },
];

/** The wording of the Tracker (Dom_GanttBar.InfoLine and LegendText, Gnt_Render, Gnt_Menu, Gnt_Baseline, frm_gantt_settings). */
export const ganttLabels: Record<string, string> = {
  // Dom_Gates.STATE_NO_MILESTONE, shown "No Closing Activity" (V-114).
  'gantt.marker.nomilestone': 'No Closing Activity',
  'gantt.title': 'Gantt Chart',
  'gantt.empty': 'No activity in this scope.',
  'gantt.info.closedShown': 'Closed activities shown',
  'gantt.info.closedHidden': 'Closed activities hidden',
  'gantt.info.none': 'No activity in this scope.',
  'gantt.info.count': '{count} activities',
  'gantt.noStage': '(no stage)',
  'gantt.upperStep': '(project)',
  'gantt.col.item': 'Item',
  'gantt.col.root': 'Project',
  'gantt.col.line': 'Part',
  'gantt.col.stage': 'Stage',
  'gantt.level.root': 'Project rows',
  'gantt.level.line': 'Part rows',
  'gantt.level.item': 'Activity rows',
  'gantt.level.stages': 'Stage rows',
  'gantt.level.markers': 'Milestones',
  'gantt.level.subItems': 'Task rows',
  'gantt.level.subItemsHelp': 'drawn only with the Activity rows',
  'gantt.settings.open': 'Gantt Settings...',
  'gantt.settings.title': 'Gantt Settings',
  'gantt.settings.closed': 'Show closed activities',
  'gantt.settings.critical': 'Show the critical path',
  'gantt.settings.near': 'Days before its date an open activity turns yellow',
  'gantt.baseline.open': 'Baseline...',
  'gantt.baseline.title': 'Gantt Baseline',
  'gantt.baseline.version': 'Baseline',
  'gantt.baseline.empty': 'Project {project} has no Schedule baseline yet: take one first (Take Schedule Baseline...).',
  'gantt.baseline.alteredDetail': 'Its rows were changed outside the Tracker after it was taken (its fingerprint no longer matches): its dates may not be the approved ones.',
  'gantt.menu.edit': 'Edit {entity}...',
  'gantt.menu.close': 'Close {entity}',
  'gantt.menu.delete': 'Delete {entity}...',
  'gantt.menu.addSub': 'Add {entity}...',
  'gantt.tip.noDate': 'No end date (no bar)',
  'gantt.state.near': 'Due within 14 days',
  'refusal.GANTT_NO_ITEM': 'This activity no longer exists.',
  'refusal.GANTT_CLOSED': 'A closed activity is not moved on the Gantt chart: reopen it first.',
  'refusal.GANTT_NO_DATE': 'This activity has no Forecasted Completion Date: give it one in its form first.',
  'refusal.GANTT_SCOPE_PROJECT': 'The project {project} is not in the project list: it cannot be the scope of the chart.',
  'refusal.GANTT_BASELINE_KEY': "The choice could not be kept for project {project}: its number holds a ';' or '=' character.",
};
