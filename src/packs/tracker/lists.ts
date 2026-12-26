// Value lists and vocabularies of the Tracker, with their semantic roles
// (architecture § 4, principle 2). Values and order come from the VBA source:
// Dom_Rules (statuses, phases, levels, the two configurable lists), Dom_BudgetTree
// (entry types, budget types, expense categories, PO statuses), Dom_Forecast
// (spread modes), Doc_Rules (document scopes, statuses, phases, quote states),
// Dom_EceRules (cost categories), Dom_Views, Dom_GanttBar, Dom_ViewFilters.
import type { ListDef, ListValueDef, SemanticRole } from '../../domain/model/schema';

const v = (value: string, roles?: SemanticRole[], more?: Partial<ListValueDef>): ListValueDef => ({
  value,
  ...(roles && roles.length > 0 ? { roles } : {}),
  ...more,
});

/** A closed vocabulary of the application: the team cannot change it. */
const closed = (id: string, label: string, values: ListValueDef[], more?: Partial<ListDef>): ListDef => ({
  id, label, values, locked: true, ...more,
});

// R-DAT-98: the two lists a team edits (Dom_Rules.DefaultValues). An
// empty Project Type reads as the first value of the list.
const PROJECT_TYPE: ListDef = {
  id: 'PROJECT_TYPE',
  label: 'Project Types',
  emptyIsFirst: true,
  values: [
    v('TRANSFER'), v('RESOURCING'), v('INSOURCING'), v('NEW_SOURCE'), v('OTHER'),
    v('P&WC Strategic Transition'),
    v('Supplier Initiated - T1 Subtier Resourcing'),
    v('Low Level Spares Transition'),
    v('Supplier Initiated - T1 Relocation'),
    v('Supplier Initiated - T1 Subtier Relocation'),
    v('Non-WT/ Distributor VC Change (Add, Remove, Change)'),
    v('Unknown'),
  ],
};

const SUBSTANTIATION_TYPE: ListDef = {
  id: 'SUBSTANTIATION_TYPE',
  label: 'Substantiation Types',
  values: [v('CR'), v('CRAM'), v('MD-CRAM'), v('QS'), v('MID-TRACK'), v('REMOVED'), v('REJECT'), v('LLS-NPI-MRP')],
};

// C-DAT-80: empty reads ACTIVE. A project is archivable once COMPLETED or CANCELLED (R-DAT-44).
const PROJECT_STATUS = closed('PROJECT_STATUS', 'Project Status', [
  v('ACTIVE', ['open', 'default', 'reopen-target']),
  v('ON_HOLD', ['open', 'blocked']),
  v('COMPLETED', ['closed', 'done', 'archivable']),
  v('CANCELLED', ['closed', 'cancelled', 'archivable']),
], { emptyIsFirst: true });

// C-DAT-81: empty reads INITIATING.
const PROJECT_PHASE = closed('PROJECT_PHASE', 'Project Phase', [
  v('INITIATING', ['default']), v('DEFINING'), v('PLANNING'), v('LAUNCHING'), v('EXECUTING'), v('CLOSING'),
], { emptyIsFirst: true });

// C-DAT-82: empty reads NOT_STARTED.
const GWT_GATE_STATUS = closed('GWT_GATE_STATUS', 'GWT Gate Status', [
  v('NOT_STARTED', ['default']), v('IN_PROGRESS', ['open']), v('PASSED', ['done']), v('ON_HOLD', ['blocked']),
], { emptyIsFirst: true });

// C-DAT-83: parts and suppliers (Dom_Rules.STATUS_ACTIVE / STATUS_INACTIVE).
const RECORD_STATUS = closed('RECORD_STATUS', 'Status', [v('Active', ['default', 'open']), v('Inactive', ['closed'])]);

// C-DAT-84: PN Levels, activities and tasks (Dom_Rules.ActivityStatuses); empty
// reads OPEN; the spellings COMPLETE and CANCELED of old workbooks are still read.
const WORK_STATUS = closed('WORK_STATUS', 'Status', [
  // C-SCH-04: a closed activity that gets a date again becomes IN PROGRESS.
  v('OPEN', ['open', 'default']),
  v('IN PROGRESS', ['open', 'reopen-target']),
  v('BLOCKED', ['open', 'blocked']),
  v('COMPLETED', ['closed', 'done', 'archivable'], { aliases: ['COMPLETE'] }),
  v('CANCELLED', ['closed', 'cancelled', 'archivable'], { aliases: ['CANCELED'] }),
], { emptyIsFirst: true });

// C-DAT-85 (Dom_BudgetTree.PoStatuses): CLOSED and CANCELLED close a purchase order.
const PO_STATUS = closed('PO_STATUS', 'PO Status', [
  v('OPEN', ['open', 'default']), v('ISSUED', ['open']), v('RECEIVED', ['open']),
  v('CLOSED', ['closed', 'done']), v('CANCELLED', ['closed', 'cancelled']),
], { emptyIsFirst: true });

// C-DAT-86: versions of the budget baseline (Dom_Baseline).
const BASELINE_STATUS = closed('BASELINE_STATUS', 'Baseline Status', [
  v('DRAFT', ['draft', 'open']), v('CURRENT', ['current']), v('SUPERSEDED', ['superseded', 'closed']),
]);

// C-DAT-87: external references (Doc_Rules.DOC_STATUS_*); empty reads DRAFT.
const REFERENCE_STATUS = closed('REFERENCE_STATUS', 'Document Status', [
  v('DRAFT', ['default', 'open']), v('SUBMITTED', ['open']), v('APPROVED', ['closed', 'done']),
  v('REJECTED', ['closed']), v('CANCELLED', ['closed', 'cancelled']),
], { emptyIsFirst: true });

// The state of a quote is computed from its expiry date, never stored (Doc_Rules.QuoteStateOf).
const QUOTE_STATE = closed('QUOTE_STATE', 'Quote State', [
  v('Valid', ['open']), v('Expired', ['closed']), v('No expiry', ['open']),
], { options: { computed: true } });

// C-DAT-88 (Dom_BudgetTree.ENTRY_*).
const ENTRY_TYPE = closed('ENTRY_TYPE', 'Entry Type', [
  v('BASELINE', ['baseline']), v('FORECAST', ['forecast']), v('ACTUAL', ['actual']),
]);

// C-DAT-89 (Dom_BudgetTree.DisplayBudgetTypes): UNKNOWN is reserved to the
// adjustments typed without a budget type; an empty default reads MANAGED.
const BUDGET_TYPE = closed('BUDGET_TYPE', 'Budget Type', [
  v('MANAGED', ['default']), v('CAPITAL'), v('UNKNOWN', ['reserved']),
]);

// C-DAT-90 (Dom_BudgetTree.DisplayCategories): the seven categories, then the
// reserved ADJUSTMENT; OTHER is the category of a type whose name suggests none.
const EXPENSE_CATEGORY = closed('EXPENSE_CATEGORY', 'Expense Category', [
  v('SUBSTANTIATION'), v('QUALITY'), v('TRAVEL_EXPENSES'), v('TOOLING'), v('RAW_MATERIALS'), v('ENGINEERING'),
  v('OTHER', ['default']), v('ADJUSTMENT', ['reserved']),
]);

// C-DAT-91 (Dom_Forecast.LABEL_*): an empty mode reads EQUAL, shown "Even".
const SPREAD_MODE = closed('SPREAD_MODE', 'Spread Mode', [
  v('START', ['start'], { label: 'Start' }), v('END', ['end'], { label: 'End' }),
  v('EQUAL', ['default', 'even'], { label: 'Even' }), v('MANUAL', ['manual'], { label: 'Manual' }),
]);

// C-DAT-92: no default.
const SOURCING_ROLE = closed('SOURCING_ROLE', 'Sourcing Role', [v('CURRENT', ['current']), v('FUTURE', ['future'])]);

// C-DAT-93: the level of an activity type and of a Milestone; empty reads TRANSITION, shown "PN Level".
const LEVEL = closed('LEVEL', 'Level', [
  v('PROJECT', [], { label: 'Project' }), v('TRANSITION', ['default'], { label: 'PN Level' }),
]);

// C-DAT-94, C-CFG-10 (Dom_Rules.SCOPE_BOTH): empty reads BOTH.
const ROLE_SCOPE = closed('ROLE_SCOPE', 'Role Scope', [
  v('PROJECT', [], { label: 'Project' }), v('TRANSITION', [], { label: 'PN Level' }), v('BOTH', ['default'], { label: 'Both' }),
]);

// C-DAT-94 (Doc_Rules.DOC_SCOPE_*): what carries a document of the type.
const REFERENCE_SCOPE = closed('REFERENCE_SCOPE', 'Scope', [
  v('PROJECT', [], { label: 'Project' }), v('TRANSITION', [], { label: 'PN Level' }),
]);

// Doc_Rules.PhaseList: informative phase of a document type.
const DOCUMENT_PHASE = closed('DOCUMENT_PHASE', 'Phase', [
  v('Initiating'), v('Defining'), v('Planning'), v('Launching'), v('Executing'), v('Closing'),
], { strict: false });

// C-DAT-95: the scope of an ECE file; the code only writes LEGACY (Dom_ImportDiff.ECE_SCOPE_LEGACY),
// APU and OTHER are those of the data dictionary; empty or unknown reads LEGACY.
const ECE_SCOPE = closed('ECE_SCOPE', 'ECE Scope', [v('LEGACY', ['default']), v('APU'), v('OTHER')], { emptyIsFirst: true });

// C-DAT-95 (Dom_EceRules.COST_*): Labour costs hours x rate, the three amount categories
// cost their Value, Information costs nothing. `options.expenseCategory` is the
// Default Expense Category proposed for a type created from an ECE column of
// that cost category (Dom_EceTypeSeed.SeedCategory); `options.eceCategories`
// are the ECE column categories that give it (Dom_EceRules.ColumnCostCategory).
const COST_CATEGORY = closed('COST_CATEGORY', 'Cost Category', [
  v('Labour', ['hours']), v('Direct services', ['amount']), v('Material', ['amount']), v('Tooling', ['amount']),
  v('Information', ['out-of-budget']),
], {
  options: {
    expenseCategory: { Labour: 'SUBSTANTIATION', Tooling: 'TOOLING', Material: 'RAW_MATERIALS' },
    eceCategories: { MATERIAL: 'Material', TOOLING: 'Tooling', INFORMATION: 'Information' },
    eceGenericCategories: ['GENERIC ACTIVITIES'],
    otherwise: 'Labour',
  },
});

// C-DAT-96: provenance of a row, free text in the Tracker (no central list in v2), never
// refused. MANUAL is the reading of an empty value; the next four are written by
// the application; the others are the values an imported v1 tracker carries.
const SOURCE_TYPE: ListDef = {
  id: 'SOURCE_TYPE',
  label: 'Source Type',
  strict: false,
  locked: true,
  emptyIsFirst: true,
  values: [
    v('MANUAL', ['default', 'entered']), v('ECE'), v('WATS'), v('DERIVED', ['derived']), v('ADJUSTMENT', ['adjustment']),
    ...['QCE', 'BUSINESS_CASE', 'SAP', 'BCM', 'MAM', 'ESYNC', 'ENOVIA', 'EDJ', 'ETQ', 'SPARK', 'WEBCON', 'FORM_5012',
      'CALCULATED'].map((value) => v(value, [], { note: 'Carried by a tracker imported from v1.' })),
  ],
};

// C-DAT-97 (Dom_BudgetAdjust.SCOPE_*): the Source Reference of an adjustment row.
const ADJUSTMENT_SCOPE = closed('ADJUSTMENT_SCOPE', 'Adjustment Scope', [
  v('ALL'), v('MANAGED'), v('CAPITAL'), v('GROUP'), v('TOTAL'),
]);

// C-DAT-98 (Dom_Views): the two Schedule sheets and the modes a named view stores.
const SCHEDULE_SHEET = closed('SCHEDULE_SHEET', 'Sheet', [
  v('PROJECT', [], { label: 'Project Schedule' }), v('PART', [], { label: 'PN Level Schedule' }),
]);
const SCHEDULE_MODE = closed('SCHEDULE_MODE', 'Mode', [
  v('Dates', ['default']), v('Next Deadline'), v('Comments'), v('Dates + Tasks'), v('Comments + Tasks'),
], { emptyIsFirst: true });

// Vocabularies of the display settings (schema/settings.yaml).
const GANTT_SCALE = closed('GANTT_SCALE', 'Gantt Scale', [
  v('WEEKS', ['default']), v('MONTHS'), v('QUARTERS'), v('YEARS'),
], { emptyIsFirst: true });
const GANTT_LEVEL = closed('GANTT_LEVEL', 'Gantt Levels', [
  v('PROJECT'), v('PART'), v('ACTIVITY'), v('STAGES'), v('GATES'), v('TASKS'),
]);
const GANTT_CRITICAL_PATH = closed('GANTT_CRITICAL_PATH', 'Critical Path', [v('SHOWN', ['default']), v('HIDDEN')], {
  emptyIsFirst: true,
});
const BUDGET_VIEW = closed('BUDGET_VIEW', 'Budget View', [
  v('BASELINE'), v('FORECAST', ['default']), v('ACTUAL'),
  // Dom_BudgetTree.IsForecastActualView: case, spaces, "+", "_" and "&" aside.
  v('FORECAST + ACTUAL', [], { aliases: ['FORECAST+ACTUAL', 'FORECAST_ACTUAL', 'FORECAST ACTUAL', 'FORECASTACTUAL', 'FORECAST & ACTUAL', 'FORECAST&ACTUAL'] }), v('ALL'),
]);
const BUDGET_TYPE_FILTER = closed('BUDGET_TYPE_FILTER', 'Budget Type Filter', [
  v('ALL', ['default']), v('MANAGED'), v('CAPITAL'),
], { emptyIsFirst: true });
const BUDGET_LEVEL = closed('BUDGET_LEVEL', 'Budget Level', [
  v('PN_LEVEL'), v('BUDGET_TYPE'), v('CATEGORY', [], { aliases: ['TRANSITION'] }), v('ACTIVITY', ['default']),
]);
const BUDGET_PAST_MONTHS = closed('BUDGET_PAST_MONTHS', 'Past Months', [v('By Month', ['default']), v('By Year')], {
  emptyIsFirst: true,
});
const ACTIVITY_STATUS_FILTER = closed('ACTIVITY_STATUS_FILTER', 'Activity Status', [
  v('All', ['default']), v('Active', ['open']), v('Completed', ['done']), v('Cancelled', ['cancelled']),
], { emptyIsFirst: true });
const MILESTONE_SHOW = closed('MILESTONE_SHOW', 'Show', [
  v('ALL', ['default']), v('LATE'), v('SOON'), v('MISSING'), v('UNJUSTIFIED'), v('DONE'),
], { emptyIsFirst: true });

export const lists: ListDef[] = [
  PROJECT_TYPE, SUBSTANTIATION_TYPE, PROJECT_STATUS, PROJECT_PHASE, GWT_GATE_STATUS, RECORD_STATUS, WORK_STATUS,
  PO_STATUS, BASELINE_STATUS, REFERENCE_STATUS, QUOTE_STATE, ENTRY_TYPE, BUDGET_TYPE, EXPENSE_CATEGORY, SPREAD_MODE,
  SOURCING_ROLE, LEVEL, ROLE_SCOPE, REFERENCE_SCOPE, DOCUMENT_PHASE, ECE_SCOPE, COST_CATEGORY, SOURCE_TYPE,
  ADJUSTMENT_SCOPE, SCHEDULE_SHEET, SCHEDULE_MODE, GANTT_SCALE, GANTT_LEVEL, GANTT_CRITICAL_PATH, BUDGET_VIEW,
  BUDGET_TYPE_FILTER, BUDGET_LEVEL, BUDGET_PAST_MONTHS, ACTIVITY_STATUS_FILTER, MILESTONE_SHOW,
];
