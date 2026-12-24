// Port of tracker-v2 Tst_Archive (TestCells, TestFileNames, TestStatuses, TestDocument,
// TestDocumentProblems, TestOlderColumns): the same inputs, the same expected values. The dates
// are ISO texts here where the Tracker keeps serial numbers (the archive file is the same).
import { describe, expect, it } from 'vitest';
import { ARCHIVE_TEXTS } from '../../../src/application/archive/texts';
import {
  FORMAT_VERSION, cellOf, choiceLabel, columnsOfArchive, documentIssue, documentText, fileName, fileStem, freeFileName, isArchivableStatus,
  isoText, newerSchemaIssue, quoteJson, rowCountOf, tableOfArchive, valueOf, type ArchiveDocument, type ArchiveShape, type DocumentIssue,
} from '../../../src/domain/archive/format';
import { dateOfCell } from '../../../src/domain/archive/tables';
import { fillTemplate } from '../../../src/domain/util/text';
import { archiveFeature, archiveLabels, archiveRenames } from '../../../src/packs/tracker/features/archive';

const SHAPE: ArchiveShape = {
  format: 'tracker-project-archive', formatLabel: 'a Tracker project archive', product: 'add-in', projectTable: 'tb_projects', numberColumn: 'Project Number',
};
const text = (issue: DocumentIssue | null): string => (issue === null ? ''
  : fillTemplate(archiveLabels[`refusal.${issue.code}`] ?? ARCHIVE_TEXTS.en[`refusal.${issue.code}`] ?? issue.code, { ...SHAPE, label: SHAPE.formatLabel, place: 'tracker', ...issue.params }));
const problemOf = (json: string): string => {
  try { return text(documentIssue(JSON.parse(json), SHAPE)); } catch { return 'not JSON'; }
};

function sample(): ArchiveDocument {
  return {
    format: 'tracker-project-archive', formatVersion: FORMAT_VERSION, schemaVersion: 9, projectNumber: 'P/1', projectId: 'abc-1', projectName: 'Bracket \u00e9',
    archivedOn: isoText('2026-11-23T14:05:09'), archivedBy: 'Ann', sourceWorkbook: 'Team-Tracker.xlsx', addinVersion: '2.3.0',
    tables: [
      { name: 'tb_projects', columns: ['Project Number', 'Project ID', 'Project Status'], rows: [[cellOf('P/1', 'text'), cellOf('abc-1', 'id'), cellOf('COMPLETED', 'text')]] },
      {
        name: 'tb_activities', columns: ['Activity ID', 'Comments', 'Request Date', 'Estimated Cost'],
        rows: [
          [cellOf('A1', 'id'), cellOf('plain', 'text'), cellOf(null, 'date'), cellOf(12.5, 'number')],
          [cellOf('A2', 'id'), cellOf('Say "hi"\r\n\u00e9', 'text'), cellOf('2026-01-05', 'date'), cellOf(null, 'number')],
        ],
      },
    ],
  };
}

describe('the file of a project archive (Dom_Archive)', () => {
  it('R-IMP-82: a cell is written by the type of its column: dates as ISO text, numbers of a text or id column as text', () => {
    expect(JSON.stringify(cellOf('2026-11-23', 'date'))).toBe('"2026-11-23"');
    expect(JSON.stringify(cellOf('2026-11-23T14:05:09', 'date'))).toBe('"2026-11-23T14:05:09"');
    expect(JSON.stringify(cellOf('2026-11-23T14:05:09.000Z', 'date'))).toBe('"2026-11-23T14:05:09"');
    expect(valueOf('2026-11-23', 'date')).toBe('2026-11-23');
    expect(valueOf('2026-11-23T14:05:09', 'date')).toBe('2026-11-23T14:05:09');
    expect(valueOf('TBD', 'date')).toBe('TBD');
    expect(JSON.stringify(cellOf(0, 'date'))).toBe('0');
    expect(JSON.stringify(cellOf(332417130, 'text'))).toBe('"332417130"');
    expect(JSON.stringify(cellOf('0332417130', 'text'))).toBe('"0332417130"');
    expect(JSON.stringify(cellOf(12, 'id'))).toBe('"12"');
    expect(JSON.stringify(cellOf(1500.25, 'number'))).toBe('1500.25');
    expect(JSON.stringify(cellOf('n/a', 'number'))).toBe('"n/a"');
    expect(JSON.stringify(cellOf(true, 'bool'))).toBe('true');
    expect(JSON.stringify(cellOf(null, 'text'))).toBe('null');
    expect(JSON.stringify(cellOf('', 'text'))).toBe('""');
    expect(valueOf(null, 'text')).toBeUndefined();
    expect(valueOf(1500.25, 'number')).toBe(1500.25);
    expect(valueOf(12, 'id')).toBe('12');
    expect(valueOf('', 'text')).toBe('');
    expect(valueOf(true, 'bool')).toBe(true);
    expect(isoText('2026-11-23T14:05:09')).toBe('2026-11-23T14:05:09');
    expect(isoText('2026-11-23T14:05:09.250')).toBe('2026-11-23T14:05:09.250');
    expect(valueOf('2026-11-23T14:05:09.250', 'date')).toBe('2026-11-23T14:05:09.250');
    expect(valueOf('2026-11-23T14:05:09.5x', 'date')).toBe('2026-11-23T14:05:09.5x');
    expect(valueOf('0332', 'text')).toBe('0332');
    expect(valueOf(1500.25, 'text')).toBe('1500.25');
    expect(typeof valueOf(1500.25, 'number')).toBe('number');
  });

  it('R-IMP-82: the serial number a workbook keeps for a date reads as the same ISO date, to the millisecond', () => {
    // DateSerial(2026, 11, 23) = 46349; + TimeSerial(14, 5, 9).
    const day = 46349;
    const stamp = day + (14 * 3600 + 5 * 60 + 9) / 86400;
    expect(dateOfCell(day, true)).toBe('2026-11-23');
    expect(dateOfCell(stamp, true)).toBe('2026-11-23T14:05:09');
    expect(dateOfCell(stamp + 0.25 / 86400, true)).toBe('2026-11-23T14:05:09.250');
    expect(dateOfCell(stamp, false)).toBe('2026-11-23');
  });

  it('R-IMP-82: a text is written as a JSON string, what is beyond ASCII as an escape (Tst_Archive.TestQuote)', () => {
    expect(quoteJson('abc')).toBe('"abc"');
    expect(quoteJson('')).toBe('""');
    expect(quoteJson('a"b\\c')).toBe('"a\\"b\\\\c"');
    expect(quoteJson('l1\nl2\r\tx')).toBe('"l1\\nl2\\r\\tx"');
    expect(quoteJson('caf\u00e9')).toBe('"caf\\u00e9"');
    expect(quoteJson('\u20ac 5')).toBe('"\\u20ac 5"');
    expect(quoteJson('\u0001')).toBe('"\\u0001"');
    expect(quoteJson('a/b')).toBe('"a/b"');
  });

  it('R-IMP-83 C-IMP-50: the file is named <project number>-<yyyy-mm-dd>.json, then -2…; what a file name refuses becomes _', () => {
    expect(fileStem(' P1 ', 'id')).toBe('P1');
    expect(fileStem('P/1:2?', '')).toBe('P_1_2_');
    expect(fileStem('P1...', '')).toBe('P1');
    expect(fileStem('', 'abc-123')).toBe('abc-123');
    expect(fileStem('', '')).toBe('project');
    expect(fileName('P1', '2026-11-23', 1)).toBe('P1-2026-11-23.json');
    expect(fileName('P1', '2026-11-23', 2)).toBe('P1-2026-11-23-2.json');
    expect(freeFileName('P1', '2026-11-23', (name) => name === 'P1-2026-11-23.json')).toBe('P1-2026-11-23-2.json');
    expect(freeFileName('P1', '2026-11-23', () => true)).toBeNull();
  });

  it('R-IMP-81: COMPLETED, COMPLETE, CANCELLED and CANCELED close a project, case and blanks aside; the label of a choice', () => {
    const statuses = archiveFeature.statuses!;
    expect(isArchivableStatus('COMPLETED', statuses)).toBe(true);
    expect(isArchivableStatus(' cancelled ', statuses)).toBe(true);
    expect(isArchivableStatus('Canceled', statuses)).toBe(true);
    expect(isArchivableStatus('ACTIVE', statuses)).toBe(false);
    expect(isArchivableStatus('ON_HOLD', statuses)).toBe(false);
    expect(isArchivableStatus(null, statuses)).toBe(false);
    expect(choiceLabel('P1', 'Bracket', 'completed', '')).toBe('P1 - Bracket (COMPLETED)');
    expect(choiceLabel('P1', '', 'ACTIVE', 'deleted on 2026-11-23 by Ann')).toBe('P1 (deleted on 2026-11-23 by Ann)');
  });

  it('R-IMP-87: an archive of a newer schema is refused; an older or equal one is read', () => {
    expect(newerSchemaIssue(8, 9)).toBeNull();
    expect(newerSchemaIssue(9, 9)).toBeNull();
    expect(text(newerSchemaIssue(10, 9))).toContain('update the add-in');
    expect(text(newerSchemaIssue(10, 9))).toBe('This archive comes from a newer tracker (schema 10) than this add-in knows (schema 9): update the add-in, then import it again.');
    expect(text(newerSchemaIssue(10, 9))).not.toContain('Nothing was imported');
  });

  it('R-IMP-82 R-IMP-86 C-IMP-49: a whole archive written parses, passes the validation and gives its values back', () => {
    const written = documentText(sample());
    const parsed = JSON.parse(written) as ArchiveDocument;
    expect(documentIssue(parsed, SHAPE)).toBeNull();
    expect(parsed.schemaVersion).toBe(9);
    expect(parsed.projectNumber).toBe('P/1');
    expect(parsed.archivedOn).toBe('2026-11-23T14:05:09');
    expect(rowCountOf(parsed)).toBe(3);
    expect(parsed.tables).toHaveLength(2);
    expect(parsed.tables[1]!.name).toBe('tb_activities');
    const row = parsed.tables[1]!.rows[1]!;
    expect(row[1]).toBe('Say "hi"\r\n\u00e9');
    expect(valueOf(row[2], 'date')).toBe('2026-01-05');
    expect(valueOf(row[3], 'number')).toBeUndefined();
    // One row per line, the members in the order of the Tracker.
    expect(written.startsWith('{\r\n  "format": "tracker-project-archive",\r\n  "formatVersion": 1,\r\n  "schemaVersion": 9,')).toBe(true);
    expect(written).toContain('        ["A1", "plain", null, 12.5],\r\n');
    expect(written).toContain('"columns": ["Activity ID", "Comments", "Request Date", "Estimated Cost"]');
    expect(written).toContain('"projectName": "Bracket \\u00e9"');
  });

  it('R-IMP-86: a document that is not a usable archive is refused with its reason', () => {
    const good = documentText(sample());
    expect(problemOf('[1, 2]').length).toBeGreaterThan(0);
    expect(problemOf('{"format": "other"}')).toContain('not a Tracker project archive');
    expect(problemOf(good.replace('"schemaVersion": 9', '"schemaVersion": "9"'))).toContain('schemaVersion');
    expect(problemOf(good.replace('"formatVersion": 1', '"formatVersion": 2'))).toContain('newer version of the add-in');
    expect(problemOf(good.replace('["A1", ', '['))).toContain('cell(s) for');
    expect(problemOf(good.replace('"tb_projects"', '"tb_other"'))).toContain('no tb_projects');
    expect(problemOf(good.replace('"projectNumber": "P/1"', '"projectNumber": "P2"'))).toContain('does not carry the Project Number');
    expect(problemOf(good.replace('"Activity ID", "Comments"', '"Activity ID", "activity id"'))).toContain('appears twice');
    expect(problemOf(good)).toBe('');
  });

  it('R-IMP-88 R-DAT-84: the columns of an older archive are read under their name of today, unless the file already has it', () => {
    const columns = columnsOfArchive('tb_activities', ['Activity ID', ' Request Date ', 'Linked activity', 'Linked Activity ID'], 15, archiveRenames);
    expect(columns[1]).toBe('Start Date');
    expect(columns[2]).toBe('Linked activity');
    expect(columns[3]).toBe('Linked Activity ID');
    expect(columnsOfArchive('tb_activities', ['Request Date'], 9, archiveRenames)[0]).toBe('Start Date');
    expect(columnsOfArchive('tb_activities', ['Request Date', 'Start Date'], 15, archiveRenames)[0]).toBe('Request Date');
    expect(columnsOfArchive('tb_activities', ['Start Date'], 16, archiveRenames)[0]).toBe('Start Date');
    expect(tableOfArchive('tb_gate_templates', 2, archiveRenames)).toBe('tb_milestone_templates');
    expect(tableOfArchive('tb_gate_templates', 3, archiveRenames)).toBe('tb_gate_templates');
    expect(archiveRenames).toHaveLength(27);
  });
});
