// A text that looks like a formula stays a text in the files handed to a
// spreadsheet (Dom_RowWrite.StartsLikeFormula, Dat_Table.InertText): the
// oracles of Tst_RowWrite.
import { describe, expect, it } from 'vitest';
import { inertText, startsLikeFormula, toCsv } from '../../../src/application/tables/csv';

describe('text that looks like a formula', () => {
  it('R-GAP-09 StartsLikeFormula of Tst_RowWrite: "=" and "@" always, "+" and "-" unless a number follows', () => {
    expect(startsLikeFormula('=A1')).toBe(true);
    expect(startsLikeFormula('-to check')).toBe(true);
    expect(startsLikeFormula('-12')).toBe(false);
    expect(startsLikeFormula('P-100')).toBe(false);
    expect(startsLikeFormula('')).toBe(false);
    expect(startsLikeFormula('@SUM(A1)')).toBe(true);
    expect(startsLikeFormula('+33 1 23 45')).toBe(false);
    expect(startsLikeFormula('+call me')).toBe(true);
    expect(startsLikeFormula('-1,5')).toBe(false);
    expect(startsLikeFormula('- 12 %')).toBe(false);
  });

  it('R-GAP-09 InertText: an apostrophe is put in front, and only then', () => {
    expect(inertText('=A1')).toBe("'=A1");
    expect(inertText('-to check')).toBe("'-to check");
    expect(inertText('-12')).toBe('-12');
    expect(inertText('P-100')).toBe('P-100');
    expect(inertText('')).toBe('');
  });

  it('R-GAP-09 a CSV export never hands a formula to the spreadsheet that opens it; numbers stay numbers', () => {
    const csv = toCsv({
      columns: [{ title: 'Name' }, { title: 'Amount' }],
      rows: [{ cells: ['=HYPERLINK("http://x")', -12] }, { cells: ['-to check', 3.5] }, { cells: ['P-100', null] }],
    } as Parameters<typeof toCsv>[0]);
    const lines = csv.split(/\r?\n/);
    expect(lines[1]).toBe('"\'=HYPERLINK(""http://x"")",-12');
    expect(lines[2]).toBe("'-to check,3.5");
    expect(lines[3]).toBe('P-100,');
  });
});
