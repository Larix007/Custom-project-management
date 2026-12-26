// The rules of the referentials of the Tracker as the VBA holds them (Ref_Projects, Ref_Parties, Ref_Roles,
// Ref_Stages, Ref_Gates, Dom_Roles, Dat_Deleted, Dat_Currencies), whatever writes: form, grid, pasted list, import.
import { describe, expect, it } from 'vitest';
import { setDefaultCurrency, setRate } from '../../src/application/budget/currencies';
import { refusalText } from '../../src/application/i18n/i18n';
import { commitImport, prepareImport } from '../../src/application/imports/engine';
import { importProfile } from '../../src/application/imports/profiles';
import { createRecord, deleteRecords, restoreDeleted, updateRecord, updateRecords } from '../../src/application/records/actions';
import { deletedLabel, wordedDeleteQuestion } from '../../src/domain/records';
import type { Refusal } from '../../src/domain/model/records';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

const said = (fx: TrackerFixture, outcome: { ok: boolean; refusal?: Refusal; error?: Refusal }): string => {
  const refusal = outcome.refusal ?? outcome.error;
  return outcome.ok || !refusal ? 'OK' : refusalText(fx.ws.i18n, refusal);
};

describe('referential rules of the Tracker pack', () => {
  it('R-CFG-03 a Project, Part or Supplier Number never changes once the record exists; the other fields do', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const renumbered = updateRecord(store, 'project', fx.project.id, { number: 'P-999' });
    expect(renumbered.ok).toBe(false);
    expect(said(fx, renumbered)).toBe('Project Number cannot be changed once the Project exists.');
    expect(store.table('project').get(fx.project.id)!.number).toBe('P-100');
    expect(updateRecord(store, 'project', fx.project.id, { name: 'Renamed' }).ok).toBe(true);
    const part = store.table('part').all()[0]!;
    expect(said(fx, updateRecord(store, 'part', part.id, { number: 'X-1' }))).toBe('Part Number cannot be changed once the Part exists.');
    const supplier = createRecord(store, 'supplier', { number: 'S-1', name: 'One' });
    expect(supplier.ok).toBe(true);
    const supplierId = store.table('supplier').all().find((rec) => rec.number === 'S-1')!.id;
    expect(said(fx, updateRecord(store, 'supplier', supplierId, { number: 'S-2' }))).toBe('Supplier Number cannot be changed once the Supplier exists.');
    // The same rule for the cells of a grid and a pasted block (one gesture on several records): nothing is written.
    const pasted = updateRecords(store, 'part', store.table('part').all().map((rec) => ({ id: rec.id, patch: { number: `${String(rec.number)}-X`, description: 'Pasted' } })));
    expect(pasted.ok).toBe(false);
    expect(store.table('part').get(part.id)).toMatchObject({ number: part.number, description: part.description });
    // The number typed again as it is changes nothing and is accepted.
    expect(updateRecords(store, 'part', [{ id: part.id, patch: { number: part.number, description: 'Kept' } }]).ok).toBe(true);
  });

  it('R-CFG-03 R-CFG-12 R-CFG-17 a number, a code or a name already taken is refused in the words of the Tracker', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    expect(said(fx, createRecord(store, 'project', { number: 'p-100', name: 'Twin' }))).toBe("A project with Project Number 'p-100' already exists.");
    expect(said(fx, createRecord(store, 'part', { number: '0332417130', description: 'Twin' }))).toBe('- Part Number already exists: 0332417130.');
    expect(createRecord(store, 'supplier', { number: 'S-1', name: 'One' }).ok).toBe(true);
    expect(said(fx, createRecord(store, 'supplier', { number: 's-1', name: 'Twin' }))).toBe('- Supplier Number already exists.');
    const type = store.table('activityType').all()[0]!;
    const twin = createRecord(store, 'activityType', { name: String(type.name).toUpperCase(), level: type.level, stage: type.stage });
    expect(said(fx, twin)).toBe(`The type '${type.id}' already carries the name '${String(type.name)}'.`);
  });

  it('R-CFG-12 a role is stored under its normalised code, accepts both levels and goes last (highest order + 10); its code never changes', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const highest = Math.max(0, ...store.table('role').all().map((rec) => Number(rec.sortOrder ?? 0)));
    expect(createRecord(store, 'role', { code: ' new role ', name: 'New role' }).ok).toBe(true);
    const role = store.table('role').all().find((rec) => rec.name === 'New role')!;
    expect(role.code).toBe('NEWROLE');
    expect(role.scope).toBe('BOTH');
    expect(role.sortOrder).toBe(highest + 10);
    expect(said(fx, createRecord(store, 'role', { code: 'New Role', name: 'Twin' }))).toBe("Role Code 'NEWROLE' already exists.");
    expect(said(fx, updateRecord(store, 'role', role.id, { code: 'OTHER' }))).toBe('Role Code: NEWROLE  (the assignments carry it)');
    expect(updateRecord(store, 'role', role.id, { name: 'Renamed' }).ok).toBe(true);
  });

  it('R-CFG-13 an assignment says what it lacks and why a role does not fit, in the words of the Tracker', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    store.tx({ label: 'people' }, (w) => {
      w.insert('employee', { number: 'E-1', firstName: 'Ana', lastName: 'Lee' });
      w.insert('role', { code: 'PRJ', name: 'Project only', scope: 'PROJECT' });
      w.insert('role', { code: 'PNL', name: 'Level only', scope: 'TRANSITION' });
    });
    const employee = store.table('employee').all()[0]!;
    const byCode = (code: string) => store.table('role').all().find((rec) => rec.code === code)!;
    expect(said(fx, createRecord(store, 'assignment', { role: byCode('PRJ').id, employee: employee.id })))
      .toBe('Project Number is required: an assignment always belongs to a project, even when it names a part.');
    expect(said(fx, createRecord(store, 'assignment', { project: fx.project.id, role: byCode('PRJ').id })))
      .toBe('Employee ID is required: a role with nobody in it is not an assignment.');
    expect(said(fx, createRecord(store, 'assignment', { project: fx.project.id, transition: fx.x1.id, role: byCode('PRJ').id, employee: employee.id })))
      .toBe("Role 'PRJ' cannot be held on a PN Level.");
    expect(said(fx, createRecord(store, 'assignment', { project: fx.project.id, role: byCode('PNL').id, employee: employee.id })))
      .toBe("Role 'PNL' does not accept the PROJECT level.");
    // Dom_Roles.ScopeRefusal: a role held on a project cannot become PN Level (each place starts with vbLf: an empty line comes before the first).
    store.tx({ label: 'held' }, (w) => {
      const both = w.insert('role', { code: 'ANY', name: 'Any' });
      w.insert('assignment', { project: fx.project.id, role: both.id, employee: employee.id });
    });
    expect(said(fx, updateRecord(store, 'role', byCode('ANY').id, { scope: 'TRANSITION' }))).toBe(
      "The Role Scope of 'ANY' cannot become PN Level: the role is assigned on 1 project(s):\n\n- P-100\n\nDelete these assignments first (Setup > Role Assignments...), or keep the scope.",
    );
  });

  it('R-CFG-27 stages: a name used twice (case aside) and a colour that is not #RRGGBB are refused; the last stage stays', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const stages = store.table('stage').all();
    const first = stages[0]!;
    expect(said(fx, createRecord(store, 'stage', { name: String(first.name).toUpperCase(), color: '#112233' }))).toBe(`- The name ${String(first.name).toUpperCase()} is used twice.`);
    expect(said(fx, createRecord(store, 'stage', { name: 'No colour' }))).toMatch(/^(Color is required\.|No colour: the colour must read #RRGGBB, got ''\.)$/);
    expect(said(fx, createRecord(store, 'stage', { name: 'Bad colour', color: 'red' }))).toBe("Bad colour: the colour must read #RRGGBB, got 'red'.");
    expect(createRecord(store, 'stage', { name: 'Fine', color: '#A1B2C3' }).ok).toBe(true);
    const fine = store.table('stage').all().find((rec) => rec.name === 'Fine')!;
    expect(Number(fine.sortOrder)).toBeGreaterThan(Math.max(...stages.map((rec) => Number(rec.sortOrder ?? 0))));
    // Every stage but one goes; the last one is refused.
    const all = store.table('stage').all().map((rec) => rec.id);
    const emptied = store.tryTx({ label: 'empty the stages' }, (w) => { for (const id of all) w.remove('stage', id); });
    expect(emptied.ok).toBe(false);
    expect(emptied.ok ? '' : refusalText(fx.ws.i18n, emptied.refusal)).toBe('- At least one stage is needed.');
    expect(store.table('stage').all()).toHaveLength(all.length);
  });

  it('R-CFG-17 R-CFG-28 a Milestone Template projects follow is not deleted, and says who follows it', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const template = createRecord(store, 'milestoneTemplate', { name: 'Special' });
    expect(template.ok).toBe(true);
    const made = store.table('milestoneTemplate').all().find((rec) => rec.name === 'Special')!;
    expect(updateRecord(store, 'project', fx.project.id, { milestoneTemplate: made.id }).ok).toBe(true);
    const removed = store.tryTx({ label: 'delete template' }, (w) => void w.remove('milestoneTemplate', made.id));
    expect(removed.ok).toBe(false);
    expect(removed.ok ? '' : refusalText(fx.ws.i18n, removed.refusal)).toBe('These templates cannot be deleted:\n\n- Special: 1 project(s) follow it; give them another template first.');
  });

  it('R-DAT-41 a task whose title was taken again cannot come back, in the words of the Tracker; R-DAT-39 R-APP-56 deleted records are named, never by an identifier', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const activity = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    const typeName = String(fx.partTypes[0]!.name);
    store.tx({ label: 'task' }, (w) => void w.insert('task', { activity: activity.id, title: 'Check' }));
    const task = store.table('task').all()[0]!;
    expect(deleteRecords(store, 'task', [task.id]).ok).toBe(true);
    const deletedTask = store.restoreCandidates().find((candidate) => candidate.entity === 'task')!;
    expect(deletedLabel(store, store.entityDef('task')!, deletedTask.rec)).toBe(`'Check' of P-100 / 0332417130 - ${typeName}`);
    store.tx({ label: 'twin' }, (w) => void w.insert('task', { activity: activity.id, title: 'check' }));
    const back = restoreDeleted(store, { entity: 'task', id: task.id });
    expect(back.ok).toBe(false);
    expect(back.refusal ? refusalText(fx.ws.i18n, back.refusal) : '').toBe("The task 'Check' cannot come back: its activity already has a living task of that title.");
    // A PN Level and its activity, deleted: "PN Level P1 / 123", "P1 / 123 - Gate A"; a project step has no part.
    const step = fx.activity({ type: fx.projectTypes[0]!.id });
    expect(deleteRecords(store, 'activity', [step.id]).ok).toBe(true);
    expect(deleteRecords(store, 'transition', [fx.x1.id]).ok).toBe(true);
    const labels = store.restoreCandidates().map((candidate) => `${candidate.entity}: ${deletedLabel(store, store.entityDef(candidate.entity)!, candidate.rec)}`);
    expect(labels).toContain('transition: P-100 / 0332417130');
    expect(labels).toContain(`activity: P-100 - ${String(fx.projectTypes[0]!.name)}`);
    for (const label of labels) expect(label).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});

const HEADERS = ['Instance number', 'Project Name', 'Part Number', 'Description', 'Incumbent Vendor Code', 'Incumbent Vendor Name', 'Future vendor code', 'Future Vendor Name'];

describe('the Budget Currency of a project (Tracker pack)', () => {
  it('R-DAT-56 R-IMP-06 C-CFG-34 a new project STORES the default currency (use case and WATS import); Set as Default never relabels an existing one; a blank reads USD', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    // The fixture project was created while USD was the default: it holds USD.
    expect(store.table('project').get(fx.project.id)!.budgetCurrency).toBe('USD');
    expect(setRate(fx.ws, 'CAD', '0.74').ok).toBe(true);
    expect(setDefaultCurrency(fx.ws, 'CAD').ok).toBe(true);
    // R-DAT-57: the existing project keeps its currency.
    expect(store.table('project').get(fx.project.id)!.budgetCurrency).toBe('USD');
    expect(createRecord(store, 'project', { number: 'P-200', name: 'Beta' }).ok).toBe(true);
    expect(store.table('project').all().find((rec) => rec.number === 'P-200')!.budgetCurrency).toBe('CAD');
    // Imp_WatsCommit.AddProject: the project an import creates stores it too.
    const rows = [HEADERS, ['P-9', 'Nine', 'A-9', 'New part', '', '', '', '']];
    const prepared = prepareImport(importProfile(fx.ws.config, 'wats')!, [{ name: 'Sheet1', rows }], 'Report.xlsx')!;
    expect(commitImport(fx.ws, prepared, { create: true, fill: true, replace: false, clear: false }, 2027).ok).toBe(true);
    expect(store.table('project').all().find((rec) => rec.number === 'P-9')!.budgetCurrency).toBe('CAD');
    // A currency typed wins over the default; a workbook read as stored keeps its blank, which reads USD (Dom_Rules.StoredCurrency).
    expect(createRecord(store, 'project', { number: 'P-300', name: 'Gamma', budgetCurrency: 'USD' }).ok).toBe(true);
    expect(store.table('project').all().find((rec) => rec.number === 'P-300')!.budgetCurrency).toBe('USD');
    expect(setDefaultCurrency(fx.ws, 'USD').ok).toBe(true);
    expect(store.table('project').all().find((rec) => rec.number === 'P-200')!.budgetCurrency).toBe('CAD');
  });
});

describe('deleting purchase orders (Tracker pack)', () => {
  it('R-BUD-88 the question says what the budget entries keep and how to keep a trace instead (Bud_Orders.DeleteSelected)', async () => {
    const fx = await trackerFixture();
    const general = { ask: 'Delete?', withCascade: 'With:', after: 'It can be undone.' };
    const question = (count: number) => wordedDeleteQuestion((sentence) => {
      const key = `records.${sentence}.purchaseOrder`;
      const worded = fx.ws.i18n.t(key, { count });
      return worded === key ? undefined : worded;
    }, general, { one: count === 1, restorable: false, cascade: '' });
    const advisory = 'Budget entries keep the order numbers they cite. To keep a trace instead, set the order to CANCELLED: it leaves the committed amount.';
    expect(question(1)).toBe(`Delete the 1 selected purchase order(s)?\n\n${advisory}`);
    expect(question(3)).toBe(`Delete the 3 selected purchase order(s)?\n\n${advisory}`);
    expect(fx.ws.store.entityDef('purchaseOrder')!.removal).toBe('hard');
  });
});
