// The files of the documents: filed in the library under <project number>\<type code>, shown by
// their state, replaced, detached and opened; a link to a page or to a folder kept as it is.
import { describe, expect, it } from 'vitest';
import { attachFile, attachLink, detachFile, filingFolder, holderLabel, holderView, keptFilesWarning, openFile, replaceQuestion } from '../../../src/application/documents/holders';
import { documentOptions } from '../../../src/application/documents/context';
import { holderOf } from '../../../src/domain/documents/options';
import { linkMark } from '../../../src/domain/documents/paths';
import { docFixture, pdf } from './support';

describe('attached files (Doc_Files, Doc_ReferenceForm, Doc_QuoteForm)', () => {
  it('R-IMP-61 C-IMP-35 F-IMP-16: a file is filed under <project number>\\<type code>, QUOTE for a quote, and the path recorded in one gesture', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const quote = f.insert('quote', { transition: f.x1, number: 'Q-1' });
    const options = documentOptions(f.ws)!;
    expect(filingFolder(f.ws, holderOf(options, 'externalRef')!, doc)).toEqual({ ok: true, value: 'P100\\ERF' });
    const before = f.ws.store.undoStack().length;
    const filed = await attachFile(f.ws, f.library, { entity: 'externalRef', id: doc.id }, pdf('form.pdf'));
    expect(filed).toEqual({ ok: true, value: { path: 'P100\\ERF\\form.pdf', overwritten: false } });
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.get('externalRef', doc.id).documentPath).toBe('P100\\ERF\\form.pdf');
    expect(f.library.has('p100\\erf\\FORM.pdf')).toBe(true);
    const quoted = await attachFile(f.ws, f.library, { entity: 'quote', id: quote.id }, pdf('offer.pdf'));
    expect(quoted.ok && quoted.value.path).toBe('P100\\QUOTE\\offer.pdf');
    // A second document of the same name gets the stamp of the moment; nothing is overwritten.
    const other = f.insert('externalRef', { type: 'ERF', number: 'ERF-2', project: f.project });
    const second = await attachFile(f.ws, f.library, { entity: 'externalRef', id: other.id }, pdf('form.pdf', 'other'));
    expect(second.ok && second.value.path).toBe('P100\\ERF\\form_20261107-100000.pdf');
    expect(new TextDecoder().decode((await f.library.get('P100\\ERF\\form.pdf'))!.bytes)).toBe('content');
  });

  it('R-IMP-62 C-IMP-37 F-IMP-14: the Doc mark says where the file is: blank, Yes, Gone, Link', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const target = { entity: 'externalRef', id: doc.id };
    await f.library.ready();
    const mark = (): string => linkMark(holderView(f.ws, f.library, target)!.state);
    expect(holderView(f.ws, f.library, target)).toMatchObject({ state: 'none', noun: 'document' });
    expect(mark()).toBe('');
    await attachFile(f.ws, f.library, target, pdf('form.pdf'));
    expect(holderView(f.ws, f.library, target)).toMatchObject({ state: 'present', path: 'P100\\ERF\\form.pdf', fileName: 'form.pdf' });
    expect(mark()).toBe('Yes');
    f.ws.store.tx({ label: 'Elsewhere', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: 'P100\\ERF\\lost.pdf' }));
    expect(holderView(f.ws, f.library, target)).toMatchObject({ state: 'fileMissing' });
    expect(mark()).toBe('Gone');
    f.ws.store.tx({ label: 'Link', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: 'https://contoso.sharepoint.com/sites/x/form.pdf' }));
    expect(holderView(f.ws, f.library, target)).toMatchObject({ state: 'link' });
    expect(mark()).toBe('Link');
  });

  it('R-IMP-61 C-IMP-36: a program, a file too large, a second file and a document without folder are refused; nothing is stored', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const target = { entity: 'externalRef', id: doc.id };
    const message = async (file: Parameters<typeof attachFile>[3], mode: 'attach' | 'replace' = 'attach') => {
      const done = await attachFile(f.ws, f.library, target, file, mode);
      return done.ok ? '' : done.refusal.message;
    };
    expect(await message(pdf('setup.exe'))).toContain('The tool does not open program files:');
    expect(await message(null)).not.toBe('');
    expect(await message(pdf('form.pdf'), 'replace')).not.toBe('');
    f.ws.settings.set('documents.maxFileMb', 1);
    expect(await message({ name: 'big.pdf', type: '', bytes: new Uint8Array(1024 * 1024 + 10) })).toContain('1');
    f.ws.settings.set('documents.blockedExtensions', 'pdf');
    expect(await message(pdf('form.pdf'))).toContain('The tool does not open program files:');
    f.ws.settings.reset('documents.blockedExtensions');
    expect(f.library.list()).toEqual([]);
    expect(await message(pdf('form.pdf'))).toBe('');
    expect(await message(pdf('again.pdf'))).toContain('This document already has a file.');
  });

  it('R-IMP-63 F-IMP-16: replacing by a file of the same name overwrites it once asked; another name is filed beside, the former file stays', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const target = { entity: 'externalRef', id: doc.id };
    await attachFile(f.ws, f.library, target, pdf('form.pdf', 'v1'));
    const same = replaceQuestion(f.ws, target, 'FORM.pdf');
    expect(same.ok && same.value.kind).toBe('same');
    expect(same.ok && same.value.text).toContain('Yes: overwrite it. The version filed now is lost.');
    const overwritten = await attachFile(f.ws, f.library, target, pdf('FORM.pdf', 'v2'), 'replace');
    expect(overwritten).toEqual({ ok: true, value: { path: 'P100\\ERF\\form.pdf', overwritten: true } });
    expect(new TextDecoder().decode((await f.library.get('P100\\ERF\\form.pdf'))!.bytes)).toBe('v2');
    f.setNow('2026-11-07T11:00:00.000Z');
    const other = replaceQuestion(f.ws, target, 'signed.pdf');
    expect(other.ok && other.value.kind).toBe('other');
    const replaced = await attachFile(f.ws, f.library, target, pdf('signed.pdf', 'v3'), 'replace');
    expect(replaced.ok && replaced.value).toEqual({ path: 'P100\\ERF\\signed.pdf', overwritten: false });
    expect(f.library.has('P100\\ERF\\form.pdf')).toBe(true);
    f.ws.store.undo();
    expect(f.get('externalRef', doc.id).documentPath).toBe('P100\\ERF\\form.pdf');
  });

  it('R-IMP-62 R-IMP-63 F-IMP-16: detaching clears the link and keeps the file; opening gives the file, a link its address, a program nothing', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const target = { entity: 'externalRef', id: doc.id };
    const none = await openFile(f.ws, f.library, target);
    expect(none.ok ? '' : none.refusal.message).toBe('No file is attached to this document.\nUse Document... to attach one.');
    await attachFile(f.ws, f.library, target, pdf('form.pdf'));
    const opened = await openFile(f.ws, f.library, target);
    expect(opened.ok && opened.value.kind === 'file' && opened.value.file.name).toBe('form.pdf');
    expect(detachFile(f.ws, target)).toEqual({ ok: true, value: 'P100\\ERF\\form.pdf' });
    expect(f.get('externalRef', doc.id).documentPath ?? null).toBeNull();
    expect(f.library.has('P100\\ERF\\form.pdf')).toBe(true);
    expect(detachFile(f.ws, target).ok).toBe(false);
    expect(attachLink(f.ws, target, 'not a link').ok).toBe(false);
    expect(attachLink(f.ws, target, 'https://example.org/a%20b.pdf')).toMatchObject({ ok: true });
    const link = await openFile(f.ws, f.library, target);
    expect(link.ok && link.value).toEqual({ kind: 'link', url: 'https://example.org/a%20b.pdf' });
    f.ws.store.tx({ label: 'Path', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: 'C:\\Windows\\x.pdf' }));
    const drive = await openFile(f.ws, f.library, target);
    expect(drive.ok ? '' : drive.refusal.message).toContain('outside the library');
    f.ws.store.tx({ label: 'Path', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: 'P100\\ERF\\run.bat' }));
    const program = await openFile(f.ws, f.library, target);
    expect(program.ok ? '' : program.refusal.message).toContain('The tool does not open program files:');
    f.ws.store.tx({ label: 'Path', asStored: true }, (w) => w.update('externalRef', doc.id, { documentPath: 'P100\\ERF\\gone.pdf' }));
    const gone = await openFile(f.ws, f.library, target);
    expect(gone.ok ? '' : gone.refusal.message).toContain('gone.pdf');
  });

  it('F-IMP-15 F-IMP-16 a file attached then detached at once is two gestures: Undo gives the file back, then takes it away', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const target = { entity: 'externalRef', id: doc.id };
    await attachFile(f.ws, f.library, target, pdf('form.pdf'));
    expect(detachFile(f.ws, target).ok).toBe(true);
    expect(f.ws.store.undoStack().slice(-2).map((gesture) => gesture.command)).toEqual(['documents.attach', 'documents.detach']);
    f.ws.store.undo();
    expect(f.get('externalRef', doc.id).documentPath).toBe('P100\\ERF\\form.pdf');
    f.ws.store.undo();
    expect(f.get('externalRef', doc.id).documentPath ?? null).toBeNull();
  });

  it('R-IMP-56 R-IMP-60 R-GAP-08 the path of a file is never typed: refused at the creation and at an edit, whatever writes it, and shown read-only', async () => {
    const f = await docFixture();
    const written = (entity: string, values: Record<string, unknown>) => f.ws.store.tryTx({ label: 'Typed', command: 'records.create' }, (w) => w.insert(entity, values));
    const made = written('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project, documentPath: 'C:\\Temp\\x.pdf' });
    expect(made.ok ? '' : `${made.refusal.code}|${made.refusal.field}`).toBe('DOC_PATH_TYPED|documentPath');
    const quoted = written('quote', { transition: f.x1, number: 'Q-1', documentPath: 'x.pdf' });
    expect(quoted.ok ? '' : quoted.refusal.code).toBe('DOC_PATH_TYPED');
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const typed = f.ws.store.tryTx({ label: 'Typed' }, (w) => w.update('externalRef', doc.id, { documentPath: 'other.pdf' }));
    expect(typed.ok ? '' : typed.refusal.message).toContain("'Document Path' is not typed");
    // What does not touch the path goes through, the path kept.
    await attachFile(f.ws, f.library, { entity: 'externalRef', id: doc.id }, pdf('form.pdf'));
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('externalRef', doc.id, { comments: 'Read' }));
    expect(f.get('externalRef', doc.id).documentPath).toBe('P100\\ERF\\form.pdf');
    for (const entity of ['externalRef', 'quote']) expect(f.ws.config.entity(entity)!.fields.find((field) => field.key === 'documentPath')!.readOnly).toBe(true);
  });

  it('F-IMP-15 the question of a deletion names the document as the Tracker does and says its file stays in the library (Doc_References.DeleteReference, Doc_Quotes.DeleteQuote)', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    const link = f.insert('externalRef', { type: 'ERF', number: 'ERF-2', project: f.project });
    const quote = f.insert('quote', { transition: f.x1, supplier: f.s1, receivedOn: '2026-10-01' });
    expect(keptFilesWarning(f.ws, 'externalRef', [doc.id])).toBe('');
    await attachFile(f.ws, f.library, { entity: 'externalRef', id: doc.id }, pdf('form.pdf'));
    await attachFile(f.ws, f.library, { entity: 'quote', id: quote.id }, pdf('offer.pdf'));
    attachLink(f.ws, { entity: 'externalRef', id: link.id }, 'https://contoso.sharepoint.com/x.pdf');
    expect(holderLabel(f.ws, 'externalRef', f.get('externalRef', doc.id))).toBe(`${f.get('referenceType', 'ERF').name} ERF-1`);
    expect(holderLabel(f.ws, 'quote', f.get('quote', quote.id))).toBe('S1 2026-10-01');
    expect(keptFilesWarning(f.ws, 'externalRef', [doc.id, link.id])).toBe('Its document stays in the library:\nP100\\ERF\\form.pdf');
    expect(keptFilesWarning(f.ws, 'quote', [quote.id])).toBe('Its document stays in the library:\nP100\\QUOTE\\offer.pdf');
    expect(keptFilesWarning(f.ws, 'project', [f.project])).toBe('');
  });
});
