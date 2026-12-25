// Projects, parts, suppliers, employees (inventory 02 § 4.1, § 4.6).
import type { EntityDef } from '../../../domain/model/schema';
import { bool, code, date, deletionMarks, list, memo, refBy, sys, text } from '../fields';
import { CUSTOM, PROJECT_ARCHIVE, table } from './shared';

// R-DAT-94: Project Number unique among the living projects; R-DAT-36: its deletion
// cascades to its PN Levels, activities and tasks; R-DAT-44: archived when closed.
// The three pages of the project form of the Tracker (frm_project: General, Finance, Comments & References), as the
// groups of the generated form, in the order of the original; changed in Configuration > Forms.
const PROJECT_PAGES: [string, string[]][] = [
  ['General', [
    'number', 'name', 'relatedProject', 'type', 'status', 'phase', 'gwtGateStatus', 'milestoneTemplate', 'phaseTemplate', 'category',
    'businessUnit', 'engineFamily', 'grouping', 'projectSpace', 'startDate', 'endDate', 'leaderName', 'scope', 'description',
  ]],
  ['Finance', [
    'departmentName', 'departmentNumber', 'eceNumber', 'ioNumber', 'ecarNumber', 'businessCaseNumber', 'mamNumber', 'wbsNumber',
    'networkNumber', 'emoNumber', 'sap200', 'sap800', 'budgetCurrency',
  ]],
  ['Comments & References', ['comments', 'eceComments']],
];
const PROJECT_FORM = {
  order: PROJECT_PAGES.flatMap(([, keys]) => keys),
  groups: Object.fromEntries(PROJECT_PAGES.flatMap(([page, keys]) => keys.map((key) => [key, page]))),
};

export const project: EntityDef = {
  key: 'project',
  label: 'Project',
  labelPlural: 'Projects',
  // R-BUD-98: a project reads "NUMBER - Name" in a list of choices.
  ...table('tb_projects', 'Projects', 'uuid', 'Project ID', { pickerLabel: '{number} - {name}', formLayout: PROJECT_FORM }),
  businessKey: ['number'],
  titleField: 'name',
  removal: 'soft',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    // R-CFG-03: the number is typed at creation and never changes afterwards (Ref_Projects.WriteValues).
    code('number', 'Project Number', { required: true, normalize: 'number', options: { lockOnEdit: true } }),
    text('name', 'Project Name', { required: true }),
    text('relatedProject', 'Related project', CUSTOM),
    code('ecarNumber', 'eCAR #', CUSTOM),
    code('ioNumber', 'Project IO # (Budget and Capital)', CUSTOM),
    code('businessCaseNumber', 'Business Case #', CUSTOM),
    code('mamNumber', 'MAM #', CUSTOM),
    memo('comments', 'Comments'),
    sys('id', 'Project ID'),
    memo('description', 'Project Description'),
    list('type', 'Project Type', 'PROJECT_TYPE'),
    list('status', 'Project Status', 'PROJECT_STATUS', { emptyMeans: 'ACTIVE' }),
    list('phase', 'Project Phase', 'PROJECT_PHASE', { emptyMeans: 'INITIATING' }),
    text('category', 'Project Category', CUSTOM),
    text('businessUnit', 'Business Unit', CUSTOM),
    text('engineFamily', 'Engine Family', CUSTOM),
    text('grouping', 'Project Grouping', CUSTOM),
    text('projectSpace', 'Project Space', CUSTOM),
    text('departmentName', 'Department Name', CUSTOM),
    code('departmentNumber', 'Department Number', CUSTOM),
    list('gwtGateStatus', 'GWT Gate Status', 'GWT_GATE_STATUS', { ...CUSTOM, emptyMeans: 'NOT_STARTED' }),
    code('eceNumber', 'ECE Number', CUSTOM),
    code('wbsNumber', 'WBS Number', CUSTOM),
    code('networkNumber', 'Network Number', CUSTOM),
    code('emoNumber', 'EMO Number', CUSTOM),
    date('startDate', 'Project Start date (Handoff de WATS)'),
    date('endDate', 'Project End Date'),
    // R-DAT-56: the currency of every budget entry of the project. A new project STORES the default currency of the
    // tracker (C-CFG-34; Ref_Projects.NewValues, Imp_WatsCommit.AddProject: the budget slice writes it at creation); a
    // blank one reads USD (Dom_Rules.StoredCurrency) and never follows a later change of the default (R-DAT-57).
    refBy('budgetCurrency', 'Budget Currency', 'currency', { by: 'id' }, { emptyMeans: 'USD' }),
    // Empty = a project without template; a new project takes DEFAULT (C-CFG-16).
    refBy('milestoneTemplate', 'Milestone Template', 'milestoneTemplate', { by: 'id' }, { default: 'DEFAULT' }),
    refBy('phaseTemplate', 'Phase Template', 'phaseTemplate', { by: 'id' }),
    text('sap200', 'SAP 200 000000', CUSTOM),
    text('sap800', 'SAP 800 000000', CUSTOM),
    ...deletionMarks(),
    // Written by the ECE import only: one block per ECE file.
    memo('eceComments', 'ECE Comments', { ...CUSTOM, group: 'ece' }),
    text('scope', 'Project Scope', CUSTOM),
    text('leaderName', 'Project Leader name', CUSTOM),
  ],
};

// R-DAT-94: Part Number unique among the living parts.
export const part: EntityDef = {
  key: 'part',
  label: 'Part',
  labelPlural: 'Parts',
  // R-CFG-08: a part that a living PN Level names is not deleted.
  ...table('tb_parts', 'Parts', 'uuid', 'Part ID', { keptWhileUsed: [{ entity: 'transition', field: 'part' }] }),
  businessKey: ['number'],
  titleField: 'number',
  removal: 'soft',
  // R-CFG-08: Status is Active or Inactive, switched from the list.
  activeField: { field: 'status', active: 'Active', inactive: 'Inactive' },
  undo: true,
  class: 'reference',
  fields: [
    // R-CFG-03 (Ref_Parties: the number is written only on a new row).
    code('number', 'Part Number', { required: true, normalize: 'number', options: { lockOnEdit: true } }),
    text('description', 'PN Description', { required: true }),
    list('status', 'Status', 'RECORD_STATUS', { required: true, default: 'Active' }),
    memo('comments', 'Comments'),
    sys('id', 'Part ID'),
    ...deletionMarks(),
  ],
};

// R-DAT-94: Supplier Number unique; no soft deletion (a supplier in use is never removed).
export const supplier: EntityDef = {
  key: 'supplier',
  label: 'Supplier',
  labelPlural: 'Suppliers',
  // R-BUD-98, C-BUD-55: a supplier reads "NUMBER - Name"; only the active ones are offered, plus the one held, marked "(inactive)".
  ...table('tb_suppliers', 'Suppliers', 'uuid', 'Supplier ID', { pickerLabel: '{number} - {name}' }),
  businessKey: ['number'],
  titleField: 'name',
  // R-CFG-10: a supplier is deactivated, never deleted.
  removal: 'deactivate',
  activeField: { field: 'status', active: 'Active', inactive: 'Inactive' },
  undo: true,
  class: 'reference',
  fields: [
    // R-CFG-03 (Ref_Parties: the number is written only on a new row).
    code('number', 'Supplier Number', { required: true, normalize: 'number', options: { lockOnEdit: true } }),
    text('name', 'Supplier Name', { required: true }),
    text('country', 'Country'),
    list('status', 'Status', 'RECORD_STATUS', { required: true, default: 'Active' }),
    memo('comments', 'Comments'),
    sys('id', 'Supplier ID'),
  ],
};

// A person is deactivated, never deleted (C-DAT-99: an empty Is Active reads true).
// R-DAT-94: Employee Number unique when filled.
export const employee: EntityDef = {
  key: 'employee',
  label: 'Employee',
  labelPlural: 'Employees',
  ...table('tb_employees', 'Employees', 'uuid', 'Employee ID', { requireOneOf: ['firstName', 'lastName'] }),
  uniques: [{ fields: ['number'], scope: 'all', ignoreEmpty: true }],
  titleField: 'lastName',
  removal: 'deactivate',
  activeField: { field: 'isActive', active: true, inactive: false },
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Employee ID'),
    code('number', 'Employee Number', { normalize: 'number' }),
    text('firstName', 'First Name'),
    text('lastName', 'Last Name'),
    text('email', 'Email'),
    text('department', 'Department'),
    bool('isActive', 'Is Active', { default: true, emptyMeans: true }),
    memo('comments', 'Comments'),
  ],
};
