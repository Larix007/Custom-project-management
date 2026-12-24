// Projects, parts, suppliers, employees (inventory 02 § 4.1, § 4.6).
import type { EntityDef } from '../../../domain/model/schema';
import { bool, code, date, deletionMarks, list, memo, refBy, sys, text } from '../fields';
import { CUSTOM, PROJECT_ARCHIVE, table } from './shared';

// R-DAT-94: Project Number unique among the living projects; R-DAT-36: its deletion
// cascades to its PN Levels, activities and tasks; R-DAT-44: archived when closed.
export const project: EntityDef = {
  key: 'project',
  label: 'Project',
  labelPlural: 'Projects',
  ...table('tb_projects', 'Projects', 'uuid', 'Project ID'),
  businessKey: ['number'],
  titleField: 'name',
  removal: 'soft',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    code('number', 'Project Number', { required: true }),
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
    // The currency of every budget entry of the project; empty follows the default currency (C-CFG-34).
    refBy('budgetCurrency', 'Budget Currency', 'currency', { by: 'id' }, {
      inherit: [{ setting: 'Tracker_DefaultCurrency' }], emptyMeans: 'USD',
    }),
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
  ...table('tb_parts', 'Parts', 'uuid', 'Part ID'),
  businessKey: ['number'],
  titleField: 'number',
  removal: 'soft',
  undo: true,
  class: 'reference',
  fields: [
    code('number', 'Part Number', { required: true }),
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
  ...table('tb_suppliers', 'Suppliers', 'uuid', 'Supplier ID'),
  businessKey: ['number'],
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    code('number', 'Supplier Number', { required: true }),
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
    code('number', 'Employee Number'),
    text('firstName', 'First Name'),
    text('lastName', 'Last Name'),
    text('email', 'Email'),
    text('department', 'Department'),
    bool('isActive', 'Is Active', { default: true, emptyMeans: true }),
    memo('comments', 'Comments'),
  ],
};
