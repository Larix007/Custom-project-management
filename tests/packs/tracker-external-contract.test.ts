// The external reading contract of a Tracker workspace (inventory 02, section
// M): what a reporting tool reads. Oracle: docs/integration-pipeline.md of the
// Tracker (§1 the rules of the file, §4 what is not ingested, §5 loading
// order, exclusion of deleted rows, recommended checks) and schema/tables.yaml.
import { describe, expect, it } from 'vitest';
import { setDefaultCurrency, setRate } from '../../src/application/budget/currencies';
import { dataExtract, exportData } from '../../src/application/tables/contract';
import { contractChecks, contractEntities, contractRows, loadOrder, loadRanks } from '../../src/domain/data/contract';
import type { Rec } from '../../src/domain/model/records';
import { takeBaseline } from '../../src/application/planning/baselines';
import { trackerFixture, type TrackerFixture } from '../application/work/support';
import contractJson from './tracker-contract.json';
import { pack } from './tracker-helpers';

const contract = contractJson as unknown as { tables: { name: string; columns: [string, string][] }[] };

// docs/integration-pipeline.md §5: the four loading steps (referenced tables first).
const STEPS = [
  ['tb_value_lists', 'tb_project_stages', 'tb_milestone_templates', 'tb_phase_templates', 'tb_reference_types', 'tb_roles', 'tb_employees', 'tb_suppliers', 'tb_parts', 'tb_projects'],
  ['tb_activity_types', 'tb_milestone_template_milestones', 'tb_phase_template_items', 'tb_ece_activity_map', 'tb_transition', 'tb_part_demand', 'tb_baseline_versions'],
  ['tb_quotes', 'tb_activities', 'tb_purchase_orders', 'tb_schedule_baselines'],
  ['tb_sourcing', 'tb_tasks', 'tb_po_lines', 'tb_budget_entries', 'tb_external_refs', 'tb_ece', 'tb_assignments', 'tb_schedule_baseline_dates'],
];
const TECHNICAL = ['tb_settings', 'tb_meta', 'tb_log', 'tb_schedule_views'];

const table = (fx: TrackerFixture, name: string) => dataExtract(fx.ws, 'Team A').tables.find((candidate) => candidate.name === name)!;
const column = (fx: TrackerFixture, name: string, header: string): unknown[] => {
  const found = table(fx, name);
  return found.rows.map((row) => row[found.headers.indexOf(header)]);
};

describe('external reading contract (Power BI / ETL)', () => {
  it('F-DAT-24, R-DAT-87 every business table is found by its name and its columns by their headers, with their types; one extract per workspace', async () => {
    const fx = await trackerFixture();
    const extract = dataExtract(fx.ws, 'Team A');
    expect(extract).toMatchObject({ format: 'jalons-data', mode: 'snapshot', source: 'Team A', extractedOn: '2027-01-15T10:00:00.000Z', schemaVersion: 1 });
    // The business tables of the contract: the 37 tables less three technical ones; tb_settings is there for one row (R-DAT-93).
    // Corrected: the value lists were left out, while docs/integration-pipeline.md §3 and §5 load them first.
    const names = extract.tables.map((found) => found.name);
    const expected = contract.tables.map((found) => found.name).filter((name) => !TECHNICAL.includes(name) || name === 'tb_settings');
    expect([...names].sort()).toEqual([...expected].sort());
    expect(names).toHaveLength(34);
    // Headers in the order of the contract, each with its type.
    for (const found of extract.tables) {
      const oracle = contract.tables.find((candidate) => candidate.name === found.name)!;
      expect(found.headers, found.name).toEqual(oracle.columns.map(([header]) => header));
      expect(found.types, found.name).toEqual(oracle.columns.map(([, type]) => type));
    }
    // An empty table is given with its headers and no row (no insertion row to skip).
    expect(table(fx, 'tb_quotes').rows).toEqual([]);
    // Codes stay texts with their zeros, ids are lower case, an empty amount is null and never 0.
    expect(column(fx, 'tb_parts', 'Part Number')).toContain('0332417130');
    expect(column(fx, 'tb_projects', 'Project ID')).toEqual([fx.project.id.toLowerCase()]);
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id, estimatedCost: 123456, forecastedCompletionDate: '2027-03-01' });
    fx.activity({ transition: fx.x2.id, type: fx.partTypes[0]!.id });
    expect(column(fx, 'tb_activities', 'Estimated Cost')).toEqual([1234.56, null]);
    // Corrected with the closing lot: a new activity is written with a Forecasted Cost of 0 (Sch_Activities.AddRowWith, R-SCH-87).
    expect(column(fx, 'tb_activities', 'Forecasted Total Cost')).toEqual([1234.56, 0]);
    expect(column(fx, 'tb_activities', 'Forecasted Completion Date')).toEqual(['2027-03-01', null]);
    // The copies of the contract are computed at the export: nothing of them is stored.
    expect(fx.get('activity', a.id).projectNumber ?? '').toBe('');
    expect(column(fx, 'tb_activities', 'Project Number')).toEqual(['P-100', 'P-100']);
    expect(column(fx, 'tb_activities', 'Part Number')[0]).toBe('0332417130');
  });

  it('R-DAT-89 loading order: a table comes after every table it references; a full snapshot per file', async () => {
    const ranks = loadRanks(pack.entities);
    const byName = new Map(contractEntities(pack.entities).map((def) => [def.exportTable!, def] as const));
    const rank = (name: string): number => ranks.get(byName.get(name)!.key)!;
    // The first step of the Tracker references nothing but itself.
    for (const name of STEPS[0]!.filter((candidate) => byName.has(candidate))) {
      const refs = byName.get(name)!.fields.filter((field) => field.export && field.ref && field.ref !== byName.get(name)!.key).map((field) => field.ref);
      for (const ref of refs) expect(ranks.get(ref!) ?? 0, `${name} -> ${ref}`).toBeLessThan(rank(name));
    }
    // Each table of a later step comes after the tables of the step before that it references.
    const ordered = loadOrder(pack.entities).map((def) => def.exportTable!);
    for (const def of contractEntities(pack.entities)) {
      for (const field of def.fields) {
        const target = field.export && field.ref && field.ref !== def.key ? pack.entities.find((candidate) => candidate.key === field.ref) : undefined;
        if (target?.exportTable && ordered.includes(target.exportTable)) expect(ordered.indexOf(target.exportTable), `${def.exportTable}.${field.label}`).toBeLessThan(ordered.indexOf(def.exportTable!));
      }
    }
    // The order of the four steps of the Tracker is kept: no table of a step comes before one of an earlier step it depends on.
    expect(rank('tb_transition')).toBeGreaterThan(rank('tb_projects'));
    expect(rank('tb_activities')).toBeGreaterThan(rank('tb_transition'));
    expect(rank('tb_tasks')).toBeGreaterThan(rank('tb_activities'));
    expect(rank('tb_po_lines')).toBeGreaterThan(rank('tb_purchase_orders'));
    expect(rank('tb_schedule_baseline_dates')).toBeGreaterThan(rank('tb_schedule_baselines'));
    expect(STEPS.flat().filter((name) => name !== 'tb_value_lists').every((name) => byName.has(name))).toBe(true);
    const fx = await trackerFixture();
    expect(dataExtract(fx.ws, 'Team A').tables.map((found) => found.rank)).toEqual([...dataExtract(fx.ws, 'Team A').tables.map((found) => found.rank)].sort((x, y) => x - y));
  });

  it('R-DAT-89 R-DAT-93 the value lists a team edits come first, with their order and their inactive values, then the currency of the rates', async () => {
    const fx = await trackerFixture();
    expect(fx.ws.lists.setActive('SUBSTANTIATION_TYPE', 'QS', false).ok).toBe(true);
    const extract = dataExtract(fx.ws, 'Team A');
    expect(extract.tables.slice(0, 2).map((found) => [found.name, found.rank])).toEqual([['tb_value_lists', 1], ['tb_settings', 1]]);
    const lists = table(fx, 'tb_value_lists');
    expect(lists.headers).toEqual(['List', 'Value', 'Sort Order', 'Is Active']);
    expect(new Set(lists.rows.map((row) => row[0]))).toEqual(new Set(['PROJECT_TYPE', 'SUBSTANTIATION_TYPE']));
    expect(lists.rows.slice(0, 2)).toEqual([['PROJECT_TYPE', 'TRANSFER', 10, 'Yes'], ['PROJECT_TYPE', 'RESOURCING', 20, 'Yes']]);
    expect(lists.rows.find((row) => row[1] === 'QS')).toEqual(['SUBSTANTIATION_TYPE', 'QS', 40, 'No']);
    // Absent = USD, given all the same; the value chosen otherwise.
    expect(table(fx, 'tb_settings')).toMatchObject({ headers: ['Key', 'Value'], rows: [['Tracker_DefaultCurrency', 'USD']] });
    expect([setRate(fx.ws as never, 'CAD', '0.74').ok, setDefaultCurrency(fx.ws as never, 'CAD').ok]).toEqual([true, true]);
    expect(table(fx, 'tb_settings').rows).toEqual([['Tracker_DefaultCurrency', 'CAD']]);
  });

  it('R-DAT-90 deleted rows are excluded, then the rows whose parent is excluded; the Schedule baselines are kept', async () => {
    const fx = await trackerFixture();
    const kept = fx.activity({ transition: fx.x2.id, type: fx.partTypes[0]!.id, forecastedCompletionDate: '2027-03-01' });
    const gone = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id, forecastedCompletionDate: '2027-03-01' });
    const made = fx.ws.store.tx({ label: 'children' }, (w) => ({
      task: w.insert('task', { activity: gone.id, title: 'Check' }).id,
      supplier: w.insert('supplier', { number: 'S01', name: 'Acme' }).id,
    }));
    fx.ws.store.tx({ label: 'sourcing' }, (w) => { w.insert('sourcing', { transition: fx.x1.id, supplier: made.supplier, role: 'CURRENT' }); });
    const taken = takeBaseline(fx.ws, { projectIds: [fx.project.id], name: 'Gate 2', reason: 'Approved plan', approvedBy: 'Ann Smith' });
    expect(taken.ok).toBe(true);
    fx.ws.store.softDelete('transition', [fx.x1.id], { label: 'Delete PN Level' });
    // The PN Level is marked; its activity and its task are marked with it; its sourcing line has no mark but its parent is excluded.
    expect(column(fx, 'tb_transition', 'Transition ID')).toEqual([fx.x2.id.toLowerCase()]);
    expect(column(fx, 'tb_activities', 'Activity ID')).toEqual([kept.id.toLowerCase()]);
    expect(table(fx, 'tb_tasks').rows).toEqual([]);
    expect(fx.ws.store.table('sourcing').all({ includeDeleted: true })).toHaveLength(1);
    expect(table(fx, 'tb_sourcing').rows).toEqual([]);
    // What a baseline froze stays, whatever is deleted since.
    expect(table(fx, 'tb_schedule_baselines').rows).toHaveLength(1);
    expect(table(fx, 'tb_schedule_baseline_dates').rows).toHaveLength(3);
    expect(contractRows(fx.ws.store, fx.ws.store.entityDef('task')!)).toEqual([]);
    // The reference tables are not touched by the deletion of a project row.
    expect(column(fx, 'tb_suppliers', 'Supplier Number')).toEqual(['S01']);
  });

  it('R-DAT-91 a project that left the workspace is simply absent: nothing marks it in the extract', async () => {
    const fx = await trackerFixture();
    fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    // Removed outside the application (an archive takes the project and all its rows away).
    const tables = JSON.parse(JSON.stringify(fx.ws.store.exportTables())) as Record<string, Rec[]>;
    for (const key of ['project', 'transition', 'activity']) tables[key] = [];
    fx.ws.store.load(tables, fx.ws.store.metaEntries());
    const extract = dataExtract(fx.ws, 'Team A');
    for (const name of ['tb_projects', 'tb_transition', 'tb_activities']) expect(extract.tables.find((found) => found.name === name)!.rows, name).toEqual([]);
    expect(extract.tables.every((found) => !found.headers.some((header) => /archiv/i.test(header)))).toBe(true);
    // The parts are a reference table: they stay.
    expect(extract.tables.find((found) => found.name === 'tb_parts')!.rows.length).toBeGreaterThan(0);
  });

  it('R-DAT-92 the checks a loader is asked to run are listed without blocking: a link without parent, a value out of its list, a key twice, a text for a number', async () => {
    const fx = await trackerFixture();
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    expect(contractChecks(fx.ws.store, pack.entities, fx.ws.lists)).toEqual([]);
    // A file changed outside the application.
    const tables = JSON.parse(JSON.stringify(fx.ws.store.exportTables())) as Record<string, Rec[]>;
    const row = tables['activity']!.find((rec) => rec.id === a.id)!;
    row.status = 'ALMOST';
    row.estimatedCost = 'many';
    tables['task'] = [{ id: 'T-1', activity: 'nowhere', title: 'Lost' } as unknown as Rec];
    tables['project']!.push({ ...tables['project']![0]!, id: 'other-id' });
    fx.ws.store.load(tables, fx.ws.store.metaEntries());
    const checks = contractChecks(fx.ws.store, pack.entities, fx.ws.lists);
    expect(checks).toEqual(expect.arrayContaining([
      "tb_activities: 1 row(s) whose 'Status' is not a value of its list",
      "tb_activities: 1 row(s) whose 'Estimated Cost' is not a number",
      "tb_tasks: 1 row(s) whose 'Activity ID' names no row of the table it points to",
      'tb_projects: 1 row(s) whose key (Project Number) is met twice',
    ]));
    // Nothing blocks: the extract is still produced, with its remarks.
    const saved: { name: string; text: string }[] = [];
    const done = exportData({ files: { saveText: (name: string, text: string) => void saved.push({ name, text }) } as never }, fx.ws, 'Team A');
    expect(done.fileName).toBe('Team A data.json');
    expect(done.checks.length).toBeGreaterThanOrEqual(4);
    expect(JSON.parse(saved[0]!.text)).toMatchObject({ format: 'jalons-data', checks: done.checks });
  });

  it('R-DAT-93 what is not to ingest is not in the extract: the technical tables, the views, the columns of the screen', async () => {
    const fx = await trackerFixture();
    const names = dataExtract(fx.ws, 'Team A').tables.map((found) => found.name);
    for (const name of TECHNICAL.filter((candidate) => candidate !== 'tb_settings')) expect(names).not.toContain(name);
    // §1 and §4: of the settings, only the currency the rates are expressed in.
    expect(table(fx, 'tb_settings').rows.map((row) => row[0])).toEqual(['Tracker_DefaultCurrency']);
    expect(contractEntities(pack.entities).some((def) => def.class === 'system')).toBe(false);
    // No view of the application is a table of the extract.
    for (const view of ['Project Schedule', 'PN Level Schedule', 'Budget', 'Agenda', 'Gantt Chart', 'Milestones', 'Budget Variance']) expect(names).not.toContain(view);
    // Only the columns of the contract: a field the application keeps for itself has no column.
    const activity = dataExtract(fx.ws, 'Team A').tables.find((found) => found.name === 'tb_activities')!;
    expect(activity.headers).toHaveLength(pack.entities.find((def) => def.key === 'activity')!.fields.filter((field) => field.export).length);
  });
});
