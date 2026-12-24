// The adjustments of totals on a Tracker workspace: the three tiers end to
// end (Bmx_Adjust, Bmx_GroupAdjust, Bud_Adjustments), one entry of the
// history per gesture, the grid that counts them, the drift and "recalculate".
import { beforeEach, describe, expect, it } from 'vitest';
import { lineFacts, saveSubtotal, subtotalQuestion, type SubtotalCell } from '../../../src/application/budget-adjust/group';
import { adjustmentList, offTargetMarks, offTargetNoticeOf, recalculate, recalculateAll } from '../../../src/application/budget-adjust/overview';
import { editQuestion, removeTotal, saveEdit, saveTotal, totalQuestion, totalRecordAt, type TotalCell } from '../../../src/application/budget-adjust/total';
import { isAdjustmentRec } from '../../../src/application/budget/adjustments';
import { budgetContext } from '../../../src/application/budget/context';
import { saveEntry } from '../../../src/application/budget/entries';
import { budgetGrid, cellState, type GridRow } from '../../../src/application/budget/grid';
import type { AdjNode } from '../../../src/domain/budget-adjust/group';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, M, type BudgetFixture } from '../budget/support';

let f: BudgetFixture;
const nov = M(2026, 11);
const dec = M(2026, 12);
beforeEach(async () => { f = await budgetFixture('2026-11-10'); });

const adjustments = (): Rec[] => f.entries().filter((rec) => rec.sourceType === 'ADJUSTMENT');
const history = (): number => f.ws.store.undoStack().length;
const total = (month: typeof nov | null, typed: unknown, filter = 'ALL'): TotalCell => ({ project: f.project.id, month, filter, typed });
const node = (role: AdjNode['role'], line: string, type = '', category = '', nature: AdjNode['nature'] = 'actual', typeDepth?: boolean): AdjNode => ({ nature, role, line, type, category, typeDepth });
const cell = (at: AdjNode, month: typeof nov | null, typed: unknown, more: Partial<SubtotalCell> = {}): SubtotalCell => ({ project: f.project.id, node: at, path: 'row', month, filter: 'ALL', typed, ...more });
const actual = (month: typeof nov, amount: unknown, dims: Record<string, string>): void => {
  expect(saveEntry(f.services, f.step(month, amount, dims), { label: 'Entry' }).kind).toBe('written');
};
const message = (outcome: { kind: string; message?: string; note?: string }): string => outcome.message ?? outcome.note ?? '';
const grid = (scenarios: string[]): GridRow[] => budgetGrid(f.services, { project: f.project.id, scenarios, from: nov, to: M(2027, 12), detailed: 3, total: true })!.rows;
const cellOf = (row: GridRow, index: number): number | null => row.amounts.cells[index] ?? null;
/** An activity of 150.00 that falls whole in Dec 2026. */
const design = (): Rec => f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });

describe('tier 1: the total of the computed scenario typed for a month (F-BUD-26..28, R-BUD-47..52)', () => {
  it('F-BUD-26, R-BUD-50: a total typed under ALL offers the type, writes the difference with its reason, as one gesture', () => {
    design();
    const before = history();
    const asked = totalQuestion(f.services, total(dec, '200'));
    expect(asked.kind).toBe('ask');
    if (asked.kind !== 'ask') return;
    expect(asked.window).toMatchObject({ title: 'Forecast Total - Dec 2026', types: ['MANAGED', 'CAPITAL'], type: 'MANAGED', removing: false, asksReason: true, okCaption: 'Save adjustment', typeLabel: 'Budget Type of the adjustment' });
    expect(asked.window.notes).toEqual([
      'Typed into the total of both budget types (Budget Type ALL) of Dec 2026.',
      'Amount typed: 200.00 USD.',
      'If MANAGED is chosen: the total computed without it is 150.00 USD; the adjustment holds the difference, 50.00 USD.',
      'If CAPITAL is chosen: the total computed without it is 150.00 USD; the adjustment holds the difference, 50.00 USD.',
    ]);
    expect(message(saveTotal(f.services, total(dec, '200'), { type: 'MANAGED', reason: ' ' }))).toBe('Give the reason of the adjustment.');
    expect(saveTotal(f.services, total(dec, '200'), { type: 'MANAGED', reason: 'Quote received' })).toEqual({ kind: 'done', changed: true });
    expect(history()).toBe(before + 1);
    expect(adjustments()).toHaveLength(1);
    expect(adjustments()[0]).toMatchObject({
      entryType: 'FORECAST', budgetType: 'MANAGED', expenseCategory: 'ADJUSTMENT', periodMonth: dec, amount: 5000, targetAmount: 20000, sourceReference: 'ALL', comments: 'Quote received', sourceType: 'ADJUSTMENT', updatedBy: 'Ana',
    });
    // The grid counts it: the total shown is the total typed; its ADJUSTMENT line comes last under its type.
    const rows = grid(['FORECAST']);
    expect(cellOf(rows[0]!, 1)).toBe(20000);
    expect(rows.map((row) => row.label)).toContain('ADJUSTMENT');
    f.ws.store.undo();
    expect(adjustments()).toHaveLength(0);
  });

  it('R-BUD-47 (Tst_BudgetAdjust.TestWhatIsAnAdjustment, TestCategory): the source tells an adjustment, case aside; its category is reserved: never typed on an entry, shown last', () => {
    const ctx = budgetContext(f.services)!;
    expect(isAdjustmentRec(ctx, { sourceType: ' adjustment ' })).toBe(true);
    expect(isAdjustmentRec(ctx, { sourceType: 'DERIVED' })).toBe(false);
    expect(isAdjustmentRec(ctx, { sourceType: null })).toBe(false);
    // "an ACTUAL entry may not take it"; "the lists keep seven categories", the reserved one last.
    expect(saveEntry(f.services, f.step(nov, '10', { type: 'MANAGED', category: 'ADJUSTMENT' }), { label: 'Entry' }).kind).toBe('refused');
    const categories = ctx.lists.values('EXPENSE_CATEGORY');
    expect(categories.filter((category) => !category.roles.includes('reserved'))).toHaveLength(7);
    expect(categories[categories.length - 1]).toMatchObject({ value: 'ADJUSTMENT', roles: ['reserved'] });
    expect(ctx.options.tree?.lastRole).toBe('reserved');
  });

  it('R-BUD-48, R-BUD-50: typed again it changes; its computed total removes it; a blank without one removes nothing', () => {
    design();
    expect(message(totalQuestion(f.services, total(dec, '')))).toBe('Dec 2026 has no adjustment to remove: its total is the one computed from the activities.');
    expect(message(totalQuestion(f.services, total(dec, '150')))).toBe('150.00 USD is the total computed for Dec 2026: no adjustment is needed.');
    saveTotal(f.services, total(dec, '200'), { type: 'MANAGED', reason: 'Quote' });
    // Under ALL again: the adjustment of scope ALL is the one changed, its type fixed.
    const again = totalQuestion(f.services, total(dec, '210'));
    expect(again.kind === 'ask' && again.window.types).toEqual([]);
    expect(again.kind === 'ask' && again.window.notes).toEqual([
      'Typed into the total of both budget types (Budget Type ALL) of Dec 2026.', 'Amount typed: 210.00 USD.',
      'The adjustment of the total of both budget types in this month is of MANAGED: it is the one changed (one per month).',
      'MANAGED adjustment: the total computed without it is 150.00 USD; the adjustment holds the difference, 60.00 USD.',
      'Now: 50.00 USD, MANAGED, by Ana on 2026-11-10, typed into the total of both budget types -- Quote',
    ]);
    saveTotal(f.services, total(dec, '210'), { reason: 'Quote revised' });
    expect(adjustments()).toHaveLength(1);
    expect(adjustments()[0]).toMatchObject({ amount: 6000, targetAmount: 21000, comments: 'Quote revised' });
    // Under CAPITAL nothing was typed: nothing to remove there.
    expect(message(totalQuestion(f.services, total(dec, '', 'CAPITAL')))).toBe('Dec 2026 has no adjustment to remove: its total is the one computed from the activities.');
    const removing = totalQuestion(f.services, total(dec, '150'));
    expect(removing.kind === 'ask' && removing.window).toMatchObject({ removing: true, asksReason: false, okCaption: 'Remove adjustment' });
    expect(saveTotal(f.services, total(dec, '150'), {})).toEqual({ kind: 'done', changed: true });
    expect(adjustments()).toHaveLength(0);
  });

  it('R-BUD-50: the controls in their order: one month, numeric, the currency of the project', () => {
    design();
    expect(message(totalQuestion(f.services, total(null, '200')))).toBe('Type the total of one month: this column adds up several months (a year, Before, After or Not dated).\n\nShow the month (Detailed Months, From / To) to type its total.');
    expect(message(totalQuestion(f.services, total(dec, 'abc')))).toBe('Budget amounts must be numeric.');
    expect(message(totalQuestion(f.services, { ...total(dec, '200'), open: false }))).toBe(
      'The FORECAST total takes a month typed in the FORECAST, FORECAST + ACTUAL or ALL view, in the currency of the project, on a tracker open for writing.');
  });

  it('F-BUD-27, F-BUD-28, R-BUD-52: the window of an adjustment: its facts, its state, the total typed again, its removal', () => {
    const item = design();
    expect(totalRecordAt(f.services, f.project.id, 'MANAGED', dec, false)).toEqual({
      message: 'Dec 2026 has no adjustment of MANAGED.\n\nType the month in the FORECAST total to make one (tick Show the project total in Budget Filters... to show it).' });
    saveTotal(f.services, total(dec, '200', 'MANAGED'), { reason: 'Quote' });
    const found = totalRecordAt(f.services, f.project.id, 'MANAGED', dec);
    const id = 'id' in found ? found.id : '';
    const asked = editQuestion(f.services, f.project.id, id);
    expect(asked.kind === 'ask' && asked.window).toMatchObject({
      title: 'Adjustment - MANAGED - Dec 2026', fieldLabel: 'Total typed (USD)', target: '200.00', reason: 'Quote', locked: '',
      notes: ['Amount: 50.00 USD, MANAGED, by Ana on 2026-11-10.', 'Total typed: 200.00 USD, the total of MANAGED.', 'Now the total of MANAGED is 200.00 USD, the total typed.'],
      removeQuestion: 'Remove the adjustment of 50.00 USD, MANAGED, by Ana on 2026-11-10?\n\nThe total of Dec 2026 comes back to the one computed from the activities.',
    });
    // The activity moves: the adjustment is off its total typed; the drift is shown, the amount kept.
    f.ws.store.tx({ label: 'Cost' }, (w) => { w.update('activity', item.id, { forecastedTotalCost: 16000 }); });
    const moved = editQuestion(f.services, f.project.id, id);
    expect(moved.kind === 'ask' && moved.window.notes[2]).toBe('Now the total of MANAGED is 210.00 USD, not the 200.00 USD typed: the activities changed since. Save to bring it back to the target.');
    expect(moved.kind === 'ask' && moved.window.drift).toContain('10.00 USD');
    expect(adjustments()[0]!.amount).toBe(5000);
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('ADJUSTMENT OFF TARGET: Dec 2026 MANAGED total (210.00 USD, typed 200.00 USD)');
    const marks = offTargetMarks(f.services, f.project.id, 'MANAGED');
    expect(marks.has(node('total', '', '', '', 'computed'), dec)).toBe(true);
    expect(marks.has(node('direct', '', 'MANAGED', 'ADJUSTMENT', 'computed'), dec)).toBe(true);
    expect(offTargetMarks(f.services, f.project.id, 'ALL').has(node('total', '', '', '', 'computed'), dec)).toBe(false);
    // Saved again with the same total: back on target (200 - 160).
    expect(message(saveEdit(f.services, f.project.id, id, 'x', 'Quote'))).toBe('The total typed must be a number: nothing was written.');
    expect(saveEdit(f.services, f.project.id, id, '200', 'Quote').kind).toBe('done');
    expect(adjustments()[0]).toMatchObject({ amount: 4000, targetAmount: 20000, sourceReference: 'MANAGED' });
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('');
    // The computed total typed in the window removes it, and says so.
    expect(message(saveEdit(f.services, f.project.id, id, '160', ''))).toBe('160.00 USD is the total computed for Dec 2026: the adjustment is removed.');
    expect(adjustments()).toHaveLength(0);
    expect(message(editQuestion(f.services, f.project.id, id))).toBe('This adjustment no longer exists. The Budget is redrawn.');
    saveTotal(f.services, total(dec, '200', 'MANAGED'), { reason: 'Quote' });
    expect(removeTotal(f.services, f.project.id, adjustments()[0]!.id).kind).toBe('done');
    expect(adjustments()).toHaveLength(0);
  });

  it('F-BUD-31 (improved): "recalculate" brings the adjustment back to its total typed in one gesture; unused, the Tracker amount stays', () => {
    const item = design();
    saveTotal(f.services, total(dec, '200', 'MANAGED'), { reason: 'Quote' });
    f.ws.store.tx({ label: 'Cost' }, (w) => { w.update('activity', item.id, { forecastedTotalCost: 16025 }); });
    expect(adjustmentList(f.services, f.project.id)).toMatchObject([{ kind: 'total', month: dec, amount: 5000, target: 20000, now: 21025, drift: 1025, where: 'FORECAST total: the total of MANAGED' }]);
    const before = history();
    expect(recalculate(f.services, f.project.id, adjustments()[0]!.id)).toMatchObject({ kind: 'done', changed: true });
    expect(history()).toBe(before + 1);
    expect(adjustments()[0]).toMatchObject({ amount: 3975, targetAmount: 20000, comments: 'Quote' });
    expect(adjustmentList(f.services, f.project.id)[0]).toMatchObject({ now: 20000, drift: 0 });
    expect(recalculate(f.services, f.project.id, adjustments()[0]!.id)).toMatchObject({ kind: 'done', changed: false });
  });
});

describe('tiers 2 and 3: a subtotal or a total of the project typed (F-BUD-29..31, R-BUD-53..62)', () => {
  const tooling = (): AdjNode => node('rollup', f.x1.id, 'MANAGED', 'TOOLING');
  beforeEach(() => { actual(nov, '8500', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }); });

  it('F-BUD-29, R-BUD-57: 10,000 typed on lines of 8,500 writes +1,500 on its Adjustment line; typed again it changes; a blank removes it', () => {
    const before = history();
    const asked = subtotalQuestion(f.services, cell(tooling(), nov, '10000', { path: 'P/N 0332417130 / MANAGED / TOOLING', shown: 850000 }));
    expect(asked.kind === 'ask' && asked.window).toEqual({
      title: 'Adjust a Subtotal - Nov 2026', removing: false, asksReason: true, reasonLabel: 'Reason', okCaption: 'Save adjustment',
      notes: ['Typed into P/N 0332417130 / MANAGED / TOOLING (ACTUAL), Nov 2026.', 'Its lines add up to 8,500.00 USD.', 'New total typed: 10,000.00 USD.', 'Its Adjustment line holds the difference, 1,500.00 USD.',
        'It is recorded under P/N 0332417130 / MANAGED / TOOLING / Adjustment.'],
    });
    expect(message(saveSubtotal(f.services, cell(tooling(), nov, '10000'), { reason: '' }))).toBe('Give the reason of the adjustment.');
    expect(saveSubtotal(f.services, cell(tooling(), nov, '10000'), { reason: 'Invoice to come' })).toEqual({ kind: 'done', changed: true });
    expect(history()).toBe(before + 1);
    expect(adjustments()[0]).toMatchObject({
      entryType: 'ACTUAL', budgetType: 'MANAGED', expenseCategory: 'TOOLING', transition: f.x1.id, periodMonth: nov, amount: 150000, targetAmount: 1000000, sourceReference: 'GROUP', comments: 'Invoice to come', sourceType: 'ADJUSTMENT',
    });
    // The grid: the subtotal shows the total typed, the Adjustment line holds the difference and takes no amount.
    const rows = grid(['ACTUAL']);
    const line = rows.find((row) => row.label === 'Adjustment')!;
    expect(cellOf(line, 0)).toBe(150000);
    expect(cellOf(rows.find((row) => row.label === 'TOOLING')!, 0)).toBe(1000000);
    expect(cellOf(rows[0]!, 0)).toBe(1000000);
    const shown = budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: nov, to: M(2027, 12), detailed: 3, total: true })!;
    expect(cellState(f.services, shown, line, shown.columns[0]!, f.project.id)).toBe('locked');
    // The view out of date: nothing is written.
    expect(message(subtotalQuestion(f.services, cell(tooling(), nov, '9000', { shown: 850000 })))).toContain('The subtotal shown is not the one the data gives');
    const again = subtotalQuestion(f.services, cell(tooling(), nov, '9000', { shown: 1000000 }));
    expect(again.kind === 'ask' && again.window.notes[3]).toBe('Its Adjustment line holds the difference, 500.00 USD (now 1,500.00 USD).');
    saveSubtotal(f.services, cell(tooling(), nov, '9000'), { reason: 'Invoice revised' });
    expect(adjustments()).toHaveLength(1);
    expect(adjustments()[0]).toMatchObject({ amount: 50000, targetAmount: 900000 });
    expect(saveSubtotal(f.services, cell(tooling(), nov, '9000'), { reason: 'x' })).toEqual({ kind: 'done', changed: false });
    const removing = subtotalQuestion(f.services, cell(tooling(), nov, ''));
    expect(removing.kind === 'ask' && removing.window).toMatchObject({ removing: true, asksReason: false, okCaption: 'Remove adjustment' });
    expect(removing.kind === 'ask' && removing.window.notes[2]).toBe('Its adjustment of 500.00 USD is removed.');
    saveSubtotal(f.services, cell(tooling(), nov, ''), {});
    expect(adjustments()).toHaveLength(0);
    expect(message(subtotalQuestion(f.services, cell(tooling(), nov, '')))).toBe('Nov 2026 has no adjustment in this subtotal: nothing to remove.\n\nType its new total to adjust it.');
    expect(subtotalQuestion(f.services, cell(tooling(), nov, '8500'))).toEqual({ kind: 'done', changed: false });
  });

  it('R-BUD-53 (Tst_GroupAdjust.TestHiddenLevelsOnWorkbook): no adjustment of a subtotal of a deleted PN Level is read; restored, it counts again', () => {
    expect(saveSubtotal(f.services, cell(tooling(), nov, '10000'), { reason: 'Invoice to come' })).toEqual({ kind: 'done', changed: true });
    expect(adjustmentList(f.services, f.project.id)).toHaveLength(1);
    f.ws.store.softDelete('transition', [f.x1.id], { label: 'Delete PN Level' });
    expect(adjustmentList(f.services, f.project.id)).toHaveLength(0);
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('');
    f.ws.store.undo();
    expect(adjustmentList(f.services, f.project.id).map((line) => line.amount)).toEqual([150000]);
  });

  it('R-BUD-54, R-BUD-55: which rows take a total typed, and what the others answer', () => {
    expect(message(subtotalQuestion(f.services, cell(node('adjust', f.x1.id, 'MANAGED', 'TOOLING'), nov, '5')))).toContain('This line holds the adjustment of the subtotal above it.');
    expect(message(subtotalQuestion(f.services, cell(node('rollup', '#TOTAL'), nov, '5')))).toContain('This group holds the adjustments typed into a total of the project');
    expect(message(subtotalQuestion(f.services, cell(node('grouped', '', 'UNKNOWN', 'ADJUSTMENT'), nov, '5')))).toContain('This total takes no total typed');
    expect(message(subtotalQuestion(f.services, cell(tooling(), null, '5')))).toContain('Type the total of one month');
    expect(message(subtotalQuestion(f.services, cell(tooling(), nov, 'abc')))).toBe('Budget amounts must be numeric.');
    expect(message(subtotalQuestion(f.services, cell(tooling(), nov, '5', { filtered: true })))).toBe(
      'A subtotal is adjusted in the ACTUAL or the FORECAST, on a tracker open for writing, in the currency of the project, without a filter by activity.');
    expect(message(subtotalQuestion(f.services, cell(node('grouped', '', 'MANAGED', '', 'computed', true), dec, '5', { totalShown: false })))).toContain('A FORECAST total by Budget Type is the FORECAST total of that Budget Type');
    // A total by type of the computed scenario is its total under that type (tier 1).
    const forwarded = subtotalQuestion(f.services, cell(node('grouped', '', 'MANAGED', '', 'computed', true), dec, '5'));
    expect(forwarded.kind === 'ask' && forwarded.window.title).toBe('Forecast Total - Dec 2026');
    // A line that holds nothing of the scenario: no type to adjust.
    expect(message(subtotalQuestion(f.services, cell(node('rollup', f.x2.id), nov, '5')))).toContain('This PN Level holds no amount of this entry type yet');
  });

  it('R-BUD-56: a line of one type adjusts it; of two types, the unknown one - nothing is deduced', () => {
    saveSubtotal(f.services, cell(node('rollup', f.x1.id), nov, '9000'), { reason: 'Level' });
    expect(adjustments()[0]).toMatchObject({ budgetType: 'MANAGED', expenseCategory: 'ADJUSTMENT', transition: f.x1.id, amount: 50000, sourceReference: 'GROUP' });
    actual(nov, '1000', { type: 'CAPITAL', category: 'QUALITY', line: f.x1.id });
    // The MANAGED adjustment already there is the one changed: its type is kept.
    const kept = subtotalQuestion(f.services, cell(node('rollup', f.x1.id), nov, '10500'));
    expect(kept.kind === 'ask' && kept.window.notes).toContain('MANAGED is the Budget Type of the adjustment already in this cell: it keeps it (nothing is deduced).');
    saveSubtotal(f.services, cell(node('rollup', f.x1.id), nov, ''), {});
    const asked = subtotalQuestion(f.services, cell(node('rollup', f.x1.id), nov, '10000'));
    expect(asked.kind === 'ask' && asked.window.notes).toContain('The cell does not tell MANAGED from CAPITAL: the difference is recorded as UNKNOWN (nothing is deduced).');
    saveSubtotal(f.services, cell(node('rollup', f.x1.id), nov, '10000'), { reason: 'Both' });
    expect(adjustments()[0]).toMatchObject({ budgetType: 'UNKNOWN', expenseCategory: 'ADJUSTMENT', amount: 50000, targetAmount: 1000000 });
  });

  it('R-BUD-62, C-BUD-39, C-BUD-40: the total of the actual typed is recorded on no line, as UNKNOWN, with the scope TOTAL', () => {
    const asked = subtotalQuestion(f.services, cell(node('total', ''), nov, '9000'));
    expect(asked.kind === 'ask' && asked.window.notes).toEqual([
      'Typed into TOTAL ACTUAL (ACTUAL), Nov 2026.',
      'This total adds up every PN Level: the difference is recorded under Unknown PN Level (nothing is deduced).\nThe cell does not tell MANAGED from CAPITAL: the difference is recorded as UNKNOWN (nothing is deduced).',
      'Its lines add up to 8,500.00 USD.', 'New total typed: 9,000.00 USD.', 'Its Adjustment line holds the difference, 500.00 USD.', 'It is recorded under Unknown PN Level / UNKNOWN / Adjustment.',
    ]);
    saveSubtotal(f.services, cell(node('total', ''), nov, '9000'), { reason: 'Accrual' });
    expect(adjustments()[0]).toMatchObject({ budgetType: 'UNKNOWN', expenseCategory: 'ADJUSTMENT', amount: 50000, targetAmount: 900000, sourceReference: 'TOTAL' });
    const rows = grid(['ACTUAL']);
    expect(cellOf(rows[0]!, 0)).toBe(900000);
    expect(rows.map((row) => row.label)).toContain('Unknown PN Level');
    expect(rows[rows.length - 1]!.label).toBe('Adjustment');
    // A total by type and category of the whole project.
    saveSubtotal(f.services, cell(node('grouped', '', 'MANAGED', 'TOOLING'), nov, '8600'), { reason: 'Category' });
    expect(adjustments().find((rec) => rec.expenseCategory === 'TOOLING')).toMatchObject({ budgetType: 'MANAGED', amount: 10000, targetAmount: 860000, sourceReference: 'TOTAL' });
    const facts = lineFacts(f.services, f.project.id, node('adjust', '#TOTAL', 'UNKNOWN', 'ADJUSTMENT'), nov, 'ALL');
    expect(facts.text).toBe('Unknown PN Level / UNKNOWN / Adjustment (ACTUAL), Nov 2026: 500.00 USD.\nTotal typed: 9,000.00 USD.\nBy Ana on 2026-11-10 10:00.\nReason: Accrual\n\n'
      + 'To change it, type the new total of the month in the total it was typed into (TOTAL ACTUAL, or a total by Budget Type and Expense Category); a blank, or the total without it, removes it.');
  });

  it('R-BUD-58: a closed month asks for a reason kept in the journal on its own line; a month to come takes nothing', () => {
    expect(message(subtotalQuestion(f.services, cell(tooling(), dec, '100')))).toContain('Dec 2026');
    expect(subtotalQuestion(f.services, cell(tooling(), dec, '100')).kind).toBe('refused');
    actual(M(2026, 10), '300', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id });
    f.ws.settings.set('Tracker_ActualsClosedThrough', '2026-10');
    const oct = M(2026, 10);
    const asked = subtotalQuestion(f.services, cell(tooling(), oct, '1800'));
    expect(asked.kind === 'ask' && asked.window.notes[asked.window.notes.length - 1]).toContain('Oct 2026 is closed for the actuals (');
    const before = history();
    expect(saveSubtotal(f.services, cell(tooling(), oct, '1800'), { reason: 'Late invoice' }).kind).toBe('done');
    expect(history()).toBe(before + 1);
    const journal = f.ws.store.table('actualCorrection').all();
    expect(journal).toHaveLength(1);
    expect(journal[0]).toMatchObject({ entryType: 'ACTUAL', budgetType: 'MANAGED', expenseCategory: 'TOOLING', activityKey: '#ADJUSTMENT', periodMonth: oct, oldAmount: null, newAmount: 150000, reason: 'Late invoice', correctedBy: 'Ana' });
    // Removing it in a closed month asks for a reason too.
    const removing = subtotalQuestion(f.services, cell(tooling(), oct, ''));
    expect(removing.kind === 'ask' && removing.window).toMatchObject({ removing: true, asksReason: true });
    expect(message(saveSubtotal(f.services, cell(tooling(), oct, ''), {}))).toBe('Give the reason of the adjustment.');
    saveSubtotal(f.services, cell(tooling(), oct, ''), { reason: 'Entered' });
    expect(f.ws.store.table('actualCorrection').all()).toHaveLength(2);
    // The total of the actual: its own key in the journal, on no line.
    saveSubtotal(f.services, cell(node('total', ''), oct, '400'), { reason: 'Accrual' });
    expect(f.ws.store.table('actualCorrection').all()[2]).toMatchObject({ budgetType: 'UNKNOWN', expenseCategory: 'ADJUSTMENT', activityKey: '#TOTAL-ADJUSTMENT', newAmount: 10000 });
  });

  it('R-BUD-61, F-BUD-31: an adjustment off its total typed is named and marked; "recalculate all" is one gesture', () => {
    saveSubtotal(f.services, cell(tooling(), nov, '10000'), { reason: 'Invoice to come' });
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('');
    actual(nov, '9500', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id });
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('ADJUSTMENT OFF TARGET: Nov 2026 ACTUAL P/N 0332417130 / MANAGED / TOOLING (11,000.00 USD, typed 10,000.00 USD)');
    expect(offTargetNoticeOf(f.services, f.project.id, (nature) => nature === 'computed')).toBe('');
    const marks = offTargetMarks(f.services, f.project.id, 'ALL');
    expect(marks.has(tooling(), nov)).toBe(true);
    expect(marks.has(node('adjust', f.x1.id, 'MANAGED', 'TOOLING'), nov)).toBe(true);
    expect(marks.has(node('rollup', f.x1.id, 'MANAGED'), nov)).toBe(false);
    expect(marks.has(tooling(), dec)).toBe(false);
    expect(adjustmentList(f.services, f.project.id)).toMatchObject([{ kind: 'group', where: 'P/N 0332417130 / MANAGED / TOOLING / Adjustment', amount: 150000, target: 1000000, now: 1100000, drift: 100000 }]);
    expect(adjustments()[0]!.amount).toBe(150000);
    const before = history();
    expect(recalculateAll(f.services, f.project.id)).toMatchObject({ kind: 'done', changed: true, count: 1 });
    expect(history()).toBe(before + 1);
    expect(adjustments()[0]).toMatchObject({ amount: 50000, targetAmount: 1000000, comments: 'Invoice to come' });
    expect(offTargetNoticeOf(f.services, f.project.id)).toBe('');
    // The lines now make the total typed: the adjustment has nothing left to hold.
    actual(nov, '10000', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id });
    expect(recalculate(f.services, f.project.id, adjustments()[0]!.id)).toMatchObject({ kind: 'done', changed: true });
    expect(adjustments()).toHaveLength(0);
  });
});
