// What the Tracker says of its work items (`features.work`): the activities
// of a project or of a PN Level, typed by the catalogue, dated by their
// Forecasted Completion Date, with a checklist of tasks. Every name the
// engine needs is here; the workspace may change these options.
import type { WorkOptions } from '../../../domain/work/options';

export const workFeature: Partial<WorkOptions> = {
  item: {
    entity: 'activity',
    fields: {
      type: 'type', status: 'status', end: 'forecastedCompletionDate', start: 'startDate', leadTime: 'leadTime',
      completedOn: 'completedOn', followUp: 'postponedUntil', predecessors: 'predecessors', comments: 'comments',
      cancelReason: 'cancellationJustification', cancelledBy: 'cancelledBy', cancelledOn: 'cancelledOn',
      nextDeadline: 'nextMilestoneDate',
    },
  },
  types: {
    entity: 'activityType',
    fields: {
      name: 'name', level: 'level', stage: 'stage', sort: 'sortOrder', active: 'isActive', defaultStatus: 'defaultStatus',
      defaultLeadTime: 'defaultLeadTime', checklist: 'taskTemplate', predecessors: 'predecessors',
      parallelWithPrevious: 'parallelWithPrevious',
    },
    // C-SCH-08: the titles of a checklist are separated by "|".
    checklistSeparator: '|',
  },
  // A flat checklist: a task has no sub-task.
  subItems: {
    entity: 'task',
    fields: { parent: 'activity', title: 'title', status: 'status', end: 'forecastDate', completedOn: 'completedOn', followUp: 'postponedUntil' },
    maxDepth: 1,
  },
  // C-SCH-02..04: the statuses and what closes or reopens are the roles of the list.
  statusList: 'WORK_STATUS',
  // C-SCH-29: one activity per type and per line; a deleted one keeps the place.
  onePerTypePerLine: true,
  cascades: { closeSubItems: true, endDateReopens: true, subItemReopensParent: false, parentFollowsSubItems: false },
  // C-SCH-09: lead times up to 36500 days. C-SCH-45: comments up to 30000 characters.
  maxLeadTime: 36500,
  maxComments: 30000,
  // R-SCH-87: a new activity takes the Default Lead Time of its type, copied (Sch_Activities.AddRowWith).
  newItemCopiesLead: true,
  levelChange: { noteHead: 'Change of level (V-298)', noteOverflow: '(more comments: on the deleted activities)', amounts: ['forecastedTotalCost'], sameFields: ['currency', 'expenseCategory', 'budgetType'] },
  soonDays: 7,
  lineLabels: { PROJECT: 'number', TRANSITION: 'partNumber' },
  // R-SCH-11: roles held on a project or on a PN Level; one primary holder per role and line.
  people: {
    // R-CFG-13 (Dom_Roles.ScopeRefusal): the last sentence of the refusal when a place named is deleted.
    roles: { entity: 'role', fields: { code: 'code', scope: 'scope' }, anyScope: 'BOTH', restoreHint: ' A deleted {line} must first be brought back with Setup > Restore Deleted...' },
    assignments: {
      entity: 'assignment', fields: { role: 'role', person: 'employee', primary: 'isPrimary' },
      lineFields: { PROJECT: 'project', TRANSITION: 'transition' },
    },
    persons: { entity: 'employee', fields: { firstName: 'firstName', lastName: 'lastName', email: 'email' } },
  },
  // R-SCH-43..46, R-SCH-116..120: the CURRENT and FUTURE suppliers of a PN Level.
  sourcing: {
    entity: 'sourcing', level: 'TRANSITION', roleList: 'SOURCING_ROLE',
    fields: { line: 'transition', role: 'role', supplier: 'supplier', share: 'dualSourcePercent', currency: 'currency', quote: 'quote' },
    wholeDays: ['bufferStockDays', 'commercialDelayDays'],
    amounts: ['unitCost', 'nre', 'toolingCost', 'substantiationCost'],
    texts: ['materialSupplyMode', 'plant', 'rawMaterial', 'castingForgingPn', 'comments'],
    suppliers: { entity: 'supplier', fields: { number: 'number', name: 'name', status: 'status' }, inactive: 'Inactive' },
    quotes: {
      entity: 'quote', fields: { supplier: 'supplier', line: 'transition', number: 'number', receivedOn: 'receivedOn', expiresOn: 'expiresOn', currency: 'currency' },
      compare: [{ line: 'unitCost', quote: 'unitPrice' }, { line: 'nre', quote: 'nre' }],
    },
    // R-SCH-15: the "(USD)" facade columns are filled from lines in USD only.
    baseCurrency: 'USD',
  },
  // R-SCH-63..73: Phase Templates; an element may be reserved to Substantiation Types.
  templates: {
    entity: 'phaseTemplate', nameField: 'name', projectField: 'phaseTemplate',
    items: {
      entity: 'phaseTemplateItem',
      fields: {
        template: 'template', type: 'type', titles: 'taskTitles', leadTime: 'leadTime', predecessors: 'predecessors', sort: 'sortOrder',
        subset: 'substantiationTypes',
      },
    },
    subsetField: 'substantiationType', subsetList: 'SUBSTANTIATION_TYPE',
  },
  // R-SCH-18, R-SCH-19, R-SCH-91: Milestones of the Milestone Template a project follows.
  milestones: {
    entity: 'milestone',
    fields: { template: 'template', name: 'name', level: 'level', closingType: 'closingType', requiredTypes: 'requiredTypes', sort: 'sortOrder' },
    templates: { entity: 'milestoneTemplate', nameField: 'name', projectField: 'milestoneTemplate' },
  },
  // R-SCH-17: stages; S01..S06 were delivered, a new stage is S07 at least.
  stages: { entity: 'stage', fields: { name: 'name', color: 'color', sort: 'sortOrder', lowerLevels: 'onTransitions' }, idPrefix: 'S', idFloor: 6 },
  // R-SCH-74..77: the journal of a project.
  events: {
    entity: 'projectEvent',
    fields: { project: 'project', date: 'eventDate', month: 'budgetMonth', line: 'transition', category: 'expenseCategory', description: 'description' },
    maxDescription: 4000,
  },
};
