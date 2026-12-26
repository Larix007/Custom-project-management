// The catalogue and the templates: activity types, stages, Milestone Templates,
// Phase Templates (inventory 02 § 4.3, § 4.8; inventory 09).
import type { EntityDef } from '../../../domain/model/schema';
import { bool, codeId, int, list, memo, num, ref, refBy, refs, sys, text, yesNo } from '../fields';
import { table } from './shared';

// C-CFG-11, R-DAT-99: the code is formed from the name at creation and never changes; the
// name is unique in the catalogue. A type in use is deactivated, not removed.
export const activityType: EntityDef = {
  key: 'activityType',
  label: 'Activity Type',
  labelPlural: 'Activity Types',
  ...table('tb_activity_types', 'tb_activity_types', 'code', 'Activity Type Code', {
    predecessorSeparator: ';', taskSeparator: '|', activeField: 'isActive', sortField: 'sortOrder', showUsed: true,
    // R-CFG-19, C-CFG-24: a new type goes after the last type of its stage; without a stage, highest order + 10.
    autoPlace: { group: 'stage', groupEntity: 'stage', groupOrder: 'sortOrder', step: 10 },
  }),
  // R-CFG-16: the code is formed from the name at creation (30 characters, unique by _2, _3…), then never changes.
  idSpec: { kind: 'code', from: 'name' },
  // R-CFG-22: a type is activated and deactivated from its list.
  activeField: { field: 'isActive', active: true, inactive: false },
  uniques: [{ fields: ['name'], scope: 'all' }],
  titleField: 'name',
  // Removable while nothing names it (references restrict); else switched off with Is Active.
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    codeId('Activity Type Code'),
    // R-CFG-17: never two types of one name, case and spaces aside (Dom_Rules.SameTypeName: the comparison of a code).
    text('name', 'Activity Type Name', { required: true, normalize: 'code' }),
    bool('isActive', 'Is Active', { default: true, emptyMeans: true }),
    // Kept by the tool; the delivered catalogue holds half steps (15.5): a number, not an integer.
    num('sortOrder', 'Sort Order'),
    // The status a new activity of the type starts with.
    list('defaultStatus', 'Default Status', 'WORK_STATUS', { emptyMeans: 'OPEN' }),
    // R-CFG-17: a whole number of calendar days, zero or more, nine digits at most (Dom_Rules.TryParseLeadTime).
    int('defaultLeadTime', 'Default Lead Time', { min: 0, max: 999999999 }),
    // C-CFG-25: a new type is active, on the PN Levels, OPEN, without stage.
    list('level', 'Level', 'LEVEL', { emptyMeans: 'TRANSITION' }),
    // The document type expected for an activity of the type.
    refBy('referenceType', 'Reference Type', 'referenceType', { by: 'id' }, { onTargetRemoved: 'clear' }),
    // The default checklist: one task title per line (joined by "|" in the Tracker).
    memo('taskTemplate', 'Task Template', { options: { lines: 'task-titles', separator: '|' } }),
    yesNo('parallelWithPrevious', 'Parallel With Previous', ''),
    // Empty = a start of chain (a comma is read as a separator too).
    refs('predecessors', 'Predecessors', 'activityType', ';'),
    // Empty is written NONE by the Tracker.
    refBy('stage', 'Stage', 'stage', { by: 'id' }, { onTargetRemoved: 'clear', options: { emptyExport: 'NONE', emptyLabel: '(no stage)' } }),
    // Empty = suggested from the name of the type, else OTHER (Dom_BudgetTree.SuggestCategory).
    list('defaultExpenseCategory', 'Default Expense Category', 'EXPENSE_CATEGORY', {
      options: { suggest: 'tracker.expenseCategoryFromName' },
    }),
    list('defaultBudgetType', 'Default Budget Type', 'BUDGET_TYPE', { emptyMeans: 'MANAGED' }),
  ],
};

// A stage of project management (C-CFG-13): S01… never changes, a new one is never below S07 (R-DAT-05, C-CFG-15).
export const stage: EntityDef = {
  key: 'stage',
  label: 'Stage',
  labelPlural: 'Stages',
  ...table('tb_project_stages', '_ProjectStages', 'sequence', 'Stage ID', {
    none: 'NONE', noneLabel: '(none)', sortField: 'sortOrder', showUsed: true,
    // R-CFG-27 (Ref_Stages.StagesProblems): the list never ends up empty; a new stage goes last.
    keepOne: true, autoPlace: { step: 1 },
    // R-BUD-98, C-BUD-56: a stage reads "NN - Stage Name" in a list of choices, NN = its rank by Sort Order.
    pickerLabel: '{rank} - {name}',
  }),
  idSpec: { kind: 'sequence', prefix: 'S', pad: 2, floor: 7 },
  // R-CFG-27: "- The name X is used twice." (case aside).
  uniques: [{ name: 'name', fields: ['name'], scope: 'live', message: '- The name {value} is used twice.' }],
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Stage ID'),
    text('name', 'Stage Name', { required: true }),
    // R-CFG-27 (Dom_Rules.StageProblem): a stage always has its colour, written #RRGGBB.
    { key: 'color', label: 'Color', kind: 'color', required: true, export: { column: 'Color', type: 'text' } },
    // The stage also shows on the PN Level rows.
    yesNo('onTransitions', 'On Transitions', ''),
    int('sortOrder', 'Sort Order'),
  ],
};

// TPL-01… plus the delivered DEFAULT (R-DAT-05, C-CFG-16, C-CFG-17).
export const milestoneTemplate: EntityDef = {
  key: 'milestoneTemplate',
  label: 'Milestone Template',
  labelPlural: 'Milestone Templates',
  ...table('tb_milestone_templates', '_MilestoneTemplates', 'sequence', 'Template ID', {
    renamedFrom: 'tb_gate_templates', defaultId: 'DEFAULT', area: 'templates',
  }),
  idSpec: { kind: 'sequence', prefix: 'TPL-', pad: 2 },
  // R-CFG-28 (Ref_Gates.SaveProblems): two templates never carry the same name, case and spaces around aside.
  uniques: [{ name: 'name', fields: ['name'], scope: 'all', message: "- Two templates are named '{value}'." }],
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [sys('id', 'Template ID'), text('name', 'Template Name', { required: true })],
};

// A Milestone of a template: `<Template ID>-NN` (R-DAT-05). It is reached when its
// Closing Activity is closed; the Required Type Codes name the activities it waits for.
export const milestone: EntityDef = {
  key: 'milestone',
  label: 'Milestone',
  labelPlural: 'Milestones',
  ...table('tb_milestone_template_milestones', '_MilestoneTemplateMilestones', 'derived', 'Milestone ID', {
    renamedFrom: 'tb_gate_template_gates', separator: ';',
  }),
  idSpec: { kind: 'derived', parentField: 'template', pad: 2 },
  parent: { entity: 'milestoneTemplate', field: 'template' },
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Milestone ID'),
    ref('template', 'Template ID', 'milestoneTemplate', { required: true, onTargetRemoved: 'cascade' }),
    text('name', 'Milestone Name', { required: true }),
    list('level', 'Level', 'LEVEL', { required: true }),
    // The Closing Activity; empty only for a project Milestone that closes by itself.
    refBy('closingType', 'Milestone Type Code', 'activityType', { by: 'id' }),
    // The Closing Activity first.
    refs('requiredTypes', 'Required Type Codes', 'activityType', ';'),
    int('sortOrder', 'Sort Order'),
  ],
};

// PTPL-01… (R-DAT-05); a template followed by a project cannot be removed.
export const phaseTemplate: EntityDef = {
  key: 'phaseTemplate',
  label: 'Phase Template',
  labelPlural: 'Phase Templates',
  // F-SCH-38: listed on the Templates page, where one is applied to a project.
  ...table('tb_phase_templates', '_PhaseTemplates', 'sequence', 'Template ID', { area: 'templates' }),
  idSpec: { kind: 'sequence', prefix: 'PTPL-', pad: 2 },
  // Unique, case included.
  uniques: [{ fields: ['name'], scope: 'all' }],
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Template ID'),
    text('name', 'Template Name', { required: true, normalize: 'none' }),
  ],
};

// An activity of a Phase Template: `<Template ID>-NN`. A type appears at most once
// per set of overlapping Substantiation Types (an empty list overlaps everything).
export const phaseTemplateItem: EntityDef = {
  key: 'phaseTemplateItem',
  label: 'Phase Template Activity',
  labelPlural: 'Phase Template Activities',
  // R-CFG-31: a new item goes last in its template (highest Sort Order + 10).
  ...table('tb_phase_template_items', '_PhaseTemplateItems', 'derived', 'Item ID', {
    separator: ';', taskSeparator: '|', sortField: 'sortOrder', autoPlace: { within: 'template', step: 10 },
    // R-CFG-31 (Ref_PhaseItems.ItemRows): shown by the rank of the stage of the type, then by Sort Order; a type without stage last.
    rankBy: ['type', 'stage'],
    // F-CFG-21 (Ref_PhaseItems.AddActivities, PickRows, AskSubstTypes): Add opens "Add Activities" - the active types still open to the
    // template, by phase, several at once; a type already there for some Substantiation Types gets its own, asked at once.
    pickMany: {
      field: 'type', within: 'template', columns: ['stage', 'name', 'id', 'level'], rankBy: ['stage'], reserve: 'substantiationTypes',
      texts: {
        title: 'Add Activities', action: 'Add Selected',
        note: "The active types of the catalogue not yet in '{parent}', by phase; and the PN Level types whose activities there are all reserved to Substantiation Types: the new one gets its own.",
        reserveColumn: 'In The Template For',
        reserveTitle: 'New Activity For Substantiation Types',
        reserveHeld: '{label} is already in the template for: {held}.',
        reservePrompt: 'Substantiation Types of the new activity (e.g. CRAM; MD-CRAM)',
        reserveNote: 'Values of the list (Setup > Referentials > Value Lists...): {values}. They must not overlap those already in the template.',
        reserveRequired: 'Give the Substantiation Types of the new activity: {pick} is already in the template for the others.',
        addedOne: '1 activity added to the template.', addedMany: '{count} activities added to the template.',
      },
    },
  }),
  idSpec: { kind: 'derived', parentField: 'template', pad: 2 },
  parent: { entity: 'phaseTemplate', field: 'template' },
  titleField: 'type',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Item ID'),
    ref('template', 'Template ID', 'phaseTemplate', { required: true, onTargetRemoved: 'cascade' }),
    refBy('type', 'Activity Type Code', 'activityType', { by: 'id' }, { required: true }),
    // One task title per line (joined by "|" in the Tracker); empty = the Task Template of the type.
    memo('taskTitles', 'Task Titles', {
      inherit: [{ via: 'type', field: 'taskTemplate' }], options: { lines: 'task-titles', separator: '|' },
    }),
    int('leadTime', 'Lead Time', { min: 0, inherit: [{ via: 'type', field: 'defaultLeadTime' }] }),
    refs('predecessors', 'Predecessors', 'activityType', ';', { inherit: [{ via: 'type', field: 'predecessors' }] }),
    int('sortOrder', 'Sort Order'),
    // Empty = every PN Level; else only the PN Levels of one of these Substantiation Types.
    {
      key: 'substantiationTypes', label: 'Substantiation Types', kind: 'multilist', list: 'SUBSTANTIATION_TYPE',
      export: { column: 'Substantiation Types', type: 'text' }, options: { separator: '; ' },
    },
  ],
};
