// Oracles of the baseline versions (Dom_Baseline, Dom_BaselineEdit): the
// snapshot of the computed scenario, the plan of an update, Compare Versions,
// the draft typed by hand. Tst_Budget (TestCompare, TestSnapshot*), Tst_BaselineEdit.
import { describe, expect, it } from 'vitest';
import { MAX_REPORT_LENGTH, accumulate, changeOf, compareItemLabel, compareSummary, compareTotals, notDatedNote, type Totals } from '../../../src/domain/budget-versions/compare';
import { cellProblem, countDraft, discardQuestion, doubleClickText, draftProblem, levelLines, pasteProblem, twinRows, updateQuestion, versionChoice } from '../../../src/domain/budget-versions/draft';
import { sayVersionInEnglish, type SayVersion } from '../../../src/domain/budget-versions/messages';
import { cancelledActuals, planSnapshot, recycle, snapshotKey, snapshotReport, snapshotRow, type SnapshotRules, type SnapshotSource } from '../../../src/domain/budget-versions/snapshot';
import type { MonthKey } from '../../../src/domain/util/dates';
import { formatCents, type Cents } from '../../../src/domain/util/money';
import { fillTemplate } from '../../../src/domain/util/text';
import { versionLabels } from '../../../src/packs/tracker/features/budget-versions';

const RULES: SnapshotRules = { type: 'type', category: 'category', adjustment: 'ADJUSTMENT', line: 'line', item: 'item' };
const VOCABULARY = { snapshot: 'BASELINE', computed: 'FORECAST', actual: 'ACTUAL' };
const english = sayVersionInEnglish(VOCABULARY);
/** The texts as the Tracker pack words them. */
const say: SayVersion = (code, params = {}) => {
  const label = versionLabels[`versions.${code}`];
  return label === undefined ? english(code, params) : fillTemplate(label, { ...VOCABULARY, ...params });
};
const money = (code: string) => (cents: Cents): string => `${formatCents(cents, { group: ',' })} ${code}`;
const c = (units: number): Cents => Math.round(units * 100);
const jan = '2027-01' as MonthKey;
const feb = '2027-02' as MonthKey;
const forecast = (category: string, item: string, month: MonthKey | null, units: number, type = 'MANAGED'): SnapshotSource => ({ nature: 'computed', dims: { type, category, line: '', item }, month, amount: c(units) });
const actual = (type: string, category: string, item: string, line: string, month: MonthKey, units: number): SnapshotSource => ({ nature: 'actual', dims: { type, category, line, item }, month, amount: c(units) });

describe('Compare Versions (R-PLN-40, R-BUD-84, Tst_Budget.TestCompare)', () => {
  const previous: Totals = new Map();
  const latest: Totals = new Map();
  accumulate(previous, 'a', c(60)); accumulate(previous, 'a', c(40)); accumulate(previous, 'b', c(50)); accumulate(previous, 'd', c(5));
  accumulate(latest, 'a', c(120)); accumulate(latest, 'c', c(10)); accumulate(latest, 'd', c(5));

  it('R-PLN-40: the unchanged items are left out; what only the older version had comes last', () => {
    const lines = compareTotals(previous, latest);
    expect(lines.map((line) => [line.key, changeOf(line)])).toEqual([['a', 'VER_CHANGED'], ['c', 'VER_ADDED'], ['b', 'VER_REMOVED']]);
    expect(compareSummary(say, 'P1', 1, 2, lines)).toBe(
      'Project P1 -- version 1 to 2\n3 item(s) changed, total variance -20.00\n\nCHANGED a : 100.00 -> 120.00 (+20.00)\nADDED c : 0.00 -> 10.00 (+10.00)\nREMOVED b : 50.00 -> 0.00 (-50.00)\n');
    expect(compareSummary(say, 'P1', 1, 2, [])).toBe('No difference between versions 1 and 2 of project P1.');
  });

  it('R-BUD-84 (V-236): the label of an item, the line first; the order of the grid, an item without sort text last', () => {
    expect(compareItemLabel('P/N 123', 'MANAGED', 'TOOLING', '')).toBe('P/N 123 / MANAGED / TOOLING');
    expect(compareItemLabel('ADJUSTMENT', 'MANAGED', '', '')).toBe('ADJUSTMENT / MANAGED');
    expect(compareTotals(previous, latest, undefined, new Map([['a', '2'], ['c', '1']])).map((line) => line.key)).toEqual(['c', 'a', 'b']);
  });

  it('C-PLN-28: the report stops before 900 characters and counts the items left', () => {
    const before: Totals = new Map();
    const after: Totals = new Map();
    for (let i = 0; i < 60; i++) accumulate(after, `Item number ${String(i).padStart(2, '0')}`, c(1000 + i));
    const report = compareSummary(say, 'P1', 3, 4, compareTotals(before, after));
    const shown = report.split('\n').filter((line) => line.startsWith('ADDED')).length;
    expect(report.endsWith(`... and ${60 - shown} other item(s).\n`)).toBe(true);
    expect(report.length - `... and ${60 - shown} other item(s).\n`.length).toBeLessThanOrEqual(MAX_REPORT_LENGTH);
    expect(shown).toBeGreaterThan(5);
  });

  it('R-BUD-84 (V-232): what is not dated in each version is said apart', () => {
    expect(notDatedNote(say, 1, 2, c(300), 0)).toBe('Not dated (included above): v1 300.00, v2 0.00.');
    expect(notDatedNote(say, 1, 2, 0, 0)).toBe('');
  });
});

describe('the snapshot of the computed scenario (R-PLN-37, R-BUD-81, Tst_Budget.TestSnapshot*)', () => {
  it('R-PLN-37: an item month gives a row; 0 at the cent, the actual and an adjustment without month give none (TestSnapshot, TestSnapshotNotDated)', () => {
    const row = snapshotRow(RULES, { ...forecast('TOOLING', 'abc', jan, 0), amount: 123457 })!;
    expect(row).toEqual({ dims: { type: 'MANAGED', category: 'TOOLING', line: '', item: 'abc' }, month: jan, amount: 123457, derived: true });
    expect(snapshotKey(RULES, row)).toBe('A|abc|2027-01');
    const notDated = snapshotRow(RULES, forecast('TOOLING', 'abc', null, 300))!;
    expect(notDated.month).toBeNull();
    expect(notDated.amount).toBe(c(300));
    expect(snapshotKey(RULES, notDated)).toBe('A|abc|not dated');
    expect(snapshotRow(RULES, forecast('TOOLING', 'abc', jan, 0))).toBeNull();
    expect(snapshotRow(RULES, forecast('TOOLING', 'abc', null, 0))).toBeNull();
    expect(snapshotRow(RULES, actual('MANAGED', 'TOOLING', 'abc', '', jan, 10))).toBeNull();
    const adjustment = snapshotRow(RULES, { nature: 'computed', dims: { type: 'CAPITAL', category: 'ADJUSTMENT', line: '', item: '' }, month: jan, amount: c(-250) })!;
    expect(adjustment.dims).toEqual({ type: 'CAPITAL', category: 'ADJUSTMENT', line: '', item: '' });
    expect(snapshotKey(RULES, adjustment)).toBe('J|CAPITAL|2027-01');
    // An adjustment of a subtotal is taken under its type, in the reserved category, on no line.
    expect(snapshotRow(RULES, { nature: 'computed', dims: { type: 'MANAGED', category: 'TOOLING', line: 'PN1', item: '' }, month: jan, amount: c(7), adjustment: true })!.dims)
      .toEqual({ type: 'MANAGED', category: 'ADJUSTMENT', line: '', item: '' });
    expect(snapshotRow(RULES, { nature: 'computed', dims: { type: 'CAPITAL', category: 'ADJUSTMENT', line: '', item: '' }, month: null, amount: c(5) })).toBeNull();
    expect(snapshotRow(RULES, forecast('TOOLING', '', jan, 10))).toBeNull();
  });

  it('R-BUD-81: the report of Start Revision and of Update Draft (TestSnapshot, TestSnapshotCancelled)', () => {
    const cad = money('CAD');
    const none = { notDated: 0, notDatedItems: 0, cancelled: 0, cancelledItems: 0 };
    expect(snapshotReport(say, cad, 2, false, { lines: 12, total: c(4500.5), ...none })).toBe(
      'Baseline v2 opened as a draft, a copy of the forecast of today: 12 line(s), total 4,500.50 CAD.\n\nApply Revision approves the draft; the versions already approved do not change.');
    expect(snapshotReport(say, cad, 2, true, { lines: 12, total: c(4500.5), ...none, notDated: c(300), notDatedItems: 2 }, 'NOT COUNTED (no rate): P/N 1 - Design (EUR)')).toBe(
      'Draft v2 updated from the forecast of today: 12 line(s), total 4,500.50 CAD.\n\nNot dated, included: 300.00 CAD on 2 activity(ies) without a month (the Not dated column of the Budget).'
      + '\n\nNOT COUNTED (no rate): P/N 1 - Design (EUR).\n\nApply Revision approves the draft; the versions already approved do not change.');
    expect(snapshotReport(say, cad, 4, false, { lines: 9, total: c(1000), ...none, cancelled: c(220.26), cancelledItems: 2 })).toContain(
      'Actuals of cancelled activities, included: 220.26 CAD on 2 activity(ies) (spent: the Variance counts them in the EAC).');
  });

  it('R-PLN-37: a draft is updated in place: rewritten, added, removed; the table keeps its size (TestSnapshotPlan)', () => {
    const same = snapshotRow(RULES, forecast('TOOLING', 'a', jan, 100))!;
    const moved = snapshotRow(RULES, forecast('TOOLING', 'b', jan, 70))!;
    const typed = { dims: { type: 'MANAGED', category: 'TOOLING', line: 'PN', item: '' }, month: jan, amount: c(70), derived: false };
    expect(snapshotKey(RULES, typed)).toBe('');
    const stored = [{ id: '10', row: same }, { id: '11', row: moved }, { id: '12', row: typed }];
    const targets = [snapshotRow(RULES, forecast('TOOLING', 'a', jan, 100))!, snapshotRow(RULES, forecast('TOOLING', 'b', jan, 90))!, snapshotRow(RULES, forecast('TOOLING', 'b', feb, 30))!];
    const plan = planSnapshot(RULES, stored, targets);
    expect(plan.updates.map((update) => update.id)).toEqual(['11']);
    expect(plan.additions).toHaveLength(1);
    expect(plan.removals).toEqual(['12']);
    const recycled = recycle(plan);
    expect(recycled.updates.map((update) => update.id)).toEqual(['11', '12']);
    expect(recycled.additions.length + recycled.removals.length).toBe(0);
    // A row typed by hand on an item is taken again from the forecast (its source changes).
    expect(planSnapshot(RULES, [{ id: '20', row: { ...same, derived: false } }], [same]).updates.map((update) => update.id)).toEqual(['20']);
  });

  it('R-BUD-81 (V-253): what the cancelled items already cost is taken, added up by item and month (TestSnapshotCancelled)', () => {
    const cancelled = new Set(['c1', 'k2']);
    const actuals = [
      actual('MANAGED', 'TOOLING', 'c1', '', jan, 100.01), actual('MANAGED', 'TOOLING', 'c1', '', jan, 50.25), actual('MANAGED', 'TOOLING', 'c1', '', feb, 30),
      actual('MANAGED', 'TOOLING', '', 'PN', jan, 999), actual('CAPITAL', 'TESTING', 'k2', '', feb, 40), actual('MANAGED', 'TOOLING', 'o3', '', jan, 70),
    ];
    const taken = cancelledActuals(RULES, actuals, (item) => cancelled.has(item));
    expect(taken.map((source) => [source.dims.item, source.month, source.amount])).toEqual([['c1', jan, 15026], ['c1', feb, 3000], ['k2', feb, 4000]]);
    const row = snapshotRow(RULES, taken[0]!)!;
    expect(row).toMatchObject({ month: jan, amount: 15026, derived: true });
    expect(snapshotKey(RULES, row)).toBe('A|c1|2027-01');
    expect(snapshotRow(RULES, taken[2]!)!.dims).toMatchObject({ type: 'CAPITAL', category: 'TESTING' });
    expect(cancelledActuals(RULES, actuals, () => false)).toHaveLength(0);
  });
});

describe('the draft typed by hand (R-PLN-38, R-PLN-39, R-BUD-82, R-BUD-83, Tst_BaselineEdit)', () => {
  const usd = money('USD');
  const chosen = 'A chosen baseline version is on display, read-only.\nClear Baseline Version in Budget Filters... to work on the active version.';
  const hint = 'Budget > Baseline > Start Revision opens a draft, blank or a copy of the forecast of today: its amounts are typed in the BASELINE rows of the Budget, then Apply Revision approves it.';

  it('R-BUD-82: only the open revision takes amounts (Tst_BaselineEdit.TestDraftProblem)', () => {
    expect(draftProblem(say, 3, 2, 0, chosen)).toBe('');
    expect(draftProblem(say, 0, 2, 0, chosen)).toBe(`Baseline v2 is approved: it is read-only.\n\n${hint}`);
    expect(draftProblem(say, 0, 0, 0, chosen)).toBe(`This project has no baseline revision open.\n\n${hint}`);
    expect(draftProblem(say, 3, 2, 1, chosen)).toBe(`${chosen}\n\nDraft v3 is typed there, on its BASELINE rows.`);
    expect(draftProblem(say, 0, 2, 1, chosen)).toBe(`${chosen}\n\n${hint}`);
  });

  it('R-BUD-82: the controls of a cell of the draft, in their order (Tst_BaselineEdit.TestCellProblem)', () => {
    const cell = { entryRow: true, adjustmentLine: false, monthColumn: true, editable: true, typed: '120.50' };
    expect(cellProblem(cell)).toBeNull();
    expect(cellProblem({ ...cell, typed: '' })).toBeNull();
    expect(cellProblem({ ...cell, typed: 0 })).toBeNull();
    expect(cellProblem({ ...cell, entryRow: false, adjustmentLine: true, monthColumn: false, editable: false, typed: 'x' })).toBe('VER_SUBTOTAL');
    expect(cellProblem({ ...cell, adjustmentLine: true, monthColumn: false, typed: 'x' })).toBe('VER_ADJUSTMENT_LINE');
    expect(cellProblem({ ...cell, monthColumn: false, editable: false, typed: 'x' })).toBe('VER_MONTHLY');
    expect(cellProblem({ ...cell, editable: false, typed: 'x' })).toBe('VER_HELD');
    expect(cellProblem({ ...cell, typed: 'abc' })).toBe('VER_NUMERIC');
    expect(say('VER_SUBTOTAL')).toBe('This row adds up the baseline rows below it and holds no amount of its own.\n\nType the amounts on the lines of the draft.');
    expect(say('VER_NUMERIC')).toBe('Budget amounts must be numeric.');
  });

  it('R-BUD-82: a paste is written whole or not at all (Tst_BaselineEdit.TestPaste)', () => {
    expect(pasteProblem(say, 0, true, 'x')).toBe('');
    expect(pasteProblem(say, 2, false, '')).toBe('');
    expect(pasteProblem(say, 2, true, 'x')).toBe('Nothing was written.\n\nThis paste changes the baseline draft and other rows (FORECAST, ACTUAL, a total).\n\nPaste the baseline on its rows alone, then the rest.');
    expect(pasteProblem(say, 2, false, 'Mar 2027, P/N 1: Budget amounts must be numeric.')).toBe('Nothing was written.\n\nMar 2027, P/N 1: Budget amounts must be numeric.');
  });

  it('F-BUD-33: a double click says how the draft is typed, else that the amount is frozen (DoubleClickText)', () => {
    expect(doubleClickText(say, 2, true, true)).toBe('This line belongs to the open revision, draft v2.\n\nType the amount of a month in its cell (blank deletes it), or paste a row of months. Apply Revision approves the draft.');
    expect(doubleClickText(say, 2, true, false)).toBe('This row of draft v2 is not typed.\n\nType the amounts on the lines of the draft.');
    expect(doubleClickText(say, 0, false, true)).toContain('This baseline amount is frozen');
  });

  it('R-PLN-39, C-PLN-27: what replacing or discarding a draft loses is counted and said (Tst_BaselineEdit.TestCountDraft, TestQuestions, TestDiscardQuestion)', () => {
    expect(countDraft([{ amount: c(60), typed: true }, { amount: c(500), typed: false }, { amount: c(40.25), typed: true }])).toEqual({ lines: 3, typed: 2, typedTotal: c(100.25) });
    expect(updateQuestion(say, usd, 2, 12, 3, c(1500))).toBe(
      'Replace the amounts of draft v2 with the forecast of today?\n\nEvery line of the draft is taken again from the activities and the adjustments. Its 12 line(s) are replaced. '
      + '\n\nLOST: the 3 amount(s) typed by hand in the draft (total 1,500.00 USD) are replaced by the forecast or removed.\n\nThe versions already approved do not change.');
    expect(updateQuestion(say, usd, 2)).toBe(
      'Replace the amounts of draft v2 with the forecast of today?\n\nEvery line of the draft is taken again from the activities and the adjustments. The versions already approved do not change.');
    expect(discardQuestion(say, usd, 2, 12, 3, c(1500))).toBe(
      'Discard the open revision, draft v2?\n\nIts 12 line(s) are deleted; the version in force is not touched.\n\nLOST: the 3 amount(s) typed by hand in the draft (total 1,500.00 USD).');
    expect(discardQuestion(say, usd, 2, 12, 0, 0)).toBe('Discard the open revision, draft v2?\n\nIts 12 line(s) are deleted; the version in force is not touched.');
  });

  it('R-BUD-82: the rows of one line and month: the first is kept, the others deleted (Tst_BaselineEdit.TestTwinRows)', () => {
    const rows = [{ id: 'r1', key: 'k', item: 'a' }, { id: 'r2', key: 'other', item: 'a' }, { id: 'r3', key: 'k', item: 'B' }, { id: 'r4', key: 'k', item: 'b' }];
    expect(twinRows(rows, 'k')).toEqual({ keep: 'r1', remove: ['r3', 'r4'], itemsDiffer: true });
    expect(twinRows(rows, 'other')).toEqual({ keep: 'r2', remove: [], itemsDiffer: false });
    expect(twinRows(rows, 'none')).toEqual({ keep: undefined, remove: [], itemsDiffer: false });
  });

  it('R-PLN-38 (Tst_BaselineEdit.TestLevelLines, V-273): the lines of the levels: a category of each line and type, a type of the project; none without a type', () => {
    // LevelEntries: a forecast of PN1 / ENGINEERING, an actual of Project level / ENGINEERING, the lines of three activities of PN1 (two categories).
    const entries = [
      { line: 'PN1', values: ['MANAGED', 'ENGINEERING'] }, { line: '', values: ['MANAGED', 'ENGINEERING'] },
      { line: 'PN1', values: ['MANAGED', 'ENGINEERING'] }, { line: 'PN1', values: ['managed', 'engineering'] }, { line: 'PN1', values: ['MANAGED', 'TOOLING'] },
    ];
    const lines = levelLines(entries);
    // "two categories of PN1, one of Project level, its budget type"
    expect(lines).toHaveLength(4);
    expect(lines.filter((line) => line.line === 'PN1').map((line) => line.values[1])).toEqual(['ENGINEERING', 'TOOLING']);
    expect(lines.filter((line) => line.line === '')).toEqual([{ line: '', values: ['MANAGED', ''] }, { line: '', values: ['MANAGED', 'ENGINEERING'] }]);
    // A PN Level amount without a category is no level of entries; no type, no line; nothing gives nothing.
    expect(levelLines([{ line: 'PN1', values: ['MANAGED', ''] }])).toEqual([]);
    expect(levelLines([{ line: '', values: ['', 'TOOLING'] }])).toEqual([]);
    expect(levelLines([])).toEqual([]);
    // One value dimension (a pack without types): the category of the project.
    expect(levelLines([{ line: '', values: ['SERVICES'] }])).toEqual([{ line: '', values: ['SERVICES'] }]);
  });

  it('C-BUD-34: a version is asked for by a whole number from 1 to 9999; blank is the active one', () => {
    expect(versionChoice('')).toEqual({ version: 0 });
    expect(versionChoice(' 12 ')).toEqual({ version: 12 });
    expect(versionChoice('9999')).toEqual({ version: 9999 });
    expect(versionChoice('10000')).toEqual({ problem: 'VER_VERSION_RANGE' });
    expect(versionChoice('1.5')).toEqual({ problem: 'VER_VERSION_RANGE' });
    expect(versionChoice('-1')).toEqual({ problem: 'VER_VERSION_RANGE' });
  });
});
