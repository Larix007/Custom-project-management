// The project archives of the Tracker (Dom_Archive, Dat_Archive) and the
// take-over of a Tracker workbook (Set_Import): the format of the file, the
// statuses that close a project, the names the tables and the columns had
// under older schemas (Dat_Schema.Renames), the links rewritten by number.
import type { ArchiveFeature } from '../../../domain/archive/options';
import type { Rename } from '../../../domain/archive/format';
import type { WorkbookRepair } from '../../../domain/archive/repairs';
import { typeRenames } from '../seeds/esync';

const P = 'tb_projects';
const T = 'tb_transition';
const M = 'tb_milestone_template_milestones';

/** Dat_Schema.Renames: schema that renamed, table, column of today ("" for the table itself), former name. */
const RENAMES: [number, string, string, string][] = [
  [18, P, 'eCAR #', 'eCAR Number'], [18, P, 'Project IO # (Budget and Capital)', 'IO Number'],
  [18, P, 'Business Case #', 'BCM Number'], [18, P, 'MAM #', 'MAM Number'],
  [18, P, 'Project Start date (Handoff de WATS)', 'Project Start Date'], [3, P, 'Milestone Template', 'Gate Template'],
  [18, 'tb_parts', 'PN Description', 'Part Description'],
  [18, T, 'PN current supplier code', 'Actual Supplier Number'], [18, T, 'PN Current supplier name', 'Actual Supplier Name'],
  [18, T, 'PN VSM - USM (current)', 'Actual USM/VSM'], [18, T, 'PN Plant location (current)', 'Actual Plant'],
  [18, T, 'PN future Supplier code', 'Future Supplier Number'], [18, T, 'PN future supplier name', 'Future Supplier Name'],
  [18, T, 'PN VSM - USM (future)', 'Future USM/VSM'], [18, T, 'PN Plant location (future)', 'Future Plant'],
  [18, T, 'MA name', 'MA/ME'], [18, T, 'PCE name', 'PCE - Design'], [18, T, 'STO name', 'STO-PE'],
  [18, T, 'PN Comments', 'Comments'], [18, T, 'PN Purchase organisation', 'Purchase Organisation'],
  [18, T, 'PN NRE status (Payed)', 'NRE Payment Status'], [18, T, 'PN Actionnees', 'Action Owner'],
  [16, 'tb_activities', 'Start Date', 'Request Date'],
  [3, 'tb_milestone_templates', '', 'tb_gate_templates'], [3, M, '', 'tb_gate_template_gates'],
  [3, M, 'Milestone ID', 'Gate ID'], [3, M, 'Milestone Name', 'Gate Name'],
];

export const archiveRenames: Rename[] = RENAMES.map(([schema, table, column, former]) => ({ schema, table, column, former }));

const V1_OLD_WARNING = 'WARNING: this v1 file still carries the activity groups: it was not rebuilt since v1 B-238. '
  + 'For an exact copy, open it in the v1, run Setup > Maintenance > Rebuild Workbook, save, and import again.';

const side = (role: 'CURRENT' | 'FUTURE', at: 'current' | 'future'): { role: string; fields: Record<string, string>; amounts: string[]; byNumber: { field: string; column: string; targetField: string } } => ({
  role,
  fields: {
    supplierNumber: `${at}SupplierNumber`, supplierName: `${at}SupplierName`, supplier: `${at}Supplier`, materialSupplyMode: `${at}SupplyMode`,
    unitCost: `${at}UnitCost`, nre: `${at}Nre`, plant: `${at}Plant`,
  },
  amounts: ['unitCost', 'nre'],
  byNumber: { field: 'supplier', column: `${at}SupplierNumber`, targetField: 'number' },
});

const SUPPLIER_SIDES = {
  entity: 'transition', lines: { entity: 'sourcing', parent: 'transition', role: 'role', currency: { field: 'currency', value: 'USD' } },
  sides: [side('CURRENT', 'current'), side('FUTURE', 'future')],
};

/** Set_Repair.ReplayV1Migrations, pass by pass (the catalogue passes and the data updates are the seeds and the upgrades of this pack). */
const V1_REPAIRS: WorkbookRepair[] = [
  // B-193: the Part Number of a PN Level and of an activity is read through its part here; the keys that cite it follow.
  {
    kind: 'lostZeros', id: 'partNumbers', target: { entity: 'part', field: 'number' },
    holders: [
      { entity: 'transition', copy: 'partNumber', link: 'part', scope: 'projectNumber', healthy: true },
      { entity: 'activity', copy: 'partNumber', link: 'transition', scope: 'projectNumber' },
    ],
    keys: [
      { entity: 'budgetEntry', field: 'transition' }, { entity: 'budgetEntry', field: 'activityKey' }, { entity: 'assignment', field: 'transition' },
      { entity: 'actualCorrection', field: 'transitionKey' }, { entity: 'actualCorrection', field: 'activityKey' },
    ],
  },
  // B-095, then the facade the Schedule reads (SyncSupplierFacades): the fourteen supplier columns of a PN Level become its sourcing lines.
  { kind: 'sideLines', id: 'sourcing', ...SUPPLIER_SIDES },
  { kind: 'fill', id: 'sourcingCurrency', entity: 'sourcing', field: 'currency', value: 'USD' },
  { kind: 'sideColumns', id: 'supplierFacade', ...SUPPLIER_SIDES },
  { kind: 'fill', id: 'budgetCurrency', entity: 'project', field: 'budgetCurrency', value: 'USD' },
  { kind: 'fill', id: 'listActive', entity: 'valueList', field: 'isActive', value: true },
  { kind: 'fill', id: 'typeActive', entity: 'activityType', field: 'isActive', value: true },
  { kind: 'fill', id: 'milestoneTemplate', entity: 'project', field: 'milestoneTemplate', value: 'DEFAULT', ifRecord: { entity: 'milestoneTemplate', id: 'DEFAULT' } },
  // Set_Catalog.SeedAll, which Set_Import runs after the replay: the delivered types the file lacks (never a second type of one
  // name, V-247), the catalogue chained once (B-203, the flag of the file), tied orders separated (B-244), the delivered roles.
  { kind: 'deliver', id: 'types', entity: 'activityType', uniqueName: 'name', without: ['predecessors'] },
  { kind: 'chain', id: 'predecessors', entity: 'activityType', field: 'predecessors', order: 'sortOrder', parallel: 'parallelWithPrevious', flag: 'Tracker_PredecessorsSeeded' },
  { kind: 'renumber', id: 'typeOrders', entity: 'activityType', field: 'sortOrder', step: 10 },
  { kind: 'deliver', id: 'roles', entity: 'role' },
];

export const archiveFeature: ArchiveFeature = {
  format: 'tracker-project-archive',
  formatLabel: 'a Tracker project archive',
  product: 'add-in',
  // The schema of the data workbook this pack describes (TRACKER_SCHEMA_VERSION).
  schemaVersion: 23,
  numberField: 'number',
  nameField: 'name',
  statusField: 'status',
  // R-IMP-81 (Dom_Archive.IsArchivableStatus).
  statuses: ['COMPLETED', 'COMPLETE', 'CANCELLED', 'CANCELED'],
  // C-IMP-51.
  filterBeyond: 15,
  renames: archiveRenames,
  // R-DAT-07: the natural keys PROJECT|PART and PROJECT|PART||TYPE.
  keys: {
    'PROJECT|PART': ['projectNumber', 'partNumber'],
    'PROJECT|PART||TYPE': ['projectNumber', 'partNumber', '', 'type:name'],
  },
  // Dat_ArchiveLinks: an archive keeps the ids of the tracker it came from.
  relink: [
    // R-DAT-49 (Dat_Archive.MissingParts): the PN Levels of an archive come back even when their part is gone from the tracker.
    // Here a PN Level always names a part: the part is created with the import, under its number, to be completed.
    { entity: 'part', numberField: 'number', refuseDeleted: true, create: { description: '(created by Import Archive)' } },
    { entity: 'supplier', numberField: 'number' },
    { entity: 'employee', numberField: 'number' },
  ],
  // R-IMP-88: an archive older than schema 17 has no Forecasted Total Cost: the estimate, never below 0.
  upgrades: [{ below: 17, entity: 'activity', field: 'forecastedTotalCost', from: 'estimatedCost', floor: 0 }],
  // R-IMP-88, R-DAT-48 (V-256, Dom_StartDate.ConvertRow): before schema 19 the Start Date was typed; an open activity
  // with an end keeps it through its Lead Time (end - start), a Lead Time already typed that disagrees is kept.
  spans: [{
    below: 19, entity: 'activity', field: 'leadTime', start: 'startDate', end: 'forecastedCompletionDate',
    fallback: { via: 'type', field: 'defaultLeadTime' }, closed: { field: 'status', role: 'closed' }, max: 36500,
  }],
  // R-IMP-80, R-DAT-84: the names eleven types carried before the revised eSync list.
  aliases: { activityType: Object.fromEntries(typeRenames.map((rename) => [rename.from, rename.to])) },
  aliasKeys: { 'budgetEntry.activityKey': 'activityType', 'actualCorrection.activityKey': 'activityType' },
  // R-IMP-92..94 (Set_Import).
  workbook: {
    markers: ['tb_projects', 'tb_parts'],
    settingPrefix: 'Tracker_',
    chunked: ['Tracker_ScheduleFixedColumns'],
    keyPrefixes: { tb_milestone_templates: 'TPL-', tb_phase_templates: 'PTPL-', tb_schedule_views: 'VW-' },
    refused: {
      tb_log: 'the log of the former workbook stays in it',
      tb_schedule_matrix: 'a view, rebuilt from the activities',
      tb_activity_groups: 'the activity groups were removed by the v1 (B-238)',
    },
    // Set_Import.CheckV1Age: a v1 file never rebuilt since the groups were removed is imported as it is, with a warning.
    warnings: [
      { table: 'tb_activity_groups', text: V1_OLD_WARNING },
      { table: 'tb_activity_types', column: 'Activity Group Code', text: V1_OLD_WARNING },
    ],
    schema: { table: 'tb_meta', key: 'schema_version' },
    // R-IMP-94 (Set_Repair.ReplayV1Migrations): the one-off v1 migrations a not-quite-current v1 file may still need, in its order.
    repairs: V1_REPAIRS,
  },
};

/** The exact wording of the Tracker for its archives and for the import of a Tracker v1 file. */
export const archiveLabels: Record<string, string> = {
  'archive.place': 'tracker',
  'archive.question': 'Archive {projects} project(s)?\n\nEach project is written to its own file, handed to you as a download.\n\nThen, only if every file was written and checked, the projects LEAVE the tracker with everything that depends on them: {rows} row(s) in all (PN Levels, activities, tasks, budget, purchase orders, document references and quotes, assignments, sourcing, ECE rows, baselines), deleted rows included. Power BI no longer sees them. The document files stay where they are.\n\nSetup > Referentials > Import Archive... brings a project back.',
  'archive.import.question': 'Import the project {project} from {file}?\n\n{rows} row(s) in {tables} table(s) come back into the tracker, with their own ids.',
  'archive.note.unknownColumns': 'Columns of the archive this tracker does not have, ignored:',
  'archive.note.missing': '{entities} the archive names that this tracker does not hold: {list}. The rows come back without that link (they keep nothing of it: add it to the reference lists, then link it).',
  // Set_ArchiveImport.PlanImport ("Parts the PN Levels name that this tracker does not hold: ..."): the import goes on; here the parts are created with it.
  'archive.note.brought': 'Parts the PN Levels name that this tracker does not hold: {list}. They are created with this import (Part Number only: complete them in Setup > Referentials > Parts); Undo takes them back with the project.',
  // Kept for a pack option that does not let a part be created.
  'refusal.ARCHIVE_MISSING_TARGETS': 'PN Levels of this archive name parts this tracker does not hold: {list}. Create the part(s) {list} first (Setup > Referentials > Parts, New or Paste a list...), then import again.',
  'refusal.ARCHIVE_NEWER_SCHEMA': 'This archive comes from a newer tracker (schema {file}) than this add-in knows (schema {app}): update the add-in, then import it again.',
  'refusal.ARCHIVE_PROJECT_DELETED': 'The project {number} is already in this tracker, deleted: restore it with Setup > Referentials > Restore Deleted... instead (a project is never imported twice).',
  'refusal.ARCHIVE_PROJECT_PRESENT': 'The project {number} (or its Project ID) is already in this tracker: a project is never imported twice. Archive the one in the tracker first if this file must replace it.',
  'refusal.ARCHIVE_DELETED_TARGETS': 'PN Levels of this archive use parts deleted in this tracker: {list}. Restore the part(s) {list} first (Setup > Referentials > Restore Deleted...), then import again.',
  'refusal.WORKBOOK_NOT_FORMER': '{file} is not a Tracker v1 file: it holds neither a tb_projects nor a tb_parts table.',
  'workbook.title': 'Import Tracker v1',
  // Set_Repair.ReplayV1Migrations: the lines of its report, word for word.
  'workbook.repair.partNumbers': 'Part numbers: {transition} transition(s) and {activity} activity(ies) get their leading zero back; {keys} key(s) follow (B-193).',
  'workbook.repair.partNumbers.ambiguous': '  {count} key(s) left as they are: the same number without its zero also names another part of the project.',
  'workbook.repair.sourcing': 'tb_sourcing: {count} sourcing row(s) taken over from {rows} transition(s) (B-095).',
  'workbook.repair.supplierFacade': 'tb_transition: the supplier fields of {count} transition(s) rebuilt from their sourcing lines (the Schedule reads them).',
  'workbook.repair.sourcingCurrency': 'tb_sourcing: {count} sourcing row(s) set to USD (default currency, B-097).',
  'workbook.repair.budgetCurrency': 'tb_projects: {count} project(s) get the budget currency USD (B-159).',
  'workbook.repair.listActive': "tb_value_lists: column 'Is Active' set, {count} value(s) marked active (B-246).",
  'workbook.repair.typeActive': "tb_activity_types: column 'Is Active' set, {count} blank activity type(s) marked active (a blank reads active).",
  'workbook.repair.milestoneTemplate': 'tb_projects: {count} project(s) get the Milestone template DEFAULT (B-220).',
  // Set_Catalog.SeedAll: its report, line by line.
  'workbook.repair.types': 'Activity type catalogue: {count} type(s) added.',
  'workbook.repair.predecessors': 'Activity type catalogue: {count} predecessor link(s) written (B-203).',
  'workbook.repair.typeOrders': 'Activity type catalogue: {count} activity type(s) shared their order with another one. The catalogue is renumbered 10, 20, 30... in the order shown, which does not change (B-244).',
  'workbook.repair.roles': 'Roles: {count} role(s) added.',
  'archive.command.workbook': 'Import Tracker v1…',
  'workbook.report': 'Tracker v1 imported into: {file}',
  'workbook.absent': 'Table(s) absent from the v1 file, left empty: {tables}',
  'workbook.unknownTable': 'v1 table {table} not imported: {reason}.',
  'workbook.unknownReason': 'unknown to the v2 schema',
  'workbook.unknownColumns': '{table}: v1 column(s) not imported (unknown to the v2 schema): {columns}.',
  'workbook.settings': 'Settings: {count} copied to tb_settings ({names}).',
  'workbook.noSettings': 'Settings: the v1 file holds no Tracker_* setting; the defaults apply.',
};
