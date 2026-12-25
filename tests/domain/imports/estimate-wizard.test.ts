// The pure rules of the steps of a structured import, of its attribute
// columns and of a folder opened again: the oracles of the Tracker's
// Tst_EceWizard, Tst_EceInfo and Tst_EceStored, with the layout and the
// wording of its pack.
import { describe, expect, it } from 'vitest';
import type { EstimateEntry } from '../../../src/domain/imports/estimate-entries';
import { blockHead, blockOf, capText, commentLine, commentsAction, mergeComments, optionCount, readValue, renameBlock, valueAction } from '../../../src/domain/imports/estimate-info';
import { keptWarning, storedRowKind, unchangedText } from '../../../src/domain/imports/estimate-stored';
import {
  backScreen, collisionNotice, dropPreselections, droppedText, importKind, importRefusal, importText, invalidPartAnswers, invalidStepAnswers, keptOption, missingText, nextCaption,
  nextScreen, optionCaption, optionChecked, optionEnabled, screenText, screenTitle, stageLabels, stageOf,
} from '../../../src/domain/imports/estimate-wizard';
import { sayWith } from '../../../src/domain/imports/report';
import { ESTIMATE_MESSAGES } from '../../../src/domain/imports/estimate-messages';
import { COST, eceInformation as INFO, eceLayout as L } from '../../../src/packs/tracker/features/imports-ece';
import { ECE_TEXTS } from '../../../src/packs/tracker/features/imports-ece-texts';

const say = sayWith(ECE_TEXTS, (code, params) => (ESTIMATE_MESSAGES[code] ?? code).replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? '')));
const qtyNew = INFO.targets['HW NEW QTY']!;
const request = INFO.targets['CHANGE REQUEST']!;
const description = INFO.targets['DESCRIPTION PN']!;

describe('the steps of a structured import (Tst_EceWizard)', () => {
  it('F-IMP-05 shows five stages, always; a screen belongs to its stage and Next / Back follow the screens asked (TestScreens)', () => {
    const labels = stageLabels(say);
    expect(labels).toHaveLength(5);
    expect([labels[1], labels[2]]).toEqual(['Activity mapping', 'Part mapping']);
    expect((['source', 'folder', 'columns', 'unchecked', 'parts', 'steps', 'import'] as const).map(stageOf)).toEqual([0, 0, 1, 1, 2, 3, 4]);
    expect(nextScreen('parts', false, false)).toBe('steps');
    expect(nextScreen('steps', true, true)).toBe('import');
    expect(backScreen('parts', true, false)).toBe('columns');
    expect(backScreen('parts', false, true)).toBe('unchecked');
    expect(backScreen('unchecked', true, true)).toBe('columns');
    expect(nextScreen('source', true, false)).toBe('folder');
    expect(nextScreen('source', false, false)).toBe('columns');
    expect(nextScreen('columns', false, true)).toBe('unchecked');
    expect(backScreen('columns', true, false)).toBe('folder');
    expect(nextCaption('parts', say)).toBe('Next: Project steps >');
    expect(nextCaption('steps', say)).toBe('Next: Import >');
    expect(screenTitle('parts', say)).toBe('Step 3 - Part mapping');
    expect(screenText('parts', 'P1', false, say).startsWith('No row')).toBe(true);
    expect(missingText(2, say).startsWith('2 row(s)')).toBe(true);
    expect(droppedText([], say)).toBe('');
  });

  it('F-IMP-11 R-IMP-39 the last screen: its kind, the captions and the state of its boxes (TestImportScreen)', () => {
    expect(nextScreen('steps', false, false)).toBe('import');
    expect(nextScreen('import', true, true)).toBe('done');
    expect(backScreen('import', true, true)).toBe('steps');
    expect(nextCaption('import', say)).toBe('Import');
    expect(screenTitle('import', say)).toBe('Step 5 - Import');
    expect(importKind(false, 12, 0, 0, false)).toBe('first');
    expect(importKind(true, 0, 4, 0, false)).toBe('options');
    expect(importKind(true, 0, 0, 0, false)).toBe('nothing');
    expect(importKind(true, 0, 0, 0, true)).toBe('unchanged');
    expect(importKind(true, 0, 1, 0, true)).toBe('options');
    expect(optionCaption('add', optionCount(3, 0, say), say)).toBe('Add the rows missing from the folder (3 row(s))');
    expect(optionCaption('replace', optionCount(2, 1, say), say)).toBe('Replace the existing rows with the file values (2 row(s), 1 information change(s))');
    expect(optionCaption('remove', optionCount(0, 0, say), say)).toBe('Remove the rows the file no longer has (0 row(s))');
    expect([optionEnabled(1), optionEnabled(0)]).toEqual([true, false]);
    expect(optionChecked('add', false, 3, 'none')).toBe(true);
    expect(optionChecked('add', false, 0, 'none')).toBe(false);
    expect(optionChecked('replace', false, 2, 'none')).toBe(false);
    expect(optionChecked('replace', true, 2, 'none')).toBe(true);
    expect(optionChecked('remove', true, 5, 'none')).toBe(false);
    expect(optionChecked('add', false, 3, 'unchecked')).toBe(false);
    expect(optionChecked('remove', false, 2, 'checked')).toBe(true);
    expect(optionChecked('remove', false, 0, 'checked')).toBe(false);
    expect([keptOption(false, false), keptOption(true, true), keptOption(true, false)]).toEqual(['none', 'checked', 'unchecked']);
    expect(importRefusal(false, false, false, say)).toContain('Check at least one box');
    expect(importRefusal(false, true, false, say)).toBe('');
    expect(importText('first', ' P1 ', say)).toContain('in project P1 has no row yet');
    expect(collisionNotice(['- A <- 2 ECE columns: x ; y'], say).split('\n')).toHaveLength(3);
  });

  it('F-IMP-09 F-IMP-10 answers that no longer stand are taken back: a part mapped twice or no longer free, a project step no longer in the catalogue (TestInvalidParts, TestKeptAnswers)', () => {
    const answers: Record<string, string> = { 14: 'ABC123', 22: 'ABC201', 25: '@ignore', 27: '' };
    const free = new Map([['ABC123', 'ABC123'], ['ABC201', 'ABC201']]);
    const keys = ['14', '22', '25', '27'];
    expect(invalidPartAnswers(keys, answers, free)).toEqual([]);
    free.delete('ABC201');
    expect(invalidPartAnswers(keys, answers, free)).toEqual(['22']);
    answers[27] = 'abc 123';
    expect(invalidPartAnswers(keys, answers, free)).toEqual(['22', '27']);
    expect(invalidPartAnswers([], answers, free)).toEqual([]);
    expect(droppedText(["Row 22 'XYZ-77' -> part ABC201"], say)).toContain("Row 22 'XYZ-77' -> part ABC201");
    expect(invalidStepAnswers(['k1', 'k2', 'k3'], { k1: 'Kick-off', k2: 'Gone', k3: '@none' }, ['Kick-off'])).toEqual(['k2']);
    const kept: Record<string, string> = { 10: 'A1', 11: 'B2' };
    dropPreselections(['10', '11'], kept, { 10: 'suggested', 11: '' });
    expect(kept).toEqual({ 11: 'B2' });
  });
});

describe('the attribute columns of an estimate (Tst_EceInfo)', () => {
  it('R-IMP-48 reads a quantity as a number, a text trimmed, a blank cell as nothing (TestValues)', () => {
    expect(readValue(5, qtyNew)).toEqual({ kind: 'ok', value: 5 });
    expect(readValue(' 12 ', qtyNew)).toEqual({ kind: 'ok', value: 12 });
    expect(readValue(0, qtyNew)).toEqual({ kind: 'ok', value: 0 });
    expect(readValue('five', qtyNew)).toEqual({ kind: 'notNumber' });
    expect(readValue(true, qtyNew)).toEqual({ kind: 'notNumber' });
    expect(readValue(null, qtyNew)).toEqual({ kind: 'none' });
    expect(readValue('   ', request)).toEqual({ kind: 'none' });
    expect(readValue(' CR-0012 ', request)).toEqual({ kind: 'ok', value: 'CR-0012' });
    expect(readValue(12345, request)).toEqual({ kind: 'ok', value: '12345' });
  });

  it('R-IMP-48 fills a blank place, leaves the same value, tells another one (TestActions)', () => {
    expect(valueAction(null, 5, qtyNew)).toBe('fill');
    expect(valueAction('', 'x', description)).toBe('fill');
    expect(valueAction(5, 5, qtyNew)).toBe('same');
    expect(valueAction('5', 5, qtyNew)).toBe('same');
    expect(valueAction(3, 5, qtyNew)).toBe('differs');
    expect(valueAction('Bracket,  engine', 'BRACKET, ENGINE', description)).toBe('same');
    expect(valueAction('Bracket', 'Bracket, engine', description)).toBe('differs');
  });

  it('R-IMP-49 keeps the comments of each folder in its own block of the project comments (TestCommentLines, TestCommentBlocks, TestNotesAfterBlocks)', () => {
    expect(commentLine(' Systems ', 'to be confirmed', 48, say)).toBe('Systems: to be confirmed');
    expect(commentLine('', 'two\n lines', 61, say)).toBe('Row 61: two lines');
    expect(blockHead(' ECE.xlsx ')).toBe('[ECE.xlsx]');
    const merged = mergeComments('', 'ECE.xlsx', 'ECE.xlsx', ['Systems: a', 'Acoustics: b']);
    expect(merged).toBe('[ECE.xlsx]\nSystems: a\nAcoustics: b');
    expect(blockOf(merged, 'ece.XLSX')).toBe('Systems: a\nAcoustics: b');
    expect(blockOf(merged, 'Other.xlsx')).toBe('');
    const existing = '[A.xlsx]\nSystems: a\n\n[B.xlsx]\nRigs: b';
    expect(mergeComments(existing, 'A.xlsx', 'A.xlsx', ['Systems: new'])).toBe('[A.xlsx]\nSystems: new\n\n[B.xlsx]\nRigs: b');
    expect(mergeComments(existing, 'A.xlsx', 'A.xlsx', [])).toBe('[B.xlsx]\nRigs: b');
    expect(mergeComments(existing, 'A.xlsx', 'C.xlsx', ['Rigs: c'])).toBe('[C.xlsx]\nRigs: c\n\n[B.xlsx]\nRigs: b');
    expect(mergeComments(existing, 'C.xlsx', 'C.xlsx', ['Rigs: c'])).toBe(`${existing}\n\n[C.xlsx]\nRigs: c`);
    expect(mergeComments('typed by hand\r\n[A.xlsx]\r\nSystems: a', 'A.xlsx', 'A.xlsx', ['Systems: x'])).toBe('typed by hand\n\n[A.xlsx]\nSystems: x');
    expect(mergeComments('', 'A.xlsx', 'A.xlsx', [])).toBe('');
    expect([commentsAction('', 'Systems: a'), commentsAction('Systems: a', 'Systems: b'), commentsAction('Systems: a', ''), commentsAction('a\r\nb', 'a\nb'), commentsAction('', '')])
      .toEqual(['fill', 'differs', 'remove', 'same', 'same']);
    const noted = '[A.xlsx]\nSystems: a\n\nmy note\n\n[B.xlsx]\nRigs: b';
    expect(blockOf(noted, 'A.xlsx')).toBe('Systems: a');
    expect(mergeComments(noted, 'A.xlsx', 'A.xlsx', ['Systems: new'])).toBe('[A.xlsx]\nSystems: new\n\nmy note\n\n[B.xlsx]\nRigs: b');
    expect(mergeComments(noted, 'A.xlsx', 'A.xlsx', [])).toBe('my note\n\n[B.xlsx]\nRigs: b');
    expect(mergeComments(noted, 'A.xlsx', 'C.xlsx', ['Rigs: c'])).toBe('[C.xlsx]\nRigs: c\n\nmy note\n\n[B.xlsx]\nRigs: b');
    expect(renameBlock(noted, 'A.xlsx', 'C.xlsx')).toBe('[C.xlsx]\nSystems: a\n\nmy note\n\n[B.xlsx]\nRigs: b');
    expect(renameBlock(noted, 'Z.xlsx', 'C.xlsx')).toBe(noted);
  });

  it('C-IMP-28 cuts a text at the length a field holds, and says so', () => {
    expect(capText('abcdef', 10, ' (cut)')).toEqual({ text: 'abcdef', cut: false });
    const cut = capText('x'.repeat(40), 20, ' (cut)');
    expect([cut.cut, cut.text.length, cut.text.endsWith(' (cut)')]).toEqual([true, 20, true]);
  });
});

describe('a folder opened again (Tst_EceStored)', () => {
  const row = (part: string, category: string, type: string, workCategory: string, workType: string, hours: number | null, rate: number | null, value: unknown, cost: string): EstimateEntry => ({
    project: 'P1', part, category, type, activity: 'D', workCategory, workType, hours, rate, value: value as number | null, sourceFile: 'ECE.xlsx', importedOn: '', activityId: '', folder: 'ECE.xlsx', scope: 'LEGACY', cost, id: 'r',
  });
  const hours = (part: string, n: number): EstimateEntry => row(part, 'Design', 'D', 'Labour', 'Senior', n, 1, null, COST.labour);

  it('R-IMP-53 tells what a row of a folder is; a row the import never writes that way is not rebuilt (TestRowKind)', () => {
    expect(storedRowKind(hours('A1', 10), L)).toBe('partHours');
    expect(storedRowKind(hours('', 10), L)).toBe('generalHours');
    expect(storedRowKind(hours('A1', 0), L)).toBe('notRebuilt');
    expect(storedRowKind(row('', 'Generic Activities', 'PM', 'Labour', 'Senior', 8, 1, null, COST.labour), L)).toBe('genericHours');
    expect(storedRowKind(row('A1', 'Generic Activities', 'PM', 'Labour', 'Senior', 8, 1, null, COST.labour), L)).toBe('notRebuilt');
    expect(storedRowKind(row('A1', 'Material', 'Raw', '', '', null, null, 3, COST.material), L)).toBe('partAmount');
    expect(storedRowKind(row('', 'Tooling', 'Mould', '', '', null, null, 3, COST.tooling), L)).toBe('generalAmount');
    expect(storedRowKind(row('', 'Engineering', 'Design', 'Material', 'Steel', null, null, 9, COST.material), L)).toBe('tableAmount');
    expect(storedRowKind(row('A1', 'Information', 'QTY', '', '', null, null, '2', COST.information), L)).toBe('notRebuilt');
    expect(storedRowKind(row('A1', 'Material', 'Raw', '', '', null, null, 'abc', COST.material), L)).toBe('notRebuilt');
  });

  it('R-IMP-53 says what stays as it is and what was not written (TestTexts)', () => {
    expect(say('EST_STORED_UNMAPPED')).toBe('Columns left at (Do not map) when the file was imported are not kept: import the Excel file again to map them.');
    expect(keptWarning(0, [], say)).toBe('');
    expect(keptWarning(3, [], say).startsWith('3 row(s)')).toBe(true);
    expect(keptWarning(3, [], say)).not.toContain('Columns that have');
    expect(keptWarning(3, ['Engineering / Design'], say)).toContain('Columns that have such rows: Engineering / Design.');
    expect(say('EST_STORED_OPENED', { folder: 'ECE.xlsx', project: 'P1', count: 9 })).toContain('the Excel file is not read');
    expect(unchangedText('ECE.xlsx', [], false, say)).toContain('nothing was written');
    expect(unchangedText('ECE.xlsx', [], true, say)).toContain('stays in the catalogue');
    expect(unchangedText('ECE.xlsx', [], true, say)).not.toContain('nothing was written');
    expect(unchangedText('ECE.xlsx', ['Engineering / Design'], false, say)).toContain('their mapping is not saved: Engineering / Design.');
  });
});
