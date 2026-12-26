// The contract of the Tracker data (inventory 02, sections A, K, L and M):
// the types of the columns, the normalisation rules, the copies of names that
// follow their source, the first Forecasted Cost, the fingerprint of a
// Schedule baseline. Oracles: schema/tables.yaml, Dat_NameCopies.bas,
// Tst_NameCopies.bas, Dat_Steps.FillForecastedCosts, Tst_SchedBaseline.bas.
import { describe, expect, it } from 'vitest';
import { baselineDetails, takeBaseline } from '../../src/application/planning/baselines';
import { effective } from '../../src/domain/data/effective';
import type { Rec } from '../../src/domain/model/records';
import { fingerprint, hashText, hex8 } from '../../src/domain/planning/baseline';
import { trackerFixture, type TrackerFixture } from '../application/work/support';
import contractJson from './tracker-contract.json';
import { byTable, entity, field, pack } from './tracker-helpers';

const contract = contractJson as unknown as { tables: { name: string; columns: [string, string][] }[] };
const read = (fx: TrackerFixture, key: string, rec: Rec, name: string): unknown => effective(fx.ws.store, fx.ws.settings, key, rec, name);

describe('Tracker data contract: columns and normalisation', () => {
  it('R-DAT-02 five column types (text, number, date, bool, id); a code keeps its leading zeros; an empty amount is no amount, never 0', async () => {
    const types = new Set<string>();
    for (const table of contract.tables) {
      for (const [header, type] of table.columns) {
        types.add(type);
        const def = byTable(table.name).fields.find((candidate) => candidate.label === header)!;
        expect((def.export as { type?: string } | undefined)?.type, `${table.name}.${header}`).toBe(type);
      }
    }
    expect([...types].sort()).toEqual(['bool', 'date', 'id', 'number', 'text']);
    const fx = await trackerFixture();
    // Text first: "0332417130" stays a text with its zero.
    expect(fx.get('part', String(fx.x1.part)).number).toBe('0332417130');
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    expect(a.estimatedCost ?? null).toBeNull();
    // Corrected with the closing lot: Sch_Activities.AddRowWith writes "t.SetValue r, COST_COLUMN, 0" (R-SCH-87, V-234):
    // a new activity holds a Forecasted Cost of 0, written; its estimate stays empty, which is no amount.
    expect(a.forecastedTotalCost).toBe(0);
    const zero = fx.activity({ transition: fx.x2.id, type: fx.partTypes[0]!.id, estimatedCost: 0 });
    expect(zero.estimatedCost).toBe(0);
  });

  it('R-DAT-06 the normalisation rules that hold in the data: one fact one place, what is computed is not stored, an amount carries its currency, a closed status', async () => {
    const fx = await trackerFixture();
    // R2: a label is not stored beside its code - the copies are read at their source, the link is the id.
    const copies = pack.entities.flatMap((def) => def.fields.filter((candidate) => candidate.options?.['copy'] === true).map((candidate) => `${def.key}.${candidate.key}`));
    expect(copies.length).toBeGreaterThan(15);
    for (const def of pack.entities) {
      for (const candidate of def.fields) if (candidate.options?.['copy'] === true) expect(candidate.inherit?.length, `${def.key}.${candidate.key}`).toBe(1);
    }
    expect(fx.x1.projectNumber ?? '').toBe('');
    expect(read(fx, 'transition', fx.x1, 'projectNumber')).toBe('P-100');
    // R3: a repeating group is rows (milestones, roles, references, yearly demand).
    for (const key of ['milestone', 'assignment', 'externalRef', 'partDemand']) expect(entity(key).fields.some((candidate) => candidate.kind === 'ref'), key).toBe(true);
    // R4: what is computed is not stored: the number of parts of a project is no column.
    expect(entity('project').fields.some((candidate) => /count/i.test(candidate.key))).toBe(false);
    // R6: every amount is a number in cents and reads with a currency.
    const money = pack.entities.flatMap((def) => def.fields.filter((candidate) => candidate.kind === 'money').map((candidate) => `${def.key}.${candidate.key}`));
    expect(money).toEqual(expect.arrayContaining(['activity.forecastedTotalCost', 'budgetEntry.amount', 'purchaseOrder.amount', 'poLine.amount']));
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id, forecastedTotalCost: 1050 });
    expect(a.currency).toBe('USD');
    // R7: a status is a closed vocabulary: a value out of the list is refused, never replaced by a default.
    expect(fx.ws.store.tryTx({ label: 'x' }, (w) => w.update('activity', a.id, { status: 'ALMOST' })).ok).toBe(false);
    // R8: the provenance is a value of the row.
    expect(field('activity', 'sourceType').list).toBe('SOURCE_TYPE');
    // The exception of schema 18: the names the customer asked for win over the naming rules.
    expect(byTable('tb_projects').fields.map((candidate) => candidate.label)).toEqual(expect.arrayContaining(['eCAR #', 'MAM #']));
  });
});

describe('Tracker data contract: copies of names and first cost', () => {
  it('F-DAT-19, C-DAT-101 a project or a supplier renamed: every copy of the name reads the new one at once, in the same gesture, deleted rows included', async () => {
    const fx = await trackerFixture();
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    // The two owners and their copies (Dom_NameCopies): Project Name on PN Levels and activities; Supplier Name on the sourcing lines and on the facade of a PN Level: five copies.
    const copiesOf = (owner: string): string[] => pack.entities.flatMap((def) => def.fields.filter((candidate) => {
      const step = candidate.inherit?.[0];
      return step !== undefined && 'via' in step && step.via === owner && step.field === 'name';
    }).map((candidate) => `${def.exportTable}.${candidate.label}`));
    const projectCopies = copiesOf('project');
    const supplierCopies = copiesOf('supplier');
    expect(projectCopies.sort()).toEqual(['tb_activities.Project Name', 'tb_transition.Project Name']);
    expect(supplierCopies).toEqual(['tb_sourcing.Supplier Name']);
    // ... and the two names of the facade of a PN Level (its current and its future supplier).
    expect(['currentSupplierName', 'futureSupplierName'].map((key) => field('transition', key).label)).toEqual(['PN Current supplier name', 'PN future supplier name']);
    fx.ws.store.softDelete('transition', [fx.x2.id], { label: 'Delete PN Level' });
    const before = fx.ws.store.undoStack().length;
    fx.ws.store.tx({ label: 'Rename project' }, (w) => { w.update('project', fx.project.id, { name: 'Alpha Prime', number: 'P-101' }); });
    expect(fx.ws.store.undoStack().length).toBe(before + 1);
    expect([read(fx, 'transition', fx.get('transition', fx.x1.id), 'projectName'), read(fx, 'activity', fx.get('activity', a.id), 'projectName')]).toEqual(['Alpha Prime', 'Alpha Prime']);
    expect(read(fx, 'transition', fx.get('transition', fx.x2.id), 'projectName')).toBe('Alpha Prime');
    expect(read(fx, 'activity', fx.get('activity', a.id), 'projectNumber')).toBe('P-101');
    // A supplier renamed: its sourcing lines and the facade of the PN Level follow.
    const made = fx.ws.store.tx({ label: 'supplier' }, (w) => {
      const supplier = w.insert('supplier', { number: 'S01', name: 'Acme' }).id;
      return { supplier, line: w.insert('sourcing', { transition: fx.x1.id, supplier, role: 'CURRENT' }).id };
    });
    const names = (): unknown[] => [read(fx, 'sourcing', fx.get('sourcing', made.line), 'supplierName'), read(fx, 'transition', fx.get('transition', fx.x1.id), 'currentSupplierName')];
    expect(names()).toEqual(['Acme', 'Acme']);
    fx.ws.store.tx({ label: 'Rename supplier' }, (w) => { w.update('supplier', made.supplier, { name: 'Acme Aero' }); });
    expect(names()).toEqual(['Acme Aero', 'Acme Aero']);
    fx.ws.store.undo();
    expect(names()).toEqual(['Acme', 'Acme']);
  });

  it('R-DAT-18 the first Forecasted Cost: the estimate to the cent, 0 when it is negative; a cost already there (0 included) is never touched', async () => {
    const fx = await trackerFixture();
    const make = (values: Record<string, unknown>, n: number) => fx.activity({ transition: fx.x1.id, type: fx.partTypes[n]!.id, ...values });
    expect(make({ estimatedCost: 123456 }, 0).forecastedTotalCost).toBe(123456);
    expect(make({ estimatedCost: -500 }, 1).forecastedTotalCost).toBe(0);
    // No estimate: the cost a new activity is created with, 0 (corrected with the closing lot: Sch_Activities.AddRowWith, R-SCH-87, V-234).
    expect(make({}, 2).forecastedTotalCost).toBe(0);
    // A cost typed, 0 included, is kept whatever the estimate says.
    expect(make({ estimatedCost: 5000, forecastedTotalCost: 0 }, 3).forecastedTotalCost).toBe(0);
    expect(make({ estimatedCost: 5000, forecastedTotalCost: 7000 }, 4).forecastedTotalCost).toBe(7000);
    // No total changes afterwards: a cost changed by hand no longer follows the estimate.
    const a = make({ estimatedCost: 1000 }, 5);
    fx.ws.store.tx({ label: 'cost' }, (w) => { w.update('activity', a.id, { forecastedTotalCost: 1500 }); });
    fx.ws.store.tx({ label: 'estimate' }, (w) => { w.update('activity', a.id, { estimatedCost: 9000 }); });
    expect(fx.get('activity', a.id).forecastedTotalCost).toBe(1500);
  });
});

describe('Tracker data contract: the fingerprint of a Schedule baseline', () => {
  it('R-DAT-100 F1- and eight hex digits: FNV-1a 32 bits of each line, added up modulo 2^32, blind to the order; recomputed at each reading', async () => {
    // FNV-1a 32 bits: the offset basis for an empty text, the published value for "a".
    expect(hex8(hashText(''))).toBe('811C9DC5');
    expect(hex8(hashText('a'))).toBe('E40C292C');
    const header = ['P-100', 1, 'Gate 2', 'Approved plan', 'Ann Smith'];
    const lines = [['A1', '', '2027-02-01', 'OPEN'], ['A2', '', '2027-03-21', 'OPEN'], ['A3', 'T1', '2027-01-25', 'OPEN']];
    const reference = fingerprint(header, lines);
    expect(reference).toMatch(/^F1-[0-9A-F]{8}$/);
    expect(fingerprint(header, [lines[2]!, lines[0]!, lines[1]!])).toBe(reference);
    expect(fingerprint(header, [lines[0]!, lines[1]!, ['A3', 'T1', '2027-01-26', 'OPEN']])).not.toBe(reference);
    // Fields are separated: ("ab", "c") is not ("a", "bc").
    expect(fingerprint(header, [['ab', 'c']])).not.toBe(fingerprint(header, [['a', 'bc']]));

    const fx = await trackerFixture();
    fx.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
    const form = { name: 'Gate 2', reason: 'Approved plan', approvedBy: 'Ann Smith' };
    // Version Name (80 at most), Reason (2 000 at most) and Approved By are required.
    expect(takeBaseline(fx.ws, { projectIds: [fx.project.id], ...form, name: '' }).ok).toBe(false);
    expect(takeBaseline(fx.ws, { projectIds: [fx.project.id], ...form, name: 'x'.repeat(81) }).ok).toBe(false);
    expect(takeBaseline(fx.ws, { projectIds: [fx.project.id], ...form, reason: 'x'.repeat(2001) }).ok).toBe(false);
    expect(takeBaseline(fx.ws, { projectIds: [fx.project.id], ...form, approvedBy: ' ' }).ok).toBe(false);
    const taken = takeBaseline(fx.ws, { projectIds: [fx.project.id], ...form, name: 'x'.repeat(80), reason: 'y'.repeat(2000) });
    if (!taken.ok) throw new Error(taken.refusal.message);
    const id = taken.value.taken[0]!.baselineId;
    expect(String(fx.get('scheduleBaseline', id).fingerprint)).toMatch(/^F1-[0-9A-F]{8}$/);
    expect(baselineDetails(fx.ws, id)).toMatchObject({ intact: true });
    // The two tables only grow: no update, no removal by the application.
    expect(fx.ws.store.tryTx({ label: 'x' }, (w) => w.update('scheduleBaseline', id, { reason: 'Other' })).ok).toBe(false);
    expect(fx.ws.store.tryTx({ label: 'x' }, (w) => w.remove('scheduleBaselineLine', `${id}-0001`)).ok).toBe(false);
    // A row changed outside the application: the version reads Altered.
    const tables = JSON.parse(JSON.stringify(fx.ws.store.exportTables())) as Record<string, Rec[]>;
    tables['scheduleBaselineLine']!.find((row) => row.id === `${id}-0001`)!.forecastedCompletionDate = '2027-12-31';
    fx.ws.store.load(tables, fx.ws.store.metaEntries());
    expect(baselineDetails(fx.ws, id)).toMatchObject({ intact: false });
  });
});
