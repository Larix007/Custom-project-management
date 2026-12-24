// Port of Tst_Guide.TestSplitPartLine, TestReadPartList and TestPasteReport:
// the same lines, the same expected values, on the generic reader of a pasted
// list fed with the paste profile of the Tracker pack.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { REFERENTIALS_TEXTS } from '../../../src/application/referentials/texts';
import { isBlankLine, isHeaderLine, nothingRead, pasteReport, readList, splitLine } from '../../../src/domain/referentials/paste';
import { trackerPack } from '../../../src/packs/tracker';
import type { ReferentialOptions } from '../../../src/domain/referentials/options';

const profile = (trackerPack.features.referentials as ReferentialOptions).paste![0]!;
const labels = { key: 'Part Number', text: 'Part Description', noun: 'part' };
const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: REFERENTIALS_TEXTS });
const say = (key: string, params?: Record<string, unknown>): string => i18n.t(key, { ...labels, ...params });
const split = (line: string) => splitLine(line, labels, say);
const TAB = '\t';
const Q = '"';

describe('a pasted line: number, separator, description (R-CFG-09, C-CFG-55)', () => {
  it('reads two columns from Excel, number;description and number,description (R-CFG-09)', () => {
    expect(split(`5520-240${TAB}SEAL, O-RING`)).toEqual({ key: '5520-240', text: 'SEAL, O-RING', problem: '' });
    expect(split(' 0042 ;VALVE; CHECK ')).toEqual({ key: '0042', text: 'VALVE; CHECK', problem: '' });
    expect(split(`A1${TAB}BOLT${TAB}${TAB}\r`)).toMatchObject({ text: 'BOLT', problem: '' });
    expect(split(`A2${TAB}${Q}NUT, 6${Q}${Q} HEX${Q}`)).toMatchObject({ text: `NUT, 6${Q} HEX`, problem: '' });
    expect(split('123,test part 123')).toEqual({ key: '123', text: 'test part 123', problem: '' });
    expect(split('124,test part 124')).toMatchObject({ key: '124', problem: '' });
    expect(split('11111, another part')).toEqual({ key: '11111', text: 'another part', problem: '' });
    expect(split('30J1192-01,SHIELD-DIFFUSER,ASSY OF')).toEqual({ key: '30J1192-01', text: 'SHIELD-DIFFUSER,ASSY OF', problem: '' });
    expect(split(`A6${TAB}RUNNER-CARBON SEAL,NO.1 BRG`)).toEqual({ key: 'A6', text: 'RUNNER-CARBON SEAL,NO.1 BRG', problem: '' });
    expect(split('A7;SEAL,RING')).toEqual({ key: 'A7', text: 'SEAL,RING', problem: '' });
    expect(split('30J1192 01;SHIELD').problem).toBe('');
  });

  it('names what a line lacks, in the words of the Tracker (R-CFG-09)', () => {
    expect(split(`A3${TAB}BOLT${TAB}EA`).problem).toContain('more than two columns');
    expect(split(`A4${TAB}`).problem).toBe('no Part Description.');
    expect(split(`${TAB}BOLT`).problem).toBe('no Part Number.');
    expect(split('A5 BOLT').problem).toContain('no tab, ; or ,');
    expect(split(`A6,X${TAB}BOLT`).problem).toContain('holds a , or a ;');
    expect(split('A7,X;BOLT').problem).toContain('holds a , or a ;');
    expect(split('30J1192-01 SHIELD-DIFFUSER, ASSY OF').problem).toContain('holds a space');
  });

  it('tells a blank line and a header line from a part (C-CFG-55)', () => {
    expect(isBlankLine(` ${TAB} `)).toBe(true);
    expect(isHeaderLine(profile, 'Part Number')).toBe(true);
    expect(isHeaderLine(profile, '5520-240')).toBe(false);
    expect(isHeaderLine(profile, 'PartNumber', 'x')).toBe(true);
    expect(isHeaderLine(profile, 'Part Number:', 'x')).toBe(true);
    expect(isHeaderLine(profile, 'P/N', 'x')).toBe(true);
    expect(isHeaderLine(profile, 'Part', 'Description')).toBe(true);
    expect(isHeaderLine(profile, 'Item', 'Part Description')).toBe(true);
    expect(isHeaderLine(profile, 'Item', 'Desc.')).toBe(true);
    expect(isHeaderLine(profile, 'Part', 'BRACKET')).toBe(false);
    expect(isHeaderLine(profile, '5520-240', 'SEAL, O-RING')).toBe(false);
  });
});

describe('a pasted list (R-CFG-09)', () => {
  const read = (text: string) => readList(text, profile, labels, say);

  it('leaves the header row out, skips blank lines and names the unreadable ones with their number (R-CFG-09)', () => {
    const done = read(`Part Number${TAB}Part Description\r\n5520-240${TAB}SEAL, O-RING\r\n\r\n5520-241 SEAL\r\n6101-007;HOUSING, FILTER\r\n`);
    expect(done.lines).toHaveLength(2);
    expect(done.lines[0]!.key).toBe('5520-240');
    expect(done.lines[1]!.text).toBe('HOUSING, FILTER');
    expect(done.refused).toHaveLength(1);
    expect(done.refused[0]!.startsWith('Line 4:')).toBe(true);
  });

  it('keeps a header word on a later line, reads at the comma, and an empty box holds nothing (R-CFG-09)', () => {
    const later = read(`5520-240${TAB}SEAL\nPN${TAB}PIN`);
    expect(later.lines.map((line) => line.key)).toEqual(['5520-240', 'PN']);
    expect(read('').lines).toHaveLength(0);
    const commas = read('123,test part 123\r\n124,test part 124\r\n11111, another part');
    expect(commas.lines).toHaveLength(3);
    expect(commas.refused).toHaveLength(0);
    expect(commas.lines[2]).toEqual({ key: '11111', text: 'another part' });
    const header = read('Part Number, Part Description\n123,SEAL');
    expect(header.lines).toHaveLength(1);
    expect(header.refused).toHaveLength(0);
  });

  it('reads a quoted cell of two lines as one part and a lone quote as text (R-CFG-09)', () => {
    const done = read(`Part${TAB}Description\r\n5520-240${TAB}${Q}SEAL\nO-RING${Q}\r\n5520-241\r\n6101-007${TAB}HOUSING\r\n`);
    expect(done.lines).toEqual([{ key: '5520-240', text: 'SEAL O-RING' }, { key: '6101-007', text: 'HOUSING' }]);
    expect(done.refused).toHaveLength(1);
    expect(done.refused[0]!.startsWith('Line 4:')).toBe(true);
    const lone = read(`A1${TAB}${Q}NUT 6 IN\nA2${TAB}BOLT`);
    expect(lone.lines).toHaveLength(2);
    expect(lone.lines[1]!.text).toBe('BOLT');
  });

  it('reports what was created, skipped and not read (R-CFG-09)', () => {
    expect(pasteReport(3, [], [], say)).toBe('Created: 3 part(s).');
    const text = pasteReport(2, ['5520-118: already in the tracker.'], ['Line 4: no Part Description.'], say);
    expect(text).toContain('- 5520-118: already in the tracker.');
    expect(text).toContain('- Line 4: no Part Description.');
    expect(nothingRead(['Line 4: no Part Description.'], say)).toContain('Nothing was saved.');
  });
});
