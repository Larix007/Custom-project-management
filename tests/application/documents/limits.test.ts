// The limits of the library (C-IMP-36) are changed where the pack keeps them:
// a setting of the workspace (generic pack) or an option of its `documents`
// feature (Tracker), and the workspace file can carry the files of its documents.
import { describe, expect, it } from 'vitest';
import { packWorkspace, readWorkspaceBytes, restoreFiles } from '../../../src/application/documents/bundle';
import { documentOptions } from '../../../src/application/documents/context';
import { attachFile } from '../../../src/application/documents/holders';
import { libraryOf } from '../../../src/application/documents/library';
import { limitsOf, setLimits } from '../../../src/application/documents/limits';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { testDocuments } from '../../support/documents';
import { openWorkspace } from '../../support/workspace';
import { docFixture, pdf } from './support';

describe('the limits of the library and the workspace file', () => {
  it('C-IMP-36 R-IMP-61: the Tracker keeps the 33 refused extensions and 25 MB as options of its feature, changed in the workspace and undone', async () => {
    const f = await docFixture();
    const limits = limitsOf(f.ws)!;
    expect(limits.maxFileMb).toBe(25);
    expect(limits.blocked.split(', ')).toHaveLength(33);
    expect(limits.editable).toEqual({ max: true, blocked: true });
    expect(setLimits(f.ws, { maxFileMb: 0, blocked: limits.blocked }).ok).toBe(false);
    const stack = f.ws.store.undoStack().length;
    expect(setLimits(f.ws, { maxFileMb: 2, blocked: '.EXE; pdf' })).toEqual({ ok: true, value: undefined });
    expect(documentOptions(f.ws)).toMatchObject({ maxFileMb: 2, blockedExtensions: ['exe', 'pdf'] });
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const refused = await attachFile(f.ws, f.library, { entity: 'externalRef', id: doc.id }, pdf('form.pdf'));
    expect(refused.ok ? '' : refused.refusal.code).toBe('DOC_PROGRAM_REFUSED');
    expect(f.ws.store.undoStack().length).toBeGreaterThan(stack);
  });

  it('C-IMP-36 F-IMP-16: the generic pack keeps them as two settings; a document of a project is filed under <project code>\\<category>', async () => {
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-11-07T10:00:00.000Z', user: () => 'Ana' });
    const gateway = testDocuments();
    const library = libraryOf(gateway.files);
    expect(limitsOf(ws)).toMatchObject({ maxFileMb: 25, editable: { max: true, blocked: true } });
    expect(setLimits(ws, { maxFileMb: 1, blocked: 'exe' }).ok).toBe(true);
    expect(ws.settings.getNumber('documents.maxFileMb', 0)).toBe(1);
    const made = ws.store.tx({ label: 'x' }, (w) => {
      const project = w.insert('project', { code: 'ALPHA', name: 'Alpha' });
      return { project, doc: w.insert('document', { project: project.id, name: 'Contract' }) };
    });
    const filed = await attachFile(ws, library, { entity: 'document', id: made.doc.id }, pdf('contract.pdf'));
    expect(filed.ok ? filed.value.path : filed.refusal.message).toBe('ALPHA\\GENERAL\\contract.pdf');
    const big = await attachFile(ws, library, { entity: 'document', id: made.doc.id }, { name: 'big.bin', type: '', bytes: new Uint8Array(1024 * 1024 + 1) }, 'replace');
    expect(big.ok ? '' : big.refusal.code).toBe('DOC_TOO_LARGE');
  });

  it('F-IMP-18 C-IMP-29: the workspace file carries the files its records point at, and gives them back to the library of another device', async () => {
    const f = await docFixture();
    expect(await packWorkspace(f.ws, f.library, f.gateway.bundles, '{}')).toBeNull();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    await attachFile(f.ws, f.library, { entity: 'externalRef', id: doc.id }, pdf('form.pdf', 'signed'));
    await f.library.put({ path: 'P100\\ERF\\orphan.pdf', name: 'orphan.pdf', type: '', storedOn: '2026-11-07T10:00:00.000Z', bytes: new Uint8Array([1]) });
    const packed = await packWorkspace(f.ws, f.library, f.gateway.bundles, '{"format":"x"}');
    expect(packed?.files).toBe(1);
    const read = readWorkspaceBytes(f.gateway.bundles, packed!.bytes);
    expect(read.ok && read.value.text).toBe('{"format":"x"}');
    expect(read.ok && read.value.files.map((file) => file.path)).toEqual(['P100\\ERF\\form.pdf']);
    const plain = readWorkspaceBytes(f.gateway.bundles, new TextEncoder().encode('{"format":"y"}'));
    expect(plain).toEqual({ ok: true, value: { text: '{"format":"y"}', files: [] } });
    const elsewhere = libraryOf(testDocuments().files);
    expect(await restoreFiles(elsewhere, read.ok ? read.value.files : [], () => '2026-12-01T00:00:00.000Z')).toBe(1);
    expect(new TextDecoder().decode((await elsewhere.get('p100\\erf\\FORM.pdf'))!.bytes)).toBe('signed');
  });
});
