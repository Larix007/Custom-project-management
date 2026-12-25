// The imports of the Tracker, as data of the generic import engine: the
// transition report of WATS ("From WATS", Imp_Wats*) with its headers, its
// matching keys, its fill rule and the sentences of its report. Nothing here
// is code: the engine reads these profiles like any other.
import type { ImportColumnSpec, ImportProfileSpec, ImportsFeature, ImportTargetSpec } from '../../../domain/imports/profile';
import { eceEstimate, eceProfile } from './imports-ece';

const VALUE_LISTS = 'Setup > Referentials > Value Lists...';
const RESTORE = 'restore it with Setup > Restore Deleted...';

// C-IMP-01: the eight headers that recognise the report; C-IMP-02: the optional ones and what they feed.
// R-IMP-03: a number is read as a code (leading zeros of a mask kept), a date as a date, a volume as a whole number.
const WATS_COLUMNS: ImportColumnSpec[] = [
  { key: 'instance', label: 'Instance Number', headers: ['Instance number'], required: true, read: 'code', requiredValue: 'Instance number is required.' },
  { key: 'projectName', label: 'Project Name', required: true, read: 'text' },
  { key: 'partNumber', label: 'Part Number', required: true, read: 'code', requiredValue: 'Part Number is required.' },
  { key: 'description', label: 'Description', required: true, read: 'text' },
  { key: 'currentName', label: 'Incumbent Vendor Name', required: true, read: 'text' },
  { key: 'currentCode', label: 'Incumbent Vendor Code', required: true, read: 'code' },
  { key: 'futureName', label: 'Future Supplier name', headers: ['Future Vendor Name'], required: true, read: 'text' },
  { key: 'futureCode', label: 'Future Vendor Code', headers: ['Future vendor code'], required: true, read: 'code' },
  { key: 'projectType', label: 'Project Type', read: 'text' },
  { key: 'businessUnit', label: 'Business Unit', read: 'text' },
  { key: 'departmentNumber', label: 'Department Number', read: 'code' },
  { key: 'departmentName', label: 'Department Name', read: 'text' },
  { key: 'startDate', label: 'Required Starting Date', read: 'date' },
  { key: 'endDate', label: 'Required Ending Date', read: 'date' },
  { key: 'decision', label: 'Decision', read: 'text' },
  { key: 'leader', label: 'Project Leader', read: 'text' },
  { key: 'pce', label: 'Design PCE Name', read: 'text' },
  { key: 'sto', label: 'STO-PE Name', read: 'text' },
  { key: 'ma', label: 'MA/ME Name', read: 'text' },
  { key: 'tqe', label: 'TQE Name', read: 'text' },
  { key: 'volume', label: 'Volume (Yearly)', read: 'quantity' },
  { key: 'gateACreated', label: 'Gate A Created Date', read: 'date' },
  { key: 'gateACompleted', label: 'GateA Completion Date', read: 'date' },
  { key: 'ipt', label: 'Date of Meeting (IPT)', read: 'date' },
];

/** R-IMP-07: a supplier named by one of the two columns of vendor codes; both feed the same suppliers. */
const supplier = (key: string, code: string, name: string, sameAs?: string): ImportTargetSpec => ({
  key, sameAs, entity: 'supplier', label: 'Supplier', labelPlural: 'Suppliers', blocking: true,
  match: [{ field: 'number', column: code }],
  createNeeds: [{ column: name, message: "Supplier name is required to create supplier '{key}'." }],
  fields: [{ field: 'name', column: name, label: 'Supplier Name' }],
  constants: { status: 'Active' },
  summary: 'Suppliers created: {created} -- existing updated: {updated}',
});

/**
 * R-IMP-08, R-IMP-14: the sourcing line of a role comes with a NEW PN Level only (C-IMP-10: in USD);
 * on an existing PN Level the supplier of the file is compared and never written.
 */
const sourcingLine = (key: string, role: string, supplierTarget: string, label: string, head: string): ImportTargetSpec => ({
  key, entity: 'sourcing', label: 'Sourcing Line', createWith: 'transition',
  match: [{ field: 'transition', target: 'transition' }, { field: 'role', value: role }, { field: 'supplier', target: supplierTarget }],
  constants: { currency: 'USD' },
  held: { group: ['transition', 'role'], field: 'supplier', label, head: `${head} supplier differs, not changed: the import never changes the supplier of an existing PN Level.`, lead: ' PN Level(s): ' },
  fields: [],
});

/** R-IMP-18, C-IMP-06: a date of Gate A or of the IPT meeting is a date of the project step of that type. */
const projectStep = (key: string, type: string, fields: ImportTargetSpec['fields']): ImportTargetSpec => ({
  key, entity: 'activity', label: 'Project', summary: '', when: fields.map((field) => field.column!),
  match: [{ field: 'project', target: 'project' }, { field: 'transition', value: null }, { field: 'type', lookup: { entity: 'activityType', field: 'id', code: type, active: 'isActive' } }],
  constants: { sourceType: 'WATS' },
  fields,
});
// R-IMP-19: a completion date written closes the step, and the rule of the store closes its open tasks with it; a step already closed
// or cancelled keeps its status (C-IMP-13: the statuses that close, with the spellings of old workbooks).
const CLOSES = { field: 'status', value: 'COMPLETED', unless: ['COMPLETED', 'COMPLETE', 'CANCELLED', 'CANCELED'] };

const WATS_TARGETS: ImportTargetSpec[] = [
  {
    // R-IMP-06, C-IMP-09: a project is created with its name, as a project made by hand.
    key: 'project', entity: 'project', label: 'Project', labelPlural: 'Projects', required: true,
    match: [{ field: 'number', column: 'instance' }],
    createNeeds: [{ column: 'projectName', message: "Project Name is required to create project '{key}'." }],
    constants: { status: 'ACTIVE', phase: 'INITIATING', gwtGateStatus: 'NOT_STARTED', milestoneTemplate: 'DEFAULT' },
    fields: [
      { field: 'name', column: 'projectName' },
      // R-IMP-12: a type outside the list never replaces a type; a new project falls back on "Unknown", else on the first value.
      { field: 'type', column: 'projectType', list: { fallback: 'Unknown', whenBlank: 'first' } },
      // C-IMP-05: the fields an empty cell may clear.
      { field: 'businessUnit', column: 'businessUnit', clearable: true },
      { field: 'departmentNumber', column: 'departmentNumber', clearable: true },
      { field: 'departmentName', column: 'departmentName', clearable: true },
      { field: 'startDate', column: 'startDate', clearable: true },
      { field: 'endDate', column: 'endDate', clearable: true },
    ],
    summary: 'Projects created: {created} -- existing completed: {completed}, unchanged: {unchanged}',
  },
  supplier('supplier', 'currentCode', 'currentName'),
  supplier('supplierFuture', 'futureCode', 'futureName', 'supplier'),
  {
    // R-IMP-07, C-IMP-10.
    key: 'part', entity: 'part', label: 'Part', labelPlural: 'Parts', required: true,
    match: [{ field: 'number', column: 'partNumber' }],
    createNeeds: [{ column: 'description', message: "Invalid part '{key}': - Part Description is required." }],
    fields: [{ field: 'description', column: 'description' }],
    constants: { status: 'Active' },
    summary: 'Parts created: {created} -- existing updated: {updated}',
  },
  {
    // R-IMP-05, R-IMP-08: a PN Level is the pair of a project and a part.
    key: 'transition', entity: 'transition', label: 'PN Level', labelPlural: 'PN Levels',
    match: [{ field: 'project', target: 'project' }, { field: 'part', target: 'part' }],
    constants: { status: 'OPEN' },
    createNote: { field: 'comments', text: 'Imported from {location}' },
    fields: [
      // R-IMP-13: the Decision of WATS is the Substantiation Type; a value outside the list is not written.
      { field: 'substantiationType', column: 'decision', list: {}, clearable: true },
      { field: 'projectCoordinator', column: 'leader', clearable: true },
      { field: 'pceName', column: 'pce', clearable: true },
      { field: 'stoName', column: 'sto', clearable: true },
      { field: 'maName', column: 'ma', clearable: true },
    ],
    summary: 'PN Levels created: {created} -- existing completed: {completed}, unchanged: {unchanged}',
  },
  sourcingLine('sourcingCurrent', 'CURRENT', 'supplier', 'Incumbent Vendor Code', 'Current'),
  sourcingLine('sourcingFuture', 'FUTURE', 'supplierFuture', 'Future Vendor Code', 'Future'),
  {
    // R-IMP-16, C-IMP-07: the one employee the name matches holds the role TQE on the PN Level, as primary; one TQE per PN Level.
    key: 'tqe', entity: 'assignment', label: 'PN Level', fillsAs: 'TQE', when: ['tqe'], sole: true,
    match: [{ field: 'project', target: 'project', silent: true }, { field: 'transition', target: 'transition' }, { field: 'role', lookup: { entity: 'role', field: 'code', code: 'TQE' } }],
    createNeeds: [{ column: 'tqe' }],
    constants: { isPrimary: true },
    fields: [{ field: 'employee', column: 'tqe', label: 'TQE', person: { entity: 'employee', first: 'firstName', last: 'lastName' } }],
  },
  {
    // R-IMP-17, C-IMP-08: the volume is the demand of the part for the year of the import, of provenance WATS.
    key: 'demand', entity: 'partDemand', label: 'Part', fillsAs: 'Yearly Demand {year}', when: ['volume'],
    match: [{ field: 'part', target: 'part' }, { field: 'year', period: 'year' }],
    createNeeds: [{ column: 'volume' }],
    constants: { sourceType: 'WATS' },
    fields: [{ field: 'quantity', column: 'volume', label: 'Yearly Demand {year}', sets: { field: 'sourceType', value: 'WATS' } }],
  },
  projectStep('gateA', 'LAUNCH_GATE_A', [
    {
      // R-IMP-20: an open step with an end keeps its Start Date derived: the date of the file is not taken, and said.
      field: 'startDate', column: 'gateACreated', label: 'Gate A Start Date',
      notTaken: "{field} '{value}' of {label} not applied: the step stays open with a Forecasted Completion Date (its completion date was not written), so its Start Date is that date minus its Lead Time.",
    },
    { field: 'completedOn', column: 'gateACompleted', label: 'Gate A Completed On', sets: CLOSES },
  ]),
  projectStep('ipt', 'GA_IPT_MEETING', [{ field: 'completedOn', column: 'ipt', label: 'IPT Meeting Date', sets: CLOSES }]),
];

/** F-IMP-01, F-IMP-02, F-IMP-03: "From WATS". */
export const watsProfile: ImportProfileSpec = {
  id: 'wats',
  label: 'From WATS',
  description: 'The transition report of WATS: projects, parts, suppliers and PN Levels, with their fields, the TQE, the yearly demand and the dates of Gate A and of the IPT meeting.',
  formats: ['xlsx', 'csv', 'tsv', 'paste'],
  headerScanRows: 50, // C-IMP-03
  columns: WATS_COLUMNS,
  targets: WATS_TARGETS,
  choices: { create: true, fill: true, replace: false, clear: false }, // C-IMP-04
  gesture: 'Import from WATS',
  messages: {
    NO_HEADERS: 'No worksheet contains the required transition report headers.',
    DELETED: `{field} '{key}' belongs to a {kind} {phrase}: ${RESTORE}`,
    DELETED_project: `Project Number '{key}' belongs to a project {phrase}: ${RESTORE}`,
    DELETED_part: `Part Number '{key}' belongs to a part {phrase}: ${RESTORE}`,
    DELETED_transition: `The PN Level {display} was {phrase}: ${RESTORE}`,
    LIST_UNKNOWN: `{column} '{value}' is not in the list of substantiation types (${VALUE_LISTS}).`,
    LIST_UNKNOWN_LEAD: ' Not written on PN Level(s): ',
    LIST_KEEPS: `{column} '{value}' is not in the list of project types (${VALUE_LISTS}). {label} keeps '{current}'.`,
    LIST_FALLBACK: `{column} '{value}' is not in the list of project types (${VALUE_LISTS}). {label} gets '{resolved}'.`,
    PERSON_NONE: "{column} '{value}' matches no employee.",
    PERSON_MANY: "{column} '{value}' matches {count} employees.",
    PERSON_LEAD: ' No TQE assigned on PN Level(s): ',
    HELD_GAP: '{key} (tracker: {held}; file: {value})',
    LOOKUP_MISSING: "{fields} ignored: '{code}' is not in the catalogue of this tracker.",
    STORE_REFUSED: '{label} is not valid in the workbook ({problem}): the import does not change it.',
    NOT_CREATED: '{location}: {label}',
    TITLE_OK: 'PN Level Import Completed',
    TITLE_REJECTIONS: 'PN Level Import Completed with Rejections',
  },
};

export const importsFeature: ImportsFeature = { profiles: [watsProfile, eceProfile], estimates: [eceEstimate] };
