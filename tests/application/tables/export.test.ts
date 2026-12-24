import { describe, expect, it } from 'vitest';
import type { SheetTable } from '../../../src/application/ports/tables';
import { csvOptionsFor, toCsv } from '../../../src/application/tables/csv';
import { exportTable, fileNameOf } from '../../../src/application/tables/export';
import { testEnvironment } from '../../support/workspace';

const TABLE: SheetTable = {
  name: 'Tasks: Q1/Q2',
  columns: [{ title: 'Name', type: 'text' }, { title: 'Cost', type: 'money' }, { title: 'Due', type: 'date' }, { title: 'Done', type: 'bool' }],
  rows: [
    { cells: ['Plain', 1250.5, '2026-02-01', true] },
    { cells: ['With, comma; and "quotes"', null, null, false] },
    { cells: ['Two\nlines', -0.5, '2026-12-31', null] },
    { cells: [' padded ', 3] },
  ],
};

describe('CSV of a table', () => {
  it('writes a header then one line per row, CRLF ends, values quoted only when they must be (RFC 4180)', () => {
    expect(toCsv(TABLE)).toBe([
      'Name,Cost,Due,Done',
      'Plain,1250.5,2026-02-01,TRUE',
      '"With, comma; and ""quotes""",,,FALSE',
      '"Two\nlines",-0.5,2026-12-31,',
      '" padded ",3,,',
      '',
    ].join('\r\n'));
  });

  it('writes what a French spreadsheet reads: semicolons and decimal commas', () => {
    expect(csvOptionsFor('fr')).toEqual({ separator: ';', decimal: ',' });
    expect(csvOptionsFor('fr-CA')).toEqual({ separator: ';', decimal: ',' });
    expect(csvOptionsFor('en')).toEqual({ separator: ',', decimal: '.' });
    const lines = toCsv(TABLE, csvOptionsFor('fr')).split('\r\n');
    expect(lines[1]).toBe('Plain;1250,5;2026-02-01;TRUE');
    // The comma no longer separates: only the semicolon and the quotes force the quoting.
    expect(lines[2]).toBe('"With, comma; and ""quotes""";;;FALSE');
    expect(toCsv({ name: 'x', columns: [{ title: 'A, B', type: 'text' }], rows: [] }, { separator: ';' })).toBe('A, B\r\n');
  });

  it('writes nothing for a number that is not one', () => {
    expect(toCsv({ name: 'x', columns: [{ title: 'N', type: 'number' }], rows: [{ cells: [Number.NaN] }, { cells: [Infinity] }] })).toBe('N\r\n\r\n\r\n');
  });
});

describe('saving a table as a file', () => {
  it('names the file after the table, without the characters a file system refuses', () => {
    expect(fileNameOf('Tasks: Q1/Q2', 'csv')).toBe('Tasks Q1 Q2.csv');
    expect(fileNameOf('  Rapport "final" <v2>.  ', 'xlsx')).toBe('Rapport final v2.xlsx');
    expect(fileNameOf('///', 'csv')).toBe('export.csv');
  });

  it('saves the CSV as UTF-8 text with a byte order mark, in the format of the locale', () => {
    const env = testEnvironment();
    const file = exportTable(env, TABLE, 'csv', { csv: csvOptionsFor('fr') });
    expect(file).toBe('Tasks Q1 Q2.csv');
    expect(env.saved).toHaveLength(1);
    expect(env.saved[0]!.fileName).toBe('Tasks Q1 Q2.csv');
    expect(env.saved[0]!.text.startsWith('\ufeffName;Cost;Due;Done\r\n')).toBe(true);
  });

  it('saves the workbook as bytes through the writer of the environment', () => {
    const env = testEnvironment();
    expect(exportTable(env, TABLE, 'xlsx')).toBe('Tasks Q1 Q2.xlsx');
    const bytes = env.saved[0]!.bytes!;
    // A zip archive: "PK".
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
  });
});
