// Columns, rows, computed texts and the state a view carries: the VBA cases of Tst_Smx (TestLayoutWithout,
// TestCodesFromLines, TestCurrentStepText, TestStatusWithStep) and Tst_Views (stage lists, IsModified, InfoText,
// AppliedNote) as oracles, against the catalogue of the Tracker pack.
import { describe, expect, it } from 'vitest';
import { bandRuns, codesFromLines, isKeyColumn, isTypeHidden, orderTypes, subItemTitles, typeHeader } from '../../../src/domain/matrix/columns';
import { currentStepText, extraCount, flatText, statusWithStep } from '../../../src/domain/matrix/derived';
import { PLAIN_WORDS, readMatrixOptions, sheetOf } from '../../../src/domain/matrix/options';
import { levelRows, placeItems, rootRows } from '../../../src/domain/matrix/rows';
import {
  appliedNote, defaultState, infoText, knownStages, readMatrixState, sameMatrixState, sameStages, stageNote, withoutStage, withStage, writeMatrixState,
} from '../../../src/domain/matrix/view-state';
import type { Rec } from '../../../src/domain/model/records';
import { matrixFeature } from '../../../src/packs/tracker/features/matrix';

const options = readMatrixOptions(matrixFeature)!;
const line = sheetOf(options, 'line')!;
const project = sheetOf(options, 'project')!;
const rec = (id: string, values: Record<string, unknown> = {}): Rec => ({ id, ...values } as Rec);

describe('matrix columns', () => {
  it('C-SMX-01 the catalogue: 94 columns, unique codes, a family each; the computed ones are never typed', () => {
    expect(new Set(options.columns.map((column) => column.code)).size).toBe(94);
    expect(options.columns.every((column) => options.families.some((family) => family.key === column.family))).toBe(true);
    expect(options.columns.filter((column) => column.derived).every((column) => !column.editable)).toBe(true);
    expect(options.columns.filter((column) => column.derived).map((column) => column.code)).toEqual(['T.UPRICE', 'T.TOOLING', 'T.RM', 'T.DEMAND', 'STEP', 'PSTEP', 'OCS', 'T.ECECOM', 'P.ECECOM']);
    expect(isKeyColumn(line, 'part')).toBe(true);
    expect(isKeyColumn(project, 'PART')).toBe(false);
  });

  it('F-SMX-11 a list of columns typed by code or by header; the unknown lines are named', () => {
    expect(codesFromLines(options, 'PN\nproject name\n\n  t.stat \nNope\nPN')).toEqual({ codes: ['PN', 'PNAME', 'T.STAT'], unknown: ['Nope'] });
  });

  it('F-SMX-04, R-SMX-09, R-SMX-10, R-SMX-11, R-SMX-14 type columns: order, hidden stages, sub-item titles, headers and bands', () => {
    const seeds = [{ id: 'c', name: 'Zeta', sort: null, stageId: '' }, { id: 'b', name: 'beta', sort: 20, stageId: 'S02' }, { id: 'a', name: 'Alpha', sort: 20, stageId: 'S01' }, { id: 'd', name: 'Delta', sort: 10, stageId: 'S02' }];
    expect(orderTypes(seeds).map((seed) => seed.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(isTypeHidden('s02', ['S01', 'S02'])).toBe(true);
    expect(isTypeHidden('', ['S01'])).toBe(false);
    expect(isTypeHidden('S03', ['S01'])).toBe(false);
    // Corrected: the spelling is the one of the task first met, and a title of the template no task carries has no column (Smx_Index.OrderedTitles).
    expect(subItemTitles(['Send drawing', 'Review', 'Never used'], ['review', 'Extra', ' ', 'send DRAWING', 'Review'])).toEqual(['send DRAWING', 'review', 'Extra']);
    expect(subItemTitles(['A', 'B'], [])).toEqual([]);
    expect(typeHeader('Defining', 'Design', PLAIN_WORDS)).toBe('Defining - Design');
    expect(typeHeader('', 'Design', PLAIN_WORDS)).toBe('(no stage) - Design');
    expect(bandRuns(['', 'A', 'A', 'B', '', 'B', 'A'])).toEqual([{ from: 1, to: 2, band: 'A' }, { from: 3, to: 3, band: 'B' }, { from: 5, to: 5, band: 'B' }, { from: 6, to: 6, band: 'A' }]);
  });
});

describe('matrix rows', () => {
  it('R-SMX-02 lines: a required value missing or a twin leaves the line out; the rows of a parent stay together, parents as met', () => {
    const lines = [rec('1', { project: 'P1', part: 'A' }), rec('2', { project: 'P2', part: 'A' }), rec('3', { project: 'P1', part: 'B' }), rec('4', { project: 'P1', part: 'a' }), rec('5', { project: 'P1', part: '' })];
    expect(levelRows(lines, { requires: ['project', 'part'], uniqueBy: ['project', 'part'], parentField: 'project' }).map((row) => row.id)).toEqual(['1', '3', '2']);
  });

  it('R-SMX-03 roots: those with lines first, in the order of the lines; then the open ones; a closed one without line is absent', () => {
    const roots = [rec('P1'), rec('P2', { closed: true }), rec('P3'), rec('P4', { closed: true })];
    expect(rootRows(roots, ['P4', 'P1', 'P4', 'P9'], (root) => root.closed === true).map((row) => row.id)).toEqual(['P4', 'P1', 'P3']);
  });

  it('R-SMX-05 one item per row and type: the first met wins; an item of a line that is not a row is an orphan', () => {
    const items = [{ id: 'a', row: 'r1', type: 'T' }, { id: 'b', row: 'r1', type: 'T' }, { id: 'c', row: 'r9', type: 'T' }, { id: 'd', row: 'r2', type: 'U' }];
    const placed = placeItems(items, (item) => item.row, (item) => item.type, new Set(['r1', 'r2']));
    expect(placed.orphans).toBe(1);
    expect(Array.from(placed.byCell.values()).map((item) => item.id)).toEqual(['a', 'd']);
  });

  it('R-SMX-05 a part of the sheet shown (one project): an item on a row of the sheet that is elsewhere is not an orphan', () => {
    const items = [{ id: 'a', row: 'r1', type: 'T' }, { id: 'c', row: 'r9', type: 'T' }, { id: 'd', row: 'r2', type: 'U' }];
    const placed = placeItems(items, (item) => item.row, (item) => item.type, new Set(['r1']), new Set(['r1', 'r2']));
    expect(placed.orphans).toBe(1);
    expect(Array.from(placed.byCell.values()).map((item) => item.id)).toEqual(['a']);
  });

  it('R-SMX-28, R-SMX-29, R-SMX-30, R-SMX-32 computed texts', () => {
    expect(currentStepText(false, 'cancelled', 'Defining - Design', true, PLAIN_WORDS)).toBe('Cancelled');
    expect(currentStepText(false, 'done', undefined, true, PLAIN_WORDS)).toBe('Completed');
    expect(currentStepText(false, null, 'Defining - Design', true, PLAIN_WORDS)).toBe('Defining - Design');
    expect(currentStepText(false, null, undefined, true, PLAIN_WORDS)).toBe('All steps closed');
    expect(currentStepText(false, null, undefined, false, PLAIN_WORDS)).toBe('');
    expect(currentStepText(true, 'done', 'Initiation - Charter', true, PLAIN_WORDS)).toBe('Initiation - Charter');
    expect(statusWithStep('ACTIVE', 'Dev')).toBe('ACTIVE (Dev)');
    expect(statusWithStep('ACTIVE', '')).toBe('ACTIVE');
    expect(statusWithStep('', 'Dev')).toBe('Dev');
    expect(extraCount(0)).toBeNull();
    // R-SMX-30 (Smx_Model.FixedValue, FK_OCS: "If count > 0 Then FixedValue = count"): one current supplier, an empty cell.
    expect(extraCount(1)).toBeNull();
    expect(extraCount(3)).toBe(2);
    expect(flatText('a\r\n\n b ')).toBe('a | b');
    expect(flatText('x'.repeat(300))).toHaveLength(255);
    expect(flatText('x'.repeat(300)).endsWith('...')).toBe(true);
  });
});

describe('the state a view carries', () => {
  const texts = { view: 'View: {name}', modified: '(modified)', hidden: 'Hidden stages: {stages}', standard: 'Standard', showing: 'Showing:' };

  it('R-SMX-10 lists of hidden stages: no blank, no twin whatever the case; compared whatever the order', () => {
    expect(withStage(['S01'], 'S03')).toEqual(['S01', 'S03']);
    expect(withStage(['S01', 'S03'], 's01')).toEqual(['S01', 'S03']);
    expect(withoutStage(['S01', 'S03'], 's01')).toEqual(['S03']);
    expect(sameStages(['S03', 's01'], ['S01', 'S03'])).toBe(true);
    expect(sameStages(['S01'], ['S01', 'S03'])).toBe(false);
    expect(knownStages(['S01', 'S09'], ['s01', 'S02'])).toEqual({ kept: ['S01'], dropped: ['S09'] });
  });

  it('R-SMX-79, R-SMX-82..84, C-SMX-21 a stored state is read for the workspace of today; only what differs from the delivered state is stored', () => {
    const base = defaultState(options, line);
    expect(base).toMatchObject({ mode: 'dates', subItems: false, scope: 'project' });
    expect(defaultState(options, project).scope).toBe('all');
    expect(writeMatrixState(base, options, line)).toEqual({});
    const read = readMatrixState({ mode: 'Comments + Tasks', hiddenStages: ['S01', 'S09'], layout: ['PN', 'XYZ', 'PART', 'T.STAT'] }, options, line, ['S01', 'S02'], 'Tasks');
    expect(read.state).toMatchObject({ mode: 'comments', subItems: true, hiddenStages: ['S01'], layout: ['PN', 'PART', 'T.STAT'] });
    expect(read).toMatchObject({ droppedColumns: ['XYZ'], droppedStages: ['S09'] });
    // R-SMX-27: the next deadline is never read with the sub-item columns.
    expect(readMatrixState({ mode: 'deadline', subItems: true }, options, line, []).state).toMatchObject({ mode: 'dates', subItems: true });
    expect(readMatrixState({ mode: 'nope' }, options, line, []).state.mode).toBe('dates');
    expect(readMatrixState(writeMatrixState(read.state, options, line), options, line, ['S01']).state).toEqual(read.state);
    expect(sameMatrixState({ ...base, hiddenStages: ['S02', 's01'] }, { ...base, hiddenStages: ['S01', 'S02'] }, options)).toBe(true);
    expect(sameMatrixState({ ...base, layout: ['PN', 'PART'] }, { ...base, layout: ['PART', 'PN'] }, options)).toBe(false);
    expect(sameMatrixState({ ...base, mode: 'cost' }, base, options)).toBe(false);
  });

  it('F-SMX-13, R-SMX-79, R-SMX-80, R-SMX-81 the information line and the notes of the gestures on views', () => {
    expect(infoText(texts, '', '', false, [], false)).toBe('View: Standard');
    expect(infoText(texts, 'Showing: Comments', 'IPT', true, ['Defining', 'Sourcing'], false)).toBe('View: IPT (modified) - Hidden stages: Defining, Sourcing - Showing: Comments');
    expect(infoText(texts, 'Dates + Tasks', '', false, [], true)).toBe('View: Standard - Dates + Tasks');
    const applied = { applied: "View '{name}' applied.", ignored: 'Ignored, no longer in the workbook: {what}.', columns: 'column(s) {list}', stages: 'stage(s) {list}' };
    expect(appliedNote(applied, 'IPT', [], [])).toBe("View 'IPT' applied.");
    expect(appliedNote(applied, 'IPT', ['XYZ'], ['S09'])).toBe("View 'IPT' applied. Ignored, no longer in the workbook: column(s) XYZ; stage(s) S09.");
    expect(stageNote("Stage '{stage}' hidden.", 'Defining')).toBe("Stage 'Defining' hidden.");
  });
});
