// Port of tracker-v2 Tst_Documents (TestSegments, TestJoinAndNames, TestStoredPaths, TestSuffix,
// TestUrls, TestLinkState): the same inputs, the same expected values.
import { describe, expect, it } from 'vitest';
import {
  buildFolder, cleanSegment, fileNameOfPath, filingName, folderOfPath, isProgramFile, isUrlPath, joinPath, linkMark, linkStateOf,
  refusalOrOk, segmentRefusal, stampText, storageKey, storedPathRefusal, suffixName, urlDecode,
} from '../../../src/domain/documents/paths';

describe('folders and names of the filed documents (Doc_Rules)', () => {
  it('R-IMP-61 C-IMP-35: a folder segment is cleaned, and refused when empty, with a forbidden character or reserved', () => {
    expect(cleanSegment('  P100. . ')).toBe('P100');
    expect(segmentRefusal('P100')).toBe('');
    expect(segmentRefusal('  ')).toBe('it is empty');
    expect(segmentRefusal('P/100')).toContain('contains /');
    expect(segmentRefusal('P:100')).toContain('contains :');
    expect(segmentRefusal('CON')).toContain('reserves for a device');
    expect(segmentRefusal('com1.pdf')).toContain('reserves');
    expect(segmentRefusal('CONTROL')).toBe('');
    expect(refusalOrOk('ERF')).toBe('usable');
  });

  it('R-IMP-61 C-IMP-35: the folder is <container number>\\<type code>, QUOTE for a quote; no folder when a part is refused', () => {
    expect(buildFolder('P100', 'FORM_5012')).toBe('P100\\FORM_5012');
    expect(buildFolder('P/100', 'ERF')).toBe('');
    expect(buildFolder('P100', '')).toBe('');
    expect(buildFolder(' P100 ', 'QUOTE')).toBe('P100\\QUOTE');
  });

  it('R-IMP-61: paths are joined with one separator, slashes read as backslashes; the name of a file is its last segment', () => {
    expect(joinPath('C:\\Root\\', '\\P100\\ERF\\')).toBe('C:\\Root\\P100\\ERF');
    expect(joinPath('\\\\srv\\share\\Docs', 'a.pdf')).toBe('\\\\srv\\share\\Docs\\a.pdf');
    expect(joinPath('', '/P100/ERF/')).toBe('P100\\ERF');
    expect(joinPath('C:\\Root', '')).toBe('C:\\Root');
    expect(fileNameOfPath('P100\\QUOTE\\quote.pdf')).toBe('quote.pdf');
    expect(fileNameOfPath('C:/Users/me/quote.pdf')).toBe('quote.pdf');
    expect(fileNameOfPath('a.pdf')).toBe('a.pdf');
    expect(folderOfPath('P100\\QUOTE\\quote.pdf')).toBe('P100\\QUOTE');
  });

  it('R-IMP-60: a stored path never names a drive nor leaves the library', () => {
    expect(storedPathRefusal('P100\\QUOTE\\quote.pdf')).toBe('');
    expect(storedPathRefusal('P100\\v1..2.pdf')).toBe('');
    expect(storedPathRefusal('..\\..\\x.pdf').length).toBeGreaterThan(0);
    expect(storedPathRefusal('P100/../../x.pdf').length).toBeGreaterThan(0);
    expect(storedPathRefusal('P100\\ . \\x.pdf').length).toBeGreaterThan(0);
    expect(storedPathRefusal('C:\\Windows\\x.pdf').length).toBeGreaterThan(0);
    expect(storedPathRefusal('C:\\Windows\\x.pdf')).toBe('it names a drive');
    expect(storedPathRefusal('..\\x.pdf')).toBe('it leaves the documentary root');
  });

  it('R-IMP-61 C-IMP-36: a program is never filed nor opened, case and trailing dots aside', () => {
    expect(isProgramFile('P100\\setup.EXE')).toBe(true);
    expect(isProgramFile('P100\\run.bat ')).toBe(true);
    expect(isProgramFile('P100\\quote.pdf')).toBe(false);
    expect(isProgramFile('P100\\setup.exe. ')).toBe(true);
    expect(isProgramFile('P100\\link.url')).toBe(true);
    expect(isProgramFile('P100.exe\\readme')).toBe(false);
    expect(isProgramFile('P100\\quote.pdf', ['pdf'])).toBe(true);
  });

  it('R-IMP-61 C-IMP-35: a name already taken gets the stamp of the moment before its extension', () => {
    const stamp = '2026-09-16T14:35:12';
    expect(stampText(stamp)).toBe('20260916-143512');
    expect(suffixName('quote.pdf', stamp)).toBe('quote_20260916-143512.pdf');
    expect(suffixName('README', stamp)).toBe('README_20260916-143512');
    expect(suffixName('.gitignore', stamp)).toBe('.gitignore_20260916-143512');
    expect(suffixName('a.b.pdf', stamp)).toBe('a.b_20260916-143512.pdf');
    expect(suffixName('', stamp)).toBe('');
    const taken = new Set([storageKey('P100\\ERF\\quote.pdf')]);
    expect(filingName('quote.pdf', 'P100\\ERF', (key) => taken.has(key), stamp)).toBe('quote_20260916-143512.pdf');
    expect(filingName('other.pdf', 'P100\\ERF', (key) => taken.has(key), stamp)).toBe('other.pdf');
    expect(storageKey(' P100\\ERF\\Quote.PDF ')).toBe('p100\\erf\\quote.pdf');
  });

  it('R-IMP-60: an address of a page is a link; a percent escape is decoded as UTF-8, a lone percent kept', () => {
    expect(isUrlPath('https://contoso.sharepoint.com/sites/x')).toBe(true);
    expect(isUrlPath('C:\\Users\\me')).toBe(false);
    expect(urlDecode('A%20B')).toBe('A B');
    expect(urlDecode('Proj%C3%A9t')).toBe('Proj\u00e9t');
    expect(urlDecode('50%')).toBe('50%');
  });

  it('R-IMP-62 C-IMP-37: the state of a link and its mark: Yes, Gone, Offline, No root, blank', () => {
    expect(linkStateOf(false, false, false, false)).toBe('none');
    expect(linkStateOf(true, false, true, true)).toBe('rootUnset');
    expect(linkStateOf(true, true, false, false)).toBe('rootUnavailable');
    expect(linkStateOf(true, true, true, false)).toBe('fileMissing');
    expect(linkStateOf(true, true, true, true)).toBe('present');
    expect(linkMark('present')).toBe('Yes');
    expect(linkMark('fileMissing')).toBe('Gone');
    expect(linkMark('rootUnavailable')).toBe('Offline');
    expect(linkMark('rootUnset')).toBe('No root');
    expect(linkMark('none')).toBe('');
    expect(linkMark('link')).toBe('Link');
  });
});
