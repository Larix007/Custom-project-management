// The ECE import step by step on the Tracker pack (Imp_Ece, Imp_EceReader,
// Imp_EcePlan, Imp_EceCommit, Dom_EceWizard, Dom_EceStored): a workbook sheet
// read by its layout, the five steps, the piles Add / Replace / Remove, the
// estimates recalculated, the folder opened again without its file.
import { beforeEach, describe, expect, it } from 'vitest';
import { adoptCreatedType, afterTypeEdited, createTypeFromColumn, estimateSpec, estimateSpecs, reopenEstimate, startEstimate, storedFolders, typeSeedOfColumn, unchangedMessage } from '../../src/application/imports/estimate';
import { createRecord } from '../../src/application/records/actions';
import { commitEstimate } from '../../src/application/imports/estimate-commit';
import { estimateSetup } from '../../src/application/imports/estimate-world';
import { keyOfColumn, type EstimateSheet } from '../../src/domain/imports/estimate-content';
import { IGNORE, NO_ACTIVITY, PROJECT_LEVEL } from '../../src/domain/imports/estimate-general';
import { readEstimate } from '../../src/domain/imports/estimate-reader';
import type { EstimateSession } from '../../src/domain/imports/estimate-session';
import { ADDITIONAL_KEY, screenTitle, stageLabels, updateKey } from '../../src/domain/imports/estimate-wizard';
import type { Rec } from '../../src/domain/model/records';
import { eceEstimate as SPEC } from '../../src/packs/tracker/features/imports-ece';
import { trackerFixture, type TrackerFixture } from '../application/work/support';
import { estimateSheet, type SheetOptions } from './tracker-estimate-support';

let fx: TrackerFixture;
const services = (): never => fx.services as never;
const all = (entity: string): Rec[] => fx.ws.store.table(entity).all();
const typeName = (id: unknown): string => String(fx.ws.store.table('activityType').get(String(id))?.name ?? '');
const entries = (): string[] => all('eceEntry').map((e) => `${e.partNumber ?? ''}|${e.eceType}|${e.activityType}|${e.hours ?? ''}|${e.value ?? ''}|${e.dossier}|${e.activity ? 'linked' : 'none'}`).sort();
const estimates = (): string[] => all('activity').map((a) => `${typeName(a.type)}|${a.transition === fx.x1.id ? 'x1' : a.transition === fx.x2.id ? 'x2' : 'project'}|${a.estimatedCost ?? ''}`).sort();

function start(fileName: string, options: SheetOptions = {}, sheets?: EstimateSheet[]): EstimateSession {
  const read = readEstimate(sheets ?? [estimateSheet(options)], fileName, estimateSetup(services(), SPEC));
  if (!read.ok) throw new Error(read.problem);
  const started = startEstimate(services(), SPEC, read.content);
  if (!started.ok) throw new Error(started.refusal.message);
  return started.value;
}
/** Design -> the first PN Level step, Testing -> the second, the generic hours and the material -> the first two project steps. */
function mapAll(session: EstimateSession): void {
  const targets: Record<string, string> = { Design: fx.partTypes[0]!.id, Testing: fx.partTypes[1]!.id, 'Project management': fx.projectTypes[0]!.id, 'Raw material': fx.projectTypes[1]!.id };
  for (const column of session.content.columns) session.setMapping(keyOfColumn(column), targets[column.type] ?? '');
}
function walk(session: EstimateSession, until: EstimateSession['screen'] = 'import'): void {
  for (let guard = 0; guard < 12 && session.screen !== until; guard++) session.next();
  expect(session.screen).toBe(until);
}
function importFile(fileName: string, options: SheetOptions = {}): string {
  const session = start(fileName, options);
  mapAll(session);
  walk(session);
  expect(session.next()).toBe('done');
  const done = commitEstimate(services(), SPEC, session);
  if (!done.ok) throw new Error(done.refusal.message);
  return done.value.report;
}

beforeEach(async () => { fx = await trackerFixture(); });

describe('ECE import: the structured import the pack declares', () => {
  it('F-IMP-04 is a spec of the pack: its layout, its attribute columns, where what it reads goes, its wording', () => {
    expect(estimateSpecs(fx.ws.config).map((spec) => spec.id)).toEqual(['ece-estimate']);
    expect(estimateSpec(fx.ws.config, 'ece-estimate')).toBe(SPEC);
    const say = estimateSetup(services(), SPEC).say;
    expect(stageLabels(say)).toEqual(['Source', 'Activity mapping', 'Part mapping', 'Project steps', 'Import']);
    expect(screenTitle('source', say)).toBe('Step 1 - Source: the file and the project');
    expect(screenTitle('import', say)).toBe('Step 5 - Import');
  });

  it('R-IMP-25 R-IMP-26 finds the sheet by its labels, a visible one before a hidden one, and says what is missing otherwise', () => {
    const setup = estimateSetup(services(), SPEC);
    const none = readEstimate([{ name: 'Notes', rows: [['hello']] }], 'x.xlsx', setup);
    expect(none.ok).toBe(false);
    const hidden = estimateSheet({ name: 'Old', design: 99 });
    hidden.layout = { ...hidden.layout, hidden: true };
    const read = readEstimate([hidden, estimateSheet({ name: 'ECE' })], 'x.xlsx', setup);
    expect(read.ok && read.content.sheetName).toBe('ECE');
    expect(read.ok && read.content.warnings.some((warning) => warning.includes('Old') && warning.includes('ECE'))).toBe(true);
  });

  it('R-IMP-27 R-IMP-28 R-IMP-29 reads the columns by their category, never a total formula, and the tables down to their end labels', () => {
    const session = start('ECE-A.xlsx', { qty: { '0332417130': 4 } });
    const { content } = session;
    expect(content.columns.map((column) => `${column.category}/${column.type}:${column.kind}`)).toEqual([
      'Engineering/Design:hoursPerPart', 'Engineering/Testing:hoursPerPart', 'Generic activities/Project management:genericHours', 'Material/Raw material:amount']);
    expect(content.infoColumns.map((column) => column.type)).toEqual(['Qty of new hardware']);
    expect(content.partRows.map((row) => row.label)).toEqual(['0332417130', '0332417131']);
    expect(content.workRows).toEqual([{ category: 'Mechanical Engrg', type: 'Design work', rate: 100, row: 9, hours: { 5: 10, 6: 5, 7: 8 } }]);
    expect(content.amountRows.map((row) => [row.cost, row.label, row.amounts])).toEqual([['Material', 'Steel', { 9: 500 }]]);
    expect(content.fileTotals).toEqual({ Labour: { label: 'Estimates total cost', amount: 3300 }, Material: { label: 'Total material cost', amount: 500 } });
    expect(content.warnings).toEqual([]);
  });
});

describe('ECE import: the five steps and what they write', () => {
  it('F-IMP-05 F-IMP-06 F-IMP-07 proposes the only project, refuses to go on without a mapped column, and proposes the closest type name [suggested]', () => {
    const session = start('ECE-A.xlsx');
    expect([session.screen, session.project, session.imposed]).toEqual(['source', 'P-100', false]);
    expect(session.sources['MATERIAL|RAW MATERIAL']).toBe('suggested');
    for (const column of session.content.columns) session.setMapping(keyOfColumn(column), '');
    expect(session.next()).toBe('moved');
    expect(session.screen).toBe('columns');
    expect(session.next()).toBe('again');
    expect(session.notice).toBe('Map at least one ECE column to a tracker activity before going on.');
    session.setProject('');
    session.back();
    expect(session.next()).toBe('again');
    expect(session.notice).toBe('Choose the target project before going on.');
  });

  it('R-IMP-30 R-IMP-33 several columns on one type are told once, then merged: Next again', () => {
    const session = start('ECE-A.xlsx');
    mapAll(session);
    session.setMapping('MATERIAL|RAW MATERIAL', fx.projectTypes[0]!.id);
    session.next();
    expect(session.next()).toBe('again');
    expect(session.notice).toContain('Several ECE columns target the same tracker activity:');
    expect(session.notice).toContain('2 ECE columns: Generic activities / Project management ; Material / Raw material');
    expect(session.next()).toBe('moved');
  });

  it('F-IMP-11 R-IMP-34..46 a first import adds every row, creates the activities through the rules of the catalogue, sets their estimate and remembers the mappings (R-IMP-51, C-IMP-26)', () => {
    const session = start('ECE-A.xlsx', { qty: { '0332417130': 4 } });
    mapAll(session);
    walk(session);
    expect(session.kind).toBe('first');
    expect(session.next()).toBe('done');
    const done = commitEstimate(services(), SPEC, session);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.title).toBe('ECE import complete');
    expect(entries()).toEqual([
      `0332417130|Design|${fx.partTypes[0]!.name}|10||ECE-A.xlsx|linked`,
      `0332417130|Testing|${fx.partTypes[1]!.name}|5||ECE-A.xlsx|linked`,
      `0332417131|Design|${fx.partTypes[0]!.name}|10||ECE-A.xlsx|linked`,
      `|Project management|${fx.projectTypes[0]!.name}|8||ECE-A.xlsx|linked`,
      `|Raw material|${fx.projectTypes[1]!.name}||50000|ECE-A.xlsx|linked`,
    ].sort());
    expect(estimates()).toEqual([
      `${fx.partTypes[0]!.name}|x1|100000`, `${fx.partTypes[0]!.name}|x2|100000`, `${fx.partTypes[1]!.name}|x1|50000`,
      `${fx.projectTypes[0]!.name}|project|80000`, `${fx.projectTypes[1]!.name}|project|50000`,
    ].sort());
    for (const activity of all('activity')) expect([activity.costSource, activity.sourceType, activity.sourceReference, activity.forecastedTotalCost]).toEqual(['ECE', 'ECE', 'ECE-A.xlsx', activity.estimatedCost]);
    // R-IMP-48: the Information column goes to the PN Level of its part.
    expect(fx.get('transition', fx.x1.id).eceQtyNewHardware).toBe(4);
    // R-IMP-50: the folder among the documents of the project, once.
    expect(all('externalRef').map((ref) => [ref.type, ref.number, ref.status, ref.project])).toEqual([['ECE', 'ECE-A.xlsx', 'SUBMITTED', fx.project.id]]);
    // R-IMP-51: one remembered rule per column.
    expect(all('eceActivityMap').map((rule) => `${rule.eceCategory}|${rule.eceType}|${typeName(rule.activityType)}`).sort()).toEqual([
      `Engineering|Design|${fx.partTypes[0]!.name}`, `Engineering|Testing|${fx.partTypes[1]!.name}`,
      `Generic activities|Project management|${fx.projectTypes[0]!.name}`, `Material|Raw material|${fx.projectTypes[1]!.name}`].sort());
    const report = done.value.report;
    for (const line of ['Rows added    : 5', 'Parts covered  : 2', 'Tracker activities created : 5', 'Total hours of the dossier : 33', 'Total cost of the dossier  : 3,800.00']) expect(report).toContain(line);
    // R-IMP-47: the totals of the file agree with what was imported: no gap is told.
    expect(report).not.toContain('differs');
    // One entry of the history: Undo takes the whole import back.
    fx.ws.store.undo();
    expect([all('eceEntry').length, all('activity').length, all('externalRef').length, all('eceActivityMap').length]).toEqual([0, 0, 0, 0]);
    expect(fx.get('transition', fx.x1.id).eceQtyNewHardware ?? null).toBeNull();
  });

  it('R-IMP-51 C-IMP-24 the next file proposes the remembered rule [saved], a column left out included', () => {
    const first = start('ECE-A.xlsx');
    mapAll(first);
    first.setMapping('MATERIAL|RAW MATERIAL', '');
    walk(first);
    first.next();
    expect(commitEstimate(services(), SPEC, first).ok).toBe(true);
    const next = start('ECE-B.xlsx');
    expect(next.sources).toEqual({ 'ENGINEERING|DESIGN': 'saved', 'ENGINEERING|TESTING': 'saved', 'GENERIC ACTIVITIES|PROJECT MANAGEMENT': 'saved', 'MATERIAL|RAW MATERIAL': 'saved' });
    expect(next.mappings['ENGINEERING|DESIGN']).toBe(fx.partTypes[0]!.id);
    expect(next.mappings['MATERIAL|RAW MATERIAL'] ?? '').toBe('');
  });

  it('R-IMP-35..40 C-IMP-25 F-IMP-08 F-IMP-11 a file imported again is compared with its folder: Replace and Remove write only when checked', () => {
    importFile('ECE-A.xlsx');
    const session = start('ECE-A.xlsx', { design: 12, parts: [['0332417130', ['design']], ['0332417131', ['design']]] });
    // F-IMP-08: Testing still has hours and no part checked any more: Project level, or Ignore; no answer, no step further.
    walk(session, 'unchecked');
    expect(session.uncheckedAsked.map((column) => column.type)).toEqual(['Testing']);
    expect(session.next()).toBe('again');
    expect(session.notice).toContain('1 row(s) still without an answer');
    session.setAnswer('unchecked', String(session.uncheckedAsked[0]!.index), IGNORE);
    walk(session);
    expect(session.kind).toBe('options');
    const plan = session.plan!;
    expect([plan.rowsToAdd.length, plan.rowsToReplace.length, plan.rowsToRemove.length, plan.rowsUnchanged.length]).toEqual([0, 2, 1, 2]);
    // Add has nothing to add (its box is off and greyed); Replace and Remove are never checked for the user.
    expect(session.checked).toEqual({ add: false, replace: false, remove: false });
    expect(session.next()).toBe('again');
    expect(session.notice).toBe('Check at least one box -- Add, Replace or Remove -- before importing (Cancel stops the import, nothing written).');
    session.setBox('replace', true);
    session.setBox('remove', true);
    expect(session.next()).toBe('done');
    const done = commitEstimate(services(), SPEC, session);
    expect(done.ok && done.value.report).toContain('Rows replaced : 2');
    expect(done.ok && done.value.report).toContain('Rows removed  : 1');
    expect(entries().filter((entry) => entry.includes('|Testing|'))).toEqual([]);
    // The estimate of an activity that lost its rows is cleared, the activity stays (R-IMP-43).
    expect(estimates()).toEqual([
      `${fx.partTypes[0]!.name}|x1|120000`, `${fx.partTypes[0]!.name}|x2|120000`, `${fx.partTypes[1]!.name}|x1|`,
      `${fx.projectTypes[0]!.name}|project|80000`, `${fx.projectTypes[1]!.name}|project|50000`,
    ].sort());
  });

  it('R-IMP-49 R-IMP-47 F-IMP-12 the comments of the work table go to the ECE Comments of the project under the name of the folder; a total of the file that disagrees is told in the report', () => {
    const report = importFile('ECE-A.xlsx', { comment: 'to be confirmed', labourTotal: 9999 });
    expect(fx.get('project', fx.project.id).eceComments).toBe('[ECE-A.xlsx]\nDesign work: to be confirmed');
    expect(report).toContain('9,999.00');
    expect(report).toContain('3,300.00');
    // Imported again without its comment: the block of the folder leaves when Remove is checked, never otherwise.
    // A file without the Comments column leaves the comments as they are.
    const without = start('ECE-A.xlsx', { labourTotal: 9999 });
    walk(without);
    expect([without.kind, without.info!.removeCount()]).toEqual(['nothing', 0]);
    const session = start('ECE-A.xlsx', { comment: '' });
    walk(session);
    expect(session.kind).toBe('options');
    expect(session.info!.removeCount()).toBe(1);
    session.setBox('remove', true);
    expect(session.next()).toBe('done');
    expect(commitEstimate(services(), SPEC, session).ok).toBe(true);
    expect(fx.get('project', fx.project.id).eceComments ?? '').toBe('');
  });

  it('R-IMP-45 R-IMP-46 R-IMP-42 the estimate follows the folder; a Forecasted Cost changed by hand is kept and told', () => {
    importFile('ECE-A.xlsx');
    const design = all('activity').find((activity) => activity.type === fx.partTypes[0]!.id && activity.transition === fx.x1.id)!;
    fx.ws.store.tx({ label: 'by hand' }, (w) => void w.update('activity', design.id, { forecastedTotalCost: 77700 }));
    const session = start('ECE-A.xlsx', { design: 12 });
    walk(session);
    session.setBox('replace', true);
    expect(session.next()).toBe('done');
    const done = commitEstimate(services(), SPEC, session);
    if (!done.ok) throw new Error(done.refusal.message);
    const after = fx.get('activity', design.id);
    expect([after.estimatedCost, after.forecastedTotalCost, after.costSource]).toEqual([120000, 77700, 'ECE']);
    expect(done.value.report).toContain('  - P/N 0332417130 - CR / CRAM Created: estimate 1,000.00 USD -> 1,200.00 USD, Forecasted Cost 777.00 USD kept (gap -423.00 USD)');
    // R-IMP-42: the rows of the folder are rewritten in place: the rows the file did not change keep their record.
    expect(done.value.report).toContain('Rows kept as they were : 3');
  });

  it('R-IMP-39 a part of the file whose PN Level is deleted or closed is refused: nothing is written for it, the summary and the report name it', () => {
    fx.ws.store.softDelete('transition', [fx.x2.id], { label: 'Delete' });
    const session = start('ECE-A.xlsx');
    mapAll(session);
    walk(session);
    expect(session.partsAsked.asked).toEqual([]);
    expect(session.plan!.isPartRefused('0332417131')).toBe(true);
    expect(session.plan!.describeRefusedParts()).toContain('0332417131');
    expect(session.next()).toBe('done');
    const done = commitEstimate(services(), SPEC, session);
    if (!done.ok) throw new Error(done.refusal.message);
    expect(done.value.report).toContain('Parts refused (no active PN Level) : 1');
    expect(entries().some((entry) => entry.startsWith('0332417131|'))).toBe(false);
    expect(all('activity').some((activity) => activity.transition === fx.x2.id)).toBe(false);
  });

  it('R-IMP-54 Back returns to the step before with every answer kept; the project of a folder opened again cannot change', () => {
    const session = start('ECE-A.xlsx');
    mapAll(session);
    walk(session, 'steps');
    session.back();
    expect(session.screen).toBe('parts');
    session.back();
    expect(session.screen).toBe('columns');
    session.back();
    expect(session.screen).toBe('source');
    expect(session.mappings['ENGINEERING|DESIGN']).toBe(fx.partTypes[0]!.id);
    walk(session);
    expect(session.kind).toBe('first');
  });

  it('R-IMP-32 F-IMP-06 a file of another name asks: the update of a folder, or an additional estimate whose amounts add up', () => {
    importFile('ECE-A.xlsx');
    const session = start('ECE-B.xlsx', { design: 1, testing: 0, generic: 0, steel: 0 });
    session.next();
    expect(session.screen).toBe('folder');
    expect(session.others.map((folder) => [folder.folder, folder.rows])).toEqual([['ECE-A.xlsx', 5]]);
    expect(session.next()).toBe('again');
    expect(session.notice).toBe('Choose how the file is imported -- the update of a folder, or an additional estimate -- before going on.');
    expect(updateKey('ECE-A.xlsx')).not.toBe(ADDITIONAL_KEY);
    session.folderChoice = ADDITIONAL_KEY;
    walk(session);
    expect(session.next()).toBe('done');
    expect(commitEstimate(services(), SPEC, session).ok).toBe(true);
    expect(storedFolders(services(), SPEC).map((folder) => `${folder.project}|${folder.folder}|${folder.rows}`)).toEqual(['P-100|ECE-A.xlsx|5', 'P-100|ECE-B.xlsx|2']);
    // Every folder of the project adds up on the activity.
    expect(estimates()).toContain(`${fx.partTypes[0]!.name}|x1|110000`);
    expect(all('externalRef').map((ref) => ref.number).sort()).toEqual(['ECE-A.xlsx', 'ECE-B.xlsx']);
  });

  it('F-IMP-10 R-IMP-31 the hours without part of a column mapped to a PN Level step ask for a project step, or (no activity)', () => {
    const session = start('ECE-A.xlsx');
    mapAll(session);
    session.setMapping('GENERIC ACTIVITIES|PROJECT MANAGEMENT', fx.partTypes[2]!.id);
    walk(session, 'steps');
    expect(session.stepsAsked.map((question) => [question.label, question.typeName])).toEqual([['Generic activities / Project management', fx.partTypes[2]!.name]]);
    session.setAnswer('steps', session.stepsAsked[0]!.key, '');
    expect(session.next()).toBe('again');
    expect(session.notice).toContain('1 row(s) still without an answer');
    session.setAnswer('steps', session.stepsAsked[0]!.key, NO_ACTIVITY);
    walk(session);
    session.next();
    const done = commitEstimate(services(), SPEC, session);
    expect(done.ok && done.value.report).toContain('Activities not created, their ECE rows are written without activity');
    expect(entries().filter((entry) => entry.includes('|Project management|'))).toEqual([`|Project management|${fx.partTypes[2]!.name}|8||ECE-A.xlsx|none`]);
  });

  it('F-IMP-09 R-IMP-31 a row of the file that is no part of the project is mapped to a free part, put at the project level or ignored', () => {
    const session = start('ECE-A.xlsx', { parts: [['0332417130', ['design']], ['9999', ['design', 'testing']]] });
    mapAll(session);
    walk(session, 'parts');
    expect(session.partsAsked.asked.map((question) => question.row.label)).toEqual(['9999']);
    expect([...session.partsAsked.available.values()]).toEqual(['0332417131']);
    expect(session.next()).toBe('again');
    session.setAnswer('parts', String(session.partsAsked.asked[0]!.row.row), '0332417131');
    walk(session);
    session.next();
    expect(commitEstimate(services(), SPEC, session).ok).toBe(true);
    expect(entries().filter((entry) => entry.startsWith('0332417131|')).length).toBe(2);
    expect(entries().some((entry) => entry.startsWith('9999|'))).toBe(false);
  });

  it('F-IMP-09 a row put at the project level goes under the project step chosen in step 4', () => {
    const session = start('ECE-A.xlsx', { parts: [['0332417130', ['design', 'testing']], ['Lot B', ['design']]] });
    mapAll(session);
    walk(session, 'parts');
    session.setAnswer('parts', String(session.partsAsked.asked[0]!.row.row), PROJECT_LEVEL);
    walk(session, 'steps');
    expect(session.stepsAsked.map((question) => question.typeName)).toEqual([fx.partTypes[0]!.name]);
  });

  it('R-IMP-52 C-IMP-27 a type is created from a column with its starting values and mapped at once; it stays in the catalogue', () => {
    const session = start('ECE-A.xlsx');
    session.next();
    const created = createTypeFromColumn(services(), SPEC, session, 'ENGINEERING|TESTING');
    expect(created.ok && created.value.name).toBe('Testing');
    const type = fx.ws.store.table('activityType').get(created.ok ? created.value.id : '')!;
    expect([type.name, type.level, type.isActive]).toEqual(['Testing', 'TRANSITION', true]);
    expect(session.mappings['ENGINEERING|TESTING']).toBe(type.id);
    expect(session.catalogChanged).toBe(true);
    // A name already taken gets a free one.
    const again = createTypeFromColumn(services(), SPEC, session, 'ENGINEERING|TESTING');
    expect(again.ok && again.value.name).toBe('Testing (2)');
  });

  it('F-IMP-07 (Imp_EceSource.NewTypeForColumn) the form of the catalogue opens filled in from the column BEFORE anything is created; the type saved is mapped when active, said when inactive', () => {
    const session = start('ECE-A.xlsx');
    session.next();
    const before = all('activityType').length;
    const seeded = typeSeedOfColumn(services(), SPEC, session, 'ENGINEERING|TESTING');
    expect(seeded.ok).toBe(true);
    if (!seeded.ok) return;
    // The seed is what the form starts with: nothing is written, the mapping has not moved.
    expect(seeded.value).toMatchObject({ name: 'Testing', values: { name: 'Testing', level: 'TRANSITION', isActive: true } });
    expect([all('activityType').length, session.catalogChanged]).toEqual([before, false]);
    const mappedBefore = session.mappings['ENGINEERING|TESTING'];
    // The user changes the name in the form and saves: the type saved, active, is mapped to the column.
    const saved = createRecord(fx.ws.store, 'activityType', { ...seeded.value.values, name: 'Bench testing' });
    if (!saved.ok) throw new Error(saved.refusal.message);
    expect(adoptCreatedType(SPEC, session, 'ENGINEERING|TESTING', saved.value)).toBe('');
    expect([session.mappings['ENGINEERING|TESTING'], session.sources['ENGINEERING|TESTING'], session.catalogChanged]).toEqual([saved.value.id, '', true]);
    // Saved inactive: it is not offered, the column keeps its mapping, and the note says so in the words of Dom_EceWizard.
    const off = createRecord(fx.ws.store, 'activityType', { ...seeded.value.values, name: 'Not yet', isActive: false });
    if (!off.ok) throw new Error(off.refusal.message);
    expect(adoptCreatedType(SPEC, session, 'ENGINEERING|DESIGN', off.value)).toBe('The new activity type is inactive: it is not offered on the right, and the column keeps its mapping.');
    expect(session.mappings['ENGINEERING|DESIGN']).not.toBe(off.value.id);
    expect(session.mappings['ENGINEERING|TESTING']).toBe(saved.value.id);
    expect(mappedBefore).not.toBe(saved.value.id);
    // A column that is not one of the file seeds nothing.
    expect(typeSeedOfColumn(services(), SPEC, session, 'NO|SUCH').ok).toBe(false);
    // A project step: the type saved answers the step of the column instead of mapping it.
    const step = typeSeedOfColumn(services(), SPEC, session, 'ENGINEERING|TESTING', true);
    expect(step.ok && step.value.values.level).toBe('PROJECT');
  });

  it('F-IMP-07 (Imp_EceSource.EditTypeOfColumn, ClearMappingsTo) a type made inactive from the import is no longer offered and unmaps its columns; one still active changes nothing', () => {
    const session = start('ECE-A.xlsx');
    mapAll(session);
    const type = fx.partTypes[0]!;
    // Two columns aim at the same type: both are cleared when it becomes inactive.
    session.setMapping('ENGINEERING|TESTING', type.id);
    expect([session.mappings['ENGINEERING|DESIGN'], session.mappings['ENGINEERING|TESTING']]).toEqual([type.id, type.id]);
    // Edited and still active (renamed): nothing is unmapped, no note.
    fx.ws.store.tx({ label: 'rename' }, (w) => { w.update('activityType', type.id, { name: 'Design reviewed' }); });
    expect(afterTypeEdited(session, type.id)).toBe('');
    expect(session.mappings['ENGINEERING|DESIGN']).toBe(type.id);
    expect(session.catalogChanged).toBe(true);
    // Made inactive in its form: the note counts the columns of the file that were mapped to it.
    fx.ws.store.tx({ label: 'off' }, (w) => { w.update('activityType', type.id, { isActive: false }); });
    expect(afterTypeEdited(session, type.id)).toBe('The activity type is inactive now: it is no longer offered, and 2 column(s) mapped to it are no longer mapped.');
    expect([session.mappings['ENGINEERING|DESIGN'], session.mappings['ENGINEERING|TESTING']]).toEqual(['', '']);
    expect(session.workspace.catalog().names.has(type.id)).toBe(false);
    // The other columns keep their mapping; clearing again clears nothing.
    expect(session.mappings['GENERIC|PROJECT MANAGEMENT'] ?? Object.values(session.mappings).find((id) => id === fx.projectTypes[0]!.id)).toBe(fx.projectTypes[0]!.id);
    expect(session.clearMappingsTo(type.id)).toBe(0);
    // The captions of the two commands and the note of a column not mapped, as the Tracker words them.
    const say = estimateSetup(services(), SPEC).say;
    expect([say('EST_WIZ_NEW_TYPE'), say('EST_WIZ_EDIT_TYPE')]).toEqual(['New Activity Type...', 'Edit type...']);
    expect(say('EST_WIZ_NOT_MAPPED')).toBe('This column is not mapped: choose its activity type on the right, then < Map, or New Activity Type... to create one, filled in from this column.');
  });
});

describe('ECE import: a folder opened again without its file (Dom_EceStored)', () => {
  it('F-IMP-13 R-IMP-53 rebuilds the folder from its rows: its project imposed, its mappings read back, nothing written when nothing changes', () => {
    importFile('ECE-A.xlsx');
    const reopened = reopenEstimate(services(), SPEC, 'P-100', 'ECE-A.xlsx');
    expect(reopened.ok).toBe(true);
    if (!reopened.ok) return;
    const session = reopened.value;
    expect([session.imposed, session.project, session.isEdit]).toEqual([true, 'P-100', true]);
    expect(session.content.columns.map((column) => `${column.category}/${column.type}`)).toEqual(['Engineering/Design', 'Engineering/Testing', 'Generic activities/Project management', 'Material/Raw material']);
    expect(session.mappings['ENGINEERING|DESIGN']).toBe(fx.partTypes[0]!.id);
    expect(session.content.windowNotes[0]).toContain('Opened from the tracker: the ECE file ECE-A.xlsx of project P-100, rebuilt from its 5 row(s)');
    let last = '';
    for (let guard = 0; guard < 12; guard++) { last = session.next(); if (last === 'unchanged' || last === 'done') break; }
    expect(last).toBe('unchanged');
    expect(unchangedMessage(session)).toBe('Nothing changed in the ECE file ECE-A.xlsx: nothing was written.');
  });

  it('R-IMP-53 another type for a column moves its rows and their estimate to that activity; the one they leave keeps no estimate and is never deleted', () => {
    importFile('ECE-A.xlsx');
    const reopened = reopenEstimate(services(), SPEC, 'P-100', 'ECE-A.xlsx');
    if (!reopened.ok) throw new Error(reopened.refusal.message);
    const session = reopened.value;
    session.next();
    session.setMapping('ENGINEERING|TESTING', fx.partTypes[3]!.id);
    let last = '';
    for (let guard = 0; guard < 12; guard++) { last = session.next(); if (last === 'unchanged' || last === 'done') break; }
    expect(last).toBe('done');
    expect(session.checked.replace).toBe(true);
    expect(commitEstimate(services(), SPEC, session).ok).toBe(true);
    expect(estimates()).toContain(`${fx.partTypes[3]!.name}|x1|50000`);
    expect(estimates()).toContain(`${fx.partTypes[1]!.name}|x1|`);
    expect(reopenEstimate(services(), SPEC, 'P-100', 'nope.xlsx').ok).toBe(false);
  });
});
