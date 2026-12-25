// The take-over of a workbook of the former application (Set_Import): its
// tables read by their name and their column headers into an empty workspace,
// with the report of what was read, skipped and refused.
import { describe, expect, it } from 'vitest';
import { planWorkbook, settingsOf, workbookEntities, workbookReport, workbookTables } from '../../../src/application/archive/workbook';
import type { WorkbookContent } from '../../../src/application/ports/attachments';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';

const open = () => openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-12-01T08:00:00.000Z', user: () => 'Ana' });
const ids = (): (() => string) => { let n = 0; return () => `new-${++n}`; };

const CONTENT: WorkbookContent = {
  tables: [
    { name: 'tb_projects', headers: ['Project ID', 'Project Number', 'Project Name', 'Project Status', 'Project Start date (Handoff de WATS)', 'Old Column'], rows: [
      ['p-1', 'P100', 'Alpha', 'IN_PROGRESS', '2025-03-04T00:00:00', 'x'],
      ['p-2', 'P200', 'Beta', 'COMPLETED', 46000, ''],
    ] },
    { name: 'tb_parts', headers: ['Part ID', 'Part Number', 'Description'], rows: [['a-1', '0332417130', 'Bracket']] },
    { name: 'tb_transition', headers: ['Transition ID', 'Project ID', 'Part ID', 'Project Number', 'Part Number', 'Deleted On', 'Deleted By'], rows: [
      ['x-1', 'p-1', 'a-1', 'P100', '0332417130', '', ''],
      ['x-2', 'p-2', 'a-1', 'P200', '0332417130', '2025-06-01T09:00:00', 'Bob'],
    ] },
    { name: 'tb_milestone_templates', headers: ['Template ID', 'Template Name'], rows: [['TPL-03', 'Standard'], ['', 'Light']] },
    { name: 'tb_log', headers: ['When', 'What'], rows: [['2025-01-01', 'x']] },
    { name: 'tb_unknown', headers: ['A'], rows: [['1']] },
    { name: 'tb_value_lists', headers: ['List', 'Value', 'Sort Order', 'Is Active'], rows: [['PROJECT_STATUS', 'ON_HOLD', 15, 'No'], ['PROJECT_STATUS', 'PARKED', 99, 'Yes']] },
  ],
  names: { Tracker_DefaultCurrency: 'EUR', Tracker_ScheduleFixedColumns: 'Part Number;', Tracker_ScheduleFixedColumns_2: 'Description', Other_Name: 'x' },
};

describe('Import Tracker v1 (Set_Import)', () => {
  it('R-IMP-92 F-IMP-24: the 37 tables of the pack are read by name; a file without tb_projects nor tb_parts is refused', async () => {
    const ws = await open();
    expect(workbookEntities(ws)).toHaveLength(37);
    const refused = planWorkbook(ws, { tables: [{ name: 'Sheet1', headers: ['A'], rows: [] }], names: {} }, 'book.xlsx', ids());
    expect(refused.ok ? '' : refused.refusal.message).toBe('book.xlsx is not a Tracker v1 file: it holds neither a tb_projects nor a tb_parts table.\n\nNothing was imported.');
  });

  it('R-IMP-92: a tracker that already holds work data is refused, with the tables that hold some', async () => {
    const ws = await open();
    ws.store.tx({ label: 'x' }, (w) => w.insert('project', { number: 'P1', name: 'Here' }));
    const refused = planWorkbook(ws, CONTENT, 'v1.xlsm', ids());
    expect(refused.ok).toBe(false);
    expect(refused.ok ? '' : refused.refusal.code).toBe('WORKBOOK_NOT_EMPTY');
    expect(refused.ok ? '' : refused.refusal.message).toContain('tb_projects (1)');
  });

  it('R-IMP-93 R-IMP-94 C-IMP-54 C-IMP-57: rows keep their ids, stamps and deletion marks; missing keys are generated; the report says what was read, skipped and refused', async () => {
    const ws = await open();
    const planned = planWorkbook(ws, CONTENT, 'v1.xlsm', ids());
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    const report = workbookReport(ws, planned.value);
    expect(report.split('\n')[0]).toBe('Tracker v1 imported into: v1.xlsm');
    expect(report).toContain('tb_projects: 2 row(s).');
    expect(report).toContain('tb_projects: v1 column(s) not imported (unknown to the v2 schema): Old Column.');
    expect(report).toContain('tb_milestone_templates: 1 key(s) generated for the rows that had none.');
    expect(report).toContain('v1 table tb_log not imported: the log of the former workbook stays in it.');
    expect(report).toContain('v1 table tb_unknown not imported: unknown to the v2 schema.');
    expect(report).toContain('Table(s) absent from the v1 file, left empty:');
    // C-IMP-57: a line of the report names 12 tables at most, then counts the others.
    const absent = report.split('\n').find((line) => line.startsWith('Table(s) absent from the v1 file'))!;
    expect(absent.slice(absent.indexOf(':') + 1).split(' ... and ')[0]!.split(',')).toHaveLength(12);
    expect(absent).toMatch(/ \.\.\. and \d+ other\(s\)\.$/);
    expect(report).toContain('Settings: 2 copied to tb_settings (Tracker_DefaultCurrency, Tracker_ScheduleFixedColumns).');
    expect(planned.value.question).toContain('v1.xlsm');

    const tables = workbookTables(ws, planned.value, ws.store.exportTables(), ids());
    const projectDef = ws.store.entityDef('project')!;
    const startField = projectDef.fields.find((field) => field.export?.column === 'Project Start date (Handoff de WATS)')!.key;
    // A date is read from its text or from the serial number Excel keeps (46000 is 2025-12-09).
    expect(tables.project!.map((rec) => [rec.id, rec.number, rec.status, rec[startField]])).toEqual([['p-1', 'P100', 'IN_PROGRESS', '2025-03-04'], ['p-2', 'P200', 'COMPLETED', '2025-12-09']]);
    expect(tables.project![0]).toMatchObject({ createdBy: 'Ana', createdOn: '2026-12-01T08:00:00.000Z', _v: 1 });
    expect(tables.transition!.map((rec) => [rec.id, rec.project, rec.part, rec._deletedBy ?? ''])).toEqual([['x-1', 'p-1', 'a-1', ''], ['x-2', 'p-2', 'a-1', 'Bob']]);
    // C-IMP-54: the batch of a row the file holds deleted is the moment of its deletion.
    expect(tables.transition![1]!._deletedBatch).toBe(`takeover:${Date.UTC(2025, 5, 1, 9, 0, 0)}`);
    expect(tables.milestoneTemplate!.map((rec) => rec.id)).toEqual(['TPL-03', 'TPL-04']);
    // The settings of the hidden names and the value lists follow the file.
    const settings = Object.fromEntries(tables._setting!.map((rec) => [rec.key, rec.value]));
    expect(settings.Tracker_ScheduleFixedColumns).toBe('Part Number;Description');
    const statuses = tables._listValue!.filter((rec) => rec.list === 'PROJECT_STATUS');
    expect(statuses.find((rec) => rec.value === 'ON_HOLD')).toMatchObject({ active: false, sort: 15 });
    expect(statuses.find((rec) => rec.value === 'PARKED')).toMatchObject({ active: true, sort: 99 });

    // Loaded, the workspace reads them as its own.
    ws.store.load(tables, ws.store.metaEntries());
    expect(ws.store.table('project').count()).toBe(2);
    expect(ws.store.table('transition').count()).toBe(1);
    expect(ws.store.table('transition').count({ includeDeleted: true })).toBe(2);
    // What the workbook held deleted is offered by Restore Deleted (F-IMP-23).
    expect(ws.store.restoreCandidates().map((candidate) => [candidate.entity, candidate.id, candidate.deletedBy])).toEqual([['transition', 'x-2', 'Bob']]);
  });

  it('F-DAT-26 R-IMP-94 R-DAT-61 R-DAT-48: the activities of a v1 file name their type by its code or by its name; their Forecasted Cost starts at the estimate and a Start Date typed is kept through the Lead Time (FillInitialCosts, TranslateV1StartDates)', async () => {
    const ws = await open();
    const type = ws.store.table('activityType').all().find((rec) => rec.level !== 'PROJECT' && typeof rec.defaultLeadTime === 'number')!;
    const content: WorkbookContent = {
      ...CONTENT,
      tables: [...CONTENT.tables, {
        name: 'tb_activities',
        headers: ['Activity ID', 'Project Number', 'Part Number', 'Activity Type', 'Status', 'Estimated Cost', 'Start Date', 'Forecasted Completion Date', 'Lead Time'],
        rows: [
          ['act-1', 'P100', '0332417130', type.id, 'IN_PROGRESS', 1200, '2026-03-01T00:00:00', '2026-03-11T00:00:00', ''],
          ['act-2', 'P100', '', String(type.name).toUpperCase(), 'COMPLETED', '', '2026-01-05T00:00:00', '2026-02-01T00:00:00', ''],
        ],
      }],
    };
    const planned = planWorkbook(ws, content, 'v1.xlsm', ids());
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    const rows = planned.value.tables.find((table) => table.def.key === 'activity')!.rows.map((row) => row.rec);
    // R-DAT-61: the code first, the name next, spaces and case aside.
    expect(rows.map((rec) => rec.type)).toEqual([type.id, type.id]);
    // The open activity keeps its Start Date: its Lead Time becomes end - start; the closed one is left as it is.
    expect(rows.map((rec) => rec.leadTime ?? null)).toEqual([10, null]);
    expect(rows[0]!.forecastedTotalCost).toBe(rows[0]!.estimatedCost);
    const report = workbookReport(ws, planned.value);
    expect(report).toContain('1 row(s) of tb_activities written under an older version: Lead Time set to the days between Start Date and Forecasted Completion Date, so that each keeps its Start Date.');
    expect(report).toContain('row(s) of tb_activities written under an older version: Forecasted Total Cost taken from Estimated Cost.');
  });

  it('R-IMP-93: a v1 file that still carries the activity groups is imported as it is, with a warning said once', async () => {
    const ws = await open();
    const old: WorkbookContent = { ...CONTENT, tables: [
      ...CONTENT.tables,
      { name: 'tb_activity_groups', headers: ['Activity Group Code'], rows: [['G1']] },
      { name: 'tb_activity_types', headers: ['Activity Type Code', 'Activity Type', 'Activity Group Code'], rows: [['OLD_TYPE', 'Old type', 'G1']] },
    ] };
    const warning = 'WARNING: this v1 file still carries the activity groups: it was not rebuilt since v1 B-238. '
      + 'For an exact copy, open it in the v1, run Setup > Maintenance > Rebuild Workbook, save, and import again.';
    const planned = planWorkbook(ws, old, 'old.xlsm', ids());
    expect(planned.ok && planned.value.lines.filter((line) => line === warning)).toHaveLength(1);
    const recent = planWorkbook(ws, CONTENT, 'v1.xlsm', ids());
    expect(recent.ok && recent.value.lines.some((line) => line.startsWith('WARNING'))).toBe(false);
  });

  it('R-IMP-94 C-IMP-57: the settings of a workbook are its names of the prefix, a long one rejoined from its numbered pieces', () => {
    expect(settingsOf('Tracker_', ['Tracker_Long'], { Tracker_A: '1', Tracker_Long: 'ab', Tracker_Long_2: 'cd', Tracker_Long_3: 'ef', tracker_b: '2', Other: 'x' }))
      .toEqual({ Tracker_A: '1', Tracker_Long: 'abcdef', tracker_b: '2' });
    expect(settingsOf(undefined, [], { Tracker_A: '1' })).toEqual({});
  });
});
