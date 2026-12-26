// The Schedule of the Tracker as its pack declares it: the parameters of the
// original (inventory 03, C-SMX-*) are configuration of the matrix feature,
// read here on the delivered pack and driven through the generic engine.
import { describe, expect, it } from 'vitest';
import { applyEntries } from '../../src/application/matrix/edits';
import { massFields, massHeadText, massNothingText, massResultText } from '../../src/application/matrix/mass';
import { matrixRefusal } from '../../src/domain/matrix/messages';
import { MATRIX_TEXTS } from '../../src/application/matrix/texts';
import { batchSummary, batchToCreate } from '../../src/domain/matrix/batch';
import { classifyEntry } from '../../src/domain/matrix/cells';
import { isKeyColumn, offeredColumns, resolveLayout, layoutCodes } from '../../src/domain/matrix/columns';
import { flatText } from '../../src/domain/matrix/derived';
import { APPEND_RULE, closingDetails, type MassCounts } from '../../src/domain/matrix/mass';
import { createI18n, refusalText } from '../../src/application/i18n/i18n';
import { chooseMode, modeLabel, servedMode } from '../../src/domain/matrix/modes';
import { PLAIN_WORDS, readMatrixOptions, sheetOf } from '../../src/domain/matrix/options';
import { defaultState, stageNote } from '../../src/domain/matrix/view-state';
import { ENTRY_FLOOR } from '../../src/domain/util/dates';
import { MAX_LEAD_TIME_DAYS } from '../../src/domain/work/options';
import { labels } from '../../src/packs/tracker/labels';
import { matrixFeature, matrixViews } from '../../src/packs/tracker/features/matrix';
import { matrixFixture } from '../application/matrix/support';

const options = readMatrixOptions(matrixFeature)!;
const project = sheetOf(options, 'project')!;
const line = sheetOf(options, 'line')!;
const column = (code: string) => options.columns.find((candidate) => candidate.code === code)!;

describe('Schedule of the Tracker pack: sheets and columns', () => {
  it('F-SMX-01, F-SMX-02 two views of the kind "matrix": Project Schedule on the projects, PN Level Schedule on the PN Levels', () => {
    expect(matrixViews.map((view) => [view.label, view.kind, view.level, view.options?.sheet])).toEqual([
      ['PN Level Schedule', 'matrix', 'TRANSITION', 'line'], ['Project Schedule', 'matrix', 'PROJECT', 'project'],
    ]);
  });

  it('C-SMX-04 the key columns: Project Number on both sheets, Part Number on the PN Levels; never typed', () => {
    expect(project.keys).toEqual(['PN']);
    expect(line.keys).toEqual(['PN', 'PART']);
    expect(isKeyColumn(line, 'PART')).toBe(true);
    expect(layoutCodes(resolveLayout(options, line, ['T.NNPO']))).toEqual(expect.arrayContaining(['PN', 'PART', 'T.NNPO']));
  });

  it('C-SMX-05 the columns offered: the Project family and Current Step on the Project Schedule; everything but PSTEP on the PN Levels', () => {
    const offeredProject = offeredColumns(options, project);
    expect(offeredProject.every((candidate) => candidate.family === 'PROJECT' || candidate.code === 'STEP')).toBe(true);
    expect(offeredProject.map((candidate) => candidate.code)).toContain('STEP');
    const offeredLine = offeredColumns(options, line).map((candidate) => candidate.code);
    expect(offeredLine).not.toContain('PSTEP');
    expect(offeredLine).toHaveLength(options.columns.length - 1);
  });

  it('C-SMX-22, C-SMX-23, C-SMX-24, C-SMX-25, C-SMX-26, C-SMX-27 the families: captions, ranks 1..5, one delivered blue', () => {
    expect(options.families.map((family) => [family.key, family.caption ?? family.label, family.rank, family.color])).toEqual([
      ['PROJECT', 'Project', 1, '#305496'], ['PART', 'Part', 2, '#305496'], ['TRANSITION', 'PN Level', 3, '#305496'],
      ['ACTUAL_SUPPLIER', 'Supplier', 4, '#305496'], ['FUTURE_SUPPLIER', 'Supplier', 4, '#305496'], ['DERIVED', 'Computed', 5, '#305496'],
    ]);
    expect(options.defaultColor).toBe('#305496');
  });

  it('C-SMX-38, C-SMX-39 the ECE columns and the looked-up columns are read-only, each with the place it is changed', () => {
    for (const code of ['T.EQNEW', 'T.EQOLD', 'T.ECR', 'T.ENEWPN', 'T.ECONS', 'T.ECECOM', 'P.ECECOM']) expect([code, column(code).editable ?? false, column(code).editedIn]).toEqual([code, false, 'ece']);
    for (const code of ['T.UPRICE', 'T.TOOLING', 'T.RM', 'T.DEMAND']) expect([code, column(code).editable ?? false, column(code).editedIn]).toEqual([code, false, 'lookup']);
    expect(labels['refusal.MX_READ_ONLY_COLUMN.ece']).toContain('It comes from the ECE file: import the estimate again to change it');
    expect(labels['refusal.MX_READ_ONLY_COLUMN.lookup']).toContain('It comes from the first future supplier line of the PN Level');
  });

  it('C-SMX-37 a mandatory column is not emptied from the matrix: the rule of its field refuses, nothing is written', async () => {
    const fx = await matrixFixture();
    const ctx = fx.context('project');
    const report = applyEntries(ctx, [{ target: { kind: 'fixed', rowId: fx.project.id, code: 'PNAME' }, value: null }], { mode: 'dates', words: PLAIN_WORDS, gesture: { label: 'empty' } });
    expect(report.written).toBe(0);
    expect(report.refusals).toHaveLength(1);
    expect(fx.get('project', fx.project.id).name).toBe('Alpha');
  });

  it('C-SMX-40 a long imported comment is shown on one line: lines joined by " | ", 255 characters at most', () => {
    expect(flatText('one\ntwo\r\nthree')).toBe('one | two | three');
    const long = flatText('x'.repeat(400));
    expect(long).toHaveLength(255);
    expect(long.endsWith('...')).toBe(true);
  });
});

describe('Schedule of the Tracker pack: modes, colours, entries', () => {
  it('R-SMX-26, R-SMX-27, R-SMX-81 the words of the Tracker: "Showing: Next Deadline date", the task columns turned off, the notes of the stages', () => {
    // Smx_Logic.ModeLabel.
    const deadline = options.modes.find((mode) => mode.key === 'deadline')!;
    expect(modeLabel(options.modes, deadline, false, 'Showing:', 'Tasks')).toBe('Showing: Next Deadline date');
    expect(modeLabel(options.modes, options.modes.find((mode) => mode.key === 'comments')!, true, 'Showing:', 'Tasks')).toBe('Showing: Comments + Tasks');
    // Smx_Menu.Smx_OnRibbon: Next Deadline chosen with the task columns on.
    expect(chooseMode(options.modes, 'deadline', true).subItemsTurnedOff).toBe(true);
    expect(labels['matrix.mode.subItemsOff']).toBe('The Next Deadline view is not shown with the task columns: the task columns have been turned off.');
    // Smx_Views.HideStage, ShowStage, ShowAllStages.
    expect(stageNote(labels['matrix.stages.hidden']!, 'Development', 'PN Level Schedule')).toBe("Stage 'Development' is hidden on the PN Level Schedule: Show Stage shows it again.");
    expect(stageNote(labels['matrix.stages.shown']!, 'Development', 'Project Schedule')).toBe("Stage 'Development' is shown again on the Project Schedule.");
    expect(stageNote(labels['matrix.stages.allShown']!, '', 'PN Level Schedule')).toBe('Every stage is shown on the PN Level Schedule.');
  });

  it('C-SMX-06, C-SMX-07, C-SMX-08, C-SMX-09, C-SMX-10, C-SMX-11 five modes and the task columns; Comments > Lead Time > Forecasted Cost > Next Deadline > Dates', () => {
    expect([...options.modes].sort((a, b) => b.priority - a.priority).map((mode) => mode.label)).toEqual(['Comments', 'Lead Time', 'Forecasted Cost', 'Next Deadline', 'Dates']);
    expect(options.modes.find((mode) => mode.key === 'deadline')!.withoutSubItems).toBe(true);
    // R-SMX-84 (Smx_Menu.Smx_RibbonContent): the buttons in the order of the View menu.
    expect(options.modes.map((mode) => mode.label)).toEqual(['Dates', 'Next Deadline', 'Comments', 'Lead Time', 'Forecasted Cost']);
    expect(servedMode(options.modes, { on: ['deadline', 'cost', 'lead'], subItems: false }).key).toBe('lead');
    // Delivered: the dates, no task column, on both sheets.
    expect(defaultState(options, line)).toMatchObject({ mode: 'dates', subItems: false, hiddenStages: [] });
  });

  it('C-SMX-12, C-SMX-13 the hidden stages are kept per sheet: none delivered, each sheet has its own saved views', () => {
    expect(defaultState(options, project).hiddenStages).toEqual([]);
    expect(project.id).not.toBe(line.id);
  });

  it('C-SMX-30 the words of the states: Completed, Cancelled, Missing, (no comment), All steps closed, (no stage)', () => {
    const en = MATRIX_TEXTS.en;
    expect(['done', 'cancelled', 'missing', 'noText', 'allClosed', 'noStage'].map((word) => en[`matrix.words.${word}`])).toEqual(['Completed', 'Cancelled', 'Missing', '(no comment)', 'All steps closed', '(no stage)']);
    expect([labels['matrix.words.subItem'], labels['matrix.words.subItems']]).toEqual(['Task', 'Tasks']);
  });

  it('C-SMX-41, C-SMX-42, C-SMX-43 a date reads yyyy-mm-dd or dd-mm-yyyy from 2000-01-01; a lead time is 0..36500 days', () => {
    const none = (): undefined => undefined;
    expect(classifyEntry('2027-03-15', none)).toEqual({ kind: 'date', date: '2027-03-15' });
    expect(classifyEntry('15-03-2027', none)).toEqual({ kind: 'date', date: '2027-03-15' });
    expect(classifyEntry('1999-12-31', none).kind).toBe('invalid');
    expect(ENTRY_FLOOR).toBe('2000-01-01');
    expect(MAX_LEAD_TIME_DAYS).toBe(36500);
  });

  it('C-SMX-45, C-SMX-46, C-SMX-47, C-SMX-48, C-SMX-49, C-SMX-50, C-SMX-51, C-SMX-52 the colours of the states and of the deadlines', () => {
    expect(options.looks).toMatchObject({
      done: { background: '#C0E6F5', color: '#153D64' }, cancelled: { background: '#D9D9D9', color: '#595959' }, missing: { background: '#FAEABE', color: '#BE5014' },
      noText: { color: '#595959', italic: true }, late: { background: '#FFCDCE', color: '#9E0000' }, soon: { background: '#FFFFCC', color: '#706D00' },
      default: { color: '#595959', italic: true }, total: { background: '#D9D9D9', bold: true },
    });
    expect(options.soonDays).toBe(14);
  });

  it('R-SMX-12, C-SMX-56 the amount mode adds the column "Total Forecasted Cost"', () => {
    expect(options.modes.find((mode) => mode.kind === 'amount')).toMatchObject({ label: 'Forecasted Cost', total: 'Total Forecasted Cost', field: 'forecastedTotalCost' });
  });

  it('C-SMX-68, C-SMX-69, C-SMX-70 Mass Update: comments appended under a rule of ten underscores; the choice for the cells without activity', async () => {
    const fx = await matrixFixture();
    expect(APPEND_RULE).toBe('__________');
    expect(massFields(fx.model('line'), 'item').filter((field) => field.kind === 'comment').map((field) => field.code)).toEqual(['A.COM']);
    expect([MATRIX_TEXTS.en['matrix.mass.append'], MATRIX_TEXTS.en['matrix.mass.replace']]).toEqual(['Append', 'Replace']);
    expect([labels['matrix.mass.missing.skip'], labels['matrix.mass.missing.create']]).toEqual(['Update the existing activities only', 'Create the missing activities']);
  });
});

describe('Schedule of the Tracker pack: batch creation', () => {
  const words = {
    line: labels['matrix.batch.nouns.line']!, type: labels['matrix.batch.nouns.type']!, item: labels['matrix.batch.nouns.item']!, noLine: labels['matrix.batch.sum.noLine']!,
    noType: labels['matrix.batch.sum.noType']!, total: labels['matrix.batch.sum.total']!, existsOne: labels['matrix.batch.sum.existsOne']!, exists: labels['matrix.batch.sum.exists']!, refused: labels['matrix.batch.sum.refused']!,
  };

  it('R-SMX-94 the summary of a batch (oracles of Tst_Batch): lines x types, what exists is not changed, what is refused is not created', () => {
    expect(batchSummary({ lines: 4, types: 3, exists: 2, refused: 0 }, words)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 10 to create, 2 already exist (not changed)');
    expect(batchSummary({ lines: 1, types: 1, exists: 1, refused: 0 }, words)).toBe('1 PN Level x 1 Activity Type = 1 activity: 0 to create, 1 already exists (not changed)');
    expect(batchSummary({ lines: 4, types: 3, exists: 0, refused: 0 }, words)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 12 to create');
    expect(batchSummary({ lines: 4, types: 3, exists: 2, refused: 4 }, words)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 6 to create, 2 already exist (not changed), 4 refused');
    expect(batchSummary({ lines: 0, types: 3, exists: 0, refused: 0 }, words)).toBe('No PN Level selected.');
    expect(batchSummary({ lines: 2, types: 0, exists: 0, refused: 0 }, words)).toBe('2 PN Levels selected, no Activity Type yet: add at least one from Available Activity Types.');
    expect(batchToCreate({ lines: 1, types: 1, exists: 3, refused: 0 })).toBe(0);
  });

  it('C-SMX-84 the verdicts of the review: New, New (edited), Exists: skipped, Refused', () => {
    expect(['new', 'edited', 'exists', 'refused'].map((verdict) => labels[`matrix.batch.verdict.${verdict}`])).toEqual(['New', 'New (edited)', 'Exists: skipped', 'Refused']);
    for (const locale of ['en', 'fr'] as const) for (const verdict of ['new', 'edited', 'exists', 'refused']) expect(MATRIX_TEXTS[locale][`matrix.batch.verdict.${verdict}`]).toBeTruthy();
  });

  it('R-SMX-69, R-SMX-71, R-SMX-75 the head, the question and the report of Mass Update, singular and plural (Tst_Mass.TestSelectionText, Smx_MassPlan.ConfirmQuestion, ResultText)', () => {
    const i18n = createI18n({ locale: 'en', extra: MATRIX_TEXTS, labels });
    const t = i18n.t.bind(i18n);
    expect(massHeadText(t, 'line', { records: 12, empty: 0, hiddenRows: 3 })).toBe('12 PN Levels selected (3 hidden rows ignored)');
    expect(massHeadText(t, 'line', { records: 1, empty: 0, hiddenRows: 1 })).toBe('1 PN Level selected (1 hidden row ignored)');
    expect(massHeadText(t, 'item', { records: 3, empty: 2, hiddenRows: 0 })).toBe('3 activities selected, 2 cells without an activity (0 hidden rows ignored)');
    expect(massHeadText(t, 'item', { records: 1, empty: 1, hiddenRows: 0 })).toBe('1 activity selected, 1 cell without an activity (0 hidden rows ignored)');
    expect(massHeadText(t, 'subItem', { records: 4, empty: 2, hiddenRows: 0 })).toBe('4 tasks selected (0 hidden rows ignored, 2 empty task cells ignored)');
    expect([1, 2].map((count) => i18n.t('matrix.mass.confirm.item', { count }))).toEqual(['Update 1 activity?', 'Update 2 activities?']);
    expect([1, 3].map((count) => i18n.t('matrix.mass.confirm.line', { count }))).toEqual(['Update 1 PN Level?', 'Update 3 PN Levels?']);
    expect(i18n.t('matrix.mass.confirm.subItem', { count: 1 })).toBe('Update 1 task?');
    expect(massResultText(t, 'subItem', { records: 1, writes: 2, created: 0 })).toBe('1 task updated (2 values written).');
    expect(massResultText(t, 'item', { records: 1, writes: 1, created: 0 })).toBe('1 activity updated (1 value written).');
    expect(massResultText(t, 'item', { records: 2, writes: 2, created: 2 })).toBe('2 activities updated (2 values written, 2 activities created).');
    expect(massResultText(t, 'line', { records: 2, writes: 4, created: 0 })).toBe('2 PN Levels updated (4 values written).');
    // The required choice for the cells without an activity (Frm_Common.FieldProblem).
    expect(refusalText(i18n, matrixRefusal('MX_MASS_CHOICE', { count: 2 }))).toBe("'Selected cells without an activity (2)' is required.");
    // The engine says the same in its own words, in both languages.
    const fr = createI18n({ locale: 'fr', extra: MATRIX_TEXTS });
    expect(massHeadText(fr.t.bind(fr), 'item', { records: 1, empty: 2, hiddenRows: 0 })).toBe('1 élément sélectionné, 2 cellules sans élément (0 ligne masquée ignorée)');
    expect(massResultText(fr.t.bind(fr), 'item', { records: 2, writes: 1, created: 1 })).toBe('2 éléments mis à jour (1 valeur écrite, 1 créé).');
  });

  it('R-SMX-73 a Mass Update that writes nothing says why: the values held, the cells left empty, the records left as is (Smx_MassPlan.NoChangeText)', () => {
    const i18n = createI18n({ locale: 'en', extra: MATRIX_TEXTS, labels });
    const say = (unchanged: number, skipped: number, tooLong: number): string => massNothingText(i18n.t.bind(i18n), {
      counts: { unchanged, skipped }, refusals: Array.from({ length: tooLong }, (_, at) => ({ record: at + 1, label: `A-${at + 1}`, code: 'TOO_LONG' as const, reason: 'Comments' })),
    }, 32767);
    expect(say(2, 0, 0)).toBe('Nothing to change: the selected items already hold these values.');
    expect(say(0, 1, 0)).toBe('Nothing to change: the selected items already hold these values. 1 cell without an activity left empty.');
    expect(say(0, 3, 1)).toBe('Nothing to change. 3 cells without an activity left empty.\n\nLeft as is:\nA-1: Comments would exceed 32767 characters (the limit of a cell): left as is');
    expect(say(0, 0, 12).split('\n')).toHaveLength(14);
    expect(say(0, 0, 12)).toContain('... and 2 more');
  });

  it('R-SMX-74 the details of a Mass Update read as in the original, singular and plural (Tst_Mass: "2 activities closed, and 3 open tasks closed with them")', () => {
    const i18n = createI18n({ locale: 'en', extra: MATRIX_TEXTS, labels });
    const counts: MassCounts = { records: 3, fields: 1, writes: 3, unchanged: 0, created: 0, refused: 0, skipped: 0, closed: 2, subItemsClosed: 3, reopened: 1, parentsReopened: 2, tooLong: 0 };
    const say = (family: 'line' | 'item' | 'subItem', given: MassCounts): string[] => closingDetails(family, given).map((line) =>
      i18n.t(line.key, Object.fromEntries(Object.entries(line.counts).map(([name, part]) => [name, part.noun === '' ? part.count : i18n.t(`matrix.mass.n.${part.noun}`, { count: part.count })]))));
    expect(say('item', counts)).toEqual(['Closing: 2 activities closed, and 3 open tasks closed with them', 'Reopened by the new date: 1 closed activity']);
    expect(say('item', { ...counts, closed: 1, subItemsClosed: 1, reopened: 2 })).toEqual(['Closing: 1 activity closed, and 1 open task closed with them', 'Reopened by the new date: 2 closed activities']);
    expect(say('subItem', { ...counts, reopened: 3 })).toEqual(['Closing: 2 tasks closed', 'Reopened by the new date: 3 closed tasks', 'Activities reopened by their tasks: 2']);
    expect(say('line', counts)).toEqual([]);
  });
});
