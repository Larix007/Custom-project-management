// The versions of the baseline on a Tracker workspace (Bud_Baseline,
// Bmx_BaselineEdit): the workflow DRAFT (single) / CURRENT / SUPERSEDED, the
// snapshot of the computed scenario to the cent, the draft typed by hand, what
// a gesture loses, the comparison of two versions. One entry of the history
// per gesture; the exact wording of the Tracker.
import { beforeEach, describe, expect, it } from 'vitest';
import { saveTotal } from '../../../src/application/budget-adjust/total';
import { compareVersions, versionByNumber, versionList, versionView } from '../../../src/application/budget-versions/compare';
import { baselineCellText, draftState, typeDraft } from '../../../src/application/budget-versions/draft';
import {
  applyQuestionOf, applyRevision, discardQuestionOf, discardRevision, startQuestionOf, startRevision, updateDraft, updateQuestionOf,
} from '../../../src/application/budget-versions/revisions';
import { saveEntry, typedAmount } from '../../../src/application/budget/entries';
import type { Rec } from '../../../src/domain/model/records';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { budgetFixture, genericBudget, M, type BudgetFixture } from '../budget/support';

let f: BudgetFixture;
let p: string;
let design: Rec;
const dec = M(2026, 12);
const HINT = 'Budget > Baseline > Start Revision opens a draft, blank or a copy of the forecast of today: its amounts are typed in the BASELINE rows of the Budget, then Apply Revision approves it.';
const END = 'Apply Revision approves the draft; the versions already approved do not change.';
const NOT_DATED = 'Not dated, included: 40.00 USD on 1 activity(ies) without a month (the Not dated column of the Budget).';

beforeEach(async () => {
  f = await budgetFixture('2026-11-10');
  p = f.project.id;
  // 150.00 whole in Dec 2026; 40.00 without a month; an adjustment of +50.00 on the MANAGED total of Dec 2026.
  design = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
  f.activity({ transition: f.x2.id, type: f.partTypes[1]!.id, forecastedTotalCost: 4000 });
  saveTotal(f.services, { project: p, month: dec, filter: 'MANAGED', typed: '200' }, { reason: 'Quote' });
});

const baseline = (): Rec[] => f.entries().filter((rec) => rec.entryType === 'BASELINE');
const versions = (): Rec[] => f.ws.store.table('baselineVersion').all().sort((a, b) => Number(a.version) - Number(b.version));
const history = (): number => f.ws.store.undoStack().length;
const dims = (): Record<string, string> => ({ type: 'MANAGED', category: String(f.get('activity', design.id).expenseCategory ?? baseline().find((rec) => rec.activity === design.id)?.expenseCategory ?? 'OTHER'), line: '', item: design.id });
const row = (rec: Rec): unknown[] => [rec.budgetType, rec.expenseCategory, rec.activity === design.id ? 'design' : rec.activity ? 'other' : '', rec.periodMonth, rec.amount, rec.sourceType];

describe('Start Revision, Update Draft (F-PLN-18, F-PLN-19, F-BUD-32, R-PLN-34..37, R-BUD-80, R-BUD-81)', () => {
  it('F-PLN-18, F-BUD-32, C-PLN-26, R-PLN-37, R-BUD-81: the first draft, a copy of the forecast of today: items, what is not dated, the adjustments, to the cent', () => {
    expect(startQuestionOf(f.services, p)).toEqual({
      ok: true, version: 1, field: 'Start the draft from',
      text: 'This project has no baseline yet. Its first version, draft v1, starts from the forecast of today (every activity and adjustment copied month by month, the not dated included) or blank (its amounts typed in the Budget). Apply Revision approves it.',
      origins: [{ value: 'forecast', label: 'The forecast of today' }, { value: 'blank', label: 'Blank: no amount, typed in the Budget' }],
    });
    const before = history();
    const started = startRevision(f.services, p, 'forecast');
    expect(started).toMatchObject({ ok: true, version: 1, text: `Baseline v1 opened as a draft, a copy of the forecast of today: 3 line(s), total 240.00 USD.\n\n${NOT_DATED}\n\n${END}` });
    expect(history()).toBe(before + 1);
    expect(versions()).toMatchObject([{ version: 1, status: 'DRAFT', project: p }]);
    expect(baseline().map(row)).toEqual([
      ['MANAGED', 'OTHER', 'design', dec, 15000, 'DERIVED'], ['MANAGED', 'OTHER', 'other', null, 4000, 'DERIVED'], ['MANAGED', 'ADJUSTMENT', '', dec, 5000, 'DERIVED'],
    ]);
    expect(baseline().every((rec) => rec.baselineVersion === versions()[0]!.id && !rec.transition)).toBe(true);
    // R-PLN-35: a single draft at a time.
    expect(startRevision(f.services, p, 'forecast')).toEqual({ ok: false, message: 'A revision is already open for this project.\n\nApply or discard it before starting another one.' });
    expect(startQuestionOf(f.services, p).ok).toBe(false);
    f.ws.store.undo();
    expect(versions()).toHaveLength(0);
    expect(baseline()).toHaveLength(0);
  });

  it('F-PLN-19, F-BUD-34, R-PLN-37, R-PLN-39, R-BUD-83: Update Draft takes the forecast again in place; the amounts typed by hand are LOST, and said first', () => {
    expect(updateQuestionOf(f.services, p)).toEqual({ ok: false, message: 'No revision is open for this project.\n\nStart Revision takes the forecast of today into a new draft.' });
    startRevision(f.services, p, 'forecast');
    const ids = baseline().map((rec) => rec.id);
    expect(typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '200' }])).toEqual({ kind: 'written', written: 1, deleted: 0 });
    expect(baseline().map(row)[0]).toEqual(['MANAGED', 'OTHER', 'design', dec, 20000, 'MANUAL']);
    f.ws.store.tx({ label: 'Cost' }, (w) => { w.update('activity', design.id, { forecastedTotalCost: 16025 }); });
    expect(updateQuestionOf(f.services, p)).toEqual({
      ok: true, version: 1, lost: 1,
      text: 'Replace the amounts of draft v1 with the forecast of today?\n\nEvery line of the draft is taken again from the activities and the adjustments. Its 3 line(s) are replaced. '
        + '\n\nLOST: the 1 amount(s) typed by hand in the draft (total 200.00 USD) are replaced by the forecast or removed.\n\nThe versions already approved do not change.',
    });
    const before = history();
    expect(updateDraft(f.services, p)).toEqual({ ok: true, version: 1, text: `Draft v1 updated from the forecast of today: 3 line(s), total 250.25 USD.\n\n${NOT_DATED}\n\n${END}` });
    expect(history()).toBe(before + 1);
    // In place: the same rows, rewritten where they differ.
    expect(baseline().map((rec) => rec.id)).toEqual(ids);
    expect(baseline().map(row)[0]).toEqual(['MANAGED', 'OTHER', 'design', dec, 16025, 'DERIVED']);
    expect(updateQuestionOf(f.services, p)).toMatchObject({ ok: true, lost: 0 });
  });

  it('V-253: what a cancelled activity already cost is spent: the baseline keeps it', () => {
    const quality = f.activity({ transition: f.x1.id, type: f.partTypes[2]!.id, forecastedTotalCost: 9000 });
    expect(saveEntry(f.services, f.step(M(2026, 10), '12.34', { type: 'MANAGED', category: 'TOOLING', item: quality.id }), { label: 'Entry' }).kind).toBe('written');
    f.ws.store.tx({ label: 'Cancel' }, (w) => { w.update('activity', quality.id, { status: 'CANCELLED' }); });
    const started = startRevision(f.services, p, 'forecast');
    expect(started.ok && started.text).toBe(`Baseline v1 opened as a draft, a copy of the forecast of today: 4 line(s), total 252.34 USD.\n\n${NOT_DATED}\n\n`
      + `Actuals of cancelled activities, included: 12.34 USD on 1 activity(ies) (spent: the Variance counts them in the EAC).\n\n${END}`);
    expect(baseline().find((rec) => rec.activity === quality.id)).toMatchObject({ periodMonth: M(2026, 10), amount: 1234, budgetType: 'MANAGED', expenseCategory: 'TOOLING', sourceType: 'DERIVED' });
  });
});

describe('the draft typed by hand (F-BUD-33, R-PLN-38, R-BUD-82)', () => {
  it('F-PLN-21, F-BUD-33, R-PLN-38, R-BUD-82: only the open revision takes amounts, on its lines, a month at a time, one level per month; the controls in their order', () => {
    expect(draftState(f.services, p).problem).toBe(`This project has no baseline revision open.\n\n${HINT}`);
    expect(typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '1' }])).toEqual({ kind: 'refused', message: `This project has no baseline revision open.\n\n${HINT}` });
    expect(startRevision(f.services, p, 'blank')).toMatchObject({
      ok: true, text: 'Baseline v1 opened as a blank draft: no line yet.\n\nThe Budget shows the ALL view: type the amounts on the BASELINE rows, month by month (one level per month, as the actuals), or paste them. '
        + 'Apply Revision approves the draft; the versions already approved do not change.',
    });
    expect(baseline()).toHaveLength(0);
    const refused = (inputs: Parameters<typeof typeDraft>[2], options?: Parameters<typeof typeDraft>[3]): string => {
      const outcome = typeDraft(f.services, p, inputs, options);
      return outcome.kind === 'refused' ? outcome.message : outcome.kind;
    };
    expect(refused([{ month: dec, typed: '200' }])).toBe('This row adds up the baseline rows below it and holds no amount of its own.\n\nType the amounts on the lines of the draft.');
    expect(refused([{ dims: { type: 'MANAGED', category: 'ADJUSTMENT' }, month: dec, typed: '10' }])).toBe(
      'The ADJUSTMENT line of the baseline holds the adjustments of the forecast total taken by Update Draft from Forecast: it is not typed.\n\nType the amounts on the lines of the draft.');
    expect(refused([{ dims: dims(), month: null, typed: '200' }])).toBe(
      'A baseline amount is typed month by month, in the cell of its month.\n\nA yearly column, Before, After and Not dated take nothing; paste a row of months to type several at once.');
    expect(refused([{ dims: dims(), month: dec, typed: 'x' }])).toBe('Budget amounts must be numeric.');
    const before = history();
    expect(typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '175.5' }, { dims: dims(), month: M(2027, 1), typed: '24.5' }])).toEqual({ kind: 'written', written: 2, deleted: 0 });
    expect(history()).toBe(before + 1);
    expect(baseline().map(row)).toEqual([['MANAGED', 'OTHER', 'design', dec, 17550, 'MANUAL'], ['MANAGED', 'OTHER', 'design', M(2027, 1), 2450, 'MANUAL']]);
    // One level per month: the line of the item holds Dec 2026, its PN Level takes nothing there.
    expect(refused([{ dims: { type: 'MANAGED', category: 'OTHER', line: f.x1.id }, month: dec, typed: '10' }])).toBe(
      'This month of the line takes no amount: the draft holds one at another level for this budget type and month (one level per month).\n\nClear that amount first, or type on its line.');
    // A gesture of several cells is written whole or not at all; the first cell refused is named.
    expect(refused([{ dims: dims(), month: M(2027, 2), typed: '10' }, { dims: dims(), month: M(2027, 3), typed: 'x', label: 'Design' }])).toBe('Nothing was written.\n\nMar 2027, Design: Budget amounts must be numeric.');
    expect(refused([{ dims: dims(), month: M(2027, 2), typed: '10' }], { others: true })).toBe(
      'Nothing was written.\n\nThis paste changes the baseline draft and other rows (FORECAST, ACTUAL, a total).\n\nPaste the baseline on its rows alone, then the rest.');
    expect(baseline()).toHaveLength(2);
    // The same amount typed again changes nothing; a blank deletes the amount.
    expect(typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '175.50' }])).toEqual({ kind: 'unchanged' });
    expect(typeDraft(f.services, p, [{ dims: dims(), month: M(2027, 1), typed: '' }])).toEqual({ kind: 'written', written: 0, deleted: 1 });
    expect(baseline()).toHaveLength(1);
    // A chosen version on display is read-only, the draft included.
    expect(draftState(f.services, p, 1).problem).toBe(
      'A chosen baseline version is on display, read-only.\nClear Baseline Version in Budget Filters... to work on the active version.\n\nDraft v1 is typed there, on its BASELINE rows.');
    expect(baselineCellText(f.services, p, 0, true)).toBe(
      'This line belongs to the open revision, draft v1.\n\nType the amount of a month in its cell (blank deletes it), or paste a row of months. Apply Revision approves the draft.');
  });
});

describe('the lines of the draft (R-PLN-38, Tst_BaselineEdit)', () => {
  it('R-BUD-82 (Tst_BaselineEdit.TestTypedAmount): a blank deletes, 0 is an explicit amount, a text number reads', () => {
    expect(typedAmount('')).toEqual({ amount: null });
    expect(typedAmount(null)).toEqual({ amount: null });
    expect(typedAmount(0).amount).toBe(0);
    expect(typedAmount(12.5).amount).toBe(1250);
    expect(typedAmount('1,250.50').amount).toBe(125050);
    expect(typedAmount('x').refusal).toBeDefined();
  });

  it('R-PLN-38, C-PLN-26 (Tst_BaselineEdit.TestOrigins, TestWhatTakesAnAmount, TestDraftLinesOpen, TestBlankDraftInAllView, TestStructureLines, TestStructureOnlyRows, TestLevelLinesInGrid, TestLevelLinesBeside, TestMonthFlags): a blank draft offers the line of every activity and of the levels in use, empty and open; the levels close one another', () => {
    // TestOrigins: two origins, the forecast first.
    const asked = startQuestionOf(f.services, p);
    expect(asked.ok && asked.origins.map((origin) => [origin.value, origin.label])).toEqual([['forecast', 'The forecast of today'], ['blank', 'Blank: no amount, typed in the Budget']]);
    // An actual typed on the PN Level of the first activity: its category is a level in use.
    saveEntry(f.services, f.step(M(2026, 11), '25', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }), { label: 'Entry' });
    expect(startRevision(f.services, p, 'blank').ok).toBe(true);
    const draft = versions()[0]!;
    const view = versionView(f.services, p, draft.id)!;
    expect(view.editable).toBe(true);
    // TestBlankDraftInAllView, TestStructureLines: every activity counted by the budget has its line, its months empty, the total counts nothing of it.
    const line = view.rows.find((candidate) => candidate.dims?.item === design.id)!;
    expect(line).toMatchObject({ typed: false, total: 0, notDated: null });
    expect(line.cells.every((cell) => cell === null)).toBe(true);
    expect(view.totals.total).toBe(0);
    expect(view.months.map((month) => month.month)).toContain(dec);
    // TestLevelLinesInGrid: the levels the forecast uses have their line too: the category of the PN Level; the levels of Project level come with an amount there.
    const category = String(dims().category);
    const levels = view.rows.filter((candidate) => candidate.dims && !candidate.dims.item).map((candidate) => [candidate.dims!.line === f.x1.id ? 'x1' : candidate.dims!.line === f.x2.id ? 'x2' : candidate.dims!.line, candidate.dims!.type, candidate.dims!.category]);
    expect(levels).toContainEqual(['x1', 'MANAGED', category]);
    expect(levels.filter((level) => level[0] === '')).toEqual([]);
    // TestWhatTakesAnAmount, TestDraftLinesOpen: the ADJUSTMENT line of the baseline is shown and never typed (no dims to type on).
    expect(updateDraft(f.services, p).ok).toBe(true);
    const copied = versionView(f.services, p, draft.id)!;
    const adjustment = copied.rows.find((candidate) => candidate.total === 5000)!;
    expect(adjustment.dims).toBeUndefined();
    expect(copied.rows.find((candidate) => candidate.dims?.item === design.id)!.cells[copied.months.findIndex((month) => month.month === dec)]).toBe(15000);
    // TestStructureLines ("Dec: the category holds it, closed"), TestLevelLinesBeside: an amount on the level closes the month of the activity, and the reverse.
    expect(typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '' }])).toMatchObject({ kind: 'written', deleted: 1 });
    expect(typeDraft(f.services, p, [{ dims: { type: 'MANAGED', category, line: f.x1.id, item: '' }, month: dec, typed: '500' }])).toMatchObject({ kind: 'written', written: 1 });
    const closed = typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '10' }]);
    expect(closed).toMatchObject({ kind: 'refused' });
    expect(closed.kind === 'refused' && closed.message).toContain('This month of the line takes no amount: the draft holds one at another level');
    // TestMonthFlags: a column of several months takes nothing.
    expect(typeDraft(f.services, p, [{ dims: dims(), month: null, typed: '10' }])).toMatchObject({ kind: 'refused' });
    // An approved version shows its lines only: nothing to type.
    expect(applyRevision(f.services, p, { approvedBy: 'Lea' }).ok).toBe(true);
    expect(versionView(f.services, p, draft.id)).toMatchObject({ editable: false });
  });
});

describe('Apply Revision, Discard Revision, the versions read (F-PLN-20..22, F-BUD-34, R-PLN-36, R-PLN-39, R-PLN-40, R-BUD-84)', () => {
  it('F-PLN-20, F-BUD-35, R-BUD-80, R-BUD-83, C-BUD-35: the draft comes in force, approved by someone; the version in force is superseded; an approved version is read-only', () => {
    expect(applyQuestionOf(f.services, p)).toEqual({ ok: false, message: 'No revision is open for this project.' });
    startRevision(f.services, p, 'forecast');
    expect(applyQuestionOf(f.services, p)).toEqual({ ok: true, version: 1, replaced: 0, lines: 3, approver: 'Ana', text: 'Draft v1 comes in force: the first baseline of the project. 3 line(s).' });
    expect(applyRevision(f.services, p, { approvedBy: ' ' })).toEqual({ ok: false, message: 'State who approves this revision.' });
    const before = history();
    expect(applyRevision(f.services, p, { approvedBy: ' Lea ', reference: 'ECR-7', comments: 'First' })).toEqual({ ok: true, version: 1, text: 'Baseline v1 approved. It is now read-only: start a revision to change it again.' });
    expect(history()).toBe(before + 1);
    expect(versions()).toMatchObject([{ version: 1, status: 'CURRENT', approvedBy: 'Lea', appliedOn: '2026-11-10T10:00:00.000Z', changeReference: 'ECR-7', comments: 'First' }]);
    expect(typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '200' }])).toEqual({ kind: 'refused', message: `Baseline v1 is approved: it is read-only.\n\n${HINT}` });
    expect(baselineCellText(f.services, p, 0, true)).toContain('This baseline amount is frozen');
    // The next revision: version 1 stays in force until it is applied.
    expect(startQuestionOf(f.services, p)).toMatchObject({
      ok: true, version: 2,
      text: 'Start a revision of version 1: the draft v2 takes the forecast of today (every activity and adjustment, month by month, the not dated included) or starts blank (its amounts typed in the Budget). Version 1 stays in force until the revision is applied.',
    });
    f.ws.store.tx({ label: 'Cost' }, (w) => { w.update('activity', design.id, { forecastedTotalCost: 16025 }); });
    startRevision(f.services, p, 'forecast');
    expect(versions().map((rec) => rec.status)).toEqual(['CURRENT', 'DRAFT']);
    expect(applyQuestionOf(f.services, p)).toMatchObject({ replaced: 1, text: 'Draft v2 comes in force; version 1 is superseded. 3 line(s).' });
    // R-BUD-83, C-BUD-35: the approval trace of the version superseded is completed when a migration left it incomplete
    // (approved when it was opened, by "Unknown"); a complete one is kept.
    const first = versions()[0]!;
    f.ws.store.tx({ label: 'Migrated' }, (w) => { w.update('baselineVersion', first.id, { approvedBy: '', appliedOn: null }); });
    applyRevision(f.services, p, { approvedBy: 'Lea' });
    expect(versions().map((rec) => rec.status)).toEqual(['SUPERSEDED', 'CURRENT']);
    expect(versions()[0]).toMatchObject({ approvedBy: 'Unknown', appliedOn: first.createdOn, changeReference: 'ECR-7' });
    expect(first.createdOn).toBeTruthy();
    expect(versionList(f.services, p)).toMatchObject([
      { number: 2, state: 'current', stateLabel: 'CURRENT', lines: 3, typed: 0, total: 25025, approvedBy: 'Lea' }, { number: 1, state: 'superseded', stateLabel: 'SUPERSEDED', lines: 3, total: 24000, reference: 'ECR-7', approvedBy: 'Unknown' },
    ]);
  });

  it('F-PLN-20, F-BUD-36, R-PLN-39, R-BUD-83: Discard Revision deletes the draft and its lines, counted with the amounts typed by hand LOST; the version in force is not touched', () => {
    expect(discardQuestionOf(f.services, p)).toEqual({ ok: false, message: 'No revision is open for this project.' });
    startRevision(f.services, p, 'forecast');
    applyRevision(f.services, p, { approvedBy: 'Lea' });
    startRevision(f.services, p, 'blank');
    typeDraft(f.services, p, [{ dims: dims(), month: dec, typed: '175.5' }]);
    expect(discardQuestionOf(f.services, p)).toEqual({
      ok: true, version: 2, lost: 1, text: 'Discard the open revision, draft v2?\n\nIts 1 line(s) are deleted; the version in force is not touched.\n\nLOST: the 1 amount(s) typed by hand in the draft (total 175.50 USD).',
    });
    const before = history();
    expect(discardRevision(f.services, p)).toEqual({ ok: true, version: 2, lines: 1, text: 'Revision discarded.' });
    expect(history()).toBe(before + 1);
    expect(versions()).toMatchObject([{ version: 1, status: 'CURRENT' }]);
    expect(baseline()).toHaveLength(3);
    // The number of a discarded draft is given again only when no later one exists.
    expect(startQuestionOf(f.services, p)).toMatchObject({ version: 2 });
  });

  it('F-PLN-22, F-BUD-37, R-PLN-40, R-BUD-84: two versions compared item by item; a version consulted read-only; C-BUD-34 the version asked by its number', () => {
    expect(compareVersions(f.services, p)).toEqual({ ok: false, message: 'This project has no baseline yet.\nStart Revision will create its first version.' });
    startRevision(f.services, p, 'forecast');
    expect(compareVersions(f.services, p)).toEqual({ ok: false, message: 'This project has only one baseline version (v1): there is nothing to compare.\nStart Revision opens a revision, which will create the next version.' });
    applyRevision(f.services, p, { approvedBy: 'Lea' });
    f.ws.store.tx({ label: 'Cost' }, (w) => { w.update('activity', design.id, { forecastedTotalCost: 16025 }); });
    startRevision(f.services, p, 'forecast');
    const compared = compareVersions(f.services, p);
    expect(compared.ok && compared.value).toMatchObject({
      previous: 1, current: 2, variance: 1025, currency: 'USD',
      lines: [{ label: 'P/N 0332417130 / MANAGED / OTHER / 0332417130 - CR / CRAM Created', previous: 15000, current: 16025, change: 'VER_CHANGED', changeLabel: 'CHANGED' }],
      summary: 'Project P-100 -- version 1 to 2\n1 item(s) changed, total variance 10.25\n\nCHANGED P/N 0332417130 / MANAGED / OTHER / 0332417130 - CR / CRAM Created : 150.00 -> 160.25 (+10.25)\n\n\nNot dated (included above): v1 40.00, v2 40.00.',
    });
    expect(compareVersions(f.services, p, { previous: 2, current: 1 })).toMatchObject({ ok: true, value: { previous: 2, current: 1, variance: -1025 } });
    expect(compareVersions(f.services, p, { previous: 1, current: 9 })).toEqual({ ok: false, message: 'This project has no baseline version 9.' });
    const view = versionView(f.services, p, versionList(f.services, p)[0]!.id)!;
    expect(view).toMatchObject({ title: 'Baseline v2 (Draft) - read-only', number: 2, months: [{ month: dec, label: 'Dec 2026' }], totals: { cells: [21025], notDated: 4000, total: 25025 } });
    expect(view.rows.map((line) => [line.label, line.cells[0], line.notDated, line.total])).toEqual([
      ['ADJUSTMENT / MANAGED', 5000, null, 5000],
      // The open draft offers the line of each level in use beside the activities (R-PLN-38, LevelLines).
      ['P/N 0332417130 / MANAGED / OTHER', null, null, 0], ['P/N 0332417130 / MANAGED / OTHER / 0332417130 - CR / CRAM Created', 16025, null, 16025],
      ['P/N 0332417131 / MANAGED / OTHER', null, null, 0], ['P/N 0332417131 / MANAGED / OTHER / 0332417131 - 5012 Approval', null, 4000, 4000],
    ]);
    expect(versionByNumber(f.services, p, '0x')).toEqual({ ok: false, message: 'A baseline version is a whole number from 1 to 9999.' });
    expect(versionByNumber(f.services, p, '7')).toEqual({ ok: false, message: 'This project has no baseline version 7.' });
    expect(versionByNumber(f.services, p, '')).toMatchObject({ ok: true, version: { number: 2, state: 'draft' } });
    expect(versionByNumber(f.services, p, '1')).toMatchObject({ ok: true, version: { number: 1, state: 'current' } });
  });

  it('a pack without versions answers that it keeps none', async () => {
    // The generic pack keeps versions of its plan: the same pack without its table of versions keeps none.
    const { revisions: _revisions, ...planning } = GENERIC_PACK.features!.planning as Record<string, unknown>;
    const generic = await genericBudget({ ...GENERIC_PACK, features: { ...GENERIC_PACK.features, planning } });
    expect(startRevision(generic.services, 'x', 'blank').ok).toBe(false);
    expect(versionList(generic.services, 'x')).toEqual([]);
  });
});
