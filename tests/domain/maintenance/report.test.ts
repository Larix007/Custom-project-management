// Oracles of Tst_Setup (file names, bounded lists): same inputs, same expected values.
import { describe, expect, it } from 'vitest';
import { copyFileName, fileNameOf, joinLimited, proposedFileName, sameFileName, withExtension } from '../../../src/domain/maintenance/report';

const TRACKER = { suffix: '-Tracker', extension: '.xlsx', blank: 'New', copySuffix: ' - Demo' };

describe('reports and file names of the maintenance (Set_Rules)', () => {
  it('R-APP-69 C-APP-57 joinLimited: a bounded list ends with "... and N more"', () => {
    expect(joinLimited([], 4)).toBe('');
    expect(joinLimited(['a', 'b', 'c', 'd'], 4)).toBe('a, b, c, d');
    expect(joinLimited(['a', 'b', 'c', 'd'], 2)).toBe('a, b, ... and 2 more');
    expect(joinLimited(['x', 'y', 'z'], 1, '\n- ')).toBe('x\n- ... and 2 more');
    expect(joinLimited([1, 2, 3], 2, ', ', (n) => `et ${n} de plus`)).toBe('1, 2, et 1 de plus');
  });

  it('R-APP-50 fileNameOf and sameFileName: a path or a web address, compared by name, case aside', () => {
    expect(fileNameOf('C:\\a\\b.xlsx')).toBe('b.xlsx');
    expect(fileNameOf('https://x.sharepoint.com/a/b.xlsx')).toBe('b.xlsx');
    expect(sameFileName('C:\\a\\B.xlsx', 'https://x/y/b.xlsx')).toBe(true);
    expect(sameFileName('C:\\a\\b.xlsx', 'C:\\a\\b - Demo.xlsx')).toBe(false);
  });

  it('R-APP-64 C-APP-05 proposedFileName: the suffix is never doubled, a blank name becomes "New"', () => {
    expect(proposedFileName('C:\\x\\Project Tracker.xlsm', TRACKER)).toBe('Project Tracker-Tracker.xlsx');
    expect(proposedFileName('Alpha-Tracker.xlsx', TRACKER)).toBe('Alpha-Tracker.xlsx');
    expect(proposedFileName('', TRACKER)).toBe('New-Tracker.xlsx');
    expect(proposedFileName('Mon espace.json', { suffix: '', extension: '.jalons.json', blank: 'jalons' })).toBe('Mon espace.jalons.json');
  });

  it('C-APP-05 withExtension: the extension is added or put in place of another one, a dot in a folder aside', () => {
    expect(withExtension('C:\\a\\b.xlsm', '.xlsx')).toBe('C:\\a\\b.xlsx');
    expect(withExtension('C:\\a.b\\c', '.xlsx')).toBe('C:\\a.b\\c.xlsx');
  });

  it('C-APP-55 copyFileName: the copy emptied for a demonstration is named "<stem> - Demo"', () => {
    expect(copyFileName('C:\\a\\Alpha-Tracker.xlsx', TRACKER)).toBe('Alpha-Tracker - Demo.xlsx');
    expect(copyFileName('espace.jalons.json', { extension: '.jalons.json', copySuffix: ' - copie' })).toBe('espace - copie.jalons.json');
    expect(sameFileName('Alpha-Tracker.xlsx', copyFileName('Alpha-Tracker.xlsx', TRACKER))).toBe(false);
  });
});
