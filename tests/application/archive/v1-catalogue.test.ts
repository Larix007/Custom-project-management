// R-IMP-94: after the v1 migrations, Set_Import runs Set_Catalog.SeedAll on the copy: the delivered activity types and
// roles the v1 catalogue lacks are added (never a second type of one name, V-247), the catalogue is chained once
// (B-203), tied orders are separated (B-244). The unit rules are those of Tst_Setup (TestChain, TestOrders).
import { describe, expect, it } from 'vitest';
import { planWorkbook, workbookReport, workbookTables } from '../../../src/application/archive/workbook';
import type { WorkbookContent } from '../../../src/application/ports/attachments';
import { chainedPredecessors, hasTiedOrders, orderPositions } from '../../../src/domain/archive/repairs';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';

const ids = (): (() => string) => { let n = 0; return () => `new-${++n}`; };
const TYPES = ['Activity Type Code', 'Activity Type Name', 'Level', 'Is Active', 'Sort Order', 'Parallel With Previous', 'Predecessors'];
const BASE = [
  { name: 'tb_projects', headers: ['Project ID', 'Project Number', 'Project Name', 'Budget Currency'], rows: [['p-1', 'P100', 'Alpha', 'USD']] },
  { name: 'tb_parts', headers: ['Part ID', 'Part Number'], rows: [['a-1', '0332417130']] },
];
const delivered = trackerPack.seeds.activityType as { id: string; name: string }[];

async function takeOver(content: WorkbookContent) {
  const ws = await openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-12-01T08:00:00.000Z', user: () => 'Ana' });
  const planned = planWorkbook(ws, content, 'v1.xlsm', ids());
  if (!planned.ok) throw new Error(planned.refusal.message);
  const report = workbookReport(ws, planned.value).split('\n');
  const tables = workbookTables(ws, planned.value, ws.store.exportTables(), ids());
  ws.store.load(tables, ws.store.metaEntries());
  const type = (id: string) => ws.store.table('activityType').get(id);
  return { ws, report, tables, type };
}

describe('Import Tracker v1: the delivered catalogue seeded on the copy (Set_Catalog.SeedAll)', () => {
  it('R-IMP-94 (Tst_Setup.TestChain: Set_Rules.ChainedPredecessors) the first has none, each follows the one above, a parallel one takes the predecessors of the one above', () => {
    expect(chainedPredecessors(['A', 'B', 'C'])).toEqual([[], ['A'], ['B']]);
    expect(chainedPredecessors(['A', 'B', 'C', 'D'], [false, false, true, false])).toEqual([[], ['A'], ['A'], ['B', 'C']]);
    // The flag of the first row is ignored.
    expect(chainedPredecessors(['A', 'B'], [true, false])).toEqual([[], ['A']]);
  });

  it('R-IMP-94 (Tst_Setup.TestOrders: Set_Rules.HasTiedOrders, OrderPositions) a tie is found across writings, blanks are no tie; the order is stable, blanks last', () => {
    expect(hasTiedOrders([10, 20, 20])).toBe(true);
    expect(hasTiedOrders([10, '10'])).toBe(true);
    expect(hasTiedOrders([10, 20, null, undefined])).toBe(false);
    expect(orderPositions([30, 10, null, 20, 10])).toEqual([1, 4, 3, 0, 2]);
  });

  it('R-IMP-94 (SeedActivityTypes, V-247; ChainPredecessors, B-203) the delivered types the v1 catalogue lacks are added, except one whose name another type bears; then every blank link follows the type above', async () => {
    const [first, second] = [delivered[0]!, delivered[1]!];
    const content: WorkbookContent = {
      tables: [...BASE, { name: 'tb_activity_types', headers: TYPES, rows: [
        // Before every delivered type; a type of the v1 that bears the name of the second delivered one, under its own code.
        ['OLD_ONE', 'Old one', 'TRANSITION', true, 1, '', ''],
        ['OLD_TWO', second.name.toUpperCase(), 'TRANSITION', true, 2, '', ''],
        // Runs beside the type above it; its own link was typed: it is kept.
        ['OLD_SIDE', 'Old side', 'TRANSITION', true, 3, 'Yes', ''],
        ['OLD_KEPT', 'Old kept', 'TRANSITION', true, 4, '', 'OLD_ONE'],
      ] }],
      names: {},
    };
    const { report, tables, type, ws } = await takeOver(content);
    const added = delivered.length - 1;
    expect(report).toContain(`Activity type catalogue: ${added} type(s) added.`);
    expect(type(second.id)).toBeUndefined();
    expect(type(first.id)).toMatchObject({ name: first.name });
    expect(tables.activityType).toHaveLength(4 + added);
    // OLD_ONE starts the chain; OLD_TWO follows it; OLD_SIDE takes the predecessors of OLD_TWO; the typed link stays; the first delivered type follows the last v1 one.
    expect(['OLD_ONE', 'OLD_TWO', 'OLD_SIDE', 'OLD_KEPT'].map((id) => type(id)!.predecessors ?? [])).toEqual([[], ['OLD_ONE'], ['OLD_ONE'], ['OLD_ONE']]);
    const firstDelivered = [...delivered].sort((a, b) => (a as unknown as { sortOrder: number }).sortOrder - (b as unknown as { sortOrder: number }).sortOrder).find((seed) => seed.id !== second.id)!;
    expect(type(firstDelivered.id)!.predecessors).toEqual(['OLD_KEPT']);
    expect(report).toContain(`Activity type catalogue: ${2 + added} predecessor link(s) written (B-203).`);
    // Done once: the file now says so, and a link removed on purpose afterwards never comes back.
    expect(ws.settings.get('Tracker_PredecessorsSeeded', false)).toBe(true);
    expect(report.some((line) => line.includes('B-244'))).toBe(false);
  });

  it('R-IMP-94 (ChainPredecessors: the flag of the file; SeparateTiedOrders, B-244) a file already chained keeps its blank links; two types of one order make the catalogue renumbered 10, 20, 30... in the order shown', async () => {
    const content: WorkbookContent = {
      tables: [...BASE, { name: 'tb_activity_types', headers: TYPES, rows: [
        ...delivered.map((seed, index) => [seed.id, seed.name, 'TRANSITION', true, 1000 + index, '', '']),
        ['OLD_B', 'Old b', 'TRANSITION', true, 20, '', ''],
        ['OLD_A', 'Old a', 'TRANSITION', true, 20, '', ''],
        ['OLD_C', 'Old c', 'TRANSITION', true, 5, '', ''],
      ] }],
      names: { Tracker_PredecessorsSeeded: 'True' },
    };
    const { report, type } = await takeOver(content);
    expect(report.some((line) => line.includes('type(s) added') || line.includes('B-203'))).toBe(false);
    expect(['OLD_A', 'OLD_B', 'OLD_C'].map((id) => type(id)!.predecessors ?? [])).toEqual([[], [], []]);
    const count = delivered.length + 3;
    expect(report).toContain(`Activity type catalogue: ${count} activity type(s) shared their order with another one. The catalogue is renumbered 10, 20, 30... in the order shown, which does not change (B-244).`);
    // The order shown does not change: OLD_C (5), then the tie in the order of the table (OLD_B before OLD_A), then the delivered ones.
    expect(['OLD_C', 'OLD_B', 'OLD_A', delivered[0]!.id].map((id) => type(id)!.sortOrder)).toEqual([10, 20, 30, 40]);
  });

  it('R-IMP-94 (SeedRoles) the delivered roles the v1 lacks are added by their code; a file without a catalogue of its own keeps the delivered one and says nothing', async () => {
    const roles = trackerPack.seeds.role as { code: string }[];
    const withRoles: WorkbookContent = { tables: [...BASE, { name: 'tb_roles', headers: ['Role ID', 'Role Code', 'Role Name', 'Role Scope', 'Is Active', 'Sort Order'], rows: [['r-1', roles[0]!.code.toLowerCase(), 'Mine', 'BOTH', true, 1], ['r-2', 'OWN', 'Own role', 'PROJECT', true, 2]] }], names: {} };
    const first = await takeOver(withRoles);
    expect(first.report).toContain(`Roles: ${roles.length - 1} role(s) added.`);
    expect(first.tables.role).toHaveLength(roles.length + 1);
    // The role of the file that bears a delivered code, whatever its case, is kept as the file holds it.
    expect(first.tables.role!.filter((rec) => String(rec.code).toUpperCase() === roles[0]!.code.toUpperCase()).map((rec) => [rec.id, rec.name])).toEqual([['r-1', 'Mine']]);
    expect(first.tables.role!.find((rec) => rec.code === roles[1]!.code)).toMatchObject({ isActive: true });
    const second = await takeOver({ tables: BASE, names: {} });
    expect(second.report.filter((line) => /catalogue|Roles:/.test(line))).toEqual([]);
    expect(second.tables.activityType).toHaveLength(delivered.length);
    expect(second.type(delivered[1]!.id)!.predecessors).toEqual((delivered[1] as unknown as { predecessors: string[] }).predecessors);
  });
});
