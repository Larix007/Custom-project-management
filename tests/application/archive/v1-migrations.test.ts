// R-IMP-94: the one-off v1 migrations a not-quite-current Tracker v1 file may still need, replayed when the file is
// taken over, pass by pass as Set_Repair.ReplayV1Migrations does (called by Set_Import after the copy), with the
// lines of its report word for word. The unit rules are those of Tst_Core / Tst_Setup (Dom_Text.IsLostLeadingZero,
// Set_Rules.RepointKeyPrefix), ported with their cases.
import { describe, expect, it } from 'vitest';
import { planWorkbook, workbookReport, workbookTables } from '../../../src/application/archive/workbook';
import type { WorkbookContent } from '../../../src/application/ports/attachments';
import { isLostLeadingZero, repointKeyPrefix, scopedKey } from '../../../src/domain/archive/repairs';
import { effective } from '../../../src/domain/data/effective';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';

const open = () => openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-12-01T08:00:00.000Z', user: () => 'Ana' });
const ids = (): (() => string) => { let n = 0; return () => `new-${++n}`; };
/** The seven supplier columns one side of a PN Level carried in the v1 (Set_Repair.LegacyColumns), under their v1 headers. */
const SIDE = (side: string): string[] => [`${side} Supplier Number`, `${side} Supplier Name`, `${side} Supplier ID`, `${side} USM/VSM`, `${side} Cost (USD)`, `${side} NRE (USD)`, `${side} Plant`];
const NONE = ['', '', '', '', '', '', ''];

/** A v1 file that never went through the last v1 Rebuild Workbook: every pass has something to do. */
const OLD: WorkbookContent = {
  tables: [
    { name: 'tb_projects', headers: ['Project ID', 'Project Number', 'Project Name', 'Project Status', 'Budget Currency', 'Gate Template'], rows: [
      ['p-1', 'P100', 'Alpha', 'IN_PROGRESS', '', ''],
      ['p-2', 'P200', 'Beta', 'IN_PROGRESS', 'CAD', 'TPL-02'],
    ] },
    { name: 'tb_gate_templates', headers: ['Template ID', 'Template Name'], rows: [['DEFAULT', 'Default'], ['TPL-02', 'Other']] },
    { name: 'tb_parts', headers: ['Part ID', 'Part Number'], rows: [['a-1', '0332417130'], ['a-2', '332417130'], ['a-3', '0555']] },
    { name: 'tb_suppliers', headers: ['Supplier ID', 'Supplier Number', 'Supplier Name'], rows: [['s-1', '100200', 'Acme'], ['s-2', '300400', 'Globex']] },
    { name: 'tb_transition', headers: ['Transition ID', 'Project ID', 'Part ID', 'Project Number', 'Part Number', ...SIDE('Actual'), ...SIDE('Future')], rows: [
      // Both sides say something, no line yet: a CURRENT and a FUTURE line.
      ['x-1', 'p-1', 'a-1', 'P100', 332417130, '100200', 'Acme', 'S-1', 'USM', 12.5, 300, 'Plant A', '300400', 'Globex', '', 'VSM', 11, '', 'Plant B'],
      // A healthy twin: the part 332417130 of the same project (the key P100|332417130 is ambiguous).
      ['x-2', 'p-1', 'a-2', 'P100', '332417130', ...NONE, ...NONE],
      // The future side alone.
      ['x-3', 'p-2', 'a-3', 'P200', 555, ...NONE, '', 'Initech', '', '', '', '', ''],
      // Already has a line: none is created, its old cells are emptied and read again from the line.
      ['x-4', 'p-2', 'a-1', 'P200', '332417130', '100200', 'Acme', 's-1', '', 7, '', '', ...NONE],
    ] },
    { name: 'tb_sourcing', headers: ['Sourcing ID', 'Transition ID', 'Sourcing Role', 'Supplier ID', 'Unit Cost', 'Plant', 'Currency'], rows: [
      ['l-1', 'x-4', 'FUTURE', 's-2', 9, 'Plant C', ''],
      ['l-2', 'x-4', 'FUTURE', 's-1', 8, 'Plant D', 'CAD'],
    ] },
    { name: 'tb_activity_types', headers: ['Activity Type Code', 'Activity Type Name', 'Level', 'Is Active'], rows: [['OLD_ONE', 'Old one', 'TRANSITION', ''], ['OFF_ONE', 'Off one', 'TRANSITION', false]] },
    { name: 'tb_activities', headers: ['Activity ID', 'Project ID', 'Part ID', 'Project Number', 'Part Number', 'Activity Type', 'Status'], rows: [
      ['act-1', 'p-2', 'a-3', 'P200', 555, 'OLD_ONE', 'OPEN'],
      ['act-2', 'p-2', 'a-1', 'P200', '0332417130', 'OLD_ONE', 'OPEN'],
    ] },
    { name: 'tb_budget_entries', headers: ['Budget Entry ID', 'Project ID', 'Project Number', 'Entry Type', 'Budget Type', 'Period Month', 'Amount', 'Transition Key', 'Activity Key', 'Source Type'], rows: [
      ['b-1', 'p-1', 'P100', 'ACTUAL', 'OPEX', '2026-01-01T00:00:00', 100, 'P100|332417130', 'P100|332417130||Old one', 'MANUAL'],
      ['b-2', 'p-2', 'P200', 'ACTUAL', 'OPEX', '2026-01-01T00:00:00', 50, 'p200|555', 'P200|555||Old one', 'MANUAL'],
      ['b-3', 'p-2', 'P200', 'ACTUAL', 'OPEX', '2026-02-01T00:00:00', 60, 'P200|332417130', '', 'MANUAL'],
    ] },
    { name: 'tb_value_lists', headers: ['List', 'Value', 'Sort Order', 'Is Active'], rows: [['PROJECT_STATUS', 'PARKED', 99, ''], ['PROJECT_STATUS', 'ON_HOLD', 15, 'No']] },
  ],
  names: {},
};

async function takeOver(content: WorkbookContent) {
  const ws = await open();
  const planned = planWorkbook(ws, content, 'v1.xlsm', ids());
  if (!planned.ok) throw new Error(planned.refusal.message);
  const report = workbookReport(ws, planned.value).split('\n');
  const tables = workbookTables(ws, planned.value, ws.store.exportTables(), ids());
  ws.store.load(tables, ws.store.metaEntries());
  const read = (entity: string, id: string, field: string): unknown => {
    const rec = ws.store.table(entity).get(id);
    return rec ? effective(ws.store, ws.settings, entity, rec, field) ?? null : undefined;
  };
  return { ws, report, tables, read };
}

describe('Import Tracker v1: the v1 migrations replayed on the copy (Set_Repair.ReplayV1Migrations)', () => {
  it('R-IMP-94 (Tst_Core: Dom_Text.IsLostLeadingZero) a number is the part number without its zero only when it is digits and the part starts with 0', () => {
    expect(isLostLeadingZero('332417130', '0332417130')).toBe(true);
    expect(isLostLeadingZero('332417130', '332417130')).toBe(false);
    expect(isLostLeadingZero('A32', '0A32')).toBe(false);
    expect(isLostLeadingZero('', '0332417130')).toBe(false);
  });

  it('R-IMP-94 (Tst_Setup: Set_Rules.RepointKeyPrefix) a key that cites a repaired PN Level moves onto its new key; any other stays', () => {
    const empty = new Map<string, string>();
    expect(repointKeyPrefix('RSG1|332417130', empty)).toBe('RSG1|332417130');
    const moved = new Map([[scopedKey('rsg1', '332417130'), scopedKey('RSG1', '0332417130')]]);
    expect(repointKeyPrefix('rsg1|332417130', moved)).toBe('RSG1|0332417130');
    expect(repointKeyPrefix('RSG1|332417130||FAIR', moved)).toBe('RSG1|0332417130||FAIR');
    expect(repointKeyPrefix('RSG2|332417130', moved)).toBe('RSG2|332417130');
    expect(repointKeyPrefix('RSG1', moved)).toBe('RSG1');
  });

  it('R-IMP-94 B-193 part numbers get their leading zero back from the Part ID, and the keys that cite the PN Level follow; an ambiguous key stays', async () => {
    const { report, read, ws } = await takeOver(OLD);
    // x-1, x-3, x-4 lost their zero; act-1 too (act-2 kept it). Three keys follow: both keys of b-2 and the key of b-3.
    expect(report).toContain('Part numbers: 3 transition(s) and 1 activity(ies) get their leading zero back; 3 key(s) follow (B-193).');
    expect(report).toContain('  1 key(s) left as they are: the same number without its zero also names another part of the project.');
    // The Part Number is read through the part: the number as typed in tb_parts.
    expect(['x-1', 'x-2', 'x-3', 'x-4'].map((id) => read('transition', id, 'partNumber'))).toEqual(['0332417130', '332417130', '0555', '0332417130']);
    expect(['act-1', 'act-2'].map((id) => [read('activity', id, 'transition'), read('activity', id, 'partNumber')])).toEqual([['x-3', '0555'], ['x-4', '0332417130']]);
    // The budget rows find their PN Level again; the ambiguous key keeps naming the healthy twin.
    expect(['b-1', 'b-2', 'b-3'].map((id) => read('budgetEntry', id, 'transition'))).toEqual(['x-2', 'x-3', 'x-4']);
    expect(['b-1', 'b-2'].map((id) => ws.store.table('budgetEntry').get(id)!.activityKey)).toEqual(['P100|332417130||Old one', 'P200|0555||OLDONE']);
    expect(report.some((line) => line.includes('link(s) of tb_budget_entries name a record'))).toBe(false);
  });

  it('R-IMP-94 B-095 the supplier columns of a PN Level without line become its CURRENT and FUTURE sourcing lines, in USD; one that has lines gets none', async () => {
    const { report, read, ws } = await takeOver(OLD);
    // x-1 gives two lines, x-3 one; x-4 already had lines: it counts among the transitions taken over, without a new line.
    expect(report).toContain('tb_sourcing: 3 sourcing row(s) taken over from 3 transition(s) (B-095).');
    const lines = ws.store.table('sourcing').all().map((rec) => [rec.transition, rec.role, rec.supplier ?? null, rec.materialSupplyMode ?? null, rec.unitCost ?? null, rec.nre ?? null, rec.plant ?? null, rec.currency]);
    expect(lines).toEqual([
      ['x-4', 'FUTURE', 's-2', null, 900, null, 'Plant C', 'USD'],
      ['x-4', 'FUTURE', 's-1', null, 800, null, 'Plant D', 'CAD'],
      // The Supplier ID is lower-cased as the v1 keeps its ids; a side that names its supplier by number alone finds it in tb_suppliers.
      ['x-1', 'CURRENT', 's-1', 'USM', 1250, 30000, 'Plant A', 'USD'],
      ['x-1', 'FUTURE', 's-2', 'VSM', 1100, null, 'Plant B', 'USD'],
      ['x-3', 'FUTURE', null, null, null, null, null, 'USD'],
    ]);
    // A name the suppliers do not hold cannot be kept by a line that only names a supplier: said, never silent.
    expect(report).toContain('  1 of them name a record the file does not hold: left without that link.');
    // B-097: the line of the file without currency counts in USD.
    expect(report).toContain('tb_sourcing: 1 sourcing row(s) set to USD (default currency, B-097).');
    // SyncSupplierFacades: every PN Level with a line reads its supplier columns from its first CURRENT and FUTURE lines.
    expect(report).toContain('tb_transition: the supplier fields of 3 transition(s) rebuilt from their sourcing lines (the Schedule reads them).');
    const facade = (id: string) => ['currentSupplierNumber', 'currentSupplierName', 'currentSupplyMode', 'currentUnitCost', 'currentNre', 'currentPlant', 'futureSupplierNumber', 'futureUnitCost', 'futurePlant'].map((field) => read('transition', id, field));
    expect(facade('x-1')).toEqual(['100200', 'Acme', 'USM', 1250, 30000, 'Plant A', '300400', 1100, 'Plant B']);
    // x-4: its old current cells are emptied (it has no CURRENT line); the future side is its first FUTURE line.
    expect(facade('x-4')).toEqual([null, null, null, null, null, null, '300400', 900, 'Plant C']);
    expect(facade('x-2')).toEqual([null, null, null, null, null, null, null, null, null]);
    expect([read('transition', 'x-1', 'currentSupplier'), read('transition', 'x-4', 'futureSupplier')]).toEqual(['s-1', 's-2']);
  });

  it('R-IMP-94 B-159 B-246 B-220 the blanks of an old file get what they read: budget currency USD, Is Active, the DEFAULT Milestone Template when the file holds it', async () => {
    const { report, tables } = await takeOver(OLD);
    expect(report).toContain('tb_projects: 1 project(s) get the budget currency USD (B-159).');
    expect(report).toContain("tb_value_lists: column 'Is Active' set, 1 value(s) marked active (B-246).");
    expect(report).toContain("tb_activity_types: column 'Is Active' set, 1 blank activity type(s) marked active (a blank reads active).");
    expect(report).toContain('tb_projects: 1 project(s) get the Milestone template DEFAULT (B-220).');
    expect(tables.project!.map((rec) => [rec.id, rec.budgetCurrency, rec.milestoneTemplate])).toEqual([['p-1', 'USD', 'DEFAULT'], ['p-2', 'CAD', 'TPL-02']]);
    expect(tables.activityType!.filter((rec) => ['OLD_ONE', 'OFF_ONE'].includes(rec.id)).map((rec) => rec.isActive)).toEqual([true, false]);
    const statuses = tables._listValue!.filter((rec) => rec.list === 'PROJECT_STATUS');
    expect(['PARKED', 'ON_HOLD'].map((value) => statuses.find((rec) => rec.value === value)!.active)).toEqual([true, false]);
    // The lines come in the order of ReplayV1Migrations.
    const at = (start: string): number => report.findIndex((line) => line.startsWith(start));
    const order = ['Part numbers:', 'tb_sourcing: 3 sourcing row(s) taken over', 'tb_sourcing: 1 sourcing row(s) set to USD', 'tb_transition: the supplier fields', 'tb_projects: 1 project(s) get the budget currency', 'tb_value_lists: column', 'tb_activity_types: column', 'tb_projects: 1 project(s) get the Milestone template'].map(at);
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('R-IMP-94 B-220 without the DEFAULT template in the file no project receives it; a v1 file rebuilt by the last v1 needs no pass: every one is silent', async () => {
    const noDefault: WorkbookContent = { ...OLD, tables: OLD.tables.map((table) => (table.name === 'tb_gate_templates' ? { ...table, rows: [['TPL-02', 'Other']] } : table)) };
    const first = await takeOver(noDefault);
    expect(first.report.some((line) => line.includes('Milestone template DEFAULT'))).toBe(false);
    expect(first.tables.project!.map((rec) => rec.milestoneTemplate ?? null)).toEqual([null, 'TPL-02']);

    const current: WorkbookContent = {
      tables: [
        { name: 'tb_projects', headers: ['Project ID', 'Project Number', 'Project Name', 'Budget Currency', 'Milestone Template'], rows: [['p-1', 'P100', 'Alpha', 'USD', 'DEFAULT']] },
        { name: 'tb_milestone_templates', headers: ['Template ID', 'Template Name'], rows: [['DEFAULT', 'Default']] },
        { name: 'tb_parts', headers: ['Part ID', 'Part Number'], rows: [['a-1', '0332417130']] },
        { name: 'tb_transition', headers: ['Transition ID', 'Project ID', 'Part ID', 'Project Number', 'Part Number'], rows: [['x-1', 'p-1', 'a-1', 'P100', '0332417130']] },
        { name: 'tb_budget_entries', headers: ['Budget Entry ID', 'Project ID', 'Entry Type', 'Budget Type', 'Period Month', 'Amount', 'Transition Key'], rows: [['b-1', 'p-1', 'ACTUAL', 'OPEX', '2026-01-01T00:00:00', 100, 'P100|0332417130']] },
      ],
      names: {},
    };
    const second = await takeOver(current);
    expect(second.report.filter((line) => /B-\d{3}|rebuilt from their sourcing lines|a blank reads active/.test(line))).toEqual([]);
    expect(second.read('budgetEntry', 'b-1', 'transition')).toBe('x-1');
  });
});
