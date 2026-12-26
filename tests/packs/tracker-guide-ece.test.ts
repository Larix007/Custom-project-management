// R-CFG-45 (Dom_GuideEce, Set_GuideEce.EceRows, Tst_GuideEce): the ECE step of the setup guide lists one row per
// ECE file imported of each living project (Project, ECE file, Rows, Estimated cost, Imported On), one row
// "none" for a project without file; Import ECE... works on the project of the row, Edit ECE... on its file.
import { describe, expect, it } from 'vitest';
import { createRecord, deleteRecords } from '../../src/application/records/actions';
import { reopenEstimate, startEstimate } from '../../src/application/imports/estimate';
import { commitEstimate } from '../../src/application/imports/estimate-commit';
import { estimateFileList, estimateFiles } from '../../src/application/imports/estimate-files';
import { estimateSetup } from '../../src/application/imports/estimate-world';
import { keyOfColumn } from '../../src/domain/imports/estimate-content';
import { costText, fileCells, fileRowKey, fileRows, filesText, folderOfRow, MAX_FILES_NAMED, projectOfRow } from '../../src/domain/imports/estimate-files';
import { readEstimate } from '../../src/domain/imports/estimate-reader';
import { stepOf } from '../../src/domain/guide/model';
import { guideFeature } from '../../src/packs/tracker/features/guide';
import { eceEstimate as SPEC } from '../../src/packs/tracker/features/imports-ece';
import { trackerFixture, type TrackerFixture } from '../application/work/support';
import { estimateSheet } from './tracker-estimate-support';

const format = { group: ',', date: (iso: string): string => iso };

function importFile(fx: TrackerFixture, fileName: string): void {
  const services = fx.services as never;
  const read = readEstimate([estimateSheet({})], fileName, estimateSetup(services, SPEC));
  if (!read.ok) throw new Error(read.problem);
  const started = startEstimate(services, SPEC, read.content);
  if (!started.ok) throw new Error(started.refusal.message);
  const session = started.value;
  const targets: Record<string, string> = { Design: fx.partTypes[0]!.id, Testing: fx.partTypes[1]!.id, 'Project management': fx.projectTypes[0]!.id, 'Raw material': fx.projectTypes[1]!.id };
  for (const column of session.content.columns) session.setMapping(keyOfColumn(column), targets[column.type] ?? '');
  for (let guard = 0; guard < 12 && session.screen !== 'import'; guard++) session.next();
  expect(session.next()).toBe('done');
  const done = commitEstimate(services, SPEC, session);
  if (!done.ok) throw new Error(done.refusal.message);
}

describe('the ECE files of the projects: keys and cells (R-CFG-45, Tst_GuideEce)', () => {
  it('R-CFG-45 TestFileRows: the key of a row is project|folder, the project alone on the row of a project without file', () => {
    expect(fileRowKey('PRJ-1', 'ECE-P100.XLSX')).toBe('PRJ-1|ECE-P100.XLSX');
    expect(fileRowKey('PRJ-1', '')).toBe('PRJ-1');
    expect([projectOfRow('PRJ-1|ECE-P100.XLSX'), projectOfRow('PRJ-1'), projectOfRow('')]).toEqual(['PRJ-1', 'PRJ-1', '']);
    expect([folderOfRow('PRJ-1|ECE-P100.XLSX'), folderOfRow('PRJ-1'), folderOfRow('PRJ-1|A|B')]).toEqual(['ECE-P100.XLSX', '', 'A|B']);
  });

  it('R-CFG-45, C-CFG-51 TestFiles: "none" without file, the first 2 files named then "(+N more)", the cost as a whole number with thousands', () => {
    expect([filesText([]), filesText([' ', ' '])]).toEqual(['none', 'none']);
    expect(filesText(['ECE-P100.xlsx'])).toBe('ECE-P100.xlsx');
    expect(filesText(['A.xlsx', 'B.xlsx'])).toBe('A.xlsx, B.xlsx');
    expect(filesText(['A.xlsx', 'B.xlsx', 'C.xlsx', 'D.xlsx'])).toBe('A.xlsx, B.xlsx (+2 more)');
    expect(MAX_FILES_NAMED).toBe(2);
    expect([costText(45299.6), costText(0), costText(1234567.4), costText(999.5), costText(45299.6, ' ')]).toEqual(['45,300', '0', '1,234,567', '1,000', '45 300']);
  });

  it('R-CFG-45 EceRows: the projects in order, the files of each in table order, a row "none" for a project without file; "(no file name)" for rows without folder', () => {
    const folders: Record<string, { folder: string; rows: number; cost: number; imported?: string }[]> = {
      'P-100': [{ folder: 'ECE-P100.xlsx', rows: 12, cost: 900.4, imported: '2026-03-02T10:00:00Z' }, { folder: 'Second.xlsx', rows: 3, cost: 10, imported: '' }],
      'P-300': [{ folder: '', rows: 2, cost: 5, imported: '2026-01-05T00:00:00Z' }],
    };
    const rows = fileRows([{ id: 'PRJ-1', number: 'P-100' }, { id: 'PRJ-2', number: 'P-200' }, { id: 'PRJ-3', number: 'P-300' }], (number) => folders[number] ?? [], (folder) => folder.trim().toUpperCase());
    expect(rows.map((row) => [row.key, row.hasFile])).toEqual([['PRJ-1|ECE-P100.XLSX', true], ['PRJ-1|SECOND.XLSX', true], ['PRJ-2', false], ['PRJ-3', false]]);
    const words = { none: 'none', noFileName: '(no file name)' };
    expect(rows.map((row) => fileCells(row, words, format))).toEqual([
      ['P-100', 'ECE-P100.xlsx', '12', '900', '2026-03-02'], ['P-100', 'Second.xlsx', '3', '10', ''],
      ['P-200', 'none', '', '', ''], ['P-300', '(no file name)', '2', '5', '2026-01-05'],
    ]);
  });
});

describe('the ECE step of the guide lists the files imported (R-CFG-45)', () => {
  it('R-CFG-45 one row per file imported of each living project, with its rows, its cost and the day of the import; "none" for a project without file', async () => {
    const fx = await trackerFixture();
    const store = fx.ws.store;
    const number = String(fx.project.number);
    // Before any import: every living project has its row "none".
    expect(estimateFiles(fx.services as never, SPEC).map((row) => [row.projectNumber, row.hasFile, row.rows])).toEqual([[number, false, 0]]);
    importFile(fx, 'ECE-P100.xlsx');
    const other = createRecord(store, 'project', { number: 'P-EMPTY', name: 'No estimate yet' });
    if (!other.ok) throw new Error(other.refusal.message);
    const entries = store.table('eceEntry').all();
    expect(entries.length).toBeGreaterThan(0);
    const files = estimateFiles(fx.services as never, SPEC);
    expect(files.map((row) => [row.projectNumber, row.folder, row.hasFile, row.rows])).toEqual([[number, 'ECE-P100.xlsx', true, entries.length], ['P-EMPTY', '', false, 0]]);
    expect(files[0]!.key).toBe(`${fx.project.id}|ECE-P100.XLSX`);
    expect(files[0]!.cost).toBeGreaterThan(0);
    expect(files[0]!.imported.slice(0, 10)).toBe(String(entries[0]!.importedOn).slice(0, 10));
    // The list as the step shows it: the captions of Dom_GuideEce.ListHeaders, each row about its project, the file as its part.
    const list = estimateFileList(fx.services as never, SPEC, format);
    expect(list.columns.map((column) => column.title)).toEqual(['Project', 'ECE file', 'Rows', 'Estimated cost', 'Imported On']);
    expect(list.rows.map((row) => [row.record, row.part])).toEqual([
      [{ entity: 'project', id: fx.project.id }, 'ECE-P100.xlsx'], [{ entity: 'project', id: other.value.id }, ''],
    ]);
    expect(list.rows[0]!.cells).toEqual([number, 'ECE-P100.xlsx', String(entries.length), costText(files[0]!.cost), String(entries[0]!.importedOn).slice(0, 10)]);
    expect(list.rows[1]!.cells).toEqual(['P-EMPTY', 'none', '', '', '']);
    // The part of a row is what Edit ECE... opens again: the folder rebuilt from its rows (Imp_Ece.EditStoredEstimate).
    const reopened = reopenEstimate(fx.services as never, SPEC, number, list.rows[0]!.part);
    expect(reopened.ok && reopened.value.content.storedFolder).toBe('ECE-P100.xlsx');
  });

  it('R-CFG-45 the list is read from the rows: a second file adds its row, rows deleted leave it, a deleted project has no row', async () => {
    const fx = await trackerFixture();
    const store = fx.ws.store;
    importFile(fx, 'ECE-P100.xlsx');
    const first = store.table('eceEntry').all()[0]!;
    const { id: _id, _v, createdOn: _c, createdBy: _b, updatedOn: _u, updatedBy: _w, ...copy } = first as Record<string, unknown>;
    const second = createRecord(store, 'eceEntry', { ...copy, dossier: 'Second.xlsx', sourceFile: 'Second.xlsx', importedOn: '2031-05-06T07:08:09Z', activity: null });
    if (!second.ok) throw new Error(second.refusal.message);
    void _v;
    const rows = estimateFiles(fx.services as never, SPEC);
    expect(rows.map((row) => [row.folder, row.rows])).toEqual([['ECE-P100.xlsx', store.table('eceEntry').all().length - 1], ['Second.xlsx', 1]]);
    expect(rows[1]!.imported.slice(0, 10)).toBe('2031-05-06');
    // The rows of the second file deleted: its line leaves the list (nothing is kept beside the rows).
    expect(deleteRecords(store, 'eceEntry', [second.value.id]).ok).toBe(true);
    expect(estimateFiles(fx.services as never, SPEC).map((row) => row.folder)).toEqual(['ECE-P100.xlsx']);
    expect(deleteRecords(store, 'project', [fx.project.id]).ok).toBe(true);
    expect(estimateFiles(fx.services as never, SPEC)).toEqual([]);
  });

  it('R-CFG-45 the page of the pack: the list comes from the imports feature, Import ECE... acts on the project of the row, Edit ECE... on its file, in the words of Dom_GuideEce', () => {
    const step = stepOf(guideFeature, 'ece')!;
    expect(step.list).toMatchObject({ entity: 'project', source: 'imports.estimateFiles', sourceArgs: { spec: SPEC.id }, empty: 'No project yet: go back to Projects.' });
    expect(step.actions?.map((action) => [action.id, action.label, action.command])).toEqual([
      ['importEce', 'Import ECE...', `imports.estimate.${SPEC.id}`], ['editEce', 'Edit ECE...', `imports.estimate.${SPEC.id}.edit`],
    ]);
    expect(step.actions?.[0]?.selectFirst).toBe('Select a project in the list first, then Import ECE...');
    expect(step.actions?.[0]?.part).toBeUndefined();
    expect(step.actions?.[1]?.part).toEqual({
      selectFirst: 'Select the row of an imported ECE file first, then Edit ECE... (a project without ECE file has nothing to edit: Import ECE...).',
      note: 'No ECE file in this row: nothing to edit.',
    });
    expect(step.text).toContain('Edit ECE... opens the file selected again from the tracker, to change its mappings.');
  });
});
