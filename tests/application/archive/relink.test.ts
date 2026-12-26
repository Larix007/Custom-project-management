// Import Archive, the rules of the data layer of the Tracker (Dat_Archive, Dat_ArchiveLinks): the
// ids of the file, the rows of another project, the parts a PN Level names, the links to the
// reference lists read again from their number, and the values an older file does not carry.
import { describe, expect, it } from 'vitest';
import { archiveCandidates, archiveProjects, archiveQuestion, buildArchive } from '../../../src/application/archive/export';
import { applyImport, planImport, readArchiveFile } from '../../../src/application/archive/import';
import type { ArchiveDocument } from '../../../src/domain/archive/format';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { archiveFeature } from '../../../src/packs/tracker/features/archive';
import { openWorkspace } from '../../support/workspace';
import { docFixture, type DocFixture } from '../documents/support';

async function world(): Promise<{ f: DocFixture; doc: ArchiveDocument; other: DocFixture }> {
  const f = await docFixture('2026-11-23T14:05:09.000Z');
  const type = f.ws.store.table('activityType').all().find((item) => item.level !== 'PROJECT')!;
  f.ws.store.tx({ label: 'fixture' }, (w) => {
    w.insert('activity', { project: f.project, transition: f.x1, type: type.id });
    w.insert('sourcing', { transition: f.x1, role: 'FUTURE', supplier: f.s1, unitCost: 1000 });
  });
  const doc = JSON.parse(buildArchive(f.ws, f.project)!.text) as ArchiveDocument;
  // Another tracker: its own project P300, the same part numbers and supplier numbers under other ids.
  const other = await docFixture('2026-12-01T08:00:00.000Z');
  other.ws.store.tx({ label: 'Rename' }, (w) => w.update('project', other.project, { number: 'P300' }));
  return { f, doc, other };
}
const at = (doc: ArchiveDocument, table: string, column: string) => {
  const found = doc.tables.find((item) => item.name === table)!;
  return { rows: found.rows, i: found.columns.indexOf(column) };
};
const plan = (target: DocFixture, doc: ArchiveDocument) => planImport(target.ws, { fileName: 'P100.json', doc, files: [] });
const refusal = (target: DocFixture, doc: ArchiveDocument): string => { const planned = plan(target, doc); return planned.ok ? '' : planned.refusal.message; };
const notes = (target: DocFixture, doc: ArchiveDocument): string => { const planned = plan(target, doc); return planned.ok ? planned.value.notes.join('\n') : `refused: ${planned.refusal.message}`; };
const NOTHING = '\n\nNothing was imported.\nFile: P100.json';

describe('Import Archive: the ids of the file (R-DAT-47, Dat_Archive.TakenKeys)', () => {
  it('R-DAT-47: a row without id, and an id given to several rows, refuse the import in the words of TakenKeys', async () => {
    const blank = await world();
    const ids = at(blank.doc, 'tb_transition', 'Transition ID');
    ids.rows[1]![ids.i] = '';
    expect(refusal(blank.other, blank.doc)).toBe(`1 row(s) of tb_transition in the archive have no Transition ID (row 2 of the table first).${NOTHING}`);
    const twice = await world();
    const same = at(twice.doc, 'tb_transition', 'Transition ID');
    same.rows[1]![same.i] = same.rows[0]![same.i]!;
    expect(refusal(twice.other, twice.doc)).toBe(`The archive gives the same Transition ID to several rows of tb_transition: ${String(same.rows[0]![same.i])}.${NOTHING}`);
  });

  it('R-DAT-47 R-DAT-45: a row that belongs to another project refuses the import, table by table with its count', async () => {
    const { doc, other } = await world();
    const owner = at(doc, 'tb_transition', 'Project ID');
    owner.rows[1]![owner.i] = 'another-project';
    expect(refusal(other, doc)).toBe(`This archive holds rows of another project: tb_transition (1).${NOTHING}`);
  });

  it('R-DAT-47 F-DAT-11: the rows come back under their own ids, none renumbered, into a tracker that does not use them', async () => {
    const { f, doc, other } = await world();
    const planned = plan(other, doc);
    expect(planned.ok && planned.value.renumbered.size).toBe(0);
    if (!planned.ok) return;
    expect((await applyImport(other.ws, other.library, planned.value)).ok).toBe(true);
    expect(other.ws.store.table('project').get(f.project)).toMatchObject({ number: 'P100' });
    expect(other.ws.store.table('transition').get(f.x1)).toMatchObject({ project: f.project });
  });
});

describe('Import Archive: the file itself (R-GAP-03, Set_Archive.ReadTextFile)', () => {
  it('R-GAP-03 C-GAP-02: an empty file is refused before anything is read, and nothing is imported', async () => {
    const f = await docFixture();
    const read = readArchiveFile(f.ws, f.gateway.bundles, { name: 'P100-2026-11-23.json', bytes: new Uint8Array(0) });
    expect(read.ok ? '' : read.refusal.message).toBe('The file is empty: P100-2026-11-23.json\n\nNothing was imported.\nFile: P100-2026-11-23.json');
    expect(read.ok ? '' : read.refusal.code).toBe('ARCHIVE_FILE_EMPTY');
  });
});

describe('Import Archive: the parts the PN Levels name (R-DAT-49, Dat_Archive.MissingParts)', () => {
  it('R-DAT-49: the parts this tracker does not hold are named before anything is written, and come back WITH the project in the same gesture (Set_ArchiveImport: the import goes on)', async () => {
    const { f, doc, other } = await world();
    const numbers = at(doc, 'tb_transition', 'Part Number');
    numbers.rows[0]![numbers.i] = 'ZZ-404';
    // VBA: "Parts the PN Levels name that this tracker does not hold: ... The PN Levels come back without a link to a part". Here a
    // PN Level always names a part (the expectation of this test was a refusal, which the VBA source contradicts): the part is created with the import.
    const planned = plan(other, doc);
    if (!planned.ok) throw new Error(planned.refusal.message);
    expect(planned.value.notes.join('\n')).toContain('Parts the PN Levels name that this tracker does not hold: ZZ-404. They come back as new parts with their Part Number only (complete them in Setup > Referentials > Parts); Undo takes them back with the project.');
    expect(planned.value.notes.join('\n')).not.toContain('emptied');
    // Nothing is written by the plan.
    expect(other.ws.store.table('project').get(f.project)).toBeUndefined();
    expect(other.ws.store.table('part').all().some((rec) => rec.number === 'ZZ-404')).toBe(false);
    const before = other.ws.store.undoStack().length;
    const written = await applyImport(other.ws, other.library, planned.value);
    expect(written.ok ? '' : written.refusal.message).toBe('');
    expect(written.ok && written.value.text).toContain('ZZ-404');
    const part = other.ws.store.table('part').all().find((rec) => rec.number === 'ZZ-404')!;
    expect(part).toMatchObject({ number: 'ZZ-404', description: '(created by Import Archive)', status: 'Active' });
    expect(other.ws.store.table('transition').where((rec) => rec.project === f.project)).toHaveLength(2);
    expect(other.ws.store.table('transition').get(f.x1)!.part).toBe(part.id);
    // The activity of that PN Level follows it.
    expect(other.ws.store.table('activity').all().find((rec) => rec.project === f.project)!.transition).toBe(f.x1);
    // ONE gesture: Undo takes the project and the part back together.
    expect(other.ws.store.undoStack().length).toBe(before + 1);
    expect(other.ws.store.undo().ok).toBe(true);
    expect(other.ws.store.table('project').get(f.project)).toBeUndefined();
    expect(other.ws.store.table('part').all({ includeDeleted: true }).some((rec) => rec.number === 'ZZ-404')).toBe(false);
  });

  it('R-DAT-49: the archive of an old project whose parts were purged comes back in one gesture, each part under the id the archive kept', async () => {
    const { f, doc } = await world();
    // A tracker that holds none of its parts (the one it came from, after the project left it and its parts were removed).
    const ws = await openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false });
    const planned = planImport(ws, { fileName: 'P100.json', doc, files: [] });
    if (!planned.ok) throw new Error(planned.refusal.message);
    expect(planned.value.brought.map((target) => target.number).sort()).toEqual(['0332417130', '0332417131']);
    const written = await applyImport(ws, undefined, planned.value);
    expect(written.ok ? '' : written.refusal.message).toBe('');
    const purged = { ws };
    const parts = purged.ws.store.table('part').all();
    expect(parts.map((rec) => rec.number).sort()).toEqual(['0332417130', '0332417131']);
    // The ids of the archive are kept: its other rows, and a later archive, still agree with them.
    const original = f.ws.store.table('transition').get(f.x1)!.part;
    expect(purged.ws.store.table('transition').get(f.x1)!.part).toBe(original);
    expect(parts.some((rec) => rec.id === original)).toBe(true);
  });

  it('R-DAT-49: a LIVING archived PN Level that names a part deleted here refuses the import; a deleted PN Level does not', async () => {
    const { doc, other } = await world();
    // The tracker deleted the part 0332417130 (nothing living names it any more).
    other.ws.store.softDelete('transition', [other.x1], { label: 'Delete PN Level' });
    const part = other.ws.store.table('part').all({ includeDeleted: true }).find((rec) => rec.number === '0332417130')!;
    other.ws.store.softDelete('part', [part.id], { label: 'Delete Part' });
    expect(refusal(other, doc)).toBe(`PN Levels of this archive use parts deleted in this tracker: 0332417130. Restore the part(s) 0332417130 first (Setup > Referentials > Restore Deleted...), then import again.${NOTHING}`);
    const deleted = at(doc, 'tb_transition', 'Deleted On');
    const numbers = at(doc, 'tb_transition', 'Part Number');
    const by = at(doc, 'tb_transition', 'Deleted By');
    const row = numbers.rows.find((cells) => cells[numbers.i] === '0332417130')!;
    row[deleted.i] = '2026-11-20T09:00:00.000Z';
    row[by.i] = 'Ana';
    expect(refusal(other, doc)).toBe('');
  });
});

describe('Import Archive: the links to the reference lists (R-DAT-50, Dat_ArchiveLinks.TryRelinked)', () => {
  it('R-DAT-50: an id unknown here becomes the id of the row that carries the number; none carries it: the link is emptied, and both are counted', async () => {
    const { f, doc, other } = await world();
    const numbers = at(doc, 'tb_sourcing', 'Supplier Number');
    const said = notes(other, doc);
    // Two PN Levels to their part, one sourcing line to its supplier.
    expect(said).toContain('3 link(s) to Parts, Suppliers rewritten from their number for this tracker (an archive keeps the ids of where it came from).');
    const planned = plan(other, doc);
    if (!planned.ok) throw new Error(planned.refusal.message);
    await applyImport(other.ws, other.library, planned.value);
    const partHere = other.ws.store.table('part').all().find((rec) => rec.number === '0332417130')!;
    expect(other.ws.store.table('transition').get(f.x1)!.part).toBe(partHere.id);
    expect(other.ws.store.table('sourcing').all().find((rec) => rec.transition === f.x1)!.supplier).toBe(other.s1);
    // A supplier number nobody carries here.
    const gone = await world();
    const cell = at(gone.doc, 'tb_sourcing', 'Supplier Number');
    cell.rows[0]![cell.i] = '9999';
    expect(numbers.i).toBe(cell.i);
    const said2 = notes(gone.other, gone.doc);
    expect(said2).toContain('Suppliers the archive names that this tracker does not hold: 9999.');
    // Here the number of a row is read through its link (a copy, not a stored cell): the note never says the row keeps it.
    expect(said2).toContain('1 link emptied: this tracker has no Suppliers of that number. The row comes back without the number, which is listed above: add it to the reference lists, then choose it again on the row.');
    expect(said2).not.toContain('keeps the number');
    const back = plan(gone.other, gone.doc);
    if (!back.ok) throw new Error(back.refusal.message);
    await applyImport(gone.other.ws, gone.other.library, back.value);
    const line = gone.other.ws.store.table('sourcing').all().find((rec) => rec.transition === gone.f.x1)!;
    expect([line.supplier ?? null, line.supplierNumber ?? null]).toEqual([null, null]);
  });

  it('R-DAT-50: an id this tracker holds stays, whatever its number is today; a blank number leaves the cell as it is', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('project', f.project, { status: 'COMPLETED' }));
    const partOfX1 = String(f.get('transition', f.x1).part);
    const done = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project], 'Team-Tracker');
    if (!done.ok) throw new Error(done.refusal.message);
    // Since the archive, the part was renumbered and its former number given to a new part.
    f.ws.store.tx({ label: 'Renumber' }, (w) => {
      w.update('part', partOfX1, { number: '0332417130-B' });
      w.insert('part', { number: '0332417130', description: 'Another bracket' });
    });
    const source = readArchiveFile(f.ws, f.gateway.bundles, done.value.files[0]!);
    if (!source.ok) throw new Error(source.refusal.message);
    const planned = planImport(f.ws, source.value);
    if (!planned.ok) throw new Error(planned.refusal.message);
    expect(planned.value.notes.join('\n')).not.toContain('rewritten from their number');
    expect((await applyImport(f.ws, f.library, planned.value)).ok).toBe(true);
    expect(f.get('transition', f.x1).part).toBe(partOfX1);
    // A blank number: the link is not read again, the id this tracker holds stays.
    f.ws.store.tx({ label: 'Close again' }, (w) => w.update('project', f.project, { status: 'COMPLETED' }));
    const second = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project], 'Team-Tracker');
    if (!second.ok) throw new Error(second.refusal.message);
    const read = readArchiveFile(f.ws, f.gateway.bundles, second.value.files[0]!);
    if (!read.ok) throw new Error(read.refusal.message);
    const blank = read.value.doc as ArchiveDocument;
    const numbers = at(blank, 'tb_transition', 'Part Number');
    for (const row of numbers.rows) row[numbers.i] = null;
    const again = planImport(f.ws, { ...read.value, doc: blank });
    if (!again.ok) throw new Error(again.refusal.message);
    expect(again.value.tables.find((table) => table.name === 'tb_transition')!.rows.map((row) => row.rec.part)).toContain(partOfX1);
  });
});

describe('Import Archive: an older file (R-DAT-48, Dat_Archive.InsertRows)', () => {
  it('R-DAT-48 R-DAT-18: under schema 17 an empty Forecasted Total Cost is filled from the estimate, and the user is told', async () => {
    const { f, doc, other } = await world();
    doc.schemaVersion = 16;
    const estimate = at(doc, 'tb_activities', 'Estimated Cost');
    estimate.rows[0]![estimate.i] = 1200;
    // A file of before schema 17 has no cost of its own (today a new activity is written with 0, R-SCH-87).
    const cost = at(doc, 'tb_activities', 'Forecasted Total Cost');
    cost.rows[0]![cost.i] = null;
    const planned = plan(other, doc);
    if (!planned.ok) throw new Error(planned.refusal.message);
    expect(planned.value.notes.join('\n')).toContain('1 row(s) of tb_activities written under an older version: Forecasted Total Cost taken from Estimated Cost.');
    await applyImport(other.ws, other.library, planned.value);
    const activity = other.ws.store.table('activity').all().find((rec) => rec.project === f.project || rec.transition === f.x1)!;
    expect(activity.forecastedTotalCost).toBe(120000);
    // A file of today is left as it is.
    const today = await world();
    expect(notes(today.other, today.doc)).not.toContain('older version');
  });

  it('R-IMP-88 R-DAT-48 R-IMP-94: under schema 19 the Start Date typed on an open activity with an end is kept through its Lead Time (Dom_StartDate.ConvertRow, V-256)', async () => {
    const { f, doc, other } = await world();
    doc.schemaVersion = 18;
    const set = (column: string, value: unknown): void => { const cell = at(doc, 'tb_activities', column); cell.rows[0]![cell.i] = value; };
    set('Start Date', '2026-03-01');
    set('Forecasted Completion Date', '2026-03-11');
    set('Lead Time', null);
    const planned = plan(other, doc);
    if (!planned.ok) throw new Error(planned.refusal.message);
    expect(planned.value.notes.join('\n')).toContain('1 row(s) of tb_activities written under an older version: Lead Time set to the days between Start Date and Forecasted Completion Date, so that each keeps its Start Date.');
    await applyImport(other.ws, other.library, planned.value);
    const activity = other.ws.store.table('activity').all().find((rec) => rec.project === f.project || rec.transition === f.x1)!;
    expect([activity.leadTime, activity.startDate, activity.forecastedCompletionDate]).toEqual([10, '2026-03-01', '2026-03-11']);
    // A Lead Time already typed that disagrees is kept, and counted apart: the Start Date follows it.
    const typed = await world();
    typed.doc.schemaVersion = 18;
    const put = (column: string, value: unknown): void => { const cell = at(typed.doc, 'tb_activities', column); cell.rows[0]![cell.i] = value; };
    put('Start Date', '2026-03-01');
    put('Forecasted Completion Date', '2026-03-11');
    put('Lead Time', 4);
    expect(notes(typed.other, typed.doc)).toContain('1 row(s) of tb_activities written under an older version keep their Lead Time, which disagrees with their dates: their Start Date is now Forecasted Completion Date minus Lead Time.');
    // A file of schema 19 or later already says its Lead Time: nothing is translated.
    const current = await world();
    const cell = at(current.doc, 'tb_activities', 'Forecasted Completion Date');
    cell.rows[0]![cell.i] = '2026-03-11';
    expect(notes(current.other, current.doc)).not.toContain('older version');
  });

  it('R-SCH-30 (Dom_StartDate.ConversionNotice): a start without end is left and counted, one that cannot be kept is named, one of a deleted activity is counted apart', async () => {
    const said = async (start: string, end: string | null, deleted = false): Promise<string> => {
      const { doc, other } = await world();
      doc.schemaVersion = 18;
      const set = (column: string, value: unknown): void => { const cell = at(doc, 'tb_activities', column); cell.rows[0]![cell.i] = value; };
      set('Start Date', start);
      set('Forecasted Completion Date', end);
      set('Lead Time', null);
      if (deleted) { set('Deleted On', '2026-04-01 10:00:00'); set('Deleted By', 'Ana'); }
      return notes(other, doc);
    };
    expect(await said('2026-03-01', null)).toContain('1 row(s) of tb_activities written under an older version have no Forecasted Completion Date: their Start Date is left as it is, and follows the Forecasted Completion Date as soon as they get one.');
    const late = await said('2026-03-12', '2026-03-11');
    expect(late).toMatch(/1 Start Date of tb_activities written under an older version could not be kept \(after the Forecasted Completion Date, or too far before it\): it becomes Forecasted Completion Date minus Lead Time\. .+ - .+/);
    expect(late).not.toContain('set to the days between');
    const gone = await said('2026-03-12', '2026-03-11', true);
    expect(gone).toContain('1 deleted row(s) of tb_activities written under an older version: if one is restored, its Start Date becomes Forecasted Completion Date minus Lead Time.');
    expect(gone).not.toContain('could not be kept');
  });

  it('R-DAT-48: a column of the archive this tracker does not know is ignored and named; one it lacks is left empty', async () => {
    const { f, doc, other } = await world();
    const levels = doc.tables.find((table) => table.name === 'tb_transition')!;
    const status = levels.columns.indexOf('Status');
    levels.columns = levels.columns.filter((_, i) => i !== status).concat('Former column');
    levels.rows = levels.rows.map((row) => [...row.filter((_, i) => i !== status), 'x']);
    const planned = plan(other, doc);
    if (!planned.ok) throw new Error(planned.refusal.message);
    expect(planned.value.notes.join('\n')).toContain('Columns of the archive this tracker does not have, ignored:\n- tb_transition: Former column');
    expect((await applyImport(other.ws, other.library, planned.value)).ok).toBe(true);
    expect(other.ws.store.table('transition').get(f.x1)).toBeDefined();
  });
});

describe('Archive Projects and Import Archive: the questions and the state of the tracker (R-GAP-04, Dom_Archive.ArchiveQuestion, ImportQuestion)', () => {
  it('R-GAP-04: the question before archiving says what leaves, in numbers, and how it comes back; only a closed or deleted project is taken', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    expect(archiveCandidates(f.ws)).toEqual([]);
    const open = await archiveProjects(f.ws, {}, [f.project]);
    expect(open.ok ? '' : open.refusal.message).toContain('The project P100 is neither closed nor deleted: only a closed or deleted project is archived.');
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('project', f.project, { status: 'CANCELLED' }));
    const candidates = archiveCandidates(f.ws);
    expect(candidates.map((item) => item.label)).toEqual(['P100 - Alpha (CANCELLED)']);
    const question = archiveQuestion(f.ws, candidates);
    expect(question.split('\n\n')[0]).toBe('Archive 1 project(s)?');
    expect(question).toContain(`Then, only if every file was written and checked, the projects LEAVE the tracker with everything that depends on them: ${candidates[0]!.rows} row(s) in all (PN Levels, activities, tasks, budget, purchase orders, document references and quotes, assignments, sourcing, ECE rows, baselines), deleted rows included. Power BI no longer sees them. The document files stay where they are.`);
    expect(question).toContain('Import Archive... brings a project back');
    // The project is listed, then reopened by somebody before the answer: nothing leaves.
    f.ws.store.tx({ label: 'Reopen' }, (w) => w.update('project', f.project, { status: 'ACTIVE' }));
    const late = await archiveProjects(f.ws, {}, candidates.map((item) => item.id));
    expect(late.ok).toBe(false);
    expect(f.ws.store.table('project').get(f.project)).toBeDefined();
  });

  it('R-GAP-04: the question before importing names the project, the file, the rows and the tables', async () => {
    const { doc, other } = await world();
    const planned = plan(other, doc);
    if (!planned.ok) throw new Error(planned.refusal.message);
    const tables = doc.tables.filter((table) => table.rows.length > 0).length;
    const rows = doc.tables.reduce((sum, table) => sum + table.rows.length, 0);
    expect(planned.value.question).toBe(`Import the project P100 - Alpha from P100.json?\n\n${rows} row(s) in ${tables} table(s) come back into the tracker, with their own ids.`);
  });
});

describe('the perimeter of the file and the links read again (R-DAT-46, C-DAT-62, C-DAT-65, F-DAT-10)', () => {
  it('C-DAT-65 R-DAT-50: the links of Dat_ArchiveLinks.LinkSpecs are the ones the pack reads again from their number', () => {
    const relinked: string[] = [];
    for (const def of trackerPack.entities) {
      for (const field of def.fields) {
        const relink = field.kind === 'ref' ? archiveFeature.relink!.find((item) => item.entity === field.ref) : undefined;
        const copy = relink && def.fields.find((item) => item.options?.copy === true && item.inherit?.some((step) => 'via' in step && step.via === field.key && step.field === relink.numberField));
        if (copy) relinked.push(`${def.exportTable}|${field.export?.column ?? field.label}|${copy.export?.column ?? copy.label}`);
      }
    }
    expect(relinked).toEqual([
      'tb_transition|Part ID|Part Number',
      'tb_purchase_orders|Supplier ID|Supplier Number',
      'tb_assignments|Employee ID|Employee Number',
      'tb_sourcing|Supplier ID|Supplier Number',
      'tb_quotes|Supplier ID|Supplier Number',
    ]);
    // The three others of LinkSpecs are not columns of their own here: the suppliers of a PN Level are
    // those of its sourcing lines, and an activity follows the part of its PN Level.
    const level = trackerPack.entities.find((def) => def.key === 'transition')!;
    expect(level.fields.find((field) => field.export?.column === 'Future Supplier ID' || field.label === 'Future Supplier ID')?.readOnly).toBe(true);
    const activity = trackerPack.entities.find((def) => def.key === 'activity')!;
    expect(activity.fields.find((field) => field.key === 'transition')?.options?.link).toMatchObject({ by: 'path', path: 'part' });
  });

  it('F-DAT-10 R-DAT-46 C-DAT-62: one file per project, <Project Number>-<yyyy-mm-dd>.json, with the schema of the day, the columns and the rows; the rows leave only once every file is written and checked', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    const beta = f.insert('project', { number: 'P200', name: 'Beta', status: 'COMPLETED' });
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('project', f.project, { status: 'COMPLETED' }));
    // One of the two cannot be archived any more: nothing is written, nothing leaves.
    const refused = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project, 'gone'], 'Team-Tracker');
    expect(refused.ok).toBe(false);
    expect(f.ws.store.table('transition').count()).toBe(2);
    const stack = f.ws.store.undoStack().length;
    const done = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project, beta.id], 'Team-Tracker');
    if (!done.ok) throw new Error(done.refusal.message);
    expect(done.value.files.map((file) => file.name)).toEqual(['P100-2026-11-23.json', 'P200-2026-11-23.json']);
    const doc = JSON.parse(new TextDecoder().decode(done.value.files[0]!.bytes)) as ArchiveDocument;
    expect(doc).toMatchObject({ format: 'tracker-project-archive', schemaVersion: 23, projectNumber: 'P100' });
    expect(doc.tables).toHaveLength(18);
    expect(doc.tables.every((table) => table.columns.length > 0 && Array.isArray(table.rows))).toBe(true);
    // Both projects left in ONE gesture: one Undo brings both back (the Tracker emptied its undo list instead).
    expect(f.ws.store.table('project').count({ includeDeleted: true })).toBe(0);
    expect(f.ws.store.undoStack().length).toBe(stack + 1);
    f.ws.store.undo();
    expect(f.ws.store.table('project').count()).toBe(2);
    expect(f.ws.store.table('transition').count()).toBe(2);
  });
});
