// The sources of an import and how a profile finds its columns in them:
// delimited text, JSON, a cross table laid flat, the header row searched from
// the top, the mapping proposed and remembered.
import { describe, expect, it } from 'vitest';
import {
  findHeaders, mappedRows, missingColumns, pickSheet, profileProblem, readDelimited, readJson, sniffDelimiter, splitDelimited, suggestMapping, unpivot,
  type ImportProfileSpec, type SourceSheet,
} from '../../../src/domain/imports';
import { formOf, parseProfile, profileOf } from '../../../src/application/imports/profile-form';

const PROFILE: ImportProfileSpec = {
  id: 'parts', label: 'Parts', headerScanRows: 3,
  columns: [{ key: 'number', label: 'Part Number', headers: ['P/N', 'Part No'], required: true }, { key: 'name', label: 'Description' }, { key: 'qty', label: 'Quantity' }],
  targets: [{ key: 'part', entity: 'part', label: 'Part', match: [{ field: 'number', column: 'number' }], fields: [{ field: 'description', column: 'name' }] }],
};

describe('import sources', () => {
  it('C-IMP-56 reads a delimited text whatever its separator: quotes, doubled quotes, line breaks in a cell, a BOM', () => {
    expect([sniffDelimiter('a;b;c\n1;2;3'), sniffDelimiter('a,b\n1,2'), sniffDelimiter('a\tb\n1\t2')]).toEqual([';', ',', '\t']);
    expect(splitDelimited('\uFEFFa,"b ""x""",c\r\n"1\n2",,3\n', ',')).toEqual([['a', 'b "x"', 'c'], ['1\n2', '', '3']]);
    expect(readDelimited('f.csv', 'P/N;Description\n0012;Bracket\n').rows).toEqual([['P/N', 'Description'], ['0012', 'Bracket']]);
  });

  it('C-IMP-56 reads a JSON array of records as a table, or an object of arrays as its sheets; anything else is refused', () => {
    expect(readJson('f.json', '[{"a":1,"b":"x"},{"a":2,"c":true}]')).toEqual([{ name: 'f.json', rows: [['a', 'b', 'c'], [1, 'x', null], [2, null, true]] }]);
    expect(readJson('f.json', '{"Parts":[{"n":"A"}],"note":"x"}')?.map((sheet) => sheet.name)).toEqual(['Parts']);
    expect(readJson('f.json', 'not json')).toBeNull();
    expect(readJson('f.json', '42')).toBeNull();
  });

  it('R-IMP-01 finds the header row within the depth of the profile, by label or synonym, case and spaces aside; beyond it the layout is not found (C-IMP-03)', () => {
    const sheet: SourceSheet = { name: 'S', rows: [['Export of parts'], [' p/n ', 'DESCRIPTION', 'Other'], ['0012', 'Bracket', 'x'], [null, null, null], ['0013', '', 'y']] };
    const headers = findHeaders(sheet, PROFILE)!;
    expect(headers).toMatchObject({ row: 2, indexes: { number: 0, name: 1 } });
    expect(findHeaders({ name: 'S', rows: [[], [], [], ['P/N']] }, PROFILE)).toBeNull();
    // The sheet that carries the headers is read, wherever it sits in the workbook.
    expect(pickSheet([{ name: 'Notes', rows: [['hello']] }, sheet], PROFILE)?.sheet.name).toBe('S');
    const mapping = suggestMapping(PROFILE, headers);
    expect(mapping).toEqual({ number: 'p/n', name: 'DESCRIPTION', qty: '' });
    expect(missingColumns(PROFILE, mapping)).toEqual([]);
    expect(missingColumns(PROFILE, { ...mapping, number: '' }).map((column) => column.key)).toEqual(['number']);
    // A blank row is not a row; a row keeps the number it has in the file.
    expect(mappedRows(sheet, headers, mapping).map((row) => [row.row, row.cells.number, row.cells.name])).toEqual([[3, '0012', 'Bracket'], [5, '0013', '']]);
  });

  it('R-IMP-51 proposes again the mapping remembered from an earlier import when the file still has that header, else the header found', () => {
    const headers = findHeaders({ name: 'S', rows: [['P/N', 'Description', 'Other', 'Qty']] }, PROFILE)!;
    expect(suggestMapping(PROFILE, headers, { name: 'Other', qty: 'Qty', number: 'Gone' })).toEqual({ number: 'P/N', name: 'Other', qty: 'Qty' });
  });

  it('R-IMP-37 lays a cross table flat: one row per filled cell under the two heading rows, the category repeated over the columns it spans', () => {
    const cross: SourceSheet = { name: 'X', rows: [[null, null, 'Engineering', null, 'MATERIAL'], ['Part', 'Name', 'FAI', 'DVP', 'Raw'], ['A', 'Bracket', 10, null, null], ['B', 'Housing', null, 5, 250]] };
    const flat = unpivot(cross, 1, { keyColumns: 2, group: 'Category', measure: 'Type', value: 'Amount' });
    expect(flat.rows).toEqual([
      ['Part', 'Name', 'Category', 'Type', 'Amount'], ['A', 'Bracket', 'Engineering', 'FAI', 10], ['B', 'Housing', 'Engineering', 'DVP', 5], ['B', 'Housing', 'MATERIAL', 'Raw', 250],
    ]);
  });

  it('F-IMP-02 refuses a profile that names no target, an unknown entity or field, or matches nothing, before it is saved', () => {
    const entities = new Map([['part', ['number', 'description']]]);
    expect(profileProblem(PROFILE, entities)).toBeNull();
    expect(profileProblem({ ...PROFILE, label: ' ' }, entities)?.code).toBe('PROFILE_NAME');
    expect(profileProblem({ ...PROFILE, targets: [] }, entities)?.code).toBe('PROFILE_TARGET');
    expect(profileProblem({ ...PROFILE, targets: [{ ...PROFILE.targets[0]!, entity: 'ghost' }] }, entities)?.code).toBe('PROFILE_ENTITY');
    expect(profileProblem({ ...PROFILE, targets: [{ ...PROFILE.targets[0]!, match: [] }] }, entities)?.code).toBe('PROFILE_KEY');
    expect(profileProblem({ ...PROFILE, targets: [{ ...PROFILE.targets[0]!, fields: [{ field: 'ghost', column: 'name' }] }] }, entities)?.code).toBe('PROFILE_FIELD');
  });

  it('F-IMP-02 edits a simple profile as a form and any profile as its data: the form round-trips, the text is checked', () => {
    const form = formOf(PROFILE)!;
    expect(form).toMatchObject({ id: 'parts', label: 'Parts', entity: 'part' });
    expect(form.columns.map((column) => [column.label, column.field, column.isKey, column.synonyms])).toEqual([['Part Number', 'number', true, 'P/N; Part No'], ['Description', 'description', false, ''], ['Quantity', '', false, '']]);
    const back = profileOf(form, 'Part', PROFILE);
    expect(back.targets[0]).toMatchObject({ entity: 'part', match: [{ field: 'number', column: 'number' }], fields: [{ field: 'description', column: 'name' }] });
    expect(back.columns[0]).toMatchObject({ label: 'Part Number', headers: ['P/N', 'Part No'], required: true });
    expect(parseProfile(JSON.stringify(PROFILE))).toEqual(PROFILE);
    expect(typeof parseProfile('{ not json')).toBe('string');
    expect(typeof parseProfile('{"id":"x"}')).toBe('string');
  });
});
