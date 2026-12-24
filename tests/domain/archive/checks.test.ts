// The checks of a project archive in the order of the Tracker, the first fault stopping everything,
// with its exact sentences (Set_Archive.ReadTextFile, Dom_Archive.DocumentProblem, WholeNumberProblem,
// TableProblem, ProjectRowProblem).
import { describe, expect, it } from 'vitest';
import { ARCHIVE_TEXTS } from '../../../src/application/archive/texts';
import { FORMAT_VERSION, MAX_ARCHIVE_BYTES, documentIssue, fileSizeIssue, type ArchiveShape, type DocumentIssue } from '../../../src/domain/archive/format';
import { fillTemplate } from '../../../src/domain/util/text';
import { archiveLabels } from '../../../src/packs/tracker/features/archive';

const SHAPE: ArchiveShape = { format: 'tracker-project-archive', formatLabel: 'a Tracker project archive', product: 'add-in', projectTable: 'tb_projects', numberColumn: 'Project Number' };
const text = (issue: DocumentIssue | null, file = 'P1.json'): string => (issue === null ? ''
  : fillTemplate(archiveLabels[`refusal.${issue.code}`] ?? ARCHIVE_TEXTS.en[`refusal.${issue.code}`] ?? issue.code, { ...SHAPE, label: SHAPE.formatLabel, place: 'tracker', file, ...issue.params }));
const good = (): Record<string, unknown> => ({
  format: 'tracker-project-archive', formatVersion: 1, schemaVersion: 23, projectNumber: 'P1',
  tables: [{ name: 'tb_projects', columns: ['Project Number', 'Project ID'], rows: [['P1', 'abc']] }],
});
const problem = (change: (doc: Record<string, unknown>) => unknown): string => {
  const doc = good();
  const other = change(doc);
  return text(documentIssue(other === undefined ? doc : other, SHAPE));
};
const table = (doc: Record<string, unknown>): Record<string, unknown> => (doc.tables as Record<string, unknown>[])[0]!;

describe('the file of an archive before it is read (R-GAP-03, C-GAP-02, Set_Archive.ReadTextFile)', () => {
  it('R-GAP-03 C-GAP-02: an empty file and a file over 200 000 000 bytes are not read', () => {
    expect(MAX_ARCHIVE_BYTES).toBe(200000000);
    expect(text(fileSizeIssue(0), 'C:\\a\\P1.json')).toBe('The file is empty: C:\\a\\P1.json');
    expect(fileSizeIssue(1)).toBeNull();
    expect(fileSizeIssue(200000000)).toBeNull();
    expect(text(fileSizeIssue(200000001), 'C:\\a\\P1.json')).toBe('The file is too large to be an archive: C:\\a\\P1.json');
  });
});

describe('the document of an archive, fault by fault in the order of the Tracker (R-GAP-03, Dom_Archive.DocumentProblem)', () => {
  it('R-GAP-03: the document, its format and the project it names', () => {
    expect(problem(() => [1, 2])).toBe('The file does not hold a Tracker project archive (a JSON object is expected).');
    expect(problem((doc) => { delete doc.format; })).toBe('The file is not a Tracker project archive (no "format" member).');
    expect(problem((doc) => { doc.format = 7; })).toBe('The file is not a Tracker project archive (no "format" member).');
    expect(problem((doc) => { doc.format = 'other'; })).toBe('The file is not a Tracker project archive (its format is "other").');
    expect(problem((doc) => { doc.projectNumber = '  '; })).toBe('The archive is damaged: it names no project ("projectNumber").');
    expect(problem((doc) => { doc.tables = 'none'; })).toBe('The archive is damaged: it has no list of tables ("tables").');
    expect(problem(() => undefined)).toBe('');
  });

  it('R-GAP-03 C-GAP-03: formatVersion then schemaVersion are whole numbers from 1 to 100 000; the format written is 1, a later one is refused', () => {
    expect(FORMAT_VERSION).toBe(1);
    expect(problem((doc) => { delete doc.formatVersion; delete doc.schemaVersion; })).toBe('The archive is damaged: the member "formatVersion" is missing.');
    expect(problem((doc) => { doc.schemaVersion = '23'; })).toBe('The archive is damaged: the member "schemaVersion" is not a number.');
    for (const bad of [0, -1, 1.5, 100001]) expect(problem((doc) => { doc.schemaVersion = bad; })).toBe('The archive is damaged: the member "schemaVersion" is not a whole number from 1.');
    for (const fine of [1, 23, 100000]) expect(problem((doc) => { doc.schemaVersion = fine; })).toBe('');
    expect(problem((doc) => { doc.formatVersion = 2; })).toBe('This archive was written by a newer version of the add-in (archive format 2): update the add-in, then import it again.');
    // The first fault stops everything: the version is read before the project and the tables.
    expect(problem((doc) => { doc.formatVersion = 0; doc.projectNumber = ''; doc.tables = null; })).toBe('The archive is damaged: the member "formatVersion" is not a whole number from 1.');
  });

  it('R-GAP-03: each table in turn — object, name, name once, columns, rows, cells', () => {
    expect(problem((doc) => { doc.tables = [7]; })).toBe('The archive is damaged: table 1 is not an object.');
    expect(problem((doc) => { table(doc).name = ' '; })).toBe('The archive is damaged: table 1 has no name.');
    expect(problem((doc) => { (doc.tables as unknown[]).push({ name: 'TB_Projects', columns: ['A'], rows: [] }); })).toBe('The archive is damaged: the table TB_Projects appears twice.');
    expect(problem((doc) => { delete table(doc).columns; })).toBe('The archive is damaged: the table tb_projects has no list of columns.');
    expect(problem((doc) => { table(doc).columns = []; })).toBe('The archive is damaged: the table tb_projects has no column.');
    expect(problem((doc) => { table(doc).columns = ['Project Number', 3]; })).toBe('The archive is damaged: a column of the table tb_projects is not a name.');
    expect(problem((doc) => { table(doc).columns = ['Project Number', ' ']; })).toBe('The archive is damaged: a column of the table tb_projects has a blank name.');
    expect(problem((doc) => { table(doc).columns = ['Project Number', 'project number']; })).toBe("The archive is damaged: the column 'project number' appears twice in the table tb_projects.");
    expect(problem((doc) => { delete table(doc).rows; })).toBe('The archive is damaged: the table tb_projects has no list of rows.');
    expect(problem((doc) => { table(doc).rows = ['x']; })).toBe('The archive is damaged: row 1 of the table tb_projects is not a list of cells.');
    expect(problem((doc) => { table(doc).rows = [['P1']]; })).toBe('The archive is damaged: row 1 of the table tb_projects has 1 cell(s) for 2 column(s).');
    expect(problem((doc) => { table(doc).rows = [['P1', { a: 1 }]]; })).toBe('The archive is damaged: row 1 of the table tb_projects holds a cell that is not a value.');
  });

  it('R-GAP-03: the row of the project — its table, exactly one row, its number column, the number of the archive', () => {
    expect(problem((doc) => { table(doc).name = 'tb_other'; })).toBe('The archive is damaged: it holds no tb_projects table.');
    expect(problem((doc) => { table(doc).rows = []; })).toBe('The archive is damaged: its tb_projects table must hold exactly one row (the project).');
    expect(problem((doc) => { table(doc).rows = [['P1', 'a'], ['P1', 'b']]; })).toBe('The archive is damaged: its tb_projects table must hold exactly one row (the project).');
    expect(problem((doc) => { table(doc).columns = ['Number', 'Project ID']; })).toBe('The archive is damaged: its tb_projects table has no Project Number column.');
    expect(problem((doc) => { doc.projectNumber = 'P2'; })).toBe('The archive is damaged: its project row does not carry the Project Number P2.');
    // The number is compared as a code: case and blanks aside.
    expect(problem((doc) => { doc.projectNumber = ' p1 '; })).toBe('');
  });
});
