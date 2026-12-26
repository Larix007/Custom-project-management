// "From ECE" on the Tracker pack. The reading rules of an estimate sheet are
// generic functions fed by the layout the pack declares; the expected values
// are those of the Tracker's Tst_EceImport (Dom_EceRules, Dom_EceParts). The
// profile brings estimate lines laid flat into the ECE entries of a project.
import { beforeEach, describe, expect, it } from 'vitest';
import { commitImport, prepareImport, previewImport } from '../../src/application/imports/engine';
import { importProfile } from '../../src/application/imports/profiles';
import {
  attributeTarget, classifyDataCell, columnCostCategory, columnKey, columnKind, countsInEstimate, endsAmountTable, fileTotalKind, importMode, isAmountCategory, isAmountTableEnd,
  freeTypeName, isGeneralLabel, isTotalFormula, isWorkTableEnd, rowCost, rowCostCategory, sameFolder, sameValue, sectionCostCategory, seedCategory, seedLevel, seedStage, seedTypeName, suggestByName, suggestByPrefix, totalsDiffer, workCost,
  type SourceSheet,
} from '../../src/domain/imports';
import { eceInformation as INFO, eceLayout as L, eceTypeSeed as SEED } from '../../src/packs/tracker/features/imports-ece';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

describe('From ECE: the reading rules of the estimate sheet (Tst_EceImport)', () => {
  it('R-IMP-32 compares a file with its own folder, asks when only other folders exist, else imports a first folder; a folder is the name of its file', () => {
    expect([importMode(0, 0), importMode(12, 0), importMode(12, 2), importMode(0, 1)]).toEqual(['new', 'reimport', 'reimport', 'ask']);
    expect(sameFolder('ECE.xlsx', ' ece.XLSX ')).toBe(true);
    expect(sameFolder('ECE.xlsx', 'ECE_v2.xlsx')).toBe(false);
  });

  it('R-IMP-28 never reads a total formula, an error value nor a text where a number is expected (C-IMP-16)', () => {
    expect(['=SUM(D5:D9)', '=subtotal(9, D5:D9)', '=D4+SUMIF(A:A,"x",D:D)', '=D4*2', 'SUM(D5:D9)', ''].map((formula) => isTotalFormula(formula, L))).toEqual([true, true, true, false, false, false]);
    expect(L.totalFunctions).toEqual(['SUM(', 'SUMIF(', 'SUMIFS(', 'SUMPRODUCT(', 'SUBTOTAL(', 'AGGREGATE(']);
    expect(classifyDataCell(12.5, '', L)).toEqual({ kind: 'number', number: 12.5 });
    expect(classifyDataCell(' 12 ', '', L)).toEqual({ kind: 'number', number: 12 });
    // R-IMP-28, R-IMP-48: a number typed as text reads as everywhere in the application (Dom_Text.TryParseNumber).
    expect(['100,5', '1,000.50', '1.234,5', '-.5', '1,250', '1 200,50', '12 h'].map((text) => classifyDataCell(text, '', L))).toEqual([
      { kind: 'number', number: 100.5 }, { kind: 'number', number: 1000.5 }, { kind: 'number', number: 1234.5 }, { kind: 'number', number: -0.5 },
      { kind: 'text' }, { kind: 'text' }, { kind: 'text' },
    ]);
    expect(classifyDataCell(8, '=D4*2', L)).toEqual({ kind: 'number', number: 8 });
    expect(classifyDataCell(40, '=SUM(D5:D9)', L)).toEqual({ kind: 'total' });
    expect(classifyDataCell({ error: '#REF!' }, '=#REF!*2', L)).toEqual({ kind: 'error' });
    expect(classifyDataCell({ error: '#N/A' }, '', L)).toEqual({ kind: 'error' });
    expect(classifyDataCell(null, '', L)).toEqual({ kind: 'empty' });
    expect(classifyDataCell('   ', '', L)).toEqual({ kind: 'empty' });
    expect(classifyDataCell('x', '', L)).toEqual({ kind: 'text' });
    expect(classifyDataCell(true, '', L)).toEqual({ kind: 'text' });
  });

  it('R-IMP-29 ends the rows of the work table at the labels of the layout, and only there (C-IMP-17)', () => {
    const ends = ['Hours for single activity', '  hours  for a single activity ', 'Cost for single activity', 'Total hours per activity', 'Estimates total cost', 'DIRECT SERVICES', 'Material'];
    expect(ends.map((label) => isWorkTableEnd(label, L))).toEqual(ends.map(() => true));
    const rows = ['Machine Hours', 'Materials Engrg', 'Totally new work', '', 'Direct service:', 'MATERIALS'];
    expect(rows.map((label) => isWorkTableEnd(label, L))).toEqual(rows.map(() => false));
  });

  it('R-IMP-27 fixes the kind of a column by its category, not by its position (C-IMP-15)', () => {
    expect(['MATERIAL', ' tooling ', 'Information', ' generic  activities ', 'Engineering', 'Materials'].map((category) => columnKind(category, L)))
      .toEqual(['amount', 'amount', 'attribute', 'genericHours', 'hoursPerPart', 'hoursPerPart']);
    expect(columnKey(' Project\n Activities ', 'fai')).toBe('PROJECT ACTIVITIES|FAI');
  });

  it('R-IMP-44 gives a row its cost category and its cost: hours x rate, an amount, or nothing (C-IMP-19)', () => {
    expect(['Material', 'TOOLING', 'Information', 'Generic Activities', 'Project Activities'].map((category) => columnCostCategory(category, L))).toEqual(['Material', 'Tooling', 'Information', 'Labour', 'Labour']);
    expect(rowCostCategory(' direct SERVICES ', 'Engineering', 'Travel', L)).toBe('Direct services');
    expect(rowCostCategory('', 'Engineering', 'Senior', L)).toBe('Labour');
    expect(rowCostCategory(null, 'MATERIAL', '', L)).toBe('Material');
    expect(rowCostCategory('', 'Tooling', null, L)).toBe('Tooling');
    expect(rowCostCategory('', 'Information', '', L)).toBe('Information');
    expect(rowCostCategory(null, null, null, L)).toBe('Information');
    expect(['Direct services', 'material', 'Tooling', 'Labour', 'Information'].map((cost) => isAmountCategory(cost, L))).toEqual([true, true, true, false, false]);
    expect(['Labour', 'Tooling', 'Information'].map((cost) => countsInEstimate(cost, L))).toEqual([true, true, false]);
    expect(workCost(10, 50)).toBe(500);
    expect(workCost(10, null)).toBe(0);
    expect(rowCost('Labour', 10, 50, null, L)).toBe(500);
    expect(rowCost('Labour', 10, 0, null, L)).toBe(0);
    expect(rowCost('Labour', 10, null, 99, L)).toBe(0);
    expect(rowCost('Material', null, null, 1200, L)).toBe(1200);
    expect(rowCost('Direct services', null, null, ' 300.5 ', L)).toBe(300.5);
    expect(rowCost('Tooling', null, null, 'N/A', L)).toBe(0);
    expect(rowCost('Tooling', null, null, null, L)).toBe(0);
    expect(rowCost('Information', null, null, 5, L)).toBe(0);
  });

  it('R-IMP-30 opens an amount table at its label, ends it at a total, at an estimate without amount or at the next table, and names the totals of the file (C-IMP-20)', () => {
    expect([' DIRECT  SERVICES ', 'Material', 'Other Material', 'Tooling', 'Direct service', 'DIRECT SERVICES :', 'Materials:', 'Materials Engrg'].map((label) => sectionCostCategory(label, L)))
      .toEqual(['Direct services', 'Material', '', '', 'Direct services', 'Direct services', 'Material', '']);
    expect(['Total Direct services cost', 'total material cost', 'ENGINEERING Total Cost', 'Grand total', 'MATERIAL', 'Travel (Engineering cost)', 'Hardware non-recuring'].map((label) => isAmountTableEnd(label, L)))
      .toEqual([true, true, true, true, true, false, false]);
    expect(endsAmountTable('Total Direct services cost', false, L)).toBe(true);
    expect(endsAmountTable('Estimated travel', true, L)).toBe(false);
    expect(endsAmountTable('Estimated travel', false, L)).toBe(true);
    expect(endsAmountTable('Total travel', true, L)).toBe(true);
    expect(endsAmountTable('Estimates total cost', true, L)).toBe(true);
    expect(endsAmountTable('MATERIAL', true, L)).toBe(true);
    expect(endsAmountTable('Travel (Engineering cost)', false, L)).toBe(false);
    expect(['Estimates total cost', ' Total Direct services cost ', 'TOTAL MATERIAL COST', 'ENGINEERING Total Cost', 'Estimate total hours', 'Total cost per activity'].map((label) => fileTotalKind(label, L)))
      .toEqual(['Labour', 'Direct services', 'Material', 'Engineering total', '', '']);
  });

  it('R-IMP-31 tells a row that names no part: nothing, a dash, or a general word, accents, final punctuation and plural aside (C-IMP-18)', () => {
    const general = ['', '   ', 'General', 'general.', ' GENERAL: ', 'Generals', 'Generic', 'All', 'all parts', 'All P/N', 'ALL P/Ns', 'Whole  project', 'Global', 'Project', 'Common', 'N/A', 'n.a.', 'NA', '-', '--', 'Projects'];
    expect(general.filter((label) => !isGeneralLabel(label, L))).toEqual([]);
    const parts = ['10000', 'P-100', 'Test repeats', 'Total', 'General Electric 12', 'Allspark', 'S', '---', 'Project 7', 'Projet 7', 'Toute'];
    expect(parts.filter((label) => isGeneralLabel(label, L))).toEqual([]);
    const french = ['Général', 'GÉNÉRALE', 'généraux', 'Générales:', 'Tous', 'Toutes', 'Toutes les pièces', 'Projet', 'Projets', 'Commun', 'Commune', 'Globale'];
    expect(french.filter((label) => !isGeneralLabel(label, L))).toEqual([]);
  });

  it('R-IMP-35 preselects the one part whose number starts the label of the file: the longest wins, none on a tie', () => {
    const parts = ['ABC123', 'XYZ 9', 'Q-100'];
    expect(['ABC123-REV', 'ABC123 rev B', 'abc 123/2', 'ABC123', 'ABC1234', 'ABC123REV', 'XYZ9 (new)', 'General', ''].map((label) => suggestByPrefix(label, parts)))
      .toEqual(['ABC123', 'ABC123', 'ABC123', 'ABC123', '', '', 'XYZ 9', '', '']);
    expect(suggestByPrefix('ABC123-REV', [])).toBe('');
    expect(suggestByPrefix('ABC123-REV B', [...parts, 'ABC123-REV'])).toBe('ABC123-REV');
    expect(suggestByPrefix('ABC123 rev B', [...parts, 'ABC123-REV', 'abc 123'])).toBe('');
  });

  it('R-IMP-33 proposes for a column the type of the same name, else one whose name holds the other (three characters at least)', () => {
    const types = ['First Article Inspection', 'Tooling', 'FAI'];
    expect(suggestByName(' tooling ', types)).toBe('Tooling');
    expect(suggestByName('FAI report', types)).toBe('FAI');
    expect(suggestByName('Article', types)).toBe('First Article Inspection');
    expect(suggestByName('FA', types)).toBeUndefined();
    expect(suggestByName('', types)).toBeUndefined();
  });

  it('R-IMP-38 holds two values of a line for the same within the tolerance (C-IMP-22); R-IMP-47 reports a gap of totals above 1.00 only (C-IMP-21)', () => {
    expect(sameValue(10, '10.0000001', L)).toBe(true);
    expect(sameValue(10, 10.00001, L)).toBe(false);
    expect(sameValue('Senior', 'Senior', L)).toBe(true);
    expect(sameValue('Senior', 'senior', L)).toBe(false);
    expect([totalsDiffer(1000, 1001, L), totalsDiffer(1000, 1001.01, L), totalsDiffer(1000, 998.5, L)]).toEqual([false, true, true]);
    expect(L.markers).toMatchObject({ parts: 'Part number', headerScanRows: 60, partsEnd: 'Test repeats', workStart: 'Total cost per dept' }); // C-IMP-14
  });
});

describe('From ECE: the starting values of a type created from a column (Tst_EceTypeSeed)', () => {
  it('R-IMP-52 names the type after its column, else its category, and frees a taken name with "(Project)", "(Project 2)" or "(2)" (C-IMP-27)', () => {
    expect(seedTypeName('  Test A ', 'Substantiation', false)).toBe('Test A');
    expect(seedTypeName('', ' Substantiation', false)).toBe('Substantiation');
    expect(seedTypeName('Empty activity [1]', 'Engineering', true)).toBe('Engineering');
    expect(seedTypeName('', '', false)).toBe('');
    const taken = ['Design', 'Test A', 'TEST A (Project)'];
    expect(freeTypeName('Review', taken, true, SEED)).toBe('Review');
    expect(freeTypeName('Design', taken, true, SEED)).toBe('Design (Project)');
    expect(freeTypeName('test  a', taken, true, SEED)).toBe('test  a (Project 2)');
    expect(freeTypeName('Design', taken, false, SEED)).toBe('Design (2)');
    expect(freeTypeName('  ', taken, true, SEED)).toBe('');
    expect(freeTypeName('Design', [], false, SEED)).toBe('Design');
  });

  it('R-IMP-52 gives the type its level, its expense category and its stage (C-IMP-27)', () => {
    expect([seedLevel('hoursPerPart', true), seedLevel('amount', true), seedLevel('hoursPerPart', false), seedLevel('amount', false), seedLevel('genericHours', true)])
      .toEqual(['part', 'part', 'project', 'project', 'project']);
    expect(seedCategory('Generic Activities', 'Labour', SEED)).toBe('SUBSTANTIATION');
    expect(seedCategory('Engineering', 'Labour', SEED)).toBe('ENGINEERING');
    expect(seedCategory('quality', 'Labour', SEED)).toBe('QUALITY');
    expect(seedCategory('TOOLING', 'tooling', SEED)).toBe('TOOLING');
    expect(seedCategory('MATERIAL', 'Material', SEED)).toBe('RAW_MATERIALS');
    expect(seedCategory('', 'Tooling', SEED)).toBe('TOOLING');
    expect(seedCategory('Information', 'Information', SEED)).toBe('');
    expect(seedCategory('', '', SEED)).toBe('');
    expect(seedCategory('Test', 'Labour', SEED)).toBe('SUBSTANTIATION');
    const stages = [{ id: 'S01', name: 'Sourcing Strategy' }, { id: 's05', name: 'Substantiation' }, { id: 'S07', name: 'Raw  materials' }];
    expect(seedStage('SUBSTANTIATION', stages, SEED)).toBe('S05');
    expect(seedStage('RAW_MATERIALS', stages, SEED)).toBe('S07');
    expect(seedStage('TOOLING', stages, SEED)).toBe('NONE');
    expect(seedStage('Sourcing strategy', stages, SEED)).toBe('S01');
    expect(seedStage('', stages, SEED)).toBe('NONE');
    expect(seedStage('SUBSTANTIATION', [], SEED)).toBe('NONE');
  });
});

describe('From ECE: the Information columns (Tst_EceInfo)', () => {
  const fieldOf = (title: string) => { const target = attributeTarget(title, INFO); return target ? `${target.entity}.${target.field}` : ''; };
  const all = (titles: string[], expected: string) => expect(titles.map(fieldOf)).toEqual(titles.map(() => expected));

  it('R-IMP-48 feeds a field of the PN Level or of the part from an Information column, by the words of its title whatever their order and spelling (C-IMP-23)', () => {
    all(['QTY new HW', 'Qty new hardware', 'New HW qty', ' qty  NEW hw ', 'New hardware quantity', 'QTY new H/W'], 'transition.eceQtyNewHardware');
    all(['QTY old HW', 'Old hardware qty'], 'transition.eceQtyOldHardware');
    all(['CRAM/ Change Request', 'CRAM', 'Change Request', 'change-request', 'CRAM / CHANGE REQUESTS'], 'transition.eceChangeRequest');
    all(['NEW P/N required', 'New PN required', 'New part number required', 'new p / n required', 'NEW P/N required (Y/N)', "New P/N req'd"], 'transition.eceNewPartRequired');
    all(['P/N description', 'Part description', 'PN Description'], 'part.description');
    all(['Consumed  Material (number of pieces)', 'Consumed material qty', 'Consumed material'], 'transition.eceConsumedMaterialQty');
    all(['Comments', 'Comment', 'COMMENTS:'], 'transition.eceComments');
    expect([attributeTarget('QTY new HW', INFO)?.number, attributeTarget('Consumed material', INFO)?.number, attributeTarget('New PN required', INFO)?.number]).toEqual([true, true, undefined]);
  });

  it('R-IMP-48 leaves aside a title the tracker has no column for (C-IMP-23)', () => {
    all(['', 'Supplier', 'QTY', 'New HW', 'QTY HW', 'Description', 'Material', 'Request', 'Comments on the supplier', 'Cost of Material (to be tranfert to prod)'], '');
  });
});

describe('From ECE: estimate lines brought into the ECE entries of a project', () => {
  let f: TrackerFixture;
  const HEAD = ['Project Number', 'ECE Dossier', 'Part Number', 'ECE Category', 'ECE Type', 'Work Category', 'Work Type', 'Hours', 'Cost per hour', 'Value', 'Cost Category'];
  const sheet = (...rows: unknown[][]): SourceSheet[] => [{ name: 'Lines', rows: [HEAD, ...rows] as SourceSheet['rows'] }];
  const ece = () => importProfile(f.ws.config, 'ece')!;
  const lines = () => f.ws.store.table('eceEntry').all();
  const FILE = () => sheet(
    ['P-100', 'ECE.xlsx', '0332417130', 'Engineering', 'FAI', 'Engineering', 'Senior', 10, 50, null, 'Labour'],
    ['P-100', 'ECE.xlsx', '0332417130', 'MATERIAL', 'Raw material', null, null, null, null, 1200, 'Material'],
    ['P-100', 'ECE.xlsx', null, 'Generic Activities', 'Management', 'Engineering', 'Senior', 4, 50, null, 'Labour'],
    ['P-999', 'ECE.xlsx', 'X', 'Engineering', 'FAI', null, null, 1, 1, null, null],
    ['P-100', 'ECE.xlsx', 'X', '', 'FAI', null, null, 1, 1, null, null],
  );
  beforeEach(async () => { f = await trackerFixture(); });

  it('F-IMP-04 adds the lines of a first import, refuses a line without its project or its category, and reports as the Tracker names things (F-IMP-11, F-IMP-12, R-IMP-41)', () => {
    const plan = previewImport(f.ws, prepareImport(ece(), FILE(), 'ECE.xlsx')!);
    expect(plan.lines.map((line) => line.status)).toEqual(['create', 'create', 'create', 'refused', 'refused']);
    expect(plan.result.errors).toEqual([
      "ECE.xlsx / Lines / row 5: Project 'P-999' is not in the tracker: an estimate is imported into an existing project.",
      'ECE.xlsx / Lines / row 6: ECE Category is required.',
    ]);
    const done = commitImport(f.ws, prepareImport(ece(), FILE(), 'ECE.xlsx')!);
    expect(done.ok && done.value.title).toBe('ECE Import Completed with Rejections');
    expect(done.ok && done.value.report).toContain('Options: Add, Fill');
    expect(done.ok && done.value.report).toContain('Rows added: 3 -- existing replaced: 0, unchanged: 0');
    expect(lines().map((line) => [line.partNumber ?? '', line.eceCategory, line.eceType, line.workType ?? '', line.hours ?? null, line.costPerHour ?? null, line.value ?? null, line.costCategory])).toEqual([
      ['0332417130', 'Engineering', 'FAI', 'Senior', 10, 50, null, 'Labour'],
      ['0332417130', 'MATERIAL', 'Raw material', '', null, null, 1200, 'Material'],
      ['', 'Generic Activities', 'Management', 'Senior', 4, 50, null, 'Labour'],
    ]);
    // C-IMP-26: the scope and the trace of the origin; the folder is the name of the file.
    expect(lines()[0]).toMatchObject({ project: f.project.id, dossier: 'ECE.xlsx', sourceFile: 'ECE.xlsx', scope: 'LEGACY', importedOn: '2027-01-15T10:00:00.000Z' });
    // One gesture: one undo takes the import back.
    expect(f.ws.store.undo().ok).toBe(true);
    expect(lines()).toHaveLength(0);
  });

  it('R-IMP-38 matches a line by its folder, project, part, column and work: a re-import changes nothing, a changed rate is a replacement behind its box (C-IMP-25)', () => {
    commitImport(f.ws, prepareImport(ece(), FILE(), 'ECE.xlsx')!);
    const again = previewImport(f.ws, prepareImport(ece(), FILE(), 'ECE.xlsx')!);
    expect(again.creations).toHaveLength(0);
    expect(again.changes).toHaveLength(0);
    const changed = sheet(['p-100', ' ece.XLSX', '0332417130', 'engineering', 'fai', 'Engineering', 'senior', 10, 65, null, 'Labour']);
    const plan = previewImport(f.ws, prepareImport(ece(), changed, 'ECE.xlsx')!);
    expect(plan.changes.map((change) => [change.fieldLabel, change.kind, change.before, change.after])).toEqual([['Cost per hour', 'replace', '50', '65']]);
    expect(ece().choices).toEqual({ create: true, fill: true, replace: false, clear: false });
    commitImport(f.ws, prepareImport(ece(), changed, 'ECE.xlsx')!);
    expect(lines()[0]!.costPerHour).toBe(50);
    commitImport(f.ws, prepareImport(ece(), changed, 'ECE.xlsx')!, { create: true, fill: true, replace: true, clear: false });
    expect(lines()[0]!.costPerHour).toBe(65);
    // Another file is another folder: its lines are added beside the first ones.
    const other = previewImport(f.ws, prepareImport(ece(), sheet(['P-100', 'ECE_v2.xlsx', '0332417130', 'Engineering', 'FAI', 'Engineering', 'Senior', 10, 50, null, 'Labour']), 'ECE_v2.xlsx')!);
    expect(other.creations).toHaveLength(1);
  });
});
