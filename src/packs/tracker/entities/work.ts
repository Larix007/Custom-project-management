// Activities, tasks, the manual spread of an activity and project events
// (inventory 02 § 4.3, § 4.4, § 4.5).
import type { EntityDef } from '../../../domain/model/schema';
import {
  copy, date, deletionMarks, int, list, memo, money, month, pct, ref, refBy, refs, sys, text, user,
} from '../fields';
import { PROJECT_ARCHIVE, table } from './shared';

// An activity of a project (no PN Level) or of a PN Level. R-DAT-94: at most one
// living activity per type and per PN Level (or per project for a project step).
// R-DAT-36: deleted with its PN Level or its project; its deletion cascades to its tasks.
export const activity: EntityDef = {
  key: 'activity',
  label: 'Activity',
  labelPlural: 'Activities',
  ...table('tb_activities', 'Activities', 'uuid', 'Activity ID', {
    naturalKey: 'PROJECT|PART||TYPE',
    removedColumns: ['Linked activity', 'Linked Activity ID'],
    // R-DAT-39 (Dat_Deleted.ActivityNaming): "P1 / 123 - Gate A", or "P1 - Gate A" for a project step.
    deletedLabel: '{projectNumber} / {partNumber} - {type}',
  }),
  uniques: [
    { name: 'type on the PN Level', fields: ['transition', 'type'], scope: 'live' },
    {
      name: 'type on the project', fields: ['project', 'type'], scope: 'live',
      where: [{ field: 'transition', op: 'empty' }],
    },
  ],
  parent: [{ entity: 'project', field: 'project' }, { entity: 'transition', field: 'transition' }],
  titleField: 'type',
  removal: 'soft',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    copy('projectName', 'Project Name', 'project', 'name'),
    // Empty = an activity of the project.
    copy('partNumber', 'Part Number', 'transition', 'partNumber', 'code'),
    // The Tracker keeps the NAME of the type (the code is read too): here a link by id.
    refBy('type', 'Activity Type', 'activityType', { by: 'field', field: 'name' }, { required: true }),
    list('status', 'Status', 'WORK_STATUS', { emptyMeans: 'OPEN' }),
    // R-DAT-86: open activity = completion date - effective lead time; closed or deleted = frozen.
    date('startDate', 'Start Date', { derived: 'tracker.activityStartDate' }),
    date('forecastedCompletionDate', 'Forecasted Completion Date'),
    // Shown "Next Deadline Date".
    date('nextMilestoneDate', 'Next Milestone Date'),
    date('completedOn', 'Completed On'),
    // The budget of the activity ("Forecasted Cost"): 0 = costs nothing, empty = no amount.
    money('forecastedTotalCost', 'Forecasted Total Cost'),
    memo('comments', 'Comments'),
    sys('id', 'Activity ID'),
    list('spreadMode', 'Spread Mode', 'SPREAD_MODE', { emptyMeans: 'EQUAL' }),
    list('sourceType', 'Source Type', 'SOURCE_TYPE', { emptyMeans: 'MANUAL' }),
    text('sourceReference', 'Source Reference'),
    // The amount imported (ECE): read-only on screen, counted by no computation.
    money('estimatedCost', 'Estimated Cost', { readOnly: true }),
    list('costSource', 'Cost Source', 'SOURCE_TYPE', { emptyMeans: 'MANUAL' }),
    ref('project', 'Project ID', 'project', { required: true }),
    // The Tracker links the activity to its PN Level by project and part: the column holds the Part ID.
    refBy('transition', 'Part ID', 'transition', { by: 'path', path: 'part' }, {}, 'id'),
    sys('createdOn', 'Created On'),
    sys('updatedOn', 'Updated On'),
    // Calendar days; empty follows the Default Lead Time of the type.
    int('leadTime', 'Lead Time', { min: 0, inherit: [{ via: 'type', field: 'defaultLeadTime' }] }),
    date('postponedUntil', 'Postponed Until'),
    // Only while the status is CANCELLED: cleared when the activity leaves that status.
    memo('cancellationJustification', 'Cancellation Justification'),
    user('cancelledBy', 'Cancelled By'),
    date('cancelledOn', 'Cancelled On'),
    // Own predecessors; empty = those of the type.
    refs('predecessors', 'Predecessors', 'activityType', ';', { inherit: [{ via: 'type', field: 'predecessors' }] }),
    ...deletionMarks(),
    // Currency of the two costs; empty = the Budget Currency of the project.
    refBy('currency', 'Currency', 'currency', { by: 'id' }, { inherit: [{ via: 'project', field: 'budgetCurrency' }] }),
    list('expenseCategory', 'Expense Category', 'EXPENSE_CATEGORY', {
      inherit: [{ via: 'type', field: 'defaultExpenseCategory' }], emptyMeans: 'OTHER',
    }),
    list('budgetType', 'Budget Type', 'BUDGET_TYPE', {
      inherit: [{ via: 'type', field: 'defaultBudgetType' }], emptyMeans: 'MANAGED',
    }),
  ],
};

// R-DAT-94: a title unique among the living tasks of the activity.
export const task: EntityDef = {
  key: 'task',
  label: 'Task',
  labelPlural: 'Tasks',
  // R-DAT-39 (Dat_Deleted.RowNaming): a deleted task is named "'Title' of P1 / 123 - Gate A".
  ...table('tb_tasks', '_Tasks', 'uuid', 'Task ID', { deletedLabel: "'{title}' of {activity}" }),
  uniques: [{ name: 'title in the activity', fields: ['activity', 'title'], scope: 'live', deletedTwin: 'allow' }],
  parent: { entity: 'activity', field: 'activity' },
  titleField: 'title',
  removal: 'soft',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    text('title', 'Title', { required: true }),
    date('forecastDate', 'Forecast Date'),
    list('status', 'Status', 'WORK_STATUS', { emptyMeans: 'OPEN' }),
    date('completedOn', 'Completed On'),
    sys('id', 'Task ID'),
    ref('activity', 'Activity ID', 'activity', { required: true }),
    sys('createdOn', 'Created On'),
    sys('updatedOn', 'Updated On'),
    date('postponedUntil', 'Postponed Until'),
    memo('comments', 'Comments'),
    ...deletionMarks(),
  ],
};

// One month of the manual spread of an activity: an amount, else a percentage.
export const activitySpread: EntityDef = {
  key: 'activitySpread',
  label: 'Spread Line',
  labelPlural: 'Spread Lines',
  ...table('tb_activity_spread', '_ActivitySpread', 'uuid', 'Spread Line ID'),
  parent: { entity: 'activity', field: 'activity' },
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Spread Line ID'),
    ref('activity', 'Activity ID', 'activity', { required: true, onTargetRemoved: 'cascade' }),
    ref('project', 'Project ID', 'project'),
    month('periodMonth', 'Period Month'),
    // In the currency of the activity; wins over the percentage.
    money('amount', 'Amount', { min: 0 }),
    // 25 = 25 %, up to ten decimals; used when the amount is empty.
    pct('percent', 'Percent', { options: { decimals: 10 } }),
  ],
};

// An event of a project that explains a budget variance: it adds no amount.
// It keeps its own deletion mark (a deleted event is kept); it follows its project.
export const projectEvent: EntityDef = {
  key: 'projectEvent',
  label: 'Project Event',
  labelPlural: 'Project Events',
  ...table('tb_project_events', '_ProjectEvents', 'uuid', 'Event ID'),
  parent: { entity: 'project', field: 'project' },
  titleField: 'description',
  removal: 'soft',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Event ID'),
    ref('project', 'Project ID', 'project', { required: true }),
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    date('eventDate', 'Event Date', { required: true }),
    month('budgetMonth', 'Budget Month'),
    // The PN Level concerned; empty = the project.
    refBy('transition', 'Part Number', 'transition', { by: 'path', path: 'part.number' }, { options: { emptyLabel: '(project level)' } }),
    list('expenseCategory', 'Expense Category', 'EXPENSE_CATEGORY'),
    memo('description', 'Description', { required: true, options: { maxLength: 4000 } }),
    sys('createdBy', 'Created By'),
    sys('createdOn', 'Created On'),
    sys('updatedOn', 'Updated On'),
    ...deletionMarks(),
  ],
};
