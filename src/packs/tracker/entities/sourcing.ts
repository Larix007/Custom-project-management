// Sourcing lines, quotes, yearly demand, documents (external references), roles
// and assignments (inventory 02 § 4.2, § 4.6, § 4.7).
import type { EntityDef } from '../../../domain/model/schema';
import {
  bool, code, codeId, copy, date, int, list, memo, money, pct, ref, refBy, sys, text,
} from '../fields';
import type { Extra } from '../fields';
import { PROJECT_ARCHIVE, table } from './shared';

/** A currency column: empty follows the default currency of the tracker, USD as delivered. */
const CURRENCY: Extra = { inherit: [{ setting: 'Tracker_DefaultCurrency' }], emptyMeans: 'USD' };

// A current or a future supplier of a PN Level: one or several lines of each role.
// R-DAT-94: a supplier at most once per role of the PN Level (checked on a new line).
export const sourcing: EntityDef = {
  key: 'sourcing',
  label: 'Sourcing Line',
  labelPlural: 'Sourcing',
  ...table('tb_sourcing', '_Sourcing', 'uuid', 'Sourcing ID'),
  uniques: [{ name: 'supplier in the role', fields: ['transition', 'role', 'supplier'], scope: 'all' }],
  parent: { entity: 'transition', field: 'transition' },
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    list('role', 'Sourcing Role', 'SOURCING_ROLE', { required: true }),
    copy('supplierNumber', 'Supplier Number', 'supplier', 'number', 'code'),
    copy('supplierName', 'Supplier Name', 'supplier', 'name'),
    // Meant for USM / VSM, typed freely.
    text('materialSupplyMode', 'Material Supply Mode'),
    money('unitCost', 'Unit Cost'),
    money('nre', 'NRE'),
    text('plant', 'Plant'),
    sys('id', 'Sourcing ID'),
    ref('transition', 'Transition ID', 'transition', { required: true }),
    ref('supplier', 'Supplier ID', 'supplier'),
    // Share of the supplier, 0 to 100 (the sum is not checked).
    pct('dualSourcePercent', 'Dual Source Percent'),
    text('rawMaterial', 'Raw Material'),
    text('castingForgingPn', 'Casting Forging PN'),
    money('toolingCost', 'Tooling Cost'),
    money('substantiationCost', 'Substantiation Cost'),
    int('bufferStockDays', 'Buffer Stock Days', { min: 0 }),
    int('commercialDelayDays', 'Commercial Delay Days', { min: 0 }),
    memo('comments', 'Comments'),
    // The currency of every amount of the line.
    refBy('currency', 'Currency', 'currency', { by: 'id' }, CURRENCY),
    // The quote chosen copies its unit price, NRE and currency; a later gap is told, never blocking.
    ref('quote', 'Quote ID', 'quote', { onTargetRemoved: 'clear' }),
  ],
};

// A quote of a supplier; an entirely empty quote is refused. Expired the day after Expires On.
export const quote: EntityDef = {
  key: 'quote',
  label: 'Quote',
  labelPlural: 'Quotes',
  ...table('tb_quotes', '_Quotes', 'uuid', 'Quote ID', { stateList: 'QUOTE_STATE', documentFolder: 'QUOTE' }),
  parent: { entity: 'transition', field: 'transition' },
  titleField: 'number',
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Quote ID'),
    ref('transition', 'Transition ID', 'transition'),
    ref('supplier', 'Supplier ID', 'supplier'),
    copy('supplierNumber', 'Supplier Number', 'supplier', 'number', 'code'),
    code('number', 'Quote Number'),
    date('receivedOn', 'Received On'),
    // Never before Received On.
    date('expiresOn', 'Expires On'),
    // Empty = not quoted.
    // R-GAP-07: never negative; the rule of the quotes says so with the other reasons of the quote, in the words of the Tracker.
    money('unitPrice', 'Unit Price'),
    money('nre', 'NRE'),
    refBy('currency', 'Currency', 'currency', { by: 'id' }, CURRENCY),
    memo('comments', 'Comments'),
    // Relative to the document root, folder <project>\QUOTE. R-GAP-08: written by Document... only, never typed.
    text('documentPath', 'Document Path', { readOnly: true }),
    sys('createdOn', 'Created On'),
    sys('updatedOn', 'Updated On'),
  ],
};

// The yearly demand of a part. R-DAT-94: one row per part and year. Empty quantity is not 0.
export const partDemand: EntityDef = {
  key: 'partDemand',
  label: 'Yearly Demand',
  labelPlural: 'Yearly Demand',
  ...table('tb_part_demand', '_PartDemand', 'uuid', 'Demand ID'),
  uniques: [{ name: 'year of the part', fields: ['part', 'year'], scope: 'all' }],
  parent: { entity: 'part', field: 'part' },
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Demand ID'),
    ref('part', 'Part ID', 'part', { required: true }),
    int('year', 'Year', { required: true }),
    int('quantity', 'Quantity', { min: 0 }),
    list('sourceType', 'Source Type', 'SOURCE_TYPE', { emptyMeans: 'MANUAL' }),
  ],
};

// A type of external document. A type in use is switched off, not removed (empty Is Active reads false).
export const referenceType: EntityDef = {
  key: 'referenceType',
  label: 'Document Type',
  labelPlural: 'Document Types',
  ...table('tb_reference_types', '_ReferenceTypes', 'code', 'Reference Type Code', { activeField: 'isActive', sortField: 'sortOrder' }),
  activeField: { field: 'isActive', active: true, inactive: false },
  idSpec: { kind: 'code' },
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    codeId('Reference Type Code'),
    text('name', 'Reference Type Name', { required: true }),
    code('formNumber', 'Form Number'),
    // What carries a document of the type: a project or a PN Level.
    list('scope', 'Scope', 'REFERENCE_SCOPE', { required: true }),
    list('phase', 'Phase', 'DOCUMENT_PHASE'),
    int('sortOrder', 'Sort Order'),
    bool('isActive', 'Is Active', { default: true, emptyMeans: false }),
  ],
};

// A document: exactly one of the project and the PN Level is filled, after the scope of its type.
export const externalRef: EntityDef = {
  key: 'externalRef',
  label: 'Document',
  labelPlural: 'Documents',
  ...table('tb_external_refs', '_ExternalRefs', 'uuid', 'Reference ID', { exactlyOneOf: ['project', 'transition'] }),
  parent: [{ entity: 'project', field: 'project' }, { entity: 'transition', field: 'transition' }],
  titleField: 'number',
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    refBy('type', 'Reference Type Code', 'referenceType', { by: 'id' }, { required: true }),
    code('number', 'Reference Number', { required: true }),
    list('status', 'Status', 'REFERENCE_STATUS', { emptyMeans: 'DRAFT' }),
    date('approvedOn', 'Approved On'),
    text('owner', 'Owner'),
    list('sourceType', 'Source Type', 'SOURCE_TYPE', { emptyMeans: 'MANUAL' }),
    memo('comments', 'Comments'),
    sys('id', 'Reference ID'),
    ref('project', 'Project ID', 'project'),
    ref('transition', 'Transition ID', 'transition'),
    sys('createdOn', 'Created On'),
    sys('updatedOn', 'Updated On'),
    // Relative <project number>\<type code>\<file>, under the document root. R-IMP-56, R-GAP-08: written by Document... only, never typed.
    text('documentPath', 'Document Path', { readOnly: true }),
  ],
};

// A role of the team. The Role Code is the key of the links; an empty Is Active reads true.
export const role: EntityDef = {
  key: 'role',
  label: 'Role',
  labelPlural: 'Roles',
  // R-CFG-12 (Ref_Roles.EditRole): a new role goes last, Sort Order = highest + 10.
  ...table('tb_roles', '_Roles', 'uuid', 'Role ID', { linkKey: 'code', activeField: 'isActive', sortField: 'sortOrder', showUsed: true, autoPlace: { step: 10 } }),
  // R-CFG-21, R-CFG-22: the roles are ordered, activated and deactivated from their list.
  activeField: { field: 'isActive', active: true, inactive: false },
  businessKey: ['code'],
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    sys('id', 'Role ID'),
    // R-CFG-12: stored normalised (upper case, no spaces) and never changed afterwards: the assignments carry it.
    code('code', 'Role Code', { required: true, options: { lockOnEdit: true, storedAs: 'code' } }),
    text('name', 'Role Name', { required: true }),
    // A role held on a PN Level cannot become PROJECT, nor one held on a project TRANSITION (Dom_Roles).
    list('scope', 'Role Scope', 'ROLE_SCOPE', { emptyMeans: 'BOTH', default: 'BOTH' }),
    bool('isActive', 'Is Active', { default: true, emptyMeans: true }),
    int('sortOrder', 'Sort Order'),
  ],
};

// A person in a role, on a project or on one of its PN Levels.
// R-DAT-94: once per project, PN Level, role and person.
export const assignment: EntityDef = {
  key: 'assignment',
  label: 'Assignment',
  labelPlural: 'Role Assignments',
  ...table('tb_assignments', '_Assignments', 'uuid', 'Assignment ID'),
  uniques: [{
    name: 'person in the role', fields: ['project', 'transition', 'role', 'employee'], scope: 'all', ignoreEmpty: false,
  }],
  parent: [{ entity: 'project', field: 'project' }, { entity: 'transition', field: 'transition' }],
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Assignment ID'),
    // The Tracker links by number, not by id.
    refBy('project', 'Project Number', 'project', { by: 'field', field: 'number' }, { required: true }),
    // Empty = an assignment on the project.
    refBy('transition', 'Transition Key', 'transition', { by: 'key', recipe: 'PROJECT|PART' }),
    refBy('role', 'Role Code', 'role', { by: 'field', field: 'code' }, { required: true }),
    copy('employeeNumber', 'Employee Number', 'employee', 'number', 'code'),
    bool('isPrimary', 'Is Primary', { emptyMeans: false }),
    memo('comments', 'Comments'),
    ref('employee', 'Employee ID', 'employee', { required: true }),
  ],
};
