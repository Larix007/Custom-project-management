// "From WATS" on the Tracker pack: the profile is data, the generic import
// engine does the rest. The scenarios and their expected values are those of
// the Tracker's Tst_WatsImport (same records in the store, same rows).
import { beforeEach, describe, expect, it } from 'vitest';
import { commitImport, prepareImport, previewImport } from '../../src/application/imports/engine';
import { importProfile } from '../../src/application/imports/profiles';
import type { ImportChoices, SourceCell, SourceSheet } from '../../src/domain/imports';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

let f: TrackerFixture;
const HEADERS = ['Instance number', 'Project Name', 'Part Number', 'Description', 'Incumbent Vendor Code', 'Incumbent Vendor Name', 'Future vendor code', 'Future Vendor Name'];
type Row = Record<string, SourceCell>;
/** A row of the report, in the order of Tst_WatsImport.NewRow. */
const row = (project: string, name: string, part: string, description: string, current = '', currentName = '', future = '', futureName = '', more: Row = {}): Row => ({
  'Instance number': project, 'Project Name': name, 'Part Number': part, Description: description,
  'Incumbent Vendor Code': current, 'Incumbent Vendor Name': currentName, 'Future vendor code': future, 'Future Vendor Name': futureName, ...more,
});
const sheetOf = (rows: Row[]): SourceSheet[] => {
  const headers = [...HEADERS, ...new Set(rows.flatMap((one) => Object.keys(one)).filter((key) => !HEADERS.includes(key)))];
  return [{ name: 'Sheet1', rows: [headers, ...rows.map((one) => headers.map((header) => one[header] ?? null))] }];
};
const wats = () => importProfile(f.ws.config, 'wats')!;
const prepared = (rows: Row[]) => prepareImport(wats(), sheetOf(rows), 'Report.xlsx')!;
const planOf = (...rows: Row[]) => previewImport(f.ws, prepared(rows), undefined, 2026);
const run = (rows: Row[], choices?: Partial<ImportChoices>) => {
  const done = commitImport(f.ws, prepared(rows), { create: true, fill: true, replace: false, clear: false, ...choices }, 2026);
  if (!done.ok) throw new Error(done.refusal.message);
  return done.value;
};
const all = (entity: string) => f.ws.store.table(entity).all();
const one = (entity: string, field: string, value: unknown) => all(entity).find((rec) => rec[field] === value)!;

beforeEach(async () => {
  f = await trackerFixture();
  // Tst_WatsImport.FillTables: project P-1, parts A-1, A-2 and a deleted A-3, three suppliers, two PN Levels, the lines of the first.
  f.ws.store.tx({ label: 'fixture' }, (w) => {
    const project = w.insert('project', { number: 'P-1', name: 'One' });
    const a1 = w.insert('part', { number: 'A-1', description: 'Bracket' });
    const a2 = w.insert('part', { number: 'A-2', description: 'Housing' });
    const a3 = w.insert('part', { number: 'A-3', description: 'Gone' });
    const [s1, s2, s3] = [['0100', 'Alpha'], ['0200', 'Beta'], ['0300', 'Gamma']].map((pair) => w.insert('supplier', { number: pair[0], name: pair[1] }));
    const l1 = w.insert('transition', { project: project.id, part: a1.id });
    w.insert('transition', { project: project.id, part: a2.id });
    w.insert('sourcing', { transition: l1.id, role: 'CURRENT', supplier: s1!.id });
    w.insert('sourcing', { transition: l1.id, role: 'FUTURE', supplier: s2!.id });
    w.insert('sourcing', { transition: l1.id, role: 'FUTURE', supplier: s3!.id });
    return a3.id;
  });
  f.ws.store.tx({ label: 'Delete Part' }, (w) => w.softDelete('part', [one('part', 'number', 'A-3').id]));
});

describe('From WATS: the plan (Tst_WatsImport)', () => {
  it('R-IMP-01 recognises the report by its eight headers, whatever their case, and refuses a file without them (C-IMP-01, C-IMP-03)', () => {
    const ready = prepared([row('P-1', 'One', 'A-1', 'Bracket')]);
    expect(ready.headers?.row).toBe(1);
    expect(ready.missing).toEqual([]);
    const titled: SourceSheet[] = [{ name: 'Report', rows: [['Transition report'], [], HEADERS.map((header) => ` ${header.toUpperCase()}\n`), ['P-1', 'One', 'A-1', 'Bracket']] }];
    expect(prepareImport(wats(), titled, 'Report.xlsx')!.headers?.row).toBe(3);
    const other = prepareImport(wats(), [{ name: 'S', rows: [['Instance number', 'Project Name'], ['P-1', 'One']] }], 'Other.xlsx')!;
    expect(other.missing.map((column) => column.label)).toEqual(['Part Number', 'Description', 'Incumbent Vendor Name', 'Incumbent Vendor Code', 'Future Supplier name', 'Future Vendor Code']);
    expect(wats().messages?.NO_HEADERS).toBe('No worksheet contains the required transition report headers.');
    expect(wats().headerScanRows).toBe(50);
  });

  it('R-IMP-04 refuses a row without its instance number or its part number, with the sentence of the Tracker', () => {
    const plan = planOf(row('', 'Nine', 'A-9', 'New part'), row('P-9', 'Nine', '', 'New part'));
    expect(plan.result.rowsEligible).toBe(0);
    expect(plan.result.errors).toEqual(['Report.xlsx / Sheet1 / row 2: Instance number is required.', 'Report.xlsx / Sheet1 / row 3: Part Number is required.']);
  });

  it('R-IMP-22 refuses the row of a part without description, and creates nothing for it: no empty project (R-IMP-07)', () => {
    const plan = planOf(row('P-9', 'Nine', 'A-9', '', '0900', 'Delta'));
    expect(plan.result.rowsEligible).toBe(0);
    expect(plan.result.errors).toEqual(["Report.xlsx / Sheet1 / row 2: Invalid part 'A-9': - Part Description is required."]);
    expect(plan.creations).toHaveLength(0);
  });

  it('R-IMP-15 refuses the row of a deleted part: one error, no empty project', () => {
    const plan = planOf(row('P-9', 'Nine', 'A-3', 'Gone'));
    expect(plan.result.errorCount).toBe(1);
    expect(plan.result.errors[0]).toMatch(/^Report\.xlsx \/ Sheet1 \/ row 2: Part Number 'A-3' belongs to a part deleted on 2027-01-15 by Ana: restore it with Setup > Restore Deleted\.\.\.$/);
    expect(plan.creations).toHaveLength(0);
  });

  it('R-IMP-07 refuses the row of a new supplier without name: one error, neither project nor part', () => {
    const plan = planOf(row('P-9', 'Nine', 'A-9', 'New part', '0900', ''));
    expect(plan.result.errors).toEqual(["Report.xlsx / Sheet1 / row 2: Supplier name is required to create supplier '0900'."]);
    expect(plan.creations).toHaveLength(0);
  });

  it('R-IMP-06 refuses the row of a new project without name: one error, neither part nor supplier', () => {
    const plan = planOf(row('P-9', '', 'A-9', 'New part', '0900', 'Delta'));
    expect(plan.result.errors).toEqual(["Report.xlsx / Sheet1 / row 2: Project Name is required to create project 'P-9'."]);
    expect(plan.creations).toHaveLength(0);
  });

  it('R-IMP-22 gives a new project only the fields of its valid rows, whatever the order; a refused row still names it', () => {
    const refused = row('P-9', 'Nine', 'A-9', '', '', '', '', '', { 'Business Unit': 'Refused' });
    const valid = row('P-9', 'Nine', 'A-1', 'Bracket', '', '', '', '', { 'Business Unit': 'Valid' });
    for (const rows of [[refused, valid], [valid, refused]]) {
      const plan = planOf(...rows);
      const projects = plan.creations.filter((creation) => creation.entity === 'project');
      expect(projects).toHaveLength(1);
      expect(projects[0]!.values.businessUnit).toBe('Valid');
      expect(projects[0]!.fills).toEqual(['Business Unit']);
      expect(plan.creations.filter((creation) => creation.entity === 'part')).toHaveLength(0);
      expect(plan.creations.filter((creation) => creation.entity === 'transition')).toHaveLength(1);
      expect(plan.result.warningCount).toBe(0);
    }
    const unnamed = row('P-9', '', 'A-1', 'Bracket');
    for (const rows of [[refused, unnamed], [unnamed, refused]]) {
      expect(planOf(...rows).creations.find((creation) => creation.entity === 'project')!.values.name).toBe('Nine');
    }
  });

  it('R-IMP-14 never changes the supplier of an existing PN Level: a difference is one warning with its rows and its PN Levels', () => {
    expect(planOf(row('P-1', 'One', 'A-1', 'Bracket', '0100', 'Alpha', '0300', 'Gamma')).result.warningCount).toBe(0);
    expect(planOf(row('P-1', 'One', 'A-1', 'Bracket')).result.warningCount).toBe(0);
    const plan = planOf(row('P-1', 'One', 'A-1', 'Bracket', '0100', 'Alpha', '0900', 'Delta'), row('P-1', 'One', 'A-2', 'Housing', '', '', '0900', 'Delta'));
    expect(plan.result.warningCount).toBe(1);
    expect(plan.changes).toHaveLength(0);
    expect(plan.creations.filter((creation) => creation.entity === 'supplier')).toHaveLength(1);
    const report = plan.result.buildReport();
    expect(report).toContain('(2 rows): Future supplier differs, not changed');
    expect(report).toContain("'P-1|A-1 (tracker: 0200, 0300; file: 0900)', 'P-1|A-2 (tracker: none; file: 0900)'");
    expect(report).toContain('Future Vendor Code: 2 different, not written');
    const current = planOf(row('P-1', 'One', 'A-1', 'Bracket', '0200', 'Beta', '0200', 'Beta'));
    expect(current.result.buildReport()).toContain('Current supplier differs, not changed');
    expect(current.result.warningCount).toBe(1);
  });
});

describe('From WATS: the import written through the store', () => {
  const FULL = (): Row => row('P-9', 'Nine', 'A-9', 'New part', '0900', 'Delta', '0100', 'Alpha', {
    'Project Type': 'transfer', 'Business Unit': 'Ops', 'Department Number': { number: 4500, format: '000000' }, 'Department Name': 'Machining',
    'Required Starting Date': { date: '2026-03-01' }, 'Required Ending Date': '2026-12-31', Decision: 'mdcram', 'Project Leader': 'Lea', 'Design PCE Name': 'Paul',
    'STO-PE Name': 'Sam', 'MA/ME Name': 'Max', 'TQE Name': 'Tremblay, Jean', 'Volume (Yearly)': 1200,
    'Gate A Created Date': { date: '2026-01-10' }, 'GateA Completion Date': { date: '2026-02-20' }, 'Date of Meeting (IPT)': { date: '2026-02-01' },
  });
  beforeEach(() => {
    f.ws.store.tx({ label: 'fixture' }, (w) => {
      w.insert('employee', { number: 'E1', firstName: 'Jean', lastName: 'Tremblay' });
      w.insert('employee', { number: 'E2', firstName: 'Marie', lastName: 'Roy' });
      w.insert('employee', { number: 'E3', firstName: 'Marie', lastName: 'Roy' });
    });
  });

  it('F-IMP-01 creates the project, the part, the supplier, the PN Level and its sourcing lines in one gesture, as records made by hand (R-IMP-06, R-IMP-07, R-IMP-08, C-IMP-09, C-IMP-10)', () => {
    const outcome = run([FULL()]);
    expect(outcome.status).toBe('Import succeeded.');
    expect(outcome.title).toBe('PN Level Import Completed');
    const project = one('project', 'number', 'P-9');
    expect(project).toMatchObject({
      name: 'Nine', type: 'TRANSFER', status: 'ACTIVE', phase: 'INITIATING', gwtGateStatus: 'NOT_STARTED', milestoneTemplate: 'DEFAULT',
      businessUnit: 'Ops', departmentNumber: '004500', departmentName: 'Machining', startDate: '2026-03-01', endDate: '2026-12-31',
    });
    expect(one('part', 'number', 'A-9')).toMatchObject({ description: 'New part', status: 'Active' });
    expect(one('supplier', 'number', '0900')).toMatchObject({ name: 'Delta', status: 'Active' });
    const level = all('transition').find((rec) => rec.project === project.id)!;
    expect(level).toMatchObject({
      part: one('part', 'number', 'A-9').id, status: 'OPEN', substantiationType: 'MD-CRAM', projectCoordinator: 'Lea', pceName: 'Paul', stoName: 'Sam', maName: 'Max',
      comments: 'Imported from Report.xlsx / Sheet1 / row 2',
    });
    const lines = all('sourcing').filter((rec) => rec.transition === level.id).map((rec) => [rec.role, rec.supplier, rec.currency]);
    expect(lines).toEqual([['CURRENT', one('supplier', 'number', '0900').id, 'USD'], ['FUTURE', one('supplier', 'number', '0100').id, 'USD']]);
    // One gesture: one entry of the history, and one undo takes everything back (R-IMP-21 replaced).
    expect(f.ws.store.undo().ok).toBe(true);
    expect(all('project').some((rec) => rec.number === 'P-9')).toBe(false);
    expect(all('supplier').some((rec) => rec.number === '0900')).toBe(false);
  });

  it('R-IMP-16 assigns the one employee the TQE name matches, as the primary TQE of the PN Level; no match or several is a refusal (C-IMP-07)', () => {
    run([FULL()]);
    const level = all('transition').find((rec) => rec.project === one('project', 'number', 'P-9').id)!;
    const held = all('assignment').filter((rec) => rec.transition === level.id);
    expect(held).toHaveLength(1);
    expect(held[0]).toMatchObject({ role: one('role', 'code', 'TQE').id, employee: one('employee', 'number', 'E1').id, isPrimary: true, project: level.project });
    const plan = planOf(row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'TQE Name': 'Marie Roy' }), row('P-1', 'One', 'A-2', 'Housing', '', '', '', '', { 'TQE Name': 'Nobody' }));
    expect(plan.result.warningLines()).toEqual([
      "Report.xlsx / Sheet1 / row 2: TQE Name 'Marie Roy' matches 2 employees. No TQE assigned on PN Level(s): 'P-1|A-1'.",
      "Report.xlsx / Sheet1 / row 3: TQE Name 'Nobody' matches no employee. No TQE assigned on PN Level(s): 'P-1|A-2'.",
    ]);
    expect(plan.result.counted('TQE Name', 'refused')).toBe(2);
    expect(plan.creations).toHaveLength(0);
  });

  it('R-IMP-16 leaves one TQE per PN Level: on replacement the other holders of the role leave, and the named employee who already holds it is kept as he is (Imp_WatsCommit.ApplyTqe)', () => {
    const level = all('transition').find((rec) => rec.part === one('part', 'number', 'A-1').id)!;
    const [tqe, e1, e2] = [one('role', 'code', 'TQE').id, one('employee', 'number', 'E1').id, one('employee', 'number', 'E2').id];
    const held = f.ws.store.tx({ label: 'fixture' }, (w) => [
      w.insert('assignment', { project: level.project, transition: level.id, role: tqe, employee: e2, isPrimary: true }).id,
      w.insert('assignment', { project: level.project, transition: level.id, role: tqe, employee: e1, comments: 'since 2025' }).id,
    ]);
    const holders = () => all('assignment').filter((rec) => rec.transition === level.id && rec.role === tqe);
    // Without Replace nothing moves: both stay.
    run([row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'TQE Name': 'Jean Tremblay' })]);
    expect(holders()).toHaveLength(2);
    run([row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'TQE Name': 'Jean Tremblay' })], { replace: true });
    expect(holders().map((rec) => [rec.id, rec.employee, rec.comments ?? null])).toEqual([[held[1], e1, 'since 2025']]);
    // One gesture: Undo brings both holders back.
    f.ws.store.undo();
    expect(holders().map((rec) => rec.employee).sort()).toEqual([e1, e2].sort());
  });

  it('R-IMP-20, R-SCH-31 says a Gate A Start Date the step did not take: open with a forecasted end, its Start Date stays that date minus its Lead Time (V-256)', () => {
    const step = f.activity({ project: one('project', 'number', 'P-1').id, type: 'LAUNCH_GATE_A', forecastedCompletionDate: '2026-06-30' });
    const derived = f.get('activity', step.id).startDate;
    const outcome = run([row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'Gate A Created Date': '2026-01-10' })], { replace: true });
    expect(f.get('activity', step.id).startDate).toBe(derived);
    expect(outcome.report).toContain("Report.xlsx / Sheet1 / row 2: Gate A Start Date '2026-01-10' of Project 'P-1' not applied: the step stays open with a Forecasted Completion Date (its completion date was not written), so its Start Date is that date minus its Lead Time.");
    // Closed by the same file, the step takes the date: nothing is said.
    const closed = run([row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'Gate A Created Date': '2026-01-12', 'GateA Completion Date': '2026-02-20' })], { replace: true });
    expect(f.get('activity', step.id)).toMatchObject({ startDate: '2026-01-12', completedOn: '2026-02-20' });
    expect(closed.report).not.toContain('not applied');
  });

  it('R-IMP-17 writes the volume as the demand of the part for the year of the import, of provenance WATS (C-IMP-08)', () => {
    const outcome = run([FULL()]);
    const demand = all('partDemand').filter((rec) => rec.part === one('part', 'number', 'A-9').id);
    expect(demand.map((rec) => [rec.year, rec.quantity, rec.sourceType])).toEqual([[2026, 1200, 'WATS']]);
    expect(outcome.report).toContain('- Yearly Demand 2026: 1 written');
    // The same volume again is the same; another one is a difference unless Replace is checked.
    const again = planOf(row('P-9', 'Nine', 'A-9', 'New part', '', '', '', '', { 'Volume (Yearly)': 1500 }));
    expect(again.changes.map((change) => [change.label, change.fieldLabel, change.kind, change.before, change.after])).toEqual([["Part 'A-9'", 'Yearly Demand 2026', 'replace', '1200', '1500']]);
    const refused = planOf(row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'Volume (Yearly)': '1,200' }));
    expect(refused.result.warningLines()).toEqual(["Report.xlsx / Sheet1 / row 2: Volume (Yearly) refused: only a whole number with no separator is read the same way on every machine. Not written. Values: '1,200'."]);
  });

  it('R-IMP-18 creates the project steps Gate A and IPT with their dates (R-IMP-20, R-SCH-31: the start date is stored on a step the import closes); R-IMP-19 a completion date closes the step and its tasks, a closed status is kept (C-IMP-06, C-IMP-13)', () => {
    f.ws.store.tx({ label: 'fixture' }, (w) => w.update('activityType', 'LAUNCH_GATE_A', { taskTemplate: 'Form 11568\nExport review' }));
    run([FULL()]);
    const project = one('project', 'number', 'P-9');
    const steps = all('activity').filter((rec) => rec.project === project.id && !rec.transition && ['LAUNCH_GATE_A', 'GA_IPT_MEETING'].includes(String(rec.type)));
    const gateA = steps.find((rec) => rec.type === 'LAUNCH_GATE_A')!;
    const ipt = steps.find((rec) => rec.type === 'GA_IPT_MEETING')!;
    expect(gateA).toMatchObject({ status: 'COMPLETED', completedOn: '2026-02-20', startDate: '2026-01-10', sourceType: 'WATS' });
    expect(ipt).toMatchObject({ status: 'COMPLETED', completedOn: '2026-02-01', sourceType: 'WATS' });
    const tasks = all('task').filter((rec) => rec.activity === gateA.id);
    expect(tasks.map((task) => task.title)).toEqual(['Form 11568', 'Export review']);
    expect(tasks.every((task) => task.status === 'COMPLETED' && task.completedOn === '2026-02-20')).toBe(true);
    // An open step that exists is closed by the date; a cancelled one keeps its status.
    const open = f.activity({ project: one('project', 'number', 'P-1').id, type: 'LAUNCH_GATE_A' });
    const cancelled = f.activity({ project: one('project', 'number', 'P-1').id, type: 'GA_IPT_MEETING', status: 'CANCELLED', cancellationJustification: 'No meeting' });
    const dates = row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'GateA Completion Date': '2026-05-05', 'Date of Meeting (IPT)': '2026-04-04' });
    const first = run([dates]);
    expect(f.get('activity', open.id)).toMatchObject({ status: 'COMPLETED', completedOn: '2026-05-05' });
    // The cancelled step already carries the day it was cancelled: the date of the file is a replacement, kept out unless Replace is checked.
    expect(f.get('activity', cancelled.id)).toMatchObject({ status: 'CANCELLED', completedOn: '2027-01-15' });
    expect(first.report).toContain("Report.xlsx / Sheet1 / row 2: Project 'P-1' already has IPT Meeting Date '2027-01-15'. File value '2026-04-04' was not written.");
    run([dates], { replace: true });
    expect(f.get('activity', cancelled.id)).toMatchObject({ status: 'CANCELLED', completedOn: '2026-04-04' });
  });

  it('R-IMP-21 brings only what is missing when the same file is imported again: nothing created, nothing changed', () => {
    run([FULL()]);
    const counts = ['project', 'part', 'supplier', 'transition', 'sourcing', 'assignment', 'partDemand', 'activity', 'task'].map((entity) => all(entity).length);
    const plan = planOf(FULL());
    expect(plan.creations).toHaveLength(0);
    expect(plan.changes).toHaveLength(0);
    expect(plan.result.errorCount + plan.result.warningCount).toBe(0);
    run([FULL()]);
    expect(['project', 'part', 'supplier', 'transition', 'sourcing', 'assignment', 'partDemand', 'activity', 'task'].map((entity) => all(entity).length)).toEqual(counts);
  });
});

describe('From WATS: the fill rule and the report', () => {
  beforeEach(() => {
    f.ws.store.tx({ label: 'fixture' }, (w) => {
      w.update('project', one('project', 'number', 'P-1').id, { businessUnit: 'Ops', departmentName: 'Machining', type: 'TRANSFER' });
      w.update('transition', all('transition').find((rec) => rec.part === one('part', 'number', 'A-1').id)!.id, { substantiationType: 'CR', pceName: 'Paul' });
    });
  });
  const levelOf = (part: string) => all('transition').find((rec) => rec.part === one('part', 'number', part).id)!;

  it('R-IMP-09 fills what is empty, keeps what differs unless Replace is checked, clears only a clearable field when Clear is checked (F-IMP-02, C-IMP-04, C-IMP-05)', () => {
    const file = [row('P-1', 'One renamed', 'A-1', 'Bracket', '', '', '', '', { 'Business Unit': 'Engineering', 'Department Number': '4500', 'Department Name': '', Decision: '', 'Design PCE Name': 'paul', 'STO-PE Name': 'Sam' })];
    expect(wats().choices).toEqual({ create: true, fill: true, replace: false, clear: false });
    const kept = run(file);
    expect(one('project', 'number', 'P-1')).toMatchObject({ name: 'One', businessUnit: 'Ops', departmentNumber: '4500', departmentName: 'Machining' });
    expect(levelOf('A-1')).toMatchObject({ substantiationType: 'CR', pceName: 'Paul', stoName: 'Sam' });
    expect(kept.report).toContain("Report.xlsx / Sheet1 / row 2: Project 'P-1' already has Business Unit 'Ops'. File value 'Engineering' was not written.");
    expect(kept.report).toContain('- Business Unit: 1 different, not written');
    expect(kept.report).toContain('- Design PCE Name: 1 same');
    expect(kept.report).toContain('- STO-PE Name: 1 written');
    expect(kept.report).toContain('Options: Create, Fill');
    const all4 = run(file, { replace: true, clear: true });
    expect(one('project', 'number', 'P-1')).toMatchObject({ name: 'One renamed', businessUnit: 'Engineering', departmentName: null });
    expect(levelOf('A-1').substantiationType ?? null).toBeNull();
    expect(all4.report).toContain('Options: Create, Fill, Replace, Clear');
    expect(all4.report).toContain('Values replaced or cleared (4):');
    expect(all4.report).toContain("- Replaced: row 2 | Project 'P-1' | Business Unit | 'Ops' -> 'Engineering'");
    expect(all4.report).toContain("- Cleared: row 2 | PN Level 'P-1|A-1' | Decision | 'CR' -> (blank)");
    // The name of a project is not clearable: an empty cell never empties it.
    run([row('P-1', '', 'A-1', '')], { replace: true, clear: true });
    expect(one('project', 'number', 'P-1').name).toBe('One renamed');
    expect(one('part', 'number', 'A-1').description).toBe('Bracket');
  });

  it('R-IMP-10 lets the first row of the file win for a field of a record, and names the other values once', () => {
    const plan = planOf(
      row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'Department Number': '100' }),
      row('P-1', 'One', 'A-2', 'Housing', '', '', '', '', { 'Department Number': '200' }),
      row('P-1', 'One', 'A-2', 'Housing', '', '', '', '', { 'Department Number': '300' }),
    );
    expect(plan.changes.map((change) => [change.fieldLabel, change.after, change.row])).toEqual([['Department Number', '100', 2]]);
    expect(plan.result.warningLines()).toEqual(["Report.xlsx / Sheet1 / rows 3-4 (2 rows): Project 'P-1' -- Department Number '100' from an earlier row of the file is kept. Other values in the file, not applied: '200', '300'."]);
  });

  it('R-IMP-12 never lets a project type outside the list replace a type; a new project falls back on Unknown, or on the first type when it names none (C-IMP-11)', () => {
    const plan = planOf(row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'Project Type': 'Moonshot' }), row('P-8', 'Eight', 'A-1', 'Bracket', '', '', '', '', { 'Project Type': 'Moonshot' }), row('P-7', 'Seven', 'A-1', 'Bracket'));
    expect(plan.result.warningLines()).toEqual([
      "Report.xlsx / Sheet1 / row 2: Project Type 'Moonshot' is not in the list of project types (Setup > Referentials > Value Lists...). Project 'P-1' keeps 'TRANSFER'.",
      "Report.xlsx / Sheet1 / row 3: Project Type 'Moonshot' is not in the list of project types (Setup > Referentials > Value Lists...). Project 'P-8' gets 'Unknown'.",
    ]);
    const made = Object.fromEntries(plan.creations.filter((creation) => creation.entity === 'project').map((creation) => [creation.label, creation.values.type]));
    expect(made).toEqual({ "Project 'P-8'": 'Unknown', "Project 'P-7'": 'TRANSFER' });
    expect(plan.result.counted('Project Type', 'refused')).toBe(2);
    // R-DAT-61: a value is matched to the list without case, spaces nor separators.
    const matched = planOf(row('P-1', 'One', 'A-2', 'Housing', '', '', '', '', { 'Project Type': 'new source', Decision: 'md cram' }));
    expect(matched.changes.map((change) => [change.fieldLabel, change.kind, change.after])).toEqual([['Project Type', 'replace', 'NEW_SOURCE'], ['Decision', 'fill', 'MD-CRAM']]);
  });

  it('R-IMP-13 writes the Decision as the Substantiation Type only when the list has it: one warning names the PN Levels (C-IMP-12)', () => {
    const plan = planOf(row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { Decision: 'Maybe' }), row('P-1', 'One', 'A-2', 'Housing', '', '', '', '', { Decision: 'maybe' }));
    expect(plan.changes).toHaveLength(0);
    expect(plan.result.warningLines()).toEqual(["Report.xlsx / Sheet1 / rows 2-3 (2 rows): Decision 'Maybe' is not in the list of substantiation types (Setup > Referentials > Value Lists...). Not written on PN Level(s): 'P-1|A-1', 'P-1|A-2'."]);
  });

  it('R-IMP-03 reads a code with the zeros of its mask and refuses a date no machine reads the same way; R-IMP-02 a column absent from the file leaves its fields as they were', () => {
    const plan = planOf(row({ number: 1, format: '000' } as never, 'One', 'A-1', 'Bracket', '', '', '', '', { 'Required Starting Date': '10/01/2026', 'Required Ending Date': 46032 }));
    expect(plan.creations.find((creation) => creation.entity === 'project')?.label).toBe("Project '001'");
    expect(plan.result.warningLines()).toEqual(["Report.xlsx / Sheet1 / row 2: Required Starting Date refused: only a real Excel date or the text yyyy-mm-dd is read the same way on every machine. Not written. Values: '10/01/2026'."]);
    expect(plan.creations.find((creation) => creation.entity === 'project')?.values).toMatchObject({ endDate: '2026-01-10' });
    expect(plan.result.buildReport()).toContain('Columns not in the file (their fields were left as they were): Project Type, Business Unit, Department Number, Department Name, Decision, Project Leader, Design PCE Name, STO-PE Name, MA/ME Name, TQE Name, Volume (Yearly), Gate A Created Date, GateA Completion Date, Date of Meeting (IPT)');
  });

  it('C-IMP-02 declares the 16 optional headers of the report, each with the field it feeds and whether Clear may empty it', () => {
    const profile = wats();
    const feeds = (column: string): string[] => profile.targets.flatMap((target) => (target.fields ?? [])
      .filter((field) => field.column === column).map((field) => `${target.entity}.${field.field}${field.clearable ? ' (clear)' : ''}`));
    expect(profile.columns.filter((column) => !column.required).map((column) => [column.label, ...feeds(column.key)])).toEqual([
      ['Project Type', 'project.type'], ['Business Unit', 'project.businessUnit (clear)'], ['Department Number', 'project.departmentNumber (clear)'],
      ['Department Name', 'project.departmentName (clear)'], ['Required Starting Date', 'project.startDate (clear)'], ['Required Ending Date', 'project.endDate (clear)'],
      ['Decision', 'transition.substantiationType (clear)'], ['Project Leader', 'transition.projectCoordinator (clear)'], ['Design PCE Name', 'transition.pceName (clear)'],
      ['STO-PE Name', 'transition.stoName (clear)'], ['MA/ME Name', 'transition.maName (clear)'], ['TQE Name', 'assignment.employee'], ['Volume (Yearly)', 'partDemand.quantity'],
      ['Gate A Created Date', 'activity.startDate'], ['GateA Completion Date', 'activity.completedOn'], ['Date of Meeting (IPT)', 'activity.completedOn'],
    ]);
  });

  it('F-IMP-03 reports the import as the Tracker does: source, options, counts by record, fields, what was not created (F-IMP-02 Create unchecked)', () => {
    const outcome = run([row('P-9', 'Nine', 'A-9', 'New part', '0900', 'Delta'), row('P-1', 'One', 'A-1', 'Bracket', '', '', '', '', { 'MA/ME Name': 'Max' }), row('P-9', 'Nine', 'A-3', 'Gone')], { create: false });
    expect(outcome.title).toBe('PN Level Import Completed with Rejections');
    expect(outcome.status).toBe('Import completed with rejections: 1 error(s), 0 value(s) refused. The log below names each one with its row.');
    expect(outcome.report.split('\n').slice(0, 9)).toEqual([
      'Source: Report.xlsx / Sheet1', 'Options: Fill', '', 'Rows read: 3', 'Rows eligible: 2',
      'Projects created: 0 -- existing completed: 0, unchanged: 1',
      'Suppliers created: 0 -- existing updated: 0',
      'Parts created: 0 -- existing updated: 0',
      'PN Levels created: 0 -- existing completed: 1, unchanged: 0',
    ]);
    expect(outcome.report).toContain('Errors: 1 -- warnings: 0');
    expect(outcome.report).toContain(["Not created -- Create was unchecked (4):", "- Report.xlsx / Sheet1 / row 2: Project 'P-9'", "- Report.xlsx / Sheet1 / row 2: Supplier '0900'", "- Report.xlsx / Sheet1 / row 2: Part 'A-9'", "- Report.xlsx / Sheet1 / row 2: PN Level 'P-9|A-9'"].join('\n'));
    expect(all('project').some((rec) => rec.number === 'P-9')).toBe(false);
    expect(levelOf('A-1').maName).toBe('Max');
  });
});
