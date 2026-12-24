// The project archive on the generic pack: nothing of it is the Tracker's — the perimeter is read
// from the schema (what belongs to a project), the format has the name of the engine, the files of
// the documents travel with the archive, and the way back renumbers what the workspace already holds.
import { describe, expect, it } from 'vitest';
import { archiveCandidates, archiveProjects } from '../../../src/application/archive/export';
import { applyImport, planImport, readArchiveFile } from '../../../src/application/archive/import';
import { attachFile } from '../../../src/application/documents/holders';
import { libraryOf } from '../../../src/application/documents/library';
import type { ArchiveDocument } from '../../../src/domain/archive/format';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { testDocuments } from '../../support/documents';
import { openWorkspace } from '../../support/workspace';
import { pdf } from '../documents/support';

const open = () => openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-11-07T10:00:00.000Z', user: () => 'Ana' });

describe('the project archive of the generic pack', () => {
  it('F-IMP-21 F-IMP-22 R-IMP-82 R-IMP-84: a finished project leaves with its records and its files, and comes back into another workspace in one gesture', async () => {
    const ws = await open();
    const gateway = testDocuments();
    const library = libraryOf(gateway.files);
    const archivable = ws.lists.values('PROJECT_STATUS').find((value) => value.roles.includes('archivable'))!.value;
    const made = ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { code: 'ALPHA', name: 'Alpha' });
      const task = w.insert('workItem', { project: project.id, title: 'Sign the contract' });
      const doc = w.insert('document', { project: project.id, name: 'Contract' });
      w.insert('project', { code: 'BETA', name: 'Beta' });
      return { project: project.id, task: task.id, doc: doc.id };
    });
    expect((await attachFile(ws, library, { entity: 'document', id: made.doc }, pdf('contract.pdf'))).ok).toBe(true);
    // An open project is no candidate; closed, it is.
    expect(archiveCandidates(ws)).toEqual([]);
    ws.store.tx({ label: 'Close' }, (w) => w.update('project', made.project, { status: archivable }));
    expect(archiveCandidates(ws).map((candidate) => candidate.id)).toEqual([made.project]);

    const done = await archiveProjects(ws, { library, bundles: gateway.bundles }, [made.project], 'Jalons');
    expect(done.ok ? '' : done.refusal.message).toBe('');
    if (!done.ok) return;
    // The files of the documents travel with the archive: a bundle, named as the archive.
    expect(done.value.files.map((file) => file.name)).toEqual(['ALPHA-2026-11-07.zip']);
    expect(ws.store.table('project').all().map((rec) => rec.code)).toEqual(['BETA']);
    expect(ws.store.table('workItem').count({ includeDeleted: true })).toBe(0);
    expect(ws.store.table('document').count()).toBe(0);

    // Into another workspace, on another device.
    const other = await open();
    const otherGateway = testDocuments();
    const otherLibrary = libraryOf(otherGateway.files);
    const source = readArchiveFile(other, otherGateway.bundles, done.value.files[0]!);
    expect(source.ok ? (source.value.doc as ArchiveDocument).format : source.refusal.message).toBe('jalons-project-archive');
    if (!source.ok) return;
    const planned = planImport(other, source.value);
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    const stack = other.store.undoStack().length;
    const imported = await applyImport(other, otherLibrary, planned.value);
    expect(imported.ok ? '' : imported.refusal.message).toBe('');
    expect(other.store.undoStack().length).toBe(stack + 1);
    expect(other.store.table('project').all().map((rec) => [rec.code, rec.name])).toEqual([['ALPHA', 'Alpha']]);
    expect(other.store.table('workItem').all().map((rec) => rec.title)).toEqual(['Sign the contract']);
    const doc = other.store.table('document').all()[0]!;
    expect(doc.name).toBe('Contract');
    expect((await otherLibrary.list()).map((file) => file.path)).toEqual(['ALPHA\\GENERAL\\contract.pdf']);
    // R-IMP-87: never twice.
    const again = planImport(other, source.value);
    expect(again.ok).toBe(false);
    other.store.undo();
    expect(other.store.table('project').count({ includeDeleted: true })).toBe(0);
  });
});
