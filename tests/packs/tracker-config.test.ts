// The configuration the Tracker pack delivers (inventory 09, constants): its
// lists, settings, separators and catalogue as DATA of the pack, and the
// rules the kernel applies to them on a real workspace.
import { describe, expect, it } from 'vitest';
import { createRecord, deleteRecords, updateRecord } from '../../src/application/records/actions';
import { ROLE_ROWS } from '../../src/application/guide/suppliers';
import { effective } from '../../src/domain/data/effective';
import { parseBool } from '../../src/domain/util/text';
import { formGroups } from '../../src/ui/kit/form/model';
import { workspaceLayout } from '../../src/domain/config/form-layout';
import { CLOSED_LEVEL_STATUSES, guideFeature, MISSING_WORD, SUBSTANTIATION_SENTENCES } from '../../src/packs/tracker/features/guide';
import { trackerDemo } from '../../src/packs/tracker/features/shell-demo';
import { trackerFixture } from '../application/work/support';
import { entity, field, list, pack, seed, values } from './tracker-helpers';

const setting = (key: string) => pack.settings.find((def) => def.key === key)!;
const trackerDefault = (key: string): unknown => (setting(key).options as { tracker: { default: unknown } }).tracker.default;

describe('the closed lists of the Tracker (C-CFG-02, C-CFG-04..09)', () => {
  it('delivers the Substantiation Types, and leaves two lists open to the user (C-CFG-02, C-CFG-03)', () => {
    expect(values('SUBSTANTIATION_TYPE')).toEqual(['CR', 'CRAM', 'MD-CRAM', 'QS', 'MID-TRACK', 'REMOVED', 'REJECT', 'LLS-NPI-MRP']);
    expect([list('PROJECT_TYPE').label, list('SUBSTANTIATION_TYPE').label]).toEqual(['Project Types', 'Substantiation Types']);
    expect(pack.lists.filter((def) => def.locked !== true).map((def) => def.id).sort()).toEqual(['PROJECT_TYPE', 'SUBSTANTIATION_TYPE']);
  });

  it('delivers the statuses and phases with their defaults (C-CFG-04, C-CFG-05, C-CFG-06, C-CFG-07, C-CFG-08)', () => {
    expect(values('PROJECT_STATUS')).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);
    expect(values('PROJECT_PHASE')).toEqual(['INITIATING', 'DEFINING', 'PLANNING', 'LAUNCHING', 'EXECUTING', 'CLOSING']);
    expect(values('GWT_GATE_STATUS')).toEqual(['NOT_STARTED', 'IN_PROGRESS', 'PASSED', 'ON_HOLD']);
    expect(values('WORK_STATUS')).toEqual(['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
    expect(values('RECORD_STATUS')).toEqual(['Active', 'Inactive']);
    expect([field('project', 'status').emptyMeans, field('project', 'phase').emptyMeans, field('project', 'gwtGateStatus').emptyMeans]).toEqual(['ACTIVE', 'INITIATING', 'NOT_STARTED']);
  });

  it('names the two levels Project and PN Level, and "no stage" NONE / (none) (C-CFG-09, C-CFG-14)', () => {
    expect(list('LEVEL').values.map((value) => [value.value, value.label])).toEqual([['PROJECT', 'Project'], ['TRANSITION', 'PN Level']]);
    expect(entity('stage').options).toMatchObject({ none: 'NONE', noneLabel: '(none)' });
  });

  it('keeps the separators and the reading of booleans of the data (C-CFG-23, C-CFG-56)', () => {
    expect(entity('activityType').options).toMatchObject({ predecessorSeparator: ';', taskSeparator: '|' });
    for (const yes of ['TRUE', '1', 'Yes', 'Vrai', 'Oui']) expect(parseBool(yes)).toBe(true);
    for (const no of ['FALSE', '0', 'No', 'Faux', 'Non']) expect(parseBool(no)).toBe(false);
  });

  it('holds the sourcing roles and the words of the guide (C-CFG-57, C-CFG-46, C-CFG-47, C-CFG-48)', () => {
    expect(values('SOURCING_ROLE')).toEqual(['CURRENT', 'FUTURE']);
    expect(ROLE_ROWS).toBe(3);
    expect(MISSING_WORD).toBe('Missing');
    expect(CLOSED_LEVEL_STATUSES).toEqual(['COMPLETED', 'COMPLETE', 'CANCELLED', 'CANCELED']);
  });
});

describe('the settings of the Tracker (F-CFG-23, F-CFG-24, C-CFG-26..35)', () => {
  it('delivers Log the timings and the two variance alerts with their defaults, editable in the settings (F-CFG-23, C-CFG-26, C-CFG-27, C-CFG-28)', () => {
    expect([trackerDefault('Tracker_Perf'), trackerDefault('Tracker_VarianceAlertAmount'), trackerDefault('Tracker_VarianceAlertPercent')]).toEqual([false, 30000, 10]);
    expect([setting('Tracker_VarianceAlertAmount').kind, setting('Tracker_VarianceAlertPercent').kind, setting('Tracker_Perf').kind]).toEqual(['money', 'percent', 'bool']);
  });

  it('delivers one header colour per family of columns, #305496 for each (F-CFG-24, C-CFG-29, C-CFG-30)', () => {
    const families = ['Project', 'Part', 'Transition', 'Supplier', 'Computed'];
    expect(pack.settings.filter((def) => def.key.startsWith('Tracker_ScheduleColor_')).map((def) => def.key.replace('Tracker_ScheduleColor_', ''))).toEqual(families);
    for (const family of families) {
      expect([setting(`Tracker_ScheduleColor_${family}`).kind, trackerDefault(`Tracker_ScheduleColor_${family}`)]).toEqual(['color', 9851952]);
    }
    // 9851952 is the colour #305496 written as Excel does (blue, green, red).
    expect([9851952 & 0xff, (9851952 >> 8) & 0xff, (9851952 >> 16) & 0xff]).toEqual([0x30, 0x54, 0x96]);
  });

  it('keeps the internal settings with their defaults and the Tracker_ prefix (C-CFG-31, C-CFG-32, C-CFG-33, C-CFG-34, C-CFG-35, C-CFG-37)', () => {
    expect([trackerDefault('Tracker_PredecessorsSeeded'), trackerDefault('Tracker_DeveloperMode'), trackerDefault('Tracker_BudgetProject'), trackerDefault('Tracker_DefaultCurrency'), trackerDefault('Tracker_DocumentRoot')])
      .toEqual([false, false, '', 'USD', null]);
    expect(pack.settings.filter((def) => def.options?.tracker !== undefined).every((def) => def.key.startsWith('Tracker_'))).toBe(true);
  });

  it('keeps the settings of the views with their defaults (C-CFG-36)', () => {
    for (const key of ['ScheduleFixedColumns', 'ProjectScheduleFixedColumns', 'ScheduleHiddenStages', 'ProjectScheduleHiddenStages', 'ScheduleView', 'ProjectScheduleView']) {
      expect([key, trackerDefault(`Tracker_${key}`) ?? '']).toEqual([key, '']);
    }
    for (const key of ['ScheduleDeadlineMode', 'ScheduleCommentsMode', 'ScheduleTasksMode', 'ScheduleLeadTimeMode', 'ScheduleForecastCostMode']) {
      expect([key, trackerDefault(`Tracker_${key}`)]).toEqual([key, false]);
    }
  });
});

describe('the delivered catalogue (F-CFG-22, C-CFG-11, C-CFG-12, C-CFG-13, C-CFG-15)', () => {
  it('seeds 76 Activity Types, 23 roles and the five stages with their colours (C-CFG-11, C-CFG-12, C-CFG-13)', () => {
    expect([seed('activityType').length, seed('role').length]).toEqual([76, 23]);
    expect(seed('stage').map((row) => [row.id, row.name, row.color])).toEqual([
      ['S01', 'Sourcing Strategy', '#1f2a44'], ['S02', 'Project Launch', '#22a7d6'], ['S04', 'Development', '#f2c500'],
      ['S05', 'Substantiation', '#9b3f73'], ['S06', 'Project Take over', '#3dbf9a'],
    ]);
  });

  it('gives a new stage the first free id from S07, never a delivered one (R-CFG-27, C-CFG-15, F-CFG-15)', async () => {
    const { ws } = await trackerFixture();
    const made = createRecord(ws.store, 'stage', { name: 'Ramp-up', color: '#112233' });
    expect(made.ok && made.value.id).toBe('S07');
    // R-CFG-27 (Dom_Rules.StageProblem): a stage always has its colour.
    const next = createRecord(ws.store, 'stage', { name: 'Closure', color: '#445566' });
    expect(next.ok && next.value.id).toBe('S08');
    expect(entity('stage').idSpec).toEqual({ kind: 'sequence', prefix: 'S', pad: 2, floor: 7 });
  });

  it('accepts a lead time of 9 digits at most, a whole number of days (C-CFG-22)', async () => {
    const { ws, partTypes } = await trackerFixture();
    expect(updateRecord(ws.store, 'activityType', partTypes[0]!.id, { defaultLeadTime: 999_999_999 }).ok).toBe(true);
    expect(updateRecord(ws.store, 'activityType', partTypes[0]!.id, { defaultLeadTime: -1 }).ok).toBe(false);
    expect(field('activityType', 'defaultLeadTime')).toMatchObject({ kind: 'integer', min: 0 });
  });
});

describe('the project, its numbers and its cascade (F-CFG-02, F-CFG-03, R-CFG-03, R-CFG-04, R-CFG-06)', () => {
  it('requires a number and a name, and starts a project with the defaults of the Tracker (F-CFG-02, R-CFG-04)', async () => {
    const { ws } = await trackerFixture();
    expect(createRecord(ws.store, 'project', { name: 'No number' }).ok).toBe(false);
    expect(createRecord(ws.store, 'project', { number: 'P-300' }).ok).toBe(false);
    const made = createRecord(ws.store, 'project', { number: 'P-300', name: 'Gamma' });
    expect(made.ok).toBe(true);
    const def = ws.store.entityDef('project')!;
    const read = (key: string): unknown => (made.ok ? made.value[key] : undefined) ?? def.fields.find((candidate) => candidate.key === key)?.emptyMeans;
    expect([read('status'), read('phase'), read('gwtGateStatus')]).toEqual(['ACTIVE', 'INITIATING', 'NOT_STARTED']);
    expect(createRecord(ws.store, 'project', { number: 'P-301', name: 'Delta', status: 'SLEEPING' }).ok).toBe(false);
  });

  it('refuses a second project, part or supplier of the same number, case aside (R-CFG-03)', async () => {
    const { ws } = await trackerFixture();
    expect(createRecord(ws.store, 'project', { number: 'p-100', name: 'Twin' }).ok).toBe(false);
    expect(createRecord(ws.store, 'part', { number: '0332417130', description: 'Twin' }).ok).toBe(false);
    expect(createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' }).ok).toBe(true);
    expect(createRecord(ws.store, 'supplier', { number: 's-1', name: 'Other' }).ok).toBe(false);
  });

  it('copies the new name of a project on its PN Levels and activities (R-CFG-06)', async () => {
    const { ws, project, x1, activity, partTypes } = await trackerFixture();
    const item = activity({ transition: x1.id, type: partTypes[0]!.id });
    expect(updateRecord(ws.store, 'project', project.id, { name: 'Alpha Two' }).ok).toBe(true);
    // The name is read through the project (never a stale copy): every PN Level and activity shows the new one.
    expect(effective(ws.store, ws.settings, 'transition', ws.store.table('transition').get(x1.id)!, 'projectName')).toBe('Alpha Two');
    expect(effective(ws.store, ws.settings, 'activity', ws.store.table('activity').get(item.id)!, 'projectName')).toBe('Alpha Two');
  });

  it('deletes a project with its PN Levels and activities, and one undo brings all back (F-CFG-03)', async () => {
    const { ws, project, x1, x2, activity, partTypes } = await trackerFixture();
    const item = activity({ transition: x1.id, type: partTypes[0]!.id });
    const before = ws.store.undoStack().length;
    expect(deleteRecords(ws.store, 'project', [project.id]).ok).toBe(true);
    expect([project.id, x1.id, x2.id].map((id, index) => ws.store.isHidden(index === 0 ? 'project' : 'transition', id))).toEqual([true, true, true]);
    expect(ws.store.isHidden('activity', item.id)).toBe(true);
    expect(ws.store.undoStack().length).toBe(before + 1);
    ws.store.undo();
    expect(ws.store.isHidden('transition', x1.id) || ws.store.isHidden('activity', item.id)).toBe(false);
  });
});

describe('the PN Level Fields view (F-SCH-39)', () => {
  it('lays the typed fields of a PN Level out in the groups of the view, after the general fields (F-SCH-39)', () => {
    const def = entity('transition');
    const groups = formGroups(def, 'edit', workspaceLayout(def));
    const captions = (keys: readonly string[]): string[] => keys.map((key) => field('transition', key).label);
    expect(groups.map((group) => group.key).filter((key) => key !== '' && key !== 'ece' && key !== 'supplier')).toEqual([
      'Identification', 'Team and status', 'Numbers', 'RFA and QN', 'Quantities', 'Current supplier', 'Future supplier', 'PPAP and tooling', 'Raw material', 'Comments',
    ]);
    const of = (key: string): string[] => groups.find((group) => group.key === key)!.fields.map((item) => item.field.label);
    expect(of('Identification')).toEqual(['PN Engine Model', 'Project Space', 'ECE #', 'PN NHA', 'PN Purchase organisation']);
    expect(of('Team and status')).toEqual(['PN Status (DVP/CR/CRAM)', 'MA name', 'PCE name', 'STO name', 'PN Actionnees']);
    expect(of('Numbers')).toEqual(['NNPO #', 'PN NNPO Date', 'DVPM / CRAM / CR #', 'PN Shopping cart #']);
    expect(of('RFA and QN')).toEqual(['PN RFA #', 'PN RFA Status', 'PN QN #', 'PN QN # Status']);
    expect(of('Quantities')).toEqual(['Development part QTY', 'Contingency part QTY']);
    expect(of('Current supplier')).toEqual(['PN Current supplier name', 'PN current supplier code', 'PN VSM - USM (current)', 'PN Plant location (current)', 'Current Supplier Coverage End Date']);
    expect(of('Future supplier')).toEqual(['PN future supplier name', 'PN future Supplier code', 'PN VSM - USM (future)', 'PN Plant location (future)']);
    // Grey boxes are read only: the suppliers come from the Sourcing list.
    expect(groups.find((group) => group.key === 'Future supplier')!.fields.every((item) => item.locked)).toBe(true);
    expect(of('Comments')).toEqual(captions(['comments']));
    // The general fields keep the head of the form.
    expect(groups[0]!.key).toBe('');
  });
});

describe('the demonstration data (F-CFG-40, C-CFG-53)', () => {
  it('delivers 2 projects, 4 parts, 3 suppliers, 4 PN Levels with their sourcing lines, 3 employees and 12 activities, a cost on two (F-CFG-40, C-CFG-53)', () => {
    const count = (key: string): number => trackerDemo.records.filter((record) => record.entity === key).length;
    expect([count('project'), count('part'), count('supplier'), count('transition'), count('employee'), count('activity')]).toEqual([2, 4, 3, 4, 3, 12]);
    expect(count('sourcing')).toBe(8);
    expect(trackerDemo.records.filter((record) => record.entity === 'activity' && record.values.forecastedTotalCost !== undefined)).toHaveLength(2);
    expect(trackerDemo.warning).toBe('The names and numbers are fictitious: use it to try things, never as a working file.');
  });
});

describe('the help of the Substantiation Types and the name of the file (C-CFG-44, C-CFG-38)', () => {
  it('says in the PN Levels step what each delivered type receives, in the order of the list (C-CFG-44)', () => {
    expect(SUBSTANTIATION_SENTENCES.map(([type]) => type)).toEqual(values('SUBSTANTIATION_TYPE'));
    const help = String(guideFeature.steps.find((step) => step.id === 'levels')!.help).split('\n');
    expect(help[0]).toBe('Substantiation Types:');
    expect(help[1]).toBe('CR - full substantiation at the new supplier: development, the substantiation tests, FAIR and takeover');
    expect(help[3]).toBe('MD-CRAM - reduced substantiation: development, a side-by-side test, FAIR and takeover');
    expect(help[4]).toBe('QS - takeover without new substantiation tests: development checks, PPAP, takeover and the buyer checklist');
    expect([help[5], help[8]]).toEqual(['MID-TRACK - no activities of its own: the common activities only', 'LLS-NPI-MRP - no activities of its own: the common activities only']);
    expect([help[6], help[7]]).toEqual(['REMOVED - the part is taken out of the transfer: the common activities only', 'REJECT - the transfer of this part is refused: the common activities only']);
    expect(help[9]).toBe('(blank) - not sure? The common activities only; set the type later.');
  });

  it('names a workspace file "<name>-Tracker", "New" when it has no name yet (C-CFG-38)', () => {
    expect((pack.features?.shell as { files: Record<string, string> }).files).toMatchObject({ suffix: '-Tracker', blank: 'New' });
  });
});
