// The gestures of the pivot view on a Tracker workspace: a cell typed, a block
// pasted, filled or cleared, analysed before anything is written, written in
// ONE entry of the history, each cell left out reported with its reason
// (Bmx_Edit.HandleChange / HandleCell / HandlePaste, Bmx_ForecastEdit,
// Tst_BudgetActual: TestPasteRefusal, TestPasteReport).
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteLine, lineEntries, saveEntry } from '../../../src/application/budget/entries';
import { closeMonth } from '../../../src/application/budget/periods';
import { cellEntries, deleteEntry, formRefusal, heldQuestion, isMove, leaveQuestion, openedEntries, saveForm } from '../../../src/application/budget/pivot-cell';
import { editReport, gestureLabel, planCellEdits, reasonPrompt, writeCellEdits, type CellInput, type EditAnswers, type EditPlan, type EditResult } from '../../../src/application/budget/pivot-edit';
import { buildPivot, cellAmount, type PivotModel, type PivotRow } from '../../../src/application/budget/pivot-model';
import { saveSpread } from '../../../src/application/budget/spread-tool';
import { projectEntries } from '../../../src/application/budget/ledger';
import type { PivotOptions } from '../../../src/domain/budget/pivot-state';
import { trackerPack } from '../../../src/packs/tracker';
import { budgetFixture, M, type BudgetFixture } from './support';

const OPTIONS = trackerPack.views.find((view) => view.id === 'budget')!.options as PivotOptions;
const gesture = { label: 'Budget Entry' };
const TOOLING = { type: 'MANAGED', category: 'TOOLING' };
let f: BudgetFixture;
let manual: string;
let auto: string;

const pivot = (raw: Record<string, unknown> = {}): PivotModel => buildPivot(f.services, OPTIONS, raw, f.project.id)!;
const column = (model: PivotModel, header: string): number => model.headers.indexOf(header);
const direct = (model: PivotModel, label: string, scenario = 'ACTUAL'): PivotRow => model.rows.find((row) => row.label === label && row.role === 'direct' && row.scenario === scenario)!;
const input = (model: PivotModel, row: PivotRow, header: string, value: number | null): CellInput => ({ rowId: row.id, column: column(model, header), value });
const plan = (model: PivotModel, inputs: CellInput[]): EditPlan => { const planned = planCellEdits(f.services, model, inputs); if (planned.kind !== 'ready') throw new Error(planned.message); return planned.plan; };
const refused = (model: PivotModel, inputs: CellInput[]): string => { const planned = planCellEdits(f.services, model, inputs); return planned.kind === 'refused' ? planned.message : 'ready'; };
const write = (model: PivotModel, inputs: CellInput[], answers: EditAnswers = {}): EditResult => writeCellEdits(f.services, plan(model, inputs), answers, gestureLabel(f.services, 'Budget', inputs.length));
const undoCount = (): number => f.ws.store.undoStack().length;
const amounts = (): (number | null)[] => f.entries().map((rec) => rec.amount as number | null);

beforeEach(async () => {
  f = await budgetFixture();
  // Two activities of P/N 0332417130: one typed month by month, one spread automatically; ACTUAL 120.50 on MANAGED / TOOLING in December.
  manual = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 100000, spreadMode: 'MANUAL' }).id;
  auto = f.activity({ transition: f.x1.id, type: f.partTypes[1]!.id, forecastedTotalCost: 50000, forecastedCompletionDate: '2027-03-15', leadTime: 45 }).id;
  saveEntry(f.services, f.step(M(2026, 12), 120.5), gesture);
});

describe('a cell typed on a line of the actuals (Bmx_Edit.HandleCell)', () => {
  it('F-BUD-11 R-BUD-76 an amount typed is written through the rules of the ledger, in one entry of the history; undo takes it back', () => {
    const model = pivot({ layout: 'ACTUAL' });
    const row = direct(model, 'TOOLING');
    const before = undoCount();
    expect(write(model, [input(model, row, 'Nov 2026', 4000)])).toEqual({ written: 1, skipped: [] });
    expect(undoCount()).toBe(before + 1);
    expect(f.ws.store.undoStack().at(-1)!.label).toBe('Budget: an amount');
    expect(cellAmount(pivot({ layout: 'ACTUAL' }), direct(pivot({ layout: 'ACTUAL' }), 'TOOLING'), column(model, 'Nov 2026'))).toBe(4000);
    f.ws.store.undo();
    expect(amounts()).toEqual([12050]);
  });

  it('F-BUD-11 a blank deletes the entry; zero is an explicit amount (empty is not zero)', () => {
    let model = pivot({ layout: 'ACTUAL' });
    expect(write(model, [input(model, direct(model, 'TOOLING'), 'Dec 2026', 0)]).written).toBe(1);
    expect(amounts()).toEqual([0]);
    model = pivot({ layout: 'ACTUAL' });
    expect(cellAmount(model, direct(model, 'TOOLING'), column(model, 'Dec 2026'))).toBe(0);
    expect(write(model, [input(model, direct(model, 'TOOLING'), 'Dec 2026', null)]).written).toBe(1);
    expect(amounts()).toEqual([]);
  });

  it('R-BUD-76 an amount typed on an empty line of an activity lands on that activity', () => {
    const model = pivot({ layout: 'ACTUAL' });
    const row = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    expect(row.amounts.total).toBeNull();
    expect(write(model, [input(model, row, 'Nov 2026', 2500)]).written).toBe(1);
    const entry = projectEntries(f.ctx(), f.project.id).find((held) => held.amount === 2500)!;
    expect(entry).toMatchObject({ scenario: 'ACTUAL', month: M(2026, 11) });
    expect(entry.dims.item).toBe(manual);
  });

  it('R-BUD-22 a month to come takes nothing new — the message of the Tracker; what it holds can still be deleted', () => {
    const model = pivot({ layout: 'ACTUAL' });
    expect(refused(model, [input(model, direct(model, 'TOOLING'), 'Feb 2027', 5000)])).toBe(
      'Feb 2027 has not started: an ACTUAL amount is entered in the current month (Dec 2026) or in a month before it, never in a month to come.\n\n'
      + 'An amount a month to come already holds can still be deleted.');
    expect(amounts()).toEqual([12050]);
  });

  it('R-BUD-17 a cell that holds several entries is never changed in place: the form chooses the entry', () => {
    saveEntry(f.services, f.step(M(2026, 12), 40, TOOLING, { order: 'PO-2', target: 'new' }), gesture);
    const model = pivot({ layout: 'ACTUAL' });
    expect(cellAmount(model, direct(model, 'TOOLING'), column(model, 'Dec 2026'))).toBe(16050);
    expect(refused(model, [input(model, direct(model, 'TOOLING'), 'Dec 2026', 500)])).toBe(
      'This cell holds several ACTUAL entries: an amount typed, pasted or deleted here would change only one of them. '
      + 'Double-click the cell and choose the entry to change in the entry form, or use Add Entry to add another one.');
    expect(amounts()).toEqual([12050, 4000]);
  });
});

describe('a closed month (R-BUD-25)', () => {
  it('F-BUD-20 R-BUD-25 a change in a closed month is refused without a reason, written with one, and journalled in the same gesture', () => {
    saveEntry(f.services, f.step(M(2026, 11), 90), gesture);
    expect(closeMonth(f.services).ok).toBe(true);
    const model = pivot({ layout: 'ACTUAL' });
    const edits = [input(model, direct(model, 'TOOLING'), 'Nov 2026', 9500)];
    const planned = plan(model, edits);
    expect(planned.closed).toEqual([M(2026, 11)]);
    expect(planned.changes).toEqual([{ old: 9000, next: 9500 }]);
    const none = writeCellEdits(f.services, planned, {}, 'Budget');
    expect(none.written).toBe(0);
    expect(none.refused).toBeTruthy();
    expect(f.entries().map((rec) => rec.amount)).toContain(9000);
    const before = undoCount();
    const journal = f.ws.store.table('actualCorrection').all().length;
    expect(writeCellEdits(f.services, plan(pivot({ layout: 'ACTUAL' }), edits), { reason: 'Late invoice' }, 'Budget')).toEqual({ written: 1, skipped: [] });
    expect(undoCount()).toBe(before + 1);
    expect(f.ws.store.table('actualCorrection').all()).toHaveLength(journal + 1);
    expect(f.ws.store.table('actualCorrection').all().at(-1)).toMatchObject({ reason: 'Late invoice' });
    f.ws.store.undo();
    expect(f.ws.store.table('actualCorrection').all()).toHaveLength(journal);
    expect(f.entries().map((rec) => rec.amount)).toContain(9000);
  });

  it('R-BUD-25 the window that asks the reason names the month, what closed it and the change (Dom_ActualCorrection.PromptText)', () => {
    saveEntry(f.services, f.step(M(2026, 11), 90), gesture);
    closeMonth(f.services);
    const prompt = reasonPrompt(f.services, [M(2026, 11)], [{ old: 9000, next: 9500 }]);
    expect(prompt).toContain('Nov 2026');
    expect(prompt).toContain('90.00');
    expect(prompt).toContain('95.00');
    expect(reasonPrompt(f.services, [M(2026, 11)], [{ old: 9000, next: null }, { old: null, next: 100 }])).toContain('2');
  });
});

describe('a block pasted, filled or cleared (Bmx_Edit.HandlePaste)', () => {
  it('F-BUD-12 R-BUD-77 one month over several lines: every amount in ONE entry of the history; the cells that take nothing are left out, counted by reason (TestPasteReport)', () => {
    const model = pivot({ layout: 'ACTUAL', total: true });
    const tooling = direct(model, 'TOOLING');
    const activity = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    const rollup = model.rows.find((held) => held.label === 'Project level')!;
    const edits = [
      input(model, model.rows[0]!, 'Nov 2026', 100), input(model, rollup, 'Nov 2026', 200), input(model, tooling, 'Nov 2026', 300), input(model, activity, 'Nov 2026', 400),
      input(model, tooling, 'Remaining 2027', 500), input(model, activity, 'Total 2027', 600),
    ];
    const before = undoCount();
    const result = write(model, edits);
    expect(result.written).toBe(2);
    expect(undoCount()).toBe(before + 1);
    expect(f.ws.store.undoStack().at(-1)!.label).toBe('Budget: 6 amounts');
    expect(result.skipped.map((skip) => skip.code)).toEqual(['consolidation', 'consolidation', 'severalMonths', 'severalMonths']);
    expect(editReport(f.services, result)).toBe(
      '2 cell(s) updated.\nCells skipped:\n'
      + '- 2 in a yearly column: an ACTUAL amount is entered one month at a time, in the cell of its month.\n'
      + '- 2 read-only (amount held at another level, a grouping or consolidation row, or the baseline of a version on display).');
    expect(amounts().sort()).toEqual([12050, 300, 400].sort());
    f.ws.store.undo();
    expect(amounts()).toEqual([12050]);
  });

  it('R-BUD-19 R-BUD-77 two months of the actuals: the whole gesture is refused, nothing written (TestPasteRefusal)', () => {
    const model = pivot({ layout: 'ACTUAL' });
    const row = direct(model, 'TOOLING');
    const message = refused(model, [input(model, row, 'Oct 2026', 100), input(model, row, 'Nov 2026', 100)]);
    expect(message).toContain('several months');
    expect(amounts()).toEqual([12050]);
    // The same value over the cell that already holds it is no change: a fill from its source passes.
    expect(plan(model, [input(model, row, 'Dec 2026', 12050), input(model, row, 'Nov 2026', 12050)]).typed.map((cell) => cell.month)).toEqual([M(2026, 11)]);
  });

  it('R-BUD-77 a block cleared deletes the amounts of its month; a blank over nothing changes nothing', () => {
    const model = pivot({ layout: 'ACTUAL' });
    const activity = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    const result = write(model, [input(model, direct(model, 'TOOLING'), 'Dec 2026', null), input(model, activity, 'Dec 2026', null)]);
    expect(result).toEqual({ written: 1, skipped: [] });
    expect(amounts()).toEqual([]);
  });

  it('R-BUD-07 R-BUD-77 cell by cell: a cell the rules of the ledger refuse is left as it was and reported; the others are written', () => {
    const model = pivot({ layout: 'ACTUAL' });
    const activity = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    // Since the view was drawn, the category took an amount for November: the activity under it can no longer hold one.
    saveEntry(f.services, f.step(M(2026, 11), 50, { type: 'MANAGED', category: 'OTHER', line: f.x1.id }), gesture);
    const result = write(model, [input(model, direct(model, 'TOOLING'), 'Nov 2026', 700), input(model, activity, 'Nov 2026', 800)]);
    expect(result.written).toBe(1);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]).toMatchObject({ rowId: activity.id, code: 'rules' });
    expect(result.skipped[0]!.reason).toContain('cannot coexist');
    expect(editReport(f.services, result)).toContain('- 1 refused by the budget rules (first: ');
    expect(amounts().sort()).toEqual([12050, 5000, 700].sort());
  });

  it('R-BUD-90 a line under open purchase orders is asked about once; refused, its cells are left out and said', () => {
    const supplier = f.ws.store.tx({ label: 'x' }, (w) => w.insert('supplier', { number: 'S1', name: 'Acme' }).id);
    f.ws.store.tx({ label: 'x' }, (w) => { const po = w.insert('purchaseOrder', { number: 'PO1', project: f.project.id, supplier }); w.insert('poLine', { purchaseOrder: po.id, transition: f.x1.id, amount: 1200000 }); });
    const model = pivot({ layout: 'ACTUAL' });
    const activity = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    const edits = [input(model, direct(model, 'TOOLING'), 'Nov 2026', 700), input(model, activity, 'Nov 2026', 800)];
    const planned = plan(model, edits);
    expect(planned.orders).toHaveLength(1);
    expect(planned.orders[0]!.label).toContain('12,000.00 USD');
    // R-BUD-90 (Dom_BudgetTree.UnderPoQuestion): the question names the PN Level by its part number, never by the id of its record.
    expect(planned.orders[0]!.label.split('\n')[0]).toBe('1 open purchase order(s) cover the PN Level of P/N 0332417130, for 12,000.00 USD.');
    expect(planned.orders[0]!.label).not.toContain(f.x1.id);
    expect(f.ws.i18n.t('budget.order.under.title')).toBe('Budget Under Purchase Order');
    const result = writeCellEdits(f.services, planned, { orders: { [planned.orders[0]!.line]: false } }, 'Budget');
    expect(result.written).toBe(1);
    expect(result.skipped.map((skip) => skip.code)).toEqual(['underOrder']);
    expect(editReport(f.services, result)).toBe('1 cell(s) updated.\nCells skipped:\n- 1 on a PN Level whose change was refused (open purchase orders).');
    // Asked once per session: the same line is not asked about again.
    const again = plan(pivot({ layout: 'ACTUAL' }), [input(model, activity, 'Nov 2026', 900)]);
    expect(again.orders).toEqual([]);
    expect(writeCellEdits(f.services, again, {}, 'Budget').written).toBe(1);
  });
});

describe('a month of the computed scenario typed (Bmx_ForecastEdit)', () => {
  it('F-BUD-23 R-BUD-43 R-BUD-44 a month typed on the line of an activity spread by hand edits the activity: its line, its cost, one gesture', () => {
    const model = pivot({ layout: 'FORECAST' });
    const row = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    const before = undoCount();
    expect(write(model, [input(model, row, 'Mar 2027', 30000)])).toEqual({ written: 1, skipped: [] });
    expect(undoCount()).toBe(before + 1);
    // 1,000.00 not dated stay; 300.00 are dated in March: the Forecasted Cost follows (R-BUD-44).
    expect(f.get('activity', manual).forecastedTotalCost).toBe(130000);
    const after = pivot({ layout: 'FORECAST' });
    expect(cellAmount(after, after.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!, column(after, 'Mar 2027'))).toBe(30000);
    f.ws.store.undo();
    expect(f.get('activity', manual).forecastedTotalCost).toBe(100000);
  });

  it('R-BUD-43 a month of an activity spread automatically is not typed: the message of the Tracker, and the activity offered', () => {
    const model = pivot({ layout: 'FORECAST' });
    const row = model.rows.find((held) => held.role === 'direct' && held.items[0] === auto)!;
    const planned = planCellEdits(f.services, model, [input(model, row, 'Mar 2027', 100)]);
    expect(planned).toMatchObject({ kind: 'refused', offer: { kind: 'item', item: auto } });
    expect(planned.kind === 'refused' && planned.message).toContain('This activity spreads its cost automatically');
    // A row that adds up never takes a month: its cell is locked with its reason, and says so before any gesture.
    const rollup = model.rows.find((held) => held.label === 'P/N 0332417130')!;
    expect(plan(model, [input(model, rollup, 'Mar 2027', 100)]).skipped.map((skip) => skip.code)).toEqual(['computedRollup']);
  });

  it('F-BUD-24 R-BUD-45 several months: one question, then all written in one gesture', () => {
    const model = pivot({ layout: 'FORECAST' });
    const row = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    const planned = plan(model, [input(model, row, 'Feb 2027', 10000), input(model, row, 'Mar 2027', 20000)]);
    expect(planned.confirm).toBe('Change 2 month(s) of the forecast of 1 activity?\n\nThe Forecasted Cost of each activity follows its months; its Not dated stays as it is.');
    const before = undoCount();
    expect(writeCellEdits(f.services, planned, {}, 'Budget').written).toBe(2);
    expect(undoCount()).toBe(before + 1);
    expect(f.get('activity', manual).forecastedTotalCost).toBe(130000);
  });

  it('R-BUD-45 several months of which one cannot take its value: nothing is changed, each row and reason said once', () => {
    const model = pivot({ layout: 'FORECAST' });
    const typed = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    const other = model.rows.find((held) => held.role === 'direct' && held.items[0] === auto)!;
    const message = refused(model, [input(model, typed, 'Feb 2027', 10000), input(model, other, 'Feb 2027', 10000), input(model, other, 'Apr 2027', 10000)]);
    expect(message.startsWith('Nothing was changed: 2 FORECAST cell(s) cannot take their value.\n- Row ')).toBe(true);
    expect(message).toContain('Feb 2027 and 1 more cell(s)');
    expect(message).toContain('This activity spreads its cost automatically');
    expect(f.get('activity', manual).forecastedTotalCost).toBe(100000);
  });

  it('R-BUD-45 C-BUD-33 a refused gesture lists eight rows at most, then counts the others (Dom_ForecastEdit.MAX_LISTED)', () => {
    expect(f.partTypes.length).toBeGreaterThanOrEqual(11);
    for (const type of f.partTypes.slice(2, 11)) f.activity({ transition: f.x1.id, type: type.id, forecastedTotalCost: 10000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    const model = pivot({ layout: 'FORECAST' });
    const rows = model.rows.filter((held) => held.role === 'direct' && held.items.length === 1 && held.items[0] !== manual);
    expect(rows.length).toBe(10);
    const message = refused(model, rows.map((row) => input(model, row, 'Feb 2027', 10000)));
    const lines = message.split('\n');
    expect(lines[0]).toBe('Nothing was changed: 10 FORECAST cell(s) cannot take their value.');
    expect(lines.filter((line) => line.startsWith('- Row ')).length).toBe(8);
    expect(lines[lines.length - 1]).toBe('- and 2 more.');
  });

  it('R-BUD-77 a gesture that changes an amount of the actuals leaves its FORECAST cells out, counted', () => {
    const model = pivot({ layout: 'FORECAST + ACTUAL' });
    const actual = model.rows.find((held) => held.role === 'direct' && held.scenario === 'ACTUAL' && held.items[0] === manual)!;
    const forecast = model.rows.find((held) => held.role === 'direct' && held.scenario === 'FORECAST' && held.items[0] === manual)!;
    const result = write(model, [input(model, forecast, 'Nov 2026', 100), input(model, actual, 'Nov 2026', 100)]);
    expect(result.written).toBe(1);
    expect(result.skipped.map((skip) => skip.code)).toEqual(['computed']);
    expect(editReport(f.services, result)).toContain('- 1 on a FORECAST row. ');
    expect(f.get('activity', manual).forecastedTotalCost).toBe(100000);
  });

  it('R-BUD-43 an activity whose months are typed in percentages is not typed in amounts from the view', () => {
    saveSpread(f.services, manual, { entries: [{ month: M(2027, 1), text: '50' }], percent: true }, 'Spread');
    const model = pivot({ layout: 'FORECAST' });
    const row = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    expect(refused(model, [input(model, row, 'Jan 2027', 100)])).toContain('in percentages of its Forecasted Cost');
  });
});

describe('under a filter by activity (V-253)', () => {
  it('R-BUD-73 an ACTUAL is entered on the line of an activity shown; the gesture is still one entry of the history', () => {
    const model = pivot({ layout: 'ACTUAL', status: 'active' });
    const row = model.rows.find((held) => held.role === 'direct' && held.items[0] === manual)!;
    expect(write(model, [input(model, row, 'Nov 2026', 600)]).written).toBe(1);
    expect(amounts()).toContain(600);
  });
});

describe('the entry form on a cell (frmBudgetEntry)', () => {
  it('F-BUD-14 F-BUD-15 the entries a cell holds: the form opens on one of them; one is deleted alone', () => {
    saveEntry(f.services, f.step(M(2026, 12), 40, TOOLING, { order: 'PO-2', target: 'new' }), gesture);
    const held = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) });
    expect(held.map((entry) => entry.amount)).toEqual([12050, 4000]);
    expect(cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 11) })).toEqual([]);
    expect(deleteEntry(f.services, f.project.id, held[1]!, gesture)).toMatchObject({ kind: 'written', deleted: 1 });
    expect(amounts()).toEqual([12050]);
  });

  it('F-BUD-13 R-BUD-16 Add Entry on a cell that holds an entry opens a NEW entry (Bud_EntryForm.AddEntry), Edit opens the one held; added beside, the first keeps its amount', () => {
    const cell = { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) };
    const before = amounts();
    expect(openedEntries(f.ctx(), f.project.id, cell, false).map((entry) => entry.amount)).toEqual(before);
    expect(openedEntries(f.ctx(), f.project.id, cell, true)).toEqual([]);
    expect(openedEntries(f.ctx(), f.project.id, undefined, false)).toEqual([]);
    expect(openedEntries(f.ctx(), f.project.id, { ...cell, month: '' }, false)).toEqual([]);
    // The answer "add another entry" of the question the form asks: both are kept, in one gesture.
    const count = undoCount();
    expect(saveForm(f.services, f.ctx(), { original: undefined, step: { ...f.step(M(2026, 12), 30, TOOLING), target: 'new' } }, gesture).kind).toBe('written');
    expect(amounts().sort()).toEqual([...before, 3000].sort());
    expect(undoCount()).toBe(count + 1);
    f.ws.store.undo();
    expect(amounts()).toEqual(before);
  });

  it('R-BUD-16 the question of a month that already holds entries: every amount written alike, the words of the answers those of the buttons (Dom_BudgetCell.HeldQuestion)', () => {
    const step = f.step(M(2026, 12), '5000', TOOLING);
    const lost = 'the amount, PO Number, Source Reference and Comments of the existing entry are lost.';
    const cancel = 'Cancel: write nothing and go back to the form.';
    const one = heldQuestion(f.services, f.ctx(), f.project.id, { step })!;
    expect(one.kind).toBe('choose');
    expect(one.text).toBe(`Dec 2026 already holds an ACTUAL entry on this line: 120.50 (no PO Number).\n\nYes: add another entry of 5,000.00 (no PO Number); both are kept.\nNo: replace the existing entry with this one; ${lost}\n${cancel}`);
    expect([f.ws.i18n.t('budget.held.add'), f.ws.i18n.t('budget.held.replace')]).toEqual(['Yes', 'No']);
    // Two entries: added beside, or nothing.
    saveEntry(f.services, f.step(M(2026, 12), 1000, TOOLING, { order: 'PO-2', target: 'new' }), gesture);
    const many = heldQuestion(f.services, f.ctx(), f.project.id, { step: { ...step, order: 'PO-9' } })!;
    expect(many).toMatchObject({ kind: 'beside' });
    expect(many.text).toBe(`Dec 2026 already holds 2 ACTUAL entries on this line, 1,120.50 in total.\n\nOK: add another entry of 5,000.00 (PO Number PO-9); the others are kept.\n${cancel}\n\nTo change one of them, cancel, close the form, then double-click the cell and choose it.`);
    // Nothing is asked for an entry changed where it is, a blank amount, a month that holds nothing.
    const [original] = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) });
    expect(heldQuestion(f.services, f.ctx(), f.project.id, { original, step })).toBeUndefined();
    expect(heldQuestion(f.services, f.ctx(), f.project.id, { step: { ...step, amount: '' } })).toBeUndefined();
    expect(heldQuestion(f.services, f.ctx(), f.project.id, { step: { ...step, month: M(2026, 11) } })).toBeUndefined();
    // An entry that moves there goes beside what the cell holds: never a replacement.
    const moved = heldQuestion(f.services, f.ctx(), f.project.id, { original: { ...original!, dims: { ...original!.dims, category: 'QUALITY' } }, step })!;
    expect(moved.kind).toBe('beside');
    expect(moved.text).toContain('OK: move this entry there, 5,000.00 (no PO Number); what the cell holds is kept beside it.');
  });

  it('F-BUD-16 R-BUD-20 Delete Line from a row of the view: every entry of the line in one gesture; a closed month asks its reason first', () => {
    saveEntry(f.services, f.step(M(2026, 11), 40), gesture);
    saveEntry(f.services, f.step(M(2026, 12), 7, { type: 'CAPITAL', category: 'TOOLING' }), gesture);
    closeMonth(f.services);
    const row = direct(pivot({ layout: 'ACTUAL' }), 'TOOLING');
    const probe = { scenario: row.scenario!, dims: row.dims! };
    expect(lineEntries(f.ctx(), f.project.id, probe).map((entry) => entry.amount).sort()).toEqual([12050, 4000]);
    const before = undoCount();
    // The months closed are named before anything is written.
    const asked = deleteLine(f.services, f.project.id, probe, { label: 'Delete Line' });
    expect(asked).toMatchObject({ kind: 'ask', question: 'reason' });
    expect(amounts().length).toBe(3);
    expect(deleteLine(f.services, f.project.id, probe, { label: 'Delete Line' }, { reason: 'entered twice' })).toMatchObject({ kind: 'written', deleted: 2 });
    expect(undoCount()).toBe(before + 1);
    // The line of another Budget Type is not touched; the row is gone from the view.
    expect(amounts()).toEqual([700]);
    expect(pivot({ layout: 'ACTUAL' }).rows.filter((held) => held.label === 'TOOLING' && held.role === 'direct').map((held) => held.amounts.total)).toEqual([700]);
    f.ws.store.undo();
    expect(amounts().length).toBe(3);
  });

  it('R-BUD-18 an entry changed where it is keeps its place; moved to another line it leaves the first — both, or neither, in one gesture', () => {
    const [original] = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) });
    const same = { original, step: f.step(M(2026, 12), 130, TOOLING) };
    expect(isMove(f.ctx(), same)).toBe(false);
    expect(saveForm(f.services, f.ctx(), same, gesture).kind).toBe('written');
    expect(amounts()).toEqual([13000]);
    const [changed] = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) });
    const moved = { original: changed, step: f.step(M(2026, 12), 130, { type: 'CAPITAL', category: 'TOOLING' }) };
    expect(isMove(f.ctx(), moved)).toBe(true);
    const before = undoCount();
    expect(saveForm(f.services, f.ctx(), moved, gesture).kind).toBe('written');
    expect(undoCount()).toBe(before + 1);
    expect(projectEntries(f.ctx(), f.project.id).map((entry) => [entry.dims.type, entry.amount])).toEqual([['CAPITAL', 13000]]);
    f.ws.store.undo();
    expect(projectEntries(f.ctx(), f.project.id).map((entry) => [entry.dims.type, entry.amount])).toEqual([['MANAGED', 13000]]);
  });

  it('R-BUD-19 the form never moves an ACTUAL entry to another month, open or closed: refused in the words of the Tracker, nothing written (Dom_BudgetActual.MOVE_REFUSAL)', () => {
    const [original] = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) });
    const before = [amounts(), undoCount()];
    const moved = saveForm(f.services, f.ctx(), { original, step: f.step(M(2026, 11), 120.5, TOOLING) }, gesture);
    expect(moved).toMatchObject({ kind: 'refused', refusal: { code: 'BUD_KEEPS_MONTH' } });
    expect(moved.kind === 'refused' ? moved.refusal.message : '').toContain('An ACTUAL entry keeps its month: the form changes its amount, PO Number, Source Reference or Comments, not its month.');
    expect(cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 11) })).toEqual([]);
    expect([amounts(), undoCount()]).toEqual(before);
    // The amount, the PO Number and the comments still change in the month of the entry.
    expect(saveForm(f.services, f.ctx(), { original, step: { ...f.step(M(2026, 12), 99, TOOLING), order: 'PO-9' } }, gesture).kind).toBe('written');
    expect(formRefusal(f.services, f.ctx(), { original: undefined, step: f.step(M(2026, 11), 5, TOOLING) })).toBeNull();
  });

  it('R-BUD-24 in a closed month the form keeps an ACTUAL entry on its line: refused before any reason is asked (Dom_BudgetPeriod.MOVE_REFUSAL); in an open month it moves', () => {
    saveEntry(f.services, f.step(M(2026, 11), 40), gesture);
    closeMonth(f.services);
    const [closed] = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 11) });
    const before = [amounts(), undoCount()];
    const moved = saveForm(f.services, f.ctx(), { original: closed, step: f.step(M(2026, 11), 40, { type: 'MANAGED', category: 'OTHER' }) }, gesture, { reason: 'wrong category' });
    expect(moved).toMatchObject({ kind: 'refused', refusal: { code: 'BUD_CLOSED_KEEPS_LINE' } });
    expect(moved.kind === 'refused' ? moved.refusal.message : '').toContain('In a closed month, an ACTUAL entry keeps its line. To move the amount, delete this entry, then add it on the other line (each change asks for a reason).');
    expect([amounts(), undoCount()]).toEqual(before);
    // Its amount still changes there, with the reason the closed month asks for.
    expect(saveForm(f.services, f.ctx(), { original: closed, step: f.step(M(2026, 11), 45, TOOLING) }, gesture)).toMatchObject({ kind: 'ask', question: 'reason' });
    // An entry of the open month changes line (R-BUD-18).
    const [open] = cellEntries(f.ctx(), f.project.id, { scenario: 'ACTUAL', dims: TOOLING, month: M(2026, 12) });
    expect(formRefusal(f.services, f.ctx(), { original: open, step: f.step(M(2026, 12), 120.5, { type: 'MANAGED', category: 'OTHER' }) })).toBeNull();
  });

  it('R-BUD-18 an entry that leaves its activity for the category asks first; one that keeps its scope does not', () => {
    saveEntry(f.services, f.step(M(2026, 11), 70, { type: 'MANAGED', category: 'OTHER', item: manual }), gesture);
    const original = projectEntries(f.ctx(), f.project.id).find((entry) => entry.dims.item === manual)!;
    // Still on its PN Level: it keeps a scope, nothing is asked.
    expect(leaveQuestion(f.services, f.ctx(), { original, step: f.step(M(2026, 11), 70, { type: 'MANAGED', category: 'OTHER', line: f.x1.id }) })).toBe('');
    const question = leaveQuestion(f.services, f.ctx(), { original, step: f.step(M(2026, 11), 70, { type: 'MANAGED', category: 'OTHER' }) });
    expect(question).toContain('OTHER');
    expect(question.endsWith('?') || question.includes('?')).toBe(true);
    expect(leaveQuestion(f.services, f.ctx(), { original, step: f.step(M(2026, 11), 80, original.dims) })).toBe('');
    expect(leaveQuestion(f.services, f.ctx(), { step: f.step(M(2026, 11), 80) })).toBe('');
  });
});
