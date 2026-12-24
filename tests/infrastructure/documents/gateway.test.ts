// The files of the documents on a device: the store of the browser database,
// the zip that carries several files as one, and the reader of the tables of
// a workbook (their names, their headers, their rows, the hidden names).
import { IDBFactory } from 'fake-indexeddb';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { libraryOf } from '../../../src/application/documents/library';
import { indexedDbAttachments, memoryAttachments } from '../../../src/infrastructure/documents/attachment-storage';
import { zipBundles } from '../../../src/infrastructure/documents/bundles';
import { readWorkbookTables } from '../../../src/infrastructure/documents/workbook-tables';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const file = (path: string, text: string) => ({ path, name: path.split('\\').pop()!, type: 'text/plain', storedOn: '2026-11-07T10:00:00.000Z', bytes: bytes(text) });

describe('the store of the files (C-IMP-29: the library replaces the document root)', () => {
  it('R-IMP-60 R-IMP-62: keeps a file under its path whatever the case, lists it without its content, and survives a reopening', async () => {
    const factory = new IDBFactory();
    const storage = indexedDbAttachments('files-test', factory);
    expect(storage.available).toBe(true);
    await storage.put('p100\\erf\\form.pdf', file('P100\\ERF\\form.pdf', 'signed'));
    const again = indexedDbAttachments('files-test', factory);
    expect(await again.list()).toEqual([{ key: 'p100\\erf\\form.pdf', path: 'P100\\ERF\\form.pdf', storedOn: '2026-11-07T10:00:00.000Z', size: 6 }]);
    expect(new TextDecoder().decode((await again.get('p100\\erf\\form.pdf'))!.bytes)).toBe('signed');
    expect(await again.get('p100\\erf\\other.pdf')).toBeNull();
    await again.remove('p100\\erf\\form.pdf');
    expect(await storage.list()).toEqual([]);
  });

  it('R-IMP-62 C-IMP-37: a device without database keeps no file, and the library says so', async () => {
    const none = indexedDbAttachments('files-test', undefined);
    expect(none.available).toBe(false);
    const library = libraryOf(none);
    expect(await library.ready()).toBe('unavailable');
    expect((await library.put(file('A\\b.txt', 'x'))).ok).toBe(false);
    const memory = libraryOf(memoryAttachments());
    expect(await memory.ready()).toBe('ready');
    expect((await memory.put(file('A\\b.txt', 'x'))).ok).toBe(true);
    expect(memory.has('a\\B.TXT')).toBe(true);
    expect(memory.info('A\\b.txt')).toMatchObject({ size: 1, path: 'A\\b.txt' });
  });
});

describe('the bundle of several files (zip)', () => {
  it('R-IMP-83: packs and unpacks the files with their paths and their bytes, accents included', () => {
    const packed = zipBundles.pack([{ path: 'archive.json', bytes: bytes('{"a":"é"}') }, { path: 'files/P100/ERF/form.pdf', bytes: new Uint8Array([0, 255, 7]) }]);
    expect(zipBundles.recognises(packed)).toBe(true);
    expect(zipBundles.recognises(bytes('{"format":"x"}'))).toBe(false);
    const unpacked = zipBundles.unpack(packed);
    expect(unpacked.ok && unpacked.value.map((entry) => entry.path)).toEqual(['archive.json', 'files/P100/ERF/form.pdf']);
    expect(unpacked.ok && new TextDecoder().decode(unpacked.value[0]!.bytes)).toBe('{"a":"é"}');
    expect(unpacked.ok && [...unpacked.value[1]!.bytes]).toEqual([0, 255, 7]);
    expect(zipBundles.unpack(bytes('PK not a zip')).ok).toBe(false);
  });
});

/** A workbook written by hand: one sheet, one table B2:D4, shared and inline strings, a date serial, a boolean, two names. */
function workbook(): Uint8Array {
  const xml = (body: string): Uint8Array => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`);
  return zipSync({
    '[Content_Types].xml': xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': xml(
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<sheets><sheet name="Projects" sheetId="1" r:id="rId1"/></sheets>'
      + '<definedNames><definedName name="Tracker_GanttScale" hidden="1">"WEEK"</definedName><definedName name="Tracker_Perf">="No"</definedName>'
      + '<definedName name="_xlnm.Print_Area" localSheetId="0">Projects!$A$1:$D$4</definedName></definedNames></workbook>'),
    'xl/_rels/workbook.xml.rels': xml(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/sharedStrings.xml': xml(
      '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Project ID</t></si><si><t>Project Number</t></si>'
      + '<si><r><t>Start </t></r><r><t>Date</t></r></si><si><t>p-1</t></si><si><t xml:space="preserve">R&amp;D &lt;1&gt;</t></si></sst>'),
    'xl/worksheets/sheet1.xml': xml(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
      + '<row r="2"><c r="B2" t="s"><v>0</v></c><c r="C2" t="s"><v>1</v></c><c r="D2" t="s"><v>2</v></c></row>'
      + '<row r="3"><c r="B3" t="s"><v>3</v></c><c r="C3" t="s"><v>4</v></c><c r="D3"><v>46000</v></c></row>'
      + '<row r="4"><c r="B4" t="inlineStr"><is><t>p-2</t></is></c><c r="D4" t="b"><v>1</v></c></row>'
      + '</sheetData><tableParts count="1"><tablePart r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></tableParts></worksheet>'),
    'xl/worksheets/_rels/sheet1.xml.rels': xml(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/></Relationships>'),
    'xl/tables/table1.xml': xml(
      '<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" name="tb_projects" displayName="tb_projects" ref="B2:D4">'
      + '<tableColumns count="3"><tableColumn id="1" name="Project ID"/><tableColumn id="2" name="Project Number"/><tableColumn id="3" name="Start Date"/></tableColumns></table>'),
  });
}

describe('the tables of a workbook (Set_Import reads the ListObjects by their name)', () => {
  it('R-IMP-92 R-IMP-94: gives each table its name, its headers and its rows, and the names that hold a constant', () => {
    const read = readWorkbookTables(workbook());
    expect(read.ok ? '' : read.refusal.message).toBe('');
    if (!read.ok) return;
    expect(read.value.tables).toEqual([{
      name: 'tb_projects', headers: ['Project ID', 'Project Number', 'Start Date'],
      rows: [['p-1', 'R&D <1>', 46000], ['p-2', null, true]],
    }]);
    expect(read.value.names).toEqual({ Tracker_GanttScale: 'WEEK', Tracker_Perf: 'No' });
  });

  it('R-IMP-92: a file that is no workbook is refused, never half read', () => {
    expect(readWorkbookTables(bytes('not a workbook'))).toMatchObject({ ok: false, refusal: { code: 'WORKBOOK_UNREADABLE' } });
    expect(readWorkbookTables(zipSync({ 'readme.txt': strToU8('x') }))).toMatchObject({ ok: false, refusal: { code: 'WORKBOOK_UNREADABLE' } });
    expect(readWorkbookTables(zipSync({ 'xl/workbook.bin': strToU8('x') }))).toMatchObject({ ok: false, refusal: { code: 'WORKBOOK_BINARY' } });
  });
});
