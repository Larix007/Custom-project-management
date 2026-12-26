// The sentences of the Tracker for its document references and for the file of a document, one per
// state (Doc_Rules.ReferenceProblem, ReferenceTypeProblem, TypeDefinitionProblem; Doc_Holders
// OpenDocument, DetachDocument; Doc_Files.IsProgramFile), said by the store whatever writes.
import { describe, expect, it } from 'vitest';
import { attachFile, detachFile, openFile } from '../../../src/application/documents/holders';
import { DOCUMENT_TEXTS } from '../../../src/application/documents/texts';
import { docFixture, pdf } from './support';

describe('a document reference and its type: the refusals at saving (R-GAP-06, Doc_Rules)', () => {
  it('R-GAP-06: the first fault only — type, number, one parent, then the type against where the document hangs', async () => {
    const f = await docFixture();
    const ref = (values: Record<string, unknown>): string => f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('externalRef', values)));
    expect(ref({ number: '1', project: f.project })).toBe('The document type is required.');
    expect(ref({ type: 'ERF', number: ' ', project: f.project })).toBe('The document number is required.');
    expect(ref({ type: 'ERF', number: '1' })).toBe('The document must be attached to a project or a PN Level.');
    expect(ref({ type: 'ERF', number: '1', project: f.project, transition: f.x1 })).toBe('The document cannot be attached to both a project and a PN Level.');
    expect(ref({ type: 'NOPE', number: '1', project: f.project })).toBe("Unknown document type 'NOPE'.");
    expect(ref({ type: 'ERF', number: '1', transition: f.x1 })).toBe("'Export Review Form' is a project-level document; it must be attached to a project, not to a PN Level.");
    expect(ref({ type: 'QN', number: '1', project: f.project })).toBe("'QN' is a PN Level document; it must be attached to a PN Level, not to a project.");
  });

  it('R-GAP-06: an inactive type is refused for a NEW reference only; a reference that has it keeps it', async () => {
    const f = await docFixture();
    const kept = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    f.ws.store.tx({ label: 'Deactivate' }, (w) => w.update('referenceType', 'ERF', { isActive: false }));
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('externalRef', { type: 'ERF', number: 'ERF-2', project: f.project })))).toBe("The document type 'Export Review Form' is inactive.");
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.update('externalRef', kept.id, { number: 'ERF-1B' })))).toBe('');
  });

  it('R-GAP-06: the code of a type must be able to name a folder, and a type has a name', async () => {
    const f = await docFixture();
    const type = (values: Record<string, unknown>): string => f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('referenceType', values)));
    expect(type({ id: 'A/B', name: 'X', scope: 'PROJECT' })).toBe("The type code cannot name a folder of documents: 'A/B' contains /, which Windows refuses in a folder name.");
    expect(type({ id: 'CON', name: 'X', scope: 'PROJECT' })).toBe("The type code cannot name a folder of documents: 'CON' is a name Windows reserves for a device.");
    expect(type({ id: 'NEW', scope: 'PROJECT' })).toBe('The document type name is required.');
    expect(DOCUMENT_TEXTS.en['refusal.DOC_TYPE_CODE_REQUIRED']).toBe('The document type code is required.');
    expect(DOCUMENT_TEXTS.en['refusal.DOC_TYPE_CODE_TAKEN']).toBe("The document type code '{code}' already exists.");
  });
});

describe('opening and detaching the file of a document: one message per state of the link (R-GAP-08, F-GAP-01, Doc_Holders)', () => {
  it('R-GAP-08: no holder, no file, a path that leaves the library, a file that is gone', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'QN', number: 'QN-1', transition: f.x1 });
    const target = { entity: 'externalRef', id: doc.id };
    const said = async (run: Promise<{ ok: boolean; refusal?: { message: string } }> | { ok: boolean; refusal?: { message: string } }): Promise<string> => { const done = await run; return done.ok ? '' : done.refusal!.message; };
    const path = (value: string): void => { f.ws.store.tx({ label: 'Path', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: value })); };
    expect(await said(openFile(f.ws, f.library, { entity: 'externalRef', id: 'gone' }))).toBe('This document no longer exists.');
    expect(await said(openFile(f.ws, f.library, target))).toBe('No file is attached to this document.\nUse Document... to attach one.');
    expect(await said(detachFile(f.ws, target))).toBe('No file is attached to this document.');
    // A segment "." or ".." is refused, never read as a missing file.
    path('P100\\..\\x.pdf');
    expect(await said(openFile(f.ws, f.library, target))).toBe('The stored path of this document cannot be opened: it leaves the documentary root.\nPath: P100\\..\\x.pdf\nAttach the document again.');
    path('P100\\QN\\gone.pdf');
    expect(await said(openFile(f.ws, f.library, target))).toBe('The document is no longer where the tool filed it.\nExpected document: P100\\QN\\gone.pdf\nIt was moved or deleted outside the tool: attach it again where it is now.');
  });

  it('F-GAP-01 R-GAP-08: a program file is never opened; detaching clears the link and the file STAYS in the library', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'QN', number: 'QN-1', transition: f.x1 });
    const target = { entity: 'externalRef', id: doc.id };
    f.ws.store.tx({ label: 'Path', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: 'P100\\QN\\run.exe' }));
    const program = await openFile(f.ws, f.library, target);
    expect(program.ok ? '' : program.refusal.message).toBe('The tool does not open program files:\nP100\\QN\\run.exe\n\nOpen it from File Explorer only if you trust it.');
    f.ws.store.tx({ label: 'Path', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: null }));
    await attachFile(f.ws, f.library, target, pdf('form.pdf'));
    expect(DOCUMENT_TEXTS.en['documents.detach.confirm']).toBe('Detach the file from the {noun}?\n{path}\n\nThe file STAYS in the library; only the link is cleared.');
    expect(detachFile(f.ws, target)).toEqual({ ok: true, value: 'P100\\QN\\form.pdf' });
    expect(f.library.has('P100\\QN\\form.pdf')).toBe(true);
    expect(f.get('externalRef', doc.id).documentPath ?? null).toBeNull();
  });
});
