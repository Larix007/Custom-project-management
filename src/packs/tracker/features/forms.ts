// The windows of the Schedule as DATA of the generic record window
// (`features.forms`): what the Tracker forms say beyond their fields - their
// titles by mode, the notes once saved, the names of their gestures in the
// Undo list (C-SCH-52), their frames, the read-only lines of the Budget and
// of the "PN Level Fields" view (C-SCH-39), the ECE information (C-SCH-40),
// what a state locks - and the list windows Tasks, Suppliers and PN Levels.
// One form engine draws them all; a workspace changes them in Configuration.
import type { FormsFeature, FormWindowSpec, ListWindowSpec } from '../../../domain/config/form-windows';
import type { FormLayout } from '../../../domain/model/pack';
import { LEVEL_FIELD_GROUPS } from './level-fields';

const ERRORS = 'Please correct the following errors:';
const GENERAL = 'General';
const LEVEL_FIELDS = 'PN Level Fields';

// --- Activity (frm_activity; F-SCH-07, F-SCH-12..15) ---------------------------------------------
/** The frames of the activity form, in its order (Frm_ActivityLayout). */
export const ACTIVITY_GROUPS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Activity', ['project', 'transition', 'type', 'status']],
  ['Schedule', ['startDate', 'forecastedCompletionDate', 'completedOn', 'postponedUntil', 'leadTime', 'predecessors', 'nextMilestoneDate']],
  ['Budget', ['forecastedTotalCost', 'currency', 'expenseCategory', 'budgetType', 'spreadMode', 'estimatedCost', 'costSource']],
  ['Comments', ['comments']],
  ['Cancellation', ['cancellationJustification', 'cancelledBy', 'cancelledOn']],
  ['Source', ['sourceType', 'sourceReference', 'projectNumber', 'projectName', 'partNumber']],
];

export function groupedLayout(groups: ReadonlyArray<readonly [string, readonly string[]]>): FormLayout {
  const layout: Required<Pick<FormLayout, 'order' | 'groups'>> = { order: [], groups: {} };
  for (const [group, keys] of groups) for (const key of keys) { layout.order.push(key); layout.groups[key] = group; }
  return layout;
}

export const activityFormLayout: FormLayout = groupedLayout(ACTIVITY_GROUPS);

const activityForm: FormWindowSpec = {
  titles: { create: 'New Activity', preset: 'New Activity from Schedule', edit: 'Edit Activity' },
  notes: { created: 'Activity created.', updated: 'Activity updated.' },
  gestures: { create: 'New Activity', edit: 'Edit Activity' },
  errorsHeading: ERRORS,
  // F-SCH-07 (Sch_Ribbon.WithActivity) and F-SCH-13 (Sch_ActivityForm.EditActivity).
  gone: 'The activity no longer exists.\n\nRefresh the schedule to update the matrix.',
  captions: { postponedUntil: 'Next follow-up', forecastedTotalCost: 'Forecasted Cost', spreadMode: 'Spread', transition: 'Part', project: 'Project' },
  required: { type: 'Please select an Activity Type.', project: 'Please select a Project.' },
  readOnly: { estimatedCost: 'From the ECE import: read only.', cancelledBy: 'Written when the activity is cancelled.', cancelledOn: 'Written when the activity is cancelled.' },
  sections: {
    Activity: { title: 'Activity' }, Schedule: { title: 'Schedule' }, Budget: { title: 'Budget' }, Comments: { title: 'Comments' },
    Cancellation: { title: 'Cancellation Justification', note: 'Only while the status is Cancelled.' }, Source: { title: 'Source', modes: ['edit', 'view'] },
  },
  extras: [
    // F-SCH-15: the gap, the months and what is not dated follow what the form holds ("--" before the activity exists).
    { id: 'budget', kind: 'info', after: 'Budget', part: 'budget.item' },
    // C-SCH-59: "ECE (CAD): Labour x / Direct services x / Material x / Tooling x", or "ECE: no row for this activity.".
    { id: 'ece', kind: 'info', after: 'Budget', part: 'imports.estimate', keys: ['currency'], modes: ['edit', 'view'] },
    { id: 'budgetActions', kind: 'actions', after: 'Budget', commands: ['budget.spread', 'budget.open'], modes: ['edit', 'view'] },
    { id: 'tasks', kind: 'list', title: 'Tasks', after: 'Budget', window: 'tasks', pending: 'Tasks (available after save)' },
  ],
  // The justification is typed only while the status is CANCELLED (R-SCH-55).
  locks: [{ field: 'cancellationJustification', unless: [{ field: 'status', op: 'eq', value: 'CANCELLED' }] }],
  // Create Here: the cell says the PN Level and the type; they are shown, locked.
  lockedOnPreset: ['transition', 'type'],
  // F-SCH-13: what the activity is (its project, its part, its type) is locked once it exists.
  lockedOnEdit: ['project', 'transition', 'type'],
  // F-SCH-14: the Start Date is typed here although the engine derives it; the three dates follow each other.
  takes: ['startDate'],
  parts: ['work.dates', 'budget.item', 'agenda.followUp'],
  close: 'Close',
};

// --- Task (frm_task; F-SCH-17, F-SCH-18) ---------------------------------------------------------
export const taskFormLayout: FormLayout = { order: ['activity', 'title', 'status', 'forecastDate', 'completedOn', 'postponedUntil', 'comments'] };

const taskForm: FormWindowSpec = {
  titles: { create: 'New Task', edit: 'Edit Task', view: 'Task Details' },
  notes: { created: 'Task created.', updated: 'Task updated.' },
  gestures: { create: 'New Task', edit: 'Edit Task' },
  errorsHeading: ERRORS,
  gone: 'The task no longer exists.',
  captions: { postponedUntil: 'Next follow-up', activity: 'Activity' },
  required: { title: 'Please enter a Title.' },
  lockedOnEdit: ['activity'],
  parts: ['agenda.followUp'],
  close: 'Close',
};

// --- PN Level (frm_transition; F-SCH-24, F-SCH-25, C-SCH-39, C-SCH-40) ---------------------------
const LEGEND = 'Grey boxes are read only. The suppliers come from the Sourcing list of the General view (Add..., Edit...); PN Description from the part; '
  + 'PN yearly demand from the WATS import' + ' (current year); PN Supplier Country from the future supplier. MA name, PCE name, STO name, the coverage end date '
  + 'and PN Comments are the same fields as on the General view.';
// (The sentence is cut so that the reader of imports of the architecture test does not take it for one.)
const ECE_TIP = 'From the ECE import' + ' (Import > From Excel > ECE Estimate): read only.';
const FROM_SOURCING = 'From the Sourcing list of the General view: read only.';
/** C-SCH-39: the columns of the view the form cannot type (role ;R), by the code of the Schedule catalogue. */
export const LEVEL_READ_COLUMNS = ['PART', 'PDESC', 'T.DEMAND', 'FSCTRY', 'T.UPRICE', 'T.TOOLING', 'T.RM'];
const ECE_FIELDS = ['eceQtyNewHardware', 'eceQtyOldHardware', 'eceChangeRequest', 'eceNewPartRequired', 'eceConsumedMaterialQty', 'eceComments'];
const FACADE_FIELDS = [
  'currentSupplierNumber', 'currentSupplierName', 'currentSupplyMode', 'currentUnitCost', 'currentNre', 'currentPlant', 'currentSupplier',
  'futureSupplierNumber', 'futureSupplierName', 'futureSupplyMode', 'futureUnitCost', 'futureNre', 'futurePlant', 'futureSupplier',
];

const levelSections: FormWindowSpec['sections'] = {
  supplier: { title: 'Sourcing (first current and first future supplier)', view: GENERAL, modes: ['edit', 'view'] },
  ece: { title: 'Sourcing & ECE information', view: GENERAL, modes: ['edit', 'view'] },
};
LEVEL_FIELD_GROUPS.forEach(([group], index) => {
  // The legend of the view stands under its last group.
  levelSections[group] = { title: group, view: LEVEL_FIELDS, columns: 2, ...(index === LEVEL_FIELD_GROUPS.length - 1 ? { note: LEGEND } : {}) };
});

const levelForm: FormWindowSpec = {
  titles: { create: 'New PN Level', edit: 'Edit PN Level' },
  notes: { created: 'PN Level created.', createdMany: 'PN Levels created.', updated: 'PN Level updated.' },
  gestures: { create: 'New PN Level', edit: 'Edit PN Level' },
  // Sch_Data.TransitionLabel: a PN Level is named "<project number> / <part number>" in the sentences about it.
  named: { part: 'work.labels', key: 'line' },
  errorsHeading: ERRORS,
  gone: 'PN Level not found.',
  captions: { project: 'Project', part: 'Part', comments: 'PN Comments' },
  required: { project: 'Please select a Project.', part: 'Please select at least one Part.' },
  // R-SCH-36: the project and the part of a PN Level are what it is.
  lockedOnEdit: ['project', 'part'],
  readOnly: { ...Object.fromEntries(ECE_FIELDS.map((key) => [key, ECE_TIP])), ...Object.fromEntries(FACADE_FIELDS.map((key) => [key, FROM_SOURCING])) },
  views: [GENERAL, LEVEL_FIELDS],
  sections: levelSections,
  extras: [
    { id: 'suppliers', kind: 'list', title: 'Sourcing', after: '', view: GENERAL, window: 'suppliers', pending: 'Save the PN Level first: its suppliers are added once it exists.' },
    { id: 'levelRead', kind: 'info', title: 'From the part and the future supplier', view: LEVEL_FIELDS, part: 'matrix.columns', keys: LEVEL_READ_COLUMNS, modes: ['edit', 'view'] },
  ],
  // F-SCH-24: one PN Level per part picked; the parts refused are named, the others are created.
  many: { field: 'part', required: 'Please select at least one Part.', refusedHeading: 'Some PN Levels could not be created:', refusedLine: '- Part {label}: {reason}' },
  requires: [
    { entity: 'project', message: 'There is no project yet: create one first (Home, Projects).' },
    { entity: 'part', message: 'There is no part yet: create one first (Home, Parts).' },
  ],
  close: 'Close',
};

// --- Sourcing line (frm_sourcing_line; F-SCH-31) --------------------------------------------------
export const sourcingFormLayout: FormLayout = {
  order: ['transition', 'role', 'supplier', 'materialSupplyMode', 'plant', 'currency', 'unitCost', 'nre', 'dualSourcePercent', 'quote', 'rawMaterial', 'castingForgingPn', 'toolingCost', 'substantiationCost', 'bufferStockDays', 'commercialDelayDays', 'comments'],
};

const sourcingForm: FormWindowSpec = {
  titles: { create: 'Sourcing Line', edit: 'Sourcing Line' },
  gestures: { create: 'New Sourcing Line', edit: 'Edit Sourcing Line' },
  errorsHeading: ERRORS,
  captions: { transition: 'PN Level', dualSourcePercent: 'Quota (%)', materialSupplyMode: 'USM/VSM' },
  required: { supplier: 'Please select a Supplier.', role: 'Please select a Role.' },
  hidden: ['supplierNumber', 'supplierName'],
  // R-SCH-120: the quotes offered are those of the supplier and of the PN Level; changing the supplier clears the quote.
  parts: ['work.sourcing'],
};

// --- Project event (F-SCH-42) ---------------------------------------------------------------------
const eventForm: FormWindowSpec = {
  titles: { create: 'Add Project Event', edit: 'Edit Project Event' },
  notes: { created: 'Project event created.', updated: 'Project event updated.' },
  gestures: { create: 'Add Project Event', edit: 'Edit Project Event' },
  errorsHeading: ERRORS,
  captions: { transition: 'PN Level' },
  parts: ['work.events', 'variance.comment'],
};

// --- The list windows -----------------------------------------------------------------------------
const tasksWindow: ListWindowSpec = {
  id: 'tasks', entity: 'task', parentField: 'activity', label: 'Tasks', command: 'Tasks...',
  title: 'Tasks - {parent}', parentText: { part: 'work.labels', key: 'item' },
  subtitle: 'The checklist of the activity: the steps to clear before closing it.',
  columns: [{ field: 'title' }, { field: 'status' }, { field: 'forecastDate' }, { field: 'completedOn' }, { field: 'comments' }],
  messages: { needsParent: 'Select the cell of an activity first.', parentGone: 'This activity no longer exists. Refresh the sheet.' },
};

const suppliersWindow: ListWindowSpec = {
  id: 'suppliers', entity: 'sourcing', parentField: 'transition', label: 'Suppliers', command: 'Suppliers...',
  title: 'Suppliers - {parent}', parentText: { part: 'work.labels', key: 'line' },
  subtitle: 'The suppliers of the PN Level, one row per supplier: each change is saved at once.',
  columns: [
    { field: 'role', label: 'Role' }, { field: 'supplier', label: 'Supplier' }, { field: 'materialSupplyMode', label: 'USM/VSM' }, { field: 'plant', label: 'Plant' },
    { field: 'currency', label: 'Cur.' }, { field: 'unitCost' }, { field: 'dualSourcePercent', label: 'Quota' }, { field: 'quote', label: 'Quote' },
  ],
  messages: { needsParent: 'Select a cell on the row of a PN Level first.', parentGone: 'This PN Level no longer exists. Refresh the sheet.' },
};

const levelsWindow: ListWindowSpec = {
  id: 'pnLevels', entity: 'transition', parentField: 'project', label: 'PN Levels', command: 'All PN Levels...',
  title: 'PN Levels',
  columns: [
    { field: 'projectNumber', label: 'Project' }, { field: 'partNumber', label: 'Part' }, { field: 'currentSupplierName', label: 'From Supplier' },
    // R-SMX-30: the CURRENT suppliers beyond the first.
    { part: 'work.sourcing', key: 'other:CURRENT', label: 'Other Current' },
    { field: 'futureSupplierName', label: 'To Supplier' }, { field: 'status' }, { field: 'priority' },
  ],
  messages: { needsParent: 'Open a project first.' },
};

export const formsFeature: FormsFeature = {
  // R-DAT-56 (Ref_Projects.NewValues): the form of a new project opens on the default currency of the tracker.
  forms: { activity: activityForm, task: taskForm, transition: levelForm, sourcing: sourcingForm, projectEvent: eventForm, project: { parts: ['budget.currency'] },
    // R-BUD-87 (Bud_Orders.ConfirmReopen): reopening a closed or cancelled order is asked first.
    // C-BUD-58 (Bud_Orders: TITLE_ORDER, TITLE_LINE, "Purchase order saved."): the titles of the two windows and the note of the status bar.
    purchaseOrder: { parts: ['budget.order'], titles: { create: 'Purchase Order', edit: 'Purchase Order' }, notes: { created: 'Purchase order saved.', updated: 'Purchase order saved.' } },
    // Doc_References.ReferenceLabel, Doc_Quotes.QuoteLabel: "<type name> <number>", the label of a quote, in the sentences about them.
    externalRef: { named: { part: 'documents.labels', key: 'label' } }, quote: { named: { part: 'documents.labels', key: 'label' } },
    poLine: { titles: { create: 'Purchase Order Line', edit: 'Purchase Order Line' } },
  },
  windows: [tasksWindow, suppliersWindow, levelsWindow],
};

/** The sentences of the list windows and of their gestures (Sch_Tasks, Sch_Transitions, Sch_LevelTypes), and the texts of absence (C-SCH-60). */
export const formsLabels: Record<string, string> = {
  // R-SCH-74 (Dom_ProjectEvent.EventProblem): the same sentences in the window, in a list, a paste or an import.
  ...Object.fromEntries(['REQUIRED', 'WORK_EVENT_REQUIRED'].flatMap((code) => [
    [`refusal.${code}.projectEvent.eventDate`, 'Enter the date of the event.'], [`refusal.${code}.projectEvent.description`, 'Describe the event.'],
  ])),
  ...Object.fromEntries(['ENTRY_DATE', 'INVALID_VALUE'].flatMap((code) => [
    [`refusal.${code}.projectEvent.eventDate`, 'The date of the event does not read: type it as yyyy-mm-dd or choose it in the calendar.'],
  ])),
  ...Object.fromEntries(['ENTRY_MONTH', 'INVALID_VALUE'].map((code) => [`refusal.${code}.projectEvent.budgetMonth`, "The budget month '{value}' does not read: choose one in the list."])),
  'refusal.WORK_EVENT_TOO_LONG': 'The description holds {length} characters: {max} at most.',
  ...Object.fromEntries(['ENTRY_LIST', 'LIST_VALUE_UNKNOWN', 'WORK_EVENT_CATEGORY'].map((code) => [
    `refusal.${code}.projectEvent.expenseCategory`, "'{value}' is not an expense category: choose one in the list."])),
  // F-SCH-16, F-SCH-18.
  'records.deleteOne.task': "Delete the task '{title}'?",
  'records.deleteMany.task': 'Delete the {count} selected tasks?',
  'records.deleteRestorable.task': 'Nothing is erased: Setup > Restore Deleted... restores a deleted task.',
  // F-SCH-25, F-SCH-27 (Sch_Transitions.OpenList, DeletionImpact).
  'records.deleteOne.transition': 'Delete PN Level {title}?',
  'records.deleteMany.transition': 'Delete the {count} selected PN Levels?',
  'records.deleteWith.transition': 'It leaves every view and list with:\n{cascade}',
  'records.deleteAlone.transition': 'It leaves every view and list.',
  'records.deleteRestorable.transition': 'Nothing is erased: Setup > Restore Deleted... brings it back.',
  // C-SCH-60 (Sch_Transitions.PartChoiceRows, Sch_Sourcing.SupplierChoiceRows): the record a form holds that its list no longer offers.
  'kit.heldNote.part': '(not in the parts list)',
  'kit.heldNote.supplier': '(not in the supplier list)',
  // F-SCH-08 (Sch_Ribbon.AddProjectActivity).
  'work.addRootItem': 'Add Project Activity',
  'work.addRootItem.needsRoot': "Select a cell on one of the project's rows first.",
  // F-SCH-40 (Sch_LevelTypes.SetLevelTypes), C-SCH-52.
  'work.subset': 'Set type...',
  'work.subset.title': 'Substantiation Type of {count} PN Level(s)',
  'work.subset.none': '(none)',
  'work.subset.noValue': 'no type',
  'work.subset.selectFirst': 'Select at least one PN Level.',
  'work.subset.gesture': 'Set Substantiation Type',
  'work.subset.done': '{count} PN Level(s) set to {value}.',
  'work.subset.skipped': 'Some PN Levels were left out (deleted meanwhile):\n\n{lines}',
  'work.subset.gone': 'a PN Level no longer in the tracker',
  // C-SCH-52: the gestures of the guide in the Undo list (Sch_Dates, Sch_SourcingRoles).
  'guide.dates.leadGesture': 'Change Lead Time',
  'guide.dates.startGesture': 'Set Start Date',
  'guide.suppliers.gesture': 'Set Suppliers',
  // F-SCH-34 (Sch_Dependencies).
  'planning.deps.window': 'Dependencies',
  'planning.deps.chooseLine.text': 'A line is the project steps of a project, or one of its PN Levels. Select it, then Open line.\nThe window only reads: it changes nothing in the tracker.',
  'planning.deps.col.count': 'Activities',
  'planning.deps.rootLine': 'Project steps',
  'planning.deps.lowerLine': 'PN Level {label}',
  'planning.deps.title.root': 'Project steps of {project}',
  'planning.deps.title.lower': 'PN Level {label}',
  'planning.deps.lineText': 'Select an activity: what comes before it (its predecessors) and after it (its successors) shows underneath. Read only: the links of a type are edited in Home > Data > Activity Types.',
  'planning.deps.col.item': 'Activity',
  'planning.deps.noItem': 'No activity in this line.',
  'planning.deps.selectItem': 'Select an activity above.',
  'planning.deps.show': 'Show in Schedule',
  'planning.deps.go': 'Go to linked activity',
  'planning.deps.go.tip': 'Shows the link selected above as the activity, in its own line.',
  'planning.deps.passThrough': 'No activity dates the type {type}: the dates pass through it, from its predecessors to its successors.',
  'planning.deps.gone': 'This activity no longer exists.',
  'planning.deps.projectNotCalculated': 'The project line is not calculated ({reason}): no activity of the project follows F.',
  'planning.deps.help': 'Source: Type, the links of its activity type; Own, the activity\'s own links, which replace its type\'s; Project step, the links of the project line, the same on every PN Level; '
    + 'Follows F, an open activity with no link follows F, the first activity of the project. A cancelled activity is ignored. A type a PN Level does not plan takes the date of the project line, '
    + 'and the project line the latest of the PN Levels: their activities are shown, with their line in Note. A Completed activity of the line keeps its own date.',
  'planning.deps.noLink': 'No predecessor and no successor.',
  // Dom_Links.SourceSentence, SOURCE_*; Sch_DependencyRows (captions of the lines, problems).
  'planning.deps.projectLine': 'Project line',
  'planning.deps.reason.duplicate': 'two open activities of the type {type}',
  'planning.deps.sentence.type': 'Its predecessors are those of its activity type.',
  'planning.deps.sentence.upper': 'A project step: its predecessors are those of the project line, the same on every PN Level.',
  'planning.deps.sentence.order': 'No type has predecessors: each activity follows the columns before it.',
  'work.links.source.type': 'Type',
  'work.links.source.order': 'Column order',
  'work.links.source.own': 'Own',
  'work.links.source.upper': 'Project step',
  'work.links.source.first': 'Follows F',
  // The windows themselves.
  'records.window.back': 'Back to {title}',
  'imports.breakdown.none': 'ECE: no row for this activity.',
  'imports.breakdown.head': 'ECE',
};
