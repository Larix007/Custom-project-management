// Archive Projects and Import Archive on a Tracker workspace: the candidates, the file, the real
// removal in one gesture, and the way back into the same workspace or into another one.
import { describe, expect, it } from 'vitest';
import { archiveCandidates, archiveProjects, archiveQuestion, buildArchive, filterBeyond } from '../../../src/application/archive/export';
import { applyImport, planImport, readArchiveFile } from '../../../src/application/archive/import';
import { archiveContext } from '../../../src/application/archive/context';
import { attachFile } from '../../../src/application/documents/holders';
import type { ArchiveDocument } from '../../../src/domain/archive/format';
import { docFixture, pdf, type DocFixture } from '../documents/support';

async function filled(): Promise<DocFixture & { doc: string; quote: string; activity: string }> {
  const f = await docFixture('2026-11-23T14:05:09.000Z');
  const type = f.ws.store.table('activityType').all().find((item) => item.level !== 'PROJECT')!;
  const made = f.ws.store.tx({ label: 'fixture' }, (w) => {
    const activity = w.insert('activity', { project: f.project, transition: f.x1, type: type.id });
    w.insert('task', { activity: activity.id, title: 'Call the supplier' });
    const doc = w.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const quote = w.insert('quote', { transition: f.x1, supplier: f.s1, number: 'Q-9', unitPrice: 1000 });
    w.insert('sourcing', { transition: f.x1, role: 'FUTURE', supplier: f.s1, unitCost: 1000, quote: quote.id });
    w.insert('project', { number: 'P200', name: 'Beta' });
    return { doc: doc.id, quote: quote.id, activity: activity.id };
  });
  return { ...f, ...made };
}
const close = (f: DocFixture): void => { f.ws.store.tx({ label: 'Close' }, (w) => w.update('project', f.project, { status: 'COMPLETED' })); };
const counts = (f: DocFixture): Record<string, number> => Object.fromEntries(
  ['project', 'transition', 'activity', 'task', 'externalRef', 'quote', 'sourcing', 'part', 'supplier'].map((entity) => [entity, f.ws.store.table(entity).count({ includeDeleted: true })]));

describe('Archive Projects (Set_Archive)', () => {
  it('R-IMP-81 F-IMP-21 C-IMP-51: only a closed or deleted project with a number can be archived', async () => {
    const f = await filled();
    expect(archiveCandidates(f.ws)).toEqual([]);
    expect(filterBeyond(f.ws)).toBe(15);
    close(f);
    const [candidate] = archiveCandidates(f.ws);
    expect(candidate).toMatchObject({ number: 'P100', label: 'P100 - Alpha (COMPLETED)', deleted: false });
    expect(candidate!.rows).toBeGreaterThanOrEqual(8);
    const beta = f.ws.store.table('project').all().find((rec) => rec.number === 'P200')!;
    f.ws.store.softDelete('project', [beta.id], { label: 'Delete' });
    expect(archiveCandidates(f.ws).map((item) => item.label)).toEqual(['P100 - Alpha (COMPLETED)', 'P200 - Beta (deleted on 2026-11-23 by Ana)']);
    expect(archiveQuestion(f.ws, archiveCandidates(f.ws))).toContain('Archive 2 project(s)?');
    expect(archiveQuestion(f.ws, archiveCandidates(f.ws))).toContain('LEAVE the tracker');
    const refused = await archiveProjects(f.ws, {}, [f.project, 'nope']);
    expect(refused.ok).toBe(false);
  });

  it('R-IMP-82 R-IMP-84 C-IMP-49 C-IMP-52: the archive holds the 18 tables of the project perimeter, parents first, under the Tracker names', async () => {
    const f = await filled();
    const context = archiveContext(f.ws)!;
    expect(context.order).toHaveLength(18);
    expect(context.order[0]!.key).toBe('project');
    expect(context.order.findIndex((def) => def.key === 'transition')).toBeLessThan(context.order.findIndex((def) => def.key === 'activity'));
    expect(context.order.findIndex((def) => def.key === 'quote')).toBeLessThan(context.order.findIndex((def) => def.key === 'sourcing'));
    const built = buildArchive(f.ws, f.project, 'Team-Tracker')!;
    const doc = JSON.parse(built.text) as ArchiveDocument;
    expect(doc).toMatchObject({ format: 'tracker-project-archive', formatVersion: 1, schemaVersion: 23, projectNumber: 'P100', projectName: 'Alpha', archivedOn: '2026-11-23T14:05:09', archivedBy: 'Ana', sourceWorkbook: 'Team-Tracker' });
    expect(doc.tables.map((table) => table.name).slice(0, 2)).toEqual(['tb_projects', 'tb_transition']);
    expect(doc.tables).toHaveLength(18);
    const transitions = doc.tables.find((table) => table.name === 'tb_transition')!;
    expect(transitions.rows).toHaveLength(2);
    // A copy is written from the record it follows (R-DAT-85); a number kept as text keeps its zeros.
    expect(transitions.rows[0]![transitions.columns.indexOf('Project Number')]).toBe('P100');
    expect(transitions.rows.map((row) => row[transitions.columns.indexOf('Part Number')])).toEqual(['0332417130', '0332417131']);
    const quotes = doc.tables.find((table) => table.name === 'tb_quotes')!;
    expect(quotes.rows[0]![quotes.columns.indexOf('Unit Price')]).toBe(10);
    // The other project stays out.
    expect(doc.tables[0]!.rows).toHaveLength(1);
  });

  it('R-IMP-83 R-IMP-85 C-IMP-50: each project is written to its own file, checked, then really removed with its rows in ONE gesture that Undo takes back', async () => {
    const f = await filled();
    close(f);
    const before = counts(f);
    const stack = f.ws.store.undoStack().length;
    const done = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project], 'Team-Tracker');
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.files.map((file) => file.name)).toEqual(['P100-2026-11-23.json']);
    expect(done.value.text).toContain('1 project(s) archived');
    expect(counts(f)).toEqual({ ...before, project: 1, transition: 0, activity: 0, task: 0, externalRef: 0, quote: 0, sourcing: 0 });
    expect(f.ws.store.undoStack().length).toBe(stack + 1);
    f.ws.store.undo();
    expect(counts(f)).toEqual(before);
    expect(f.ws.store.table('sourcing').all()[0]!.quote).toBe(f.quote);
  });
});

describe('Import Archive (Set_ArchiveImport)', () => {
  async function archived(f: Awaited<ReturnType<typeof filled>>) {
    close(f);
    const done = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project], 'Team-Tracker');
    if (!done.ok) throw new Error(done.refusal.message);
    return done.value.files[0]!;
  }
  const plan = (f: DocFixture, file: { name: string; bytes: Uint8Array }) => {
    const source = readArchiveFile(f.ws, f.gateway.bundles, file);
    if (!source.ok) return source;
    return planImport(f.ws, source.value);
  };

  it('R-IMP-88 F-IMP-22: an archive comes back with its own ids, parents first, in ONE gesture', async () => {
    const f = await filled();
    const before = counts(f);
    const file = await archived(f);
    const planned = plan(f, file);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.label).toBe('P100 - Alpha');
    expect(planned.value.question).toContain('Import the project P100 - Alpha from P100-2026-11-23.json?');
    expect(planned.value.question).toContain('come back into the tracker, with their own ids.');
    expect(planned.value.renumbered.size).toBe(0);
    const stack = f.ws.store.undoStack().length;
    const imported = await applyImport(f.ws, f.library, planned.value);
    expect(imported.ok && imported.value.text).toContain('The project P100 - Alpha was imported from P100-2026-11-23.json:');
    expect(f.ws.store.undoStack().length).toBe(stack + 1);
    expect(counts(f)).toEqual(before);
    expect(f.get('project', f.project)).toMatchObject({ number: 'P100', status: 'COMPLETED' });
    expect(f.get('externalRef', f.doc)).toMatchObject({ type: 'ERF', number: 'ERF-1', project: f.project });
    expect(f.ws.store.table('sourcing').all()[0]).toMatchObject({ quote: f.quote, supplier: f.s1, unitCost: 1000 });
    expect(f.get('activity', f.activity).transition).toBe(f.x1);
    f.ws.store.undo();
    expect(f.ws.store.table('transition').count({ includeDeleted: true })).toBe(0);
  });

  it('R-IMP-87: a project is never imported twice — present, deleted, or with rows left behind', async () => {
    const f = await filled();
    const built = buildArchive(f.ws, f.project)!;
    const file = { name: 'P100.json', bytes: new TextEncoder().encode(built.text) };
    const message = (): string => { const planned = plan(f, file); return planned.ok ? '' : planned.refusal.message; };
    expect(message()).toBe('The project P100 (or its Project ID) is already in this tracker: a project is never imported twice. Archive the one in the tracker first if this file must replace it.\n\nNothing was imported.\nFile: P100.json');
    f.ws.store.softDelete('project', [f.project], { label: 'Delete' });
    expect(message()).toContain('is already in this tracker, deleted: restore it with Setup > Referentials > Restore Deleted... instead');
    const text = (bytes: string) => { const source = readArchiveFile(f.ws, f.gateway.bundles, { name: 'x.json', bytes: new TextEncoder().encode(bytes) }); return source.ok ? (() => { const p = planImport(f.ws, source.value); return p.ok ? '' : p.refusal.message; })() : source.refusal.message; };
    expect(text('not json')).toBe('This file is not a Tracker project archive: it is not valid JSON.\n\nNothing was imported.\nFile: x.json');
    expect(text('{"format": "other"}')).toContain('The file is not a Tracker project archive (its format is "other").');
    expect(text(built.text.replace('"schemaVersion": 23', '"schemaVersion": 24'))).toContain('This archive comes from a newer tracker (schema 24) than this add-in knows (schema 23)');
  });

  it('R-IMP-87 R-IMP-88: into another tracker — links to parts and suppliers follow their number, an id already used is renumbered, unknown columns are reported', async () => {
    const f = await filled();
    await attachFile(f.ws, f.library, { entity: 'externalRef', id: f.doc }, pdf('form.pdf', 'signed'));
    const file = await archived(f);
    expect(file.name).toBe('P100-2026-11-23.zip');
    const other = await docFixture('2026-12-01T08:00:00.000Z');
    // The other tracker holds another project P300, its own part 0332417130 and its supplier S1 under other ids.
    other.ws.store.tx({ label: 'Rename' }, (w) => w.update('project', other.project, { number: 'P300' }));
    const taken = other.insert('externalRef', { id: f.doc, type: 'ERF', number: 'X', project: other.project });
    expect(taken.id).toBe(f.doc);
    const planned = plan(other, file);
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    expect(planned.value.renumbered.size).toBe(1);
    expect(planned.value.notes.join('\n')).toContain('rewritten from their number');
    const imported = await applyImport(other.ws, other.library, planned.value);
    expect(imported.ok ? '' : imported.refusal.message).toBe('');
    const project = other.ws.store.table('project').all().find((rec) => rec.number === 'P100')!;
    expect(project.id).toBe(f.project);
    const levels = other.ws.store.table('transition').where((rec) => rec.project === project.id);
    const partOfOther = other.ws.store.table('part').all().find((rec) => rec.number === '0332417130')!;
    expect(levels).toHaveLength(2);
    expect(levels.map((rec) => rec.part)).toContain(partOfOther.id);
    expect(other.ws.store.table('sourcing').all()[0]!.supplier).toBe(other.s1);
    const docs = other.ws.store.table('externalRef').where((rec) => rec.project === project.id);
    expect(docs).toHaveLength(1);
    expect(docs[0]!.id).not.toBe(f.doc);
    expect(docs[0]).toMatchObject({ number: 'ERF-1', documentPath: 'P100\\ERF\\form.pdf' });
    expect(new TextDecoder().decode((await other.library.get('P100\\ERF\\form.pdf'))!.bytes)).toBe('signed');
    expect(imported.ok && imported.value.text).toContain('1 document file(s) put back in the library.');
  });

  it('R-IMP-80 R-IMP-88 R-DAT-84: an older archive is read through the renames; unknown tables and columns are ignored and reported', async () => {
    const f = await filled();
    const built = buildArchive(f.ws, f.project)!;
    const doc = JSON.parse(built.text) as ArchiveDocument;
    doc.schemaVersion = 15;
    const activities = doc.tables.find((table) => table.name === 'tb_activities')!;
    activities.columns = activities.columns.map((column) => (column === 'Start Date' ? 'Request Date' : column)).concat('Linked activity');
    activities.rows = activities.rows.map((row) => [...row, 'x']);
    doc.tables.push({ name: 'tb_other', columns: ['A'], rows: [['1']] });
    const other = await docFixture('2026-12-01T08:00:00.000Z');
    other.ws.store.tx({ label: 'Rename' }, (w) => w.update('project', other.project, { number: 'P300' }));
    const planned = planImport(other.ws, { fileName: 'old.json', doc, files: [] });
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    const notes = planned.value.notes.join('\n');
    expect(notes).toContain('Tables of the archive that are not project data here, ignored: tb_other.');
    expect(notes).toContain('Columns of the archive this tracker does not have, ignored:\n- tb_activities: Linked activity');
    expect(notes).not.toContain('Request Date');
  });
});
