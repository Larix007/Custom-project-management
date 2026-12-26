// Currencies, Schedule views and baselines, and the technical tables of the
// workbook (inventory 02 § 4.8, § 4.10). The last four mirror what the kernel
// keeps itself (list values, settings, metadata, log): they are declared for the
// export contract and for reading a Tracker workbook, the application never
// writes them.
import type { EntityDef, FieldDef } from '../../../domain/model/schema';
import { code, codeId, date, int, list, memo, ref, refs, stamp, sys, text, user, yesNo } from '../fields';
import { PROJECT_ARCHIVE, table } from './shared';

/** A link to a record that may be gone since: kept as its id, never checked (historical link). */
const historicalId = (key: string, header: string, entity: string, required = false): FieldDef => ({
  key, label: header, kind: 'text', ...(required ? { required } : {}), readOnly: true,
  export: { column: header, type: 'id' }, options: { historicalLink: entity },
});

// Three capital letters; the rate is the number of units of the default currency
// for one unit, as exact decimal text; 1 for the default currency; empty = no rate.
export const currency: EntityDef = {
  key: 'currency',
  label: 'Currency',
  labelPlural: 'Currencies',
  ...table('tb_currencies', '_Currencies', 'code', 'Currency', { codePattern: '^[A-Z]{3}$' }),
  idSpec: { kind: 'code' },
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    codeId('Currency'),
    {
      key: 'rate', label: 'Rate', kind: 'text', export: { column: 'Rate', type: 'number' },
      options: { decimal: true, positive: true },
    },
    sys('updatedOn', 'Updated On'),
  ],
};

// A named view of a Schedule sheet, shared by the team. R-DAT-94: a name unique
// per sheet, case aside; "Standard" is reserved. Journaled like any table: the Tracker kept it
// out of its undo journal (R-DAT-31), a rule replaced here (docs/parite/remplacements.md).
export const scheduleView: EntityDef = {
  key: 'scheduleView',
  label: 'Schedule View',
  labelPlural: 'Schedule Views',
  ...table('tb_schedule_views', '_ScheduleViews', 'sequence', 'View ID', { reservedNames: ['Standard'] }),
  idSpec: { kind: 'sequence', prefix: 'VW-', pad: 2 },
  uniques: [{ name: 'view name on the sheet', fields: ['sheet', 'name'], scope: 'all' }],
  titleField: 'name',
  removal: 'hard',
  undo: true,
  class: 'system',
  fields: [
    sys('id', 'View ID'),
    list('sheet', 'Sheet', 'SCHEDULE_SHEET', { required: true }),
    text('name', 'View Name', { required: true, options: { maxLength: 60 } }),
    // Short codes of the fixed columns, in display order.
    text('fixedColumns', 'Fixed Columns', { options: { separator: '|' } }),
    list('mode', 'Mode', 'SCHEDULE_MODE', { emptyMeans: 'Dates' }),
    refs('hiddenStages', 'Hidden Stages', 'stage', ';', { onTargetRemoved: 'clear' }),
    int('freezeRow', 'Freeze Row'),
    int('freezeColumn', 'Freeze Column'),
    sys('updatedOn', 'Updated On'),
  ],
};

// A frozen version of the Schedule of a project: append only, never hidden by a
// deletion (R-DAT-37). Journaled, unlike in the Tracker (R-DAT-31 replaced). R-DAT-94: one version per project.
export const scheduleBaseline: EntityDef = {
  key: 'scheduleBaseline',
  label: 'Schedule Baseline',
  labelPlural: 'Schedule Baselines',
  ...table('tb_schedule_baselines', '_ScheduleBaselines', 'uuid', 'Baseline ID', { appendOnly: true }),
  uniques: [{ name: 'version of the project', fields: ['projectNumber', 'version'], scope: 'all' }],
  parent: { entity: 'project', field: 'project', cascade: false },
  titleField: 'versionName',
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Baseline ID'),
    // The project may have been deleted since.
    ref('project', 'Project ID', 'project', { onTargetRemoved: 'clear' }),
    // Its own copy: the link of last resort.
    code('projectNumber', 'Project Number', { required: true }),
    int('version', 'Version', { required: true, min: 1 }),
    text('versionName', 'Version Name', { required: true, options: { maxLength: 80 } }),
    stamp('takenOn', 'Taken On', { required: true }),
    user('takenBy', 'Taken By', { required: true }),
    // An employee (first and last name) or a typed name: not a key.
    text('approvedBy', 'Approved By', { required: true }),
    memo('reason', 'Reason', { required: true, options: { maxLength: 2000 } }),
    // R-DAT-100: F1- and eight hexadecimal digits.
    text('fingerprint', 'Fingerprint', { required: true }),
  ],
};

// An activity or a task as it was when the baseline was taken: `<Baseline ID>-NNNN`.
export const scheduleBaselineLine: EntityDef = {
  key: 'scheduleBaselineLine',
  label: 'Schedule Baseline Line',
  labelPlural: 'Schedule Baseline Dates',
  ...table('tb_schedule_baseline_dates', '_ScheduleBaselineDates', 'derived', 'Line ID', { appendOnly: true }),
  idSpec: { kind: 'derived', parentField: 'baseline', pad: 4 },
  parent: { entity: 'scheduleBaseline', field: 'baseline' },
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    sys('id', 'Line ID'),
    ref('baseline', 'Baseline ID', 'scheduleBaseline', { required: true, onTargetRemoved: 'cascade' }),
    historicalId('activityId', 'Activity ID', 'activity', true),
    // Empty = the line is the activity.
    historicalId('taskId', 'Task ID', 'task'),
    code('partNumber', 'Part Number'),
    // The name of the type on the day the baseline was taken.
    text('activityType', 'Activity Type', { required: true }),
    text('taskTitle', 'Task Title'),
    date('forecastedCompletionDate', 'Forecasted Completion Date'),
    date('completedOn', 'Completed On'),
    list('status', 'Status', 'WORK_STATUS'),
    code('projectNumber', 'Project Number', { required: true }),
    int('version', 'Version', { required: true }),
  ],
};

// Mirror of the kernel list values: the two lists a team edits (PROJECT_TYPE, SUBSTANTIATION_TYPE), first of the reading contract (R-DAT-89).
export const valueList: EntityDef = {
  key: 'valueList',
  label: 'List Value',
  labelPlural: 'Value Lists',
  ...table('tb_value_lists', '_ValueLists', 'none', undefined, { mirrors: '_listValue', contract: { lists: ['PROJECT_TYPE', 'SUBSTANTIATION_TYPE'] } }),
  uniques: [{ name: 'value of the list', fields: ['list', 'value'], scope: 'all' }],
  removal: 'hard',
  undo: true,
  class: 'system',
  fields: [
    text('list', 'List', { required: true, normalize: 'listKey' }),
    text('value', 'Value', { required: true, normalize: 'listKey' }),
    // Rewritten 10, 20, 30…
    int('sortOrder', 'Sort Order'),
    yesNo('isActive', 'Is Active', 'No', { emptyMeans: true }),
  ],
};

// Mirror of the kernel settings (keys Tracker_*, values as invariant text). R-DAT-93: a reader gets the currency of the rates only
// (Tracker_DocumentRoot has no meaning here: the files are in the library of the workspace). Journaled: a setting changed is undone like any gesture.
export const settingEntry: EntityDef = {
  key: 'settingEntry',
  label: 'Setting',
  labelPlural: 'Settings',
  ...table('tb_settings', '_Settings', 'code', 'Key', { mirrors: '_setting', contract: { keys: ['Tracker_DefaultCurrency'] } }),
  idSpec: { kind: 'code' },
  removal: 'hard',
  undo: true,
  class: 'system',
  fields: [codeId('Key', { normalize: 'none' }), text('value', 'Value')],
};

// Metadata of the workbook: schema_version, data_update_done, created_on… Technical counters, not gestures: out of the undo journal.
export const metaEntry: EntityDef = {
  key: 'metaEntry',
  label: 'Metadata',
  labelPlural: 'Metadata',
  ...table('tb_meta', '_Meta', 'code', 'Key', { mirrors: 'meta' }),
  idSpec: { kind: 'code' },
  removal: 'hard',
  undo: false,
  class: 'system',
  fields: [codeId('Key', { normalize: 'none' }), text('value', 'Value')],
};

// The log of the workbook: 500 rows at most, no key. A trace, not a gesture: out of the undo journal.
export const logEntry: EntityDef = {
  key: 'logEntry',
  label: 'Log Line',
  labelPlural: 'Log',
  ...table('tb_log', '_Log', 'none', undefined, { mirrors: 'log', maxRows: 500 }),
  removal: 'hard',
  undo: false,
  class: 'system',
  fields: [
    stamp('timestamp', 'Timestamp', { required: true }),
    text('level', 'Level', { required: true }),
    text('source', 'Source'),
    memo('message', 'Message'),
  ],
};
