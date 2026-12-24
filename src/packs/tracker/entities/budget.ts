// Budget entries, baseline versions, purchase orders and corrections of actuals
// (inventory 02 § 4.5).
import type { EntityDef } from '../../../domain/model/schema';
import {
  code, copy, date, int, list, memo, money, month, ref, refBy, stamp, sys, text, user,
} from '../fields';
import { PROJECT_ARCHIVE, table } from './shared';

// One amount for one month (or the "not dated" share of an activity), in the Budget
// Currency of the project. The FORECAST rows whose Source Type is DERIVED are
// materialised copies of the forecast of the activities (R-APP-25): `derivedRows`.
export const budgetEntry: EntityDef = {
  key: 'budgetEntry',
  label: 'Budget Entry',
  labelPlural: 'Budget Entries',
  ...table('tb_budget_entries', 'Budget Entries', 'uuid', 'Budget Entry ID', {
    reservedActivityKeys: ['#ADJUSTMENT', '#TOTAL-ADJUSTMENT'],
  }),
  // R-DAT-94: one row per project, entry type, budget type, category, activity, PN Level, month and version;
  // R-BUD-16: but a cell of the ACTUAL may hold several entries (one per purchase order...).
  uniques: [{
    name: 'budget row',
    fields: [
      'project', 'entryType', 'budgetType', 'expenseCategory', 'activity', 'activityKey', 'transition', 'periodMonth',
      'baselineVersion',
    ],
    scope: 'all',
    ignoreEmpty: false,
    // An adjustment is one per total typed (its scope tells them apart): the gestures keep it so (Bud_Adjustments rewrites the first, deletes the others).
    where: [{ field: 'entryType', op: 'ne', value: 'ACTUAL' }, { field: 'sourceType', op: 'ne', value: 'ADJUSTMENT' }],
  }],
  parent: [
    { entity: 'project', field: 'project' },
    { entity: 'transition', field: 'transition' },
    { entity: 'activity', field: 'activity' },
  ],
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  derivedRows: [{ field: 'sourceType', op: 'eq', value: 'DERIVED' }],
  fields: [
    sys('id', 'Budget Entry ID'),
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    list('entryType', 'Entry Type', 'ENTRY_TYPE', { required: true }),
    list('budgetType', 'Budget Type', 'BUDGET_TYPE', { required: true }),
    list('expenseCategory', 'Expense Category', 'EXPENSE_CATEGORY'),
    // The natural key PROJECT|PART||TYPE of the activity (the link below wins); two reserved
    // keys mark the adjustment rows. Recomputed at export, kept as read for a row without link.
    text('activityKey', 'Activity Key', { options: { naturalKey: 'PROJECT|PART||TYPE', of: 'activity' } }),
    // Required but for a DERIVED "not dated" row (FORECAST or BASELINE).
    month('periodMonth', 'Period Month'),
    // Signed for an adjustment and an actual; never negative on a DERIVED row; empty reads 0.
    money('amount', 'Amount', { required: true, default: 0 }),
    // A loose link to a purchase order, by its number.
    code('poNumber', 'PO Number', { options: { looseLink: { entity: 'purchaseOrder', field: 'number' } } }),
    // On an adjustment: its scope (list ADJUSTMENT_SCOPE).
    text('sourceReference', 'Source Reference'),
    // On an adjustment: the reason (required).
    memo('comments', 'Comments'),
    sys('updatedOn', 'Updated On'),
    ref('activity', 'Activity ID', 'activity', { onTargetRemoved: 'clear' }),
    // Filled for a BASELINE row only: the version of the same project, written as its number.
    refBy('baselineVersion', 'Baseline Version', 'baselineVersion', { by: 'field', field: 'version' }, {}, 'number'),
    list('sourceType', 'Source Type', 'SOURCE_TYPE', { emptyMeans: 'MANUAL' }),
    ref('project', 'Project ID', 'project', { required: true }),
    // The PN Level of the row, kept by the Tracker as the natural key PROJECT|PART.
    refBy('transition', 'Transition Key', 'transition', { by: 'key', recipe: 'PROJECT|PART' }),
    sys('updatedBy', 'Updated By'),
    // The total typed for an adjustment; empty elsewhere.
    money('targetAmount', 'Target Amount'),
  ],
};

// R-DAT-94: one version number per project. DRAFT, then CURRENT, then SUPERSEDED.
export const baselineVersion: EntityDef = {
  key: 'baselineVersion',
  label: 'Baseline Version',
  labelPlural: 'Baseline Versions',
  ...table('tb_baseline_versions', '_BaselineVersions', 'uuid', 'Version ID'),
  uniques: [{ name: 'version of the project', fields: ['project', 'version'], scope: 'all' }],
  parent: { entity: 'project', field: 'project' },
  titleField: 'version',
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Version ID'),
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    int('version', 'Version', { required: true, min: 1 }),
    list('status', 'Status', 'BASELINE_STATUS', { required: true, default: 'DRAFT' }),
    sys('createdOn', 'Created On'),
    // Required but for a DRAFT.
    stamp('appliedOn', 'Applied On'),
    text('approvedBy', 'Approved By'),
    text('changeReference', 'Change Reference'),
    memo('comments', 'Comments'),
    ref('project', 'Project ID', 'project', { required: true }),
  ],
};

export const purchaseOrder: EntityDef = {
  key: 'purchaseOrder',
  label: 'Purchase Order',
  labelPlural: 'Purchase Orders',
  // F-BUD-40: the form of an order shows its lines under its own fields (master-detail).
  ...table('tb_purchase_orders', '_PurchaseOrders', 'uuid', 'PO ID', { detailList: 'poLine' }),
  parent: { entity: 'project', field: 'project' },
  titleField: 'number',
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    code('number', 'PO Number', { required: true }),
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    copy('supplierNumber', 'Supplier Number', 'supplier', 'number', 'code'),
    text('description', 'Description'),
    // Empty reads 0; the sum of the lines when the order has lines.
    money('amount', 'Amount', { min: 0, emptyMeans: 0 }),
    refBy('currency', 'Currency', 'currency', { by: 'id' }, {
      inherit: [{ setting: 'Tracker_DefaultCurrency' }], emptyMeans: 'USD',
    }),
    list('status', 'Status', 'PO_STATUS', { emptyMeans: 'OPEN' }),
    date('issuedOn', 'Issued On'),
    date('expectedOn', 'Expected On'),
    date('receivedOn', 'Received On'),
    memo('comments', 'Comments'),
    sys('updatedOn', 'Updated On'),
    sys('id', 'PO ID'),
    ref('project', 'Project ID', 'project', { required: true }),
    ref('supplier', 'Supplier ID', 'supplier', { required: true }),
    sys('createdOn', 'Created On'),
  ],
};

// A line of a purchase order: one PN Level of the project of the order, once per order.
export const poLine: EntityDef = {
  key: 'poLine',
  label: 'PO Line',
  labelPlural: 'PO Lines',
  ...table('tb_po_lines', '_POLines', 'uuid', 'PO Line ID'),
  uniques: [{ name: 'PN Level of the order', fields: ['purchaseOrder', 'transition'], scope: 'all' }],
  parent: [{ entity: 'purchaseOrder', field: 'purchaseOrder' }, { entity: 'transition', field: 'transition' }],
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    copy('poNumber', 'PO Number', 'purchaseOrder', 'number', 'code'),
    copy('partNumber', 'Part Number', 'transition', 'partNumber', 'code'),
    // In the currency of the order; empty reads 0.
    money('amount', 'Amount', { min: 0, emptyMeans: 0 }),
    sys('id', 'PO Line ID'),
    ref('purchaseOrder', 'PO ID', 'purchaseOrder', { required: true, onTargetRemoved: 'cascade' }),
    ref('transition', 'Transition ID', 'transition', { required: true }),
  ],
};

// An ACTUAL amount corrected in a closed month: append only (R-DAT-83 rewrites the Activity Key alone).
export const actualCorrection: EntityDef = {
  key: 'actualCorrection',
  label: 'Actual Correction',
  labelPlural: 'Actual Corrections',
  ...table('tb_actual_corrections', '_ActualCorrections', 'uuid', 'Correction ID', { appendOnly: true }),
  parent: { entity: 'project', field: 'project' },
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Correction ID'),
    ref('project', 'Project ID', 'project', { required: true }),
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    list('entryType', 'Entry Type', 'ENTRY_TYPE', { required: true, default: 'ACTUAL' }),
    // The budget row corrected, as it was named when corrected.
    text('budgetType', 'Budget Type'),
    text('expenseCategory', 'Expense Category'),
    text('activityKey', 'Activity Key', { options: { naturalKey: 'PROJECT|PART||TYPE' } }),
    text('transitionKey', 'Transition Key', { options: { naturalKey: 'PROJECT|PART' } }),
    month('periodMonth', 'Period Month', { required: true }),
    // Empty = none before / removed after.
    money('oldAmount', 'Old Amount'),
    money('newAmount', 'New Amount'),
    memo('reason', 'Reason', { required: true }),
    user('correctedBy', 'Corrected By'),
    stamp('correctedOn', 'Corrected On', { required: true }),
    // Shared by the rows of one gesture.
    { key: 'gestureId', label: 'Gesture ID', kind: 'text', export: { column: 'Gesture ID', type: 'id' } },
  ],
};
