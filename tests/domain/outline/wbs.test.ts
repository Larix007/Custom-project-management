// The WBS codes and their configurable scheme.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEME, readScheme } from '../../../src/domain/outline/options';
import { codeKey, rankText, schemeProblem, splitCodes, toAlpha, toRoman, wbsCode } from '../../../src/domain/outline/wbs';

describe('WBS codes', () => {
  it('writes the rank of a node at each depth: 1, 1.1, 1.1.1 by default', () => {
    expect(wbsCode([0], DEFAULT_SCHEME)).toBe('1');
    expect(wbsCode([0, 0], DEFAULT_SCHEME)).toBe('1.1');
    expect(wbsCode([0, 0, 0], DEFAULT_SCHEME)).toBe('1.1.1');
    expect(wbsCode([2, 9, 1], DEFAULT_SCHEME)).toBe('3.10.2');
  });

  it('follows the scheme of the workspace: styles by depth (the last one repeats), separator, prefix, digits, first number', () => {
    const scheme = readScheme({ styles: ['upperAlpha', 'decimal', 'lowerRoman'], separator: '-', prefix: '{project}/', pad: 2, start: 1 });
    expect(wbsCode([1, 2, 3, 4], scheme, 'ATLAS')).toBe('ATLAS/B-03-iv-v');
    expect(wbsCode([0, 0], readScheme({ start: 0 }))).toBe('0.0');
    expect(wbsCode([27], readScheme({ styles: ['lowerAlpha'] }))).toBe('ab');
  });

  it('writes letters like the columns of a spreadsheet and roman numerals up to 3999', () => {
    expect([1, 26, 27, 52, 703].map(toAlpha)).toEqual(['A', 'Z', 'AA', 'AZ', 'AAA']);
    expect([1, 4, 9, 14, 40, 1990, 3999].map(toRoman)).toEqual(['I', 'IV', 'IX', 'XIV', 'XL', 'MCMXC', 'MMMCMXCIX']);
    expect(toRoman(0)).toBe('0');
    expect(toRoman(4000)).toBe('4000');
    expect(rankText(7, 'decimal', 3)).toBe('007');
  });

  it('reads a scheme leniently: what is missing or unusable takes its default', () => {
    expect(readScheme(undefined)).toEqual(DEFAULT_SCHEME);
    expect(readScheme({ styles: ['wrong'], separator: 'toolong', pad: 99, start: 5 })).toEqual(DEFAULT_SCHEME);
  });

  it('refuses a scheme whose codes could not be told apart', () => {
    expect(schemeProblem(DEFAULT_SCHEME)).toBeNull();
    expect(schemeProblem({ ...DEFAULT_SCHEME, separator: '' })).toMatchObject({ code: 'OUTLINE_SCHEME_SEPARATOR' });
    expect(schemeProblem({ ...DEFAULT_SCHEME, separator: 'a' })).toMatchObject({ code: 'OUTLINE_SCHEME_SEPARATOR' });
    expect(schemeProblem({ ...DEFAULT_SCHEME, separator: ';' })).toMatchObject({ code: 'OUTLINE_SCHEME_SEPARATOR' });
    expect(schemeProblem({ ...DEFAULT_SCHEME, styles: [] })).toMatchObject({ code: 'OUTLINE_SCHEME_STYLE' });
    expect(schemeProblem({ ...DEFAULT_SCHEME, prefix: 'A B' })).toMatchObject({ code: 'OUTLINE_SCHEME_PREFIX' });
    expect(schemeProblem({ ...DEFAULT_SCHEME, pad: 0 })).toMatchObject({ code: 'OUTLINE_SCHEME_PAD' });
    expect(schemeProblem({ ...DEFAULT_SCHEME, start: 2 })).toMatchObject({ code: 'OUTLINE_SCHEME_START' });
  });

  it('splits the codes typed in a cell and compares them without case or blanks', () => {
    expect(splitCodes(' 1.2; 3 ,1.2  a.1 ')).toEqual(['1.2', '3', 'a.1']);
    expect(splitCodes('')).toEqual([]);
    expect(codeKey(' a.1 ')).toBe('A.1');
  });
});
