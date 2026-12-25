// The PN Level of the Tracker (inventory 04): how it is found and named
// (R-SCH-83), what its creation checks (R-SCH-109) and writes (R-SCH-110),
// what its deletion takes with it (R-SCH-113), its derived columns (R-SCH-114)
// and the full replacement of its sourcing lines (R-SCH-118).
import { describe, expect, it } from 'vitest';
import { refusalText } from '../../src/application/i18n/i18n';
import { deleteRecords, restoreDeleted } from '../../src/application/records/actions';
import { otherSuppliers } from '../../src/application/work/form-lists';
import { lineTwin } from '../../src/application/work/line-rules';
import { replaceSourcingLines } from '../../src/application/work/sourcing-write';
import { deletedPhrase } from '../../src/domain/data/deleted';
import { effective } from '../../src/domain/data/effective';
import type { Writer } from '../../src/application/ports/store';
import { isSystemManaged, readDraft } from '../../src/domain/records/validate';
import { itemLabel, lineLabel } from '../../src/domain/work/model';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

const HINT = 'restore it with Setup > Restore Deleted...';

function said(f: TrackerFixture, fn: (w: Writer) => unknown): string {
  const result = f.ws.store.tryTx({ label: 'try' }, fn);
  return result.ok ? '' : refusalText(f.ws.i18n, result.refusal);
}

describe('finding and naming (R-SCH-83)', () => {
  it('finds a project, a part, a supplier by its normalized number; a deleted one is not found but keeps its number', async () => {
    const f = await trackerFixture();
    const { store } = f.ws;
    const supplier = store.tx({ label: 'x' }, (w) => w.insert('supplier', { number: 'S-01', name: 'Alpha' }));
    expect(store.table('project').byKey({ number: ' p-100 ' })?.id).toBe(f.project.id);
    expect(store.table('part').byKey({ number: '0332417130' })?.id).toBe(f.x1.part);
    expect(store.table('supplier').byKey({ number: 's-01' })?.id).toBe(supplier.id);
    deleteRecords(store, 'project', [f.project.id], { label: 'Delete Project' });
    expect(store.table('project').byKey({ number: 'P-100' })).toBeUndefined();
    expect(store.table('project').byKey({ number: 'P-100' }, { includeDeleted: true })?.id).toBe(f.project.id);
    // Dom_Deleted.TakenMessage: the number as the deleted project holds it, when, by whom, and how it comes back.
    expect(said(f, (w) => w.insert('project', { number: 'p-100', name: 'Again' }))).toBe(`Project Number 'P-100' belongs to a project deleted on 2027-01-15 by Ana: ${HINT}`);
  });

  it('says "deleted on <day> by <who>", the day when it reads, the author when there is one (Tst_Deleted.TestMessages)', () => {
    expect(deletedPhrase({ id: 'a', _v: 1, _deletedOn: '2026-11-23T09:30:00.000Z', _deletedBy: ' J. Smith ' })).toBe('deleted on 2026-11-23 by J. Smith');
    expect(deletedPhrase({ id: 'a', _v: 1, _deletedOn: '2026-11-23T09:30:00.000Z', _deletedBy: '' })).toBe('deleted on 2026-11-23');
    expect(deletedPhrase({ id: 'a', _v: 1, _deletedOn: 'someday', _deletedBy: 'Ann' })).toBe('deleted by Ann');
  });

  it('names a PN Level "P-100 / 0332417130" and an activity "P-100 / 0332417130 - <type>"; a PN Level is found by project and part, the living one first', async () => {
    const f = await trackerFixture();
    const ctx = f.ctx();
    const level = ctx.levels.find((candidate) => candidate.entity === 'transition')!;
    expect(lineLabel(ctx, { level, id: f.x1.id })).toBe('P-100 / 0332417130');
    const activity = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    expect(itemLabel(ctx, activity)).toBe(`P-100 / 0332417130 - ${String(f.partTypes[0]!.name)}`);
    expect(lineTwin(ctx, level, { id: 'new', project: f.project.id, part: f.x1.part })?.id).toBe(f.x1.id);
    expect(lineTwin(ctx, level, { id: f.x1.id, project: f.project.id, part: f.x1.part })).toBeUndefined();
  });
});

describe('creating a PN Level (R-SCH-109)', () => {
  it('needs its project and its part, both living; the pair stays taken by a PN Level living or deleted', async () => {
    const f = await trackerFixture();
    const { store } = f.ws;
    const part = store.tx({ label: 'x' }, (w) => w.insert('part', { number: 'A-3', description: 'Cover' }));
    const other = store.tx({ label: 'x' }, (w) => w.insert('project', { number: 'P-200', name: 'Beta' }));
    expect(said(f, (w) => w.insert('transition', { part: part.id }))).toBe('Please select a Project.');
    expect(said(f, (w) => w.insert('transition', { project: f.project.id }))).toBe('Please select a Part.');
    // A living PN Level keeps its place, whatever writes the new one (form, grid, paste, import).
    expect(said(f, (w) => w.insert('transition', { project: f.project.id, part: f.x1.part }))).toBe('The PN Level P-100 / 0332417130 already exists.');
    // A deleted one too: when, by whom, and how it comes back.
    deleteRecords(store, 'transition', [f.x2.id], { label: 'Delete PN Level' });
    expect(said(f, (w) => w.insert('transition', { project: f.project.id, part: f.x2.part }))).toBe(`The PN Level P-100 / 0332417131 was deleted on 2027-01-15 by Ana: ${HINT}`);
    // Moving a PN Level onto a taken place is refused the same way; an edit that leaves its place alone is not.
    const free = store.tx({ label: 'New PN Level' }, (w) => w.insert('transition', { project: f.project.id, part: part.id }));
    expect(said(f, (w) => w.update('transition', free.id, { part: f.x1.part }))).toBe('The PN Level P-100 / 0332417130 already exists.');
    expect(said(f, (w) => w.update('transition', f.x1.id, { priority: 'High' }))).toBe('');
    // A deleted part, a deleted project.
    deleteRecords(store, 'transition', [free.id], { label: 'Delete PN Level' });
    deleteRecords(store, 'part', [part.id], { label: 'Delete Part' });
    expect(said(f, (w) => w.insert('transition', { project: other.id, part: part.id }))).toBe(`Part Number 'A-3' belongs to a part deleted on 2027-01-15 by Ana: ${HINT}`);
    deleteRecords(store, 'project', [other.id], { label: 'Delete Project' });
    expect(said(f, (w) => w.insert('transition', { project: other.id, part: f.x1.part }))).toBe(`Project Number 'P-200' belongs to a project deleted on 2027-01-15 by Ana: ${HINT}`);
    // The restored PN Level takes its place back.
    expect(restoreDeleted(store, { entity: 'transition', id: f.x2.id }, { label: 'Restore Deleted' }).ok).toBe(true);
    expect(said(f, (w) => w.insert('transition', { project: f.project.id, part: f.x2.part }))).toBe('The PN Level P-100 / 0332417131 already exists.');
  });
});

describe('what a PN Level holds (R-SCH-110)', () => {
  it('reads the number and the name of its project and the number of its part; an empty status reads OPEN; Priority is trimmed', async () => {
    const f = await trackerFixture();
    const { store } = f.ws;
    const value = (field: string): unknown => effective(store, f.ws.settings, 'transition', f.get('transition', f.x1.id), field);
    expect([value('projectNumber'), value('projectName'), value('partNumber')]).toEqual(['P-100', 'Alpha', '0332417130']);
    expect(String(f.x1.id)).toMatch(/^[0-9a-f-]{36}$/);
    expect(value('status')).toBe('OPEN');
    // The copies follow their source: renaming the project is read at once, nothing is stored twice.
    store.tx({ label: 'Edit Project' }, (w) => w.update('project', f.project.id, { name: 'Alpha 2' }));
    expect(value('projectName')).toBe('Alpha 2');
    store.tx({ label: 'Edit PN Level' }, (w) => w.update('transition', f.x1.id, { priority: '  High ', newPartNumber: 'N-1', projectCoordinator: 'Ana' }));
    expect(f.get('transition', f.x1.id)).toMatchObject({ priority: 'High', newPartNumber: 'N-1', projectCoordinator: 'Ana' });
  });

  it('changing the status of a PN Level writes the value alone: no activity follows', async () => {
    const f = await trackerFixture();
    const activity = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedCompletionDate: '2027-03-01' });
    const before = f.ws.store.undoStack().length;
    f.ws.store.tx({ label: 'Edit PN Level' }, (w) => w.update('transition', f.x1.id, { status: 'COMPLETED' }));
    expect(f.get('transition', f.x1.id).status).toBe('COMPLETED');
    expect(f.get('activity', activity.id)).toMatchObject({ status: activity.status, forecastedCompletionDate: '2027-03-01' });
    expect(f.get('activity', activity.id)._v).toBe(activity._v);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
  });
});

describe('deleting a PN Level (R-SCH-113)', () => {
  it('marks the PN Level, its living activities and their tasks under one stamp; what hangs on it stays in the data, hidden with it', async () => {
    const f = await trackerFixture();
    const { store } = f.ws;
    const supplier = store.tx({ label: 'x' }, (w) => w.insert('supplier', { number: 'S-01', name: 'Alpha' }));
    const activity = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    const gone = f.activity({ transition: f.x1.id, type: f.partTypes[1]!.id });
    deleteRecords(store, 'activity', [gone.id], { label: 'Delete Activity' });
    const made = store.tx({ label: 'x' }, (w) => ({
      task: w.insert('task', { activity: activity.id, title: 'PO' }).id,
      sourcing: w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: supplier.id }).id,
    }));
    const elsewhere = f.activity({ transition: f.x2.id, type: f.partTypes[0]!.id });
    f.setToday('2027-02-01');
    const before = store.undoStack().length;
    const report = deleteRecords(store, 'transition', [f.x1.id], { label: 'Delete PN Level' });
    expect(report.ok).toBe(true);
    const stamp = f.get('transition', f.x1.id)._deletedOn;
    expect(String(stamp).slice(0, 10)).toBe('2027-02-01');
    expect(f.get('activity', activity.id)._deletedOn).toBe(stamp);
    expect(f.get('task', made.task)._deletedOn).toBe(stamp);
    // An activity deleted before keeps its own stamp: it does not come back with the PN Level.
    expect(String(f.get('activity', gone.id)._deletedOn).slice(0, 10)).toBe('2027-01-15');
    // The sourcing line stays as it is, hidden with its PN Level; the other PN Level is untouched.
    expect(f.get('sourcing', made.sourcing)._deletedOn ?? '').toBe('');
    expect(store.isHidden('sourcing', made.sourcing)).toBe(true);
    expect(store.isHidden('transition', f.x1.id)).toBe(true);
    expect(store.isHidden('activity', elsewhere.id)).toBe(false);
    // One gesture; the place stays taken; the restoration brings back what left with it, and only that.
    expect(store.undoStack().length).toBe(before + 1);
    expect(said(f, (w) => w.insert('transition', { project: f.project.id, part: f.x1.part }))).toBe(`The PN Level P-100 / 0332417130 was deleted on 2027-02-01 by Ana: ${HINT}`);
    expect(restoreDeleted(store, { entity: 'transition', id: f.x1.id }, { label: 'Restore Deleted' }).ok).toBe(true);
    expect(f.get('activity', activity.id)._deletedOn ?? '').toBe('');
    expect(f.get('task', made.task)._deletedOn ?? '').toBe('');
    expect(String(f.get('activity', gone.id)._deletedOn ?? '')).not.toBe('');
    expect(store.isHidden('sourcing', made.sourcing)).toBe(false);
  });
});

describe('the suppliers of a PN Level (R-SCH-114, R-SCH-118)', () => {
  async function sourced() {
    const f = await trackerFixture();
    const { store } = f.ws;
    const [a, b, c, d] = store.tx({ label: 'x' }, (w) => ['S-01', 'S-02', 'S-03', 'S-04'].map((number) => w.insert('supplier', { number, name: `Name ${number}` }).id)) as [string, string, string, string];
    const lines = store.tx({ label: 'x' }, (w) => [
      w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: a, plant: 'Lyon' }).id,
      w.insert('sourcing', { transition: f.x1.id, role: 'FUTURE', supplier: d }).id,
      w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: b }).id,
      w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', plant: 'No supplier yet' }).id,
      w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: c }).id,
    ]);
    return { f, a, b, c, d, lines };
  }

  it('From Supplier = the first CURRENT line; Other Current = the numbers of the next CURRENT lines, in order, joined by ", "; To Supplier = the first FUTURE line', async () => {
    const { f } = await sourced();
    const line = f.get('transition', f.x1.id);
    expect([line.currentSupplierNumber, line.futureSupplierNumber]).toEqual(['S-01', 'S-04']);
    expect(otherSuppliers(f.ws, f.x1.id, 'CURRENT')).toBe('S-02, S-03');
    expect(otherSuppliers(f.ws, f.x1.id, 'FUTURE')).toBe('');
    expect(otherSuppliers(f.ws, f.x2.id, 'CURRENT')).toBe('');
  });

  it('writing the lines is a full replacement: a line kept holds its id and its place, a line left out is really erased, a new one comes after; the facade follows; ONE gesture', async () => {
    const { f, a, b, c, lines } = await sourced();
    const { store } = f.ws;
    const before = store.undoStack().length;
    // S-01 (the first CURRENT) and the future one are left out, S-02 becomes FUTURE on its own line, S-03 stays, S-01 comes back as a new CURRENT line.
    const done = replaceSourcingLines(f.ws, f.x1.id, [
      { id: lines[2], role: 'future' },
      { id: lines[4], dualSourcePercent: 40, plant: 'Lyon' },
      { role: 'CURRENT', supplier: a },
    ], 'Suppliers');
    expect(done.ok && done.value).toEqual({ written: 3, kept: 2, created: 1, erased: 3 });
    const now = store.table('sourcing').find('transition', f.x1.id);
    expect(now.map((rec) => [rec.role, rec.supplier])).toEqual([['FUTURE', b], ['CURRENT', c], ['CURRENT', a]]);
    expect(now.slice(0, 2).map((rec) => rec.id)).toEqual([lines[2], lines[4]]);
    expect(now[1]).toMatchObject({ plant: 'Lyon', dualSourcePercent: 40 });
    // Really erased: not marked deleted, gone from the table.
    expect([lines[0], lines[1], lines[3]].map((id) => store.table('sourcing').get(id!))).toEqual([undefined, undefined, undefined]);
    const line = f.get('transition', f.x1.id);
    expect([line.currentSupplierNumber, line.futureSupplierNumber, line.currentPlant]).toEqual(['S-03', 'S-02', 'Lyon']);
    expect(otherSuppliers(f.ws, f.x1.id, 'CURRENT')).toBe('S-01');
    // One gesture, undone as one: every line is back, in its place (the first CURRENT line is the first again).
    expect(store.undoStack().length).toBe(before + 1);
    store.undo();
    expect(store.table('sourcing').find('transition', f.x1.id).map((rec) => rec.id)).toEqual(lines);
    expect(f.get('transition', f.x1.id).currentSupplierNumber).toBe('S-01');
    expect(otherSuppliers(f.ws, f.x1.id, 'CURRENT')).toBe('S-02, S-03');
  });

  it('a line refused writes nothing: the lines are as they were', async () => {
    const { f, a, lines } = await sourced();
    const done = replaceSourcingLines(f.ws, f.x1.id, [{ role: 'CURRENT', supplier: a }, { role: 'CURRENT', supplier: a }]);
    expect(!done.ok && refusalText(f.ws.i18n, done.refusal)).toBe('This PN Level already has the current supplier S-01: edit that line instead.');
    expect(f.ws.store.table('sourcing').find('transition', f.x1.id).map((rec) => rec.id)).toEqual(lines);
    const empty = replaceSourcingLines(f.ws, f.x1.id, []);
    expect(empty.ok && empty.value).toEqual({ written: 0, kept: 0, created: 0, erased: 5 });
    expect(f.get('transition', f.x1.id).currentSupplierNumber ?? null).toBeNull();
  });
});

describe('the ECE information of a PN Level (R-SCH-115)', () => {
  const SIX = ['eceQtyNewHardware', 'eceQtyOldHardware', 'eceChangeRequest', 'eceNewPartRequired', 'eceConsumedMaterialQty', 'eceComments'];

  it('six columns the ECE import alone writes: the form and the grid show them read only and never write them', async () => {
    const f = await trackerFixture();
    const def = f.ws.store.entityDef('transition')!;
    const fields = SIX.map((key) => def.fields.find((field) => field.key === key)!);
    expect(fields.map((field) => field.label)).toEqual(['ECE QTY New HW', 'ECE QTY Old HW', 'ECE Change Request', 'ECE New PN Required', 'ECE Consumed Material Qty', 'ECE Comments']);
    expect(fields.every(isSystemManaged)).toBe(true);
    // What the import wrote is there to read; an entry typed for one of them in a form is ignored, the others are read.
    f.ws.store.tx({ label: 'Import ECE' }, (w) => w.update('transition', f.x1.id, { eceQtyNewHardware: 4, eceComments: 'From the ECE file' }));
    const draft = readDraft(def, { eceQtyNewHardware: '9', eceComments: 'typed', priority: 'High' }, { before: f.get('transition', f.x1.id) });
    expect(draft.problems).toEqual([]);
    expect(draft.values).toMatchObject({ priority: 'High' });
    expect('eceQtyNewHardware' in draft.values || 'eceComments' in draft.values).toBe(false);
    expect(f.get('transition', f.x1.id)).toMatchObject({ eceQtyNewHardware: 4, eceComments: 'From the ECE file' });
  });
});
