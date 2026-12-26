// The cells of the Budget grid the adjustments and the draft of the baseline
// own, through the registry the grid asks (application/budget/extensions):
// which rows take a total typed, what is handed to the window, the notice and
// the marks of an adjustment off its total, the lines of the open draft.
// Oracle: Tst_TotalAdjust.TestActualTotal (PN1 6,000; "Unknown PN Level" 350; total 6,350).
import { beforeEach, describe, expect, it } from 'vitest';
import { adjustExtension, type AdjustHost } from '../../../src/application/budget-adjust/cells';
import { saveSubtotal, type SubtotalCell, type SubtotalWindow } from '../../../src/application/budget-adjust/group';
import type { TotalWindow } from '../../../src/application/budget-adjust/total';
import { draftExtension } from '../../../src/application/budget-versions/cells';
import { applyRevision, startRevision } from '../../../src/application/budget-versions/revisions';
import { saveEntry } from '../../../src/application/budget/entries';
import { cellExtension, entryOpenedInExtension, openedInExtension, registerCellExtension, typedInExtensions } from '../../../src/application/budget/extensions';
import { cellList } from '../../../src/application/budget/pivot-cell';
import { editReport } from '../../../src/application/budget/pivot-edit';
import { buildPivot, cellAmount, type PivotModel, type PivotRow } from '../../../src/application/budget/pivot-model';
import { pivotNotice } from '../../../src/application/budget/pivot-summary';
import type { PivotOptions } from '../../../src/domain/budget/pivot-state';
import { trackerPack } from '../../../src/packs/tracker';
import { budgetFixture, M, type BudgetFixture } from '../budget/support';

const OPTIONS = trackerPack.views.find((view) => view.id === 'budget')!.options as PivotOptions;
let f: BudgetFixture;
let asked: { cell: SubtotalCell; window: SubtotalWindow | TotalWindow }[];
let said: string[];
const nov = M(2026, 11);

beforeEach(async () => {
  f = await budgetFixture('2026-11-10');
  asked = [];
  said = [];
  const host: AdjustHost = { ask: (cell, window) => asked.push({ cell, window }), edit: (_project, id) => said.push(`edit:${id}`), inform: (_title, text) => said.push(text), note: (text) => said.push(text) };
  registerCellExtension(f.ws.store, adjustExtension(host));
  registerCellExtension(f.ws.store, draftExtension({ inform: (text) => said.push(text) }));
  expect(saveEntry(f.services, f.step(nov, '6000', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }), { label: 'Entry' }).kind).toBe('written');
});

const pivot = (raw: Record<string, unknown> = {}): PivotModel => buildPivot(f.services, OPTIONS, { layout: 'ACTUAL', total: true, ...raw }, f.project.id)!;
const col = (model: PivotModel, header = 'Nov 2026'): number => model.headers.indexOf(header);
const row = (model: PivotModel, label: string, role?: string): PivotRow => model.rows.find((candidate) => candidate.label === label && (role === undefined || candidate.role === role))!;
const type = (model: PivotModel, target: PivotRow, value: number | null, header?: string) => typedInExtensions(f.services, model, [{ rowId: target.id, column: col(model, header), value }]);

describe('the cells of the adjustments in the Budget grid (F-BUD-29, R-BUD-54, R-BUD-60..62)', () => {
  it('Tst_TotalAdjust.TestActualTotal: TOTAL typed 6,350 on lines of 6,000 records 350 under "Unknown PN Level"; the grid shows PN1 6,000, the group 350, the total 6,350', () => {
    let model = pivot();
    const total = model.rows.find((candidate) => candidate.role === 'total')!;
    expect(cellExtension(f.services, model, total, col(model))?.extension.id).toBe('budget-adjust');
    // A line of entries stays the grid's own.
    expect(cellExtension(f.services, model, model.rows.find((candidate) => candidate.role === 'direct')!, col(model))).toBeUndefined();
    expect(type(model, total, 635000)).toMatchObject({ taken: 1, rest: [], refusals: [] });
    expect(asked).toHaveLength(1);
    expect(asked[0]!.window.title).toBe('Adjust a Subtotal - Nov 2026');
    expect(asked[0]!.window.notes).toContain('Its Adjustment line holds the difference, 350.00 USD.');
    expect(saveSubtotal(f.services, asked[0]!.cell, { reason: 'Accrual' })).toEqual({ kind: 'done', changed: true });
    model = pivot();
    const at = (target: PivotRow): number | null => cellAmount(model, target, col(model));
    expect(at(model.rows.find((candidate) => candidate.role === 'total')!)).toBe(635000);
    expect(at(row(model, 'P/N 0332417130'))).toBe(600000);
    expect(at(row(model, 'Unknown PN Level'))).toBe(35000);
    // Under the MANAGED filter the UNKNOWN adjustment is left out (Tst_TotalAdjust: 5,050 of 5,400).
    const managed = pivot({ filter: { type: ['MANAGED'] } });
    expect(cellAmount(managed, managed.rows.find((candidate) => candidate.role === 'total')!, col(managed))).toBe(600000);
    // R-BUD-62: the group of the totals takes no total; its Adjustment line says how it works, and shows its facts.
    const group = row(model, 'Unknown PN Level');
    expect(type(model, group, 100).refusals[0]!.reason).toContain('This group holds the adjustments typed into a total of the project');
    const line = row(model, 'Adjustment');
    expect(type(model, line, 100).refusals[0]!.reason).toContain('This group holds the adjustments typed into a total of the project');
    expect(openedInExtension(f.services, model, line, col(model))).toBe(true);
    expect(said[said.length - 1]).toContain('Unknown PN Level / UNKNOWN / Adjustment (ACTUAL), Nov 2026: 350.00 USD.\nTotal typed: 6,350.00 USD.');
  });

  it('R-BUD-54, R-BUD-60: a subtotal opens its window with what the cell shows; a column of several months and a paste are refused; a blank removes at once', () => {
    // An actual on an activity: its category is a subtotal above it.
    const design = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    saveEntry(f.services, f.step(nov, '', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }), { label: 'Entry' });
    saveEntry(f.services, f.step(nov, '6000', { type: 'MANAGED', category: 'TOOLING', item: design.id }), { label: 'Entry' });
    let model = pivot();
    const tooling = row(model, 'TOOLING', 'rollup');
    expect(type(model, tooling, 650000)).toMatchObject({ taken: 1, refusals: [] });
    expect(asked[0]!.cell).toMatchObject({ month: nov, shown: 600000, path: 'P/N 0332417130 / MANAGED / TOOLING', node: { role: 'rollup', line: f.x1.id, type: 'MANAGED', category: 'TOOLING' } });
    expect(asked[0]!.window.notes[0]).toBe('Typed into P/N 0332417130 / MANAGED / TOOLING (ACTUAL), Nov 2026.');
    saveSubtotal(f.services, asked[0]!.cell, { reason: 'Invoice to come' });
    model = pivot();
    // Several cells in one gesture: none is written.
    const both = typedInExtensions(f.services, model, [{ rowId: row(model, 'TOOLING', 'rollup').id, column: col(model), value: 1 }, { rowId: row(model, 'MANAGED', 'rollup').id, column: col(model), value: 2 }]);
    expect(both.refusals.map((refusal) => refusal.reason)).toEqual(Array(2).fill('Nothing was written: this change reaches a subtotal (or an Adjustment line).\n\nA subtotal is typed one cell at a time: its Adjustment line takes the difference, with a reason.'));
    // The gesture is refused whole: the line of an entry pasted with a subtotal is not written either; a block blanked leaves the subtotal alone.
    const entry = model.rows.find((candidate) => candidate.role === 'direct' && candidate.items.includes(design.id))!;
    const mixed = typedInExtensions(f.services, model, [{ rowId: entry.id, column: col(model), value: 100 }, { rowId: row(model, 'TOOLING', 'rollup').id, column: col(model), value: 1 }]);
    expect(mixed).toMatchObject({ rest: [], taken: 2 });
    expect(mixed.refusals.map((refusal) => refusal.rowId)).toEqual([entry.id, row(model, 'TOOLING', 'rollup').id]);
    const blanked = typedInExtensions(f.services, model, [{ rowId: entry.id, column: col(model), value: null }, { rowId: row(model, 'TOOLING', 'rollup').id, column: col(model), value: null }]);
    expect(blanked).toMatchObject({ rest: [{ rowId: entry.id, value: null }], refusals: [] });
    expect(f.entries().filter((rec) => rec.sourceType === 'ADJUSTMENT')).toHaveLength(1);
    // R-BUD-55 (1): a column of several months answers with its own refusal.
    expect(type(model, row(model, 'TOOLING', 'rollup'), 100, 'Remaining 2027').refusals[0]!.reason).toBe('Type the total of one month: this column adds up several months (a year, Before, After or Not dated).\n\nShow the month (Detailed Months, From / To) to type its total.');
    // The notice of the grid names the adjustment once its lines move; its cells are marked.
    saveEntry(f.services, f.step(nov, '6100', { type: 'MANAGED', category: 'TOOLING', item: design.id }), { label: 'Entry' });
    model = pivot();
    expect(pivotNotice(f.services, model)).toContain('ADJUSTMENT OFF TARGET: Nov 2026 ACTUAL P/N 0332417130 / MANAGED / TOOLING (6,600.00 USD, typed 6,500.00 USD)');
    expect(cellExtension(f.services, model, row(model, 'TOOLING', 'rollup'), col(model))?.marked).toBe(true);
    expect(cellExtension(f.services, model, row(model, 'MANAGED', 'rollup'), col(model))?.marked).toBe(false);
    // R-BUD-51 (Tst_BudgetFilters.TestFilteredOffTarget): under a filter by activity the notice names the whole budget and no row shown is marked.
    const filtered = pivot({ status: 'active' });
    expect(filtered.kept).not.toBeNull();
    expect(pivotNotice(f.services, filtered)).toContain('ADJUSTMENT OFF TARGET in the whole budget, hidden by the filter: Nov 2026 ACTUAL P/N 0332417130 / MANAGED / TOOLING (6,600.00 USD, typed 6,500.00 USD)');
    expect(filtered.rows.some((candidate) => cellExtension(f.services, filtered, candidate, col(filtered))?.marked)).toBe(false);
    // A blank removes the adjustment without a window (an open month asks no reason).
    asked = [];
    expect(type(model, row(model, 'TOOLING', 'rollup'), null)).toMatchObject({ taken: 1, refusals: [] });
    expect(asked).toHaveLength(0);
    expect(f.entries().filter((rec) => rec.sourceType === 'ADJUSTMENT')).toHaveLength(0);
  });

  it('R-BUD-77 a block pasted over several months of the FORECAST total writes none and the report counts them, one total at a time (Bmx_Text.PasteReport, V-222)', () => {
    const model = pivot({ layout: 'FORECAST' });
    const total = model.rows.find((candidate) => candidate.role === 'total' && candidate.nature === 'computed')!;
    const inputs = [{ rowId: total.id, column: col(model), value: 80000 }, { rowId: total.id, column: col(model, 'Dec 2026'), value: 90000 }];
    const pasted = typedInExtensions(f.services, model, inputs);
    expect(pasted).toMatchObject({ rest: [], refusals: [], answered: false });
    expect(asked).toHaveLength(0);
    const report = editReport(f.services, { written: 0, skipped: pasted.left.map((cell) => ({ ...cell, code: 'total' })) });
    expect(report).toBe('0 cell(s) updated.\nCells skipped:\n- 2 on the FORECAST total: type one total of the FORECAST at a time (each one asks for its reason).');
    // Typed alone it opens its window: the grid announces nothing, the amount is not written yet.
    expect(typedInExtensions(f.services, model, inputs.slice(0, 1))).toMatchObject({ refusals: [], left: [], answered: true });
    expect(asked).toHaveLength(1);
  });

  it('R-BUD-55 the window of a subtotal names its place, also where several scenarios are shown side by side (Dom_BudgetRows.RowPath)', () => {
    const model = pivot({ layout: 'ALL' });
    const managed = model.rows.find((candidate) => candidate.scenario === 'ACTUAL' && candidate.role === 'rollup' && candidate.path.length === 2 && candidate.path[1] === 'MANAGED')!;
    type(model, managed, 700000);
    expect(asked[0]!.window.notes[0]).toBe('Typed into P/N 0332417130 / MANAGED (ACTUAL), Nov 2026.');
    // R-BUD-46: the list of what a cell adds up says the same place, not the name of the scenario twice.
    expect(cellList(f.services, model, managed, col(model)).context).toContain('P/N 0332417130 / MANAGED');
  });

  it('F-BUD-26: the total of the computed scenario goes to its own window, with the type to choose under ALL', () => {
    f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    const model = pivot({ layout: 'FORECAST' });
    const total = model.rows.find((candidate) => candidate.role === 'total')!;
    expect(type(model, total, 20000, 'Dec 2026')).toMatchObject({ taken: 1, refusals: [] });
    expect(asked[0]!.window).toMatchObject({ title: 'Forecast Total - Dec 2026', types: ['MANAGED', 'CAPITAL'] });
    expect(saveSubtotal(f.services, asked[0]!.cell, { type: 'CAPITAL', reason: 'Quote' })).toEqual({ kind: 'done', changed: true });
    expect(f.entries().find((rec) => rec.sourceType === 'ADJUSTMENT')).toMatchObject({ budgetType: 'CAPITAL', amount: 5000, targetAmount: 20000, sourceReference: 'ALL' });
    // F-BUD-27: a double click on its ADJUSTMENT line opens the window of the adjustment.
    const shown = pivot({ layout: 'FORECAST' });
    const line = shown.rows.find((candidate) => candidate.role === 'direct' && candidate.label === 'ADJUSTMENT')!;
    expect(openedInExtension(f.services, shown, line, col(shown, 'Dec 2026'))).toBe(true);
    expect(said[said.length - 1]).toBe(`edit:${f.entries().find((rec) => rec.sourceType === 'ADJUSTMENT')!.id}`);
    // Tst_BudgetAdjust.TestCellEntries, TestSort, TestColumns: what the total of the month adds up lists the activity and the adjustment, the largest first;
    // the adjustment belongs to its month only, and to the whole row.
    const totalRow = shown.rows.find((candidate) => candidate.role === 'total')!;
    expect(cellList(f.services, shown, totalRow, col(shown, 'Dec 2026')).lines.map((listed) => listed.amount)).toEqual([15000, 5000]);
    expect(cellList(f.services, shown, totalRow, col(shown, 'Nov 2026')).lines.map((listed) => listed.amount).filter((amount) => amount !== 0)).toEqual([]);
    expect(cellList(f.services, shown, totalRow, null).lines.map((listed) => listed.amount)).toEqual([15000, 5000]);
    // R-BUD-52: typed, the line says where its total is typed; a month without an adjustment says so.
    expect(type(shown, line, 100, 'Dec 2026').refusals[0]!.reason).toBe('Type the total in the TOTAL row, or double-click to edit the adjustment. The TOTAL row shows when Show the project total is ticked in Budget Filters...');
    // The line is its own cell and takes no typing: the grid says the same words when a key is pressed there, and hands the double click over.
    expect(cellExtension(f.services, shown, line, col(shown, 'Dec 2026'))?.locked).toBe('Type the total in the TOTAL row, or double-click to edit the adjustment. The TOTAL row shows when Show the project total is ticked in Budget Filters...');
    expect(cellExtension(f.services, shown, row(shown, 'TOTAL PROJECT'), col(shown, 'Dec 2026'))?.locked).toBeUndefined();
    expect(openedInExtension(f.services, shown, line, col(shown, 'Nov 2026'))).toBe(true);
    expect(said[said.length - 1]).toBe('Nov 2026 has no adjustment of CAPITAL.\n\nType the month in the FORECAST total to make one.');
  });
});

describe('"Open" on the line of an adjustment in the list of a cell (R-BUD-46, Bmx_CellList.RunGesture)', () => {
  it('R-BUD-46, F-BUD-27: the adjustment of the FORECAST total opens its own window, never the row of the ledger behind it', () => {
    f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    let model = pivot({ layout: 'FORECAST' });
    type(model, model.rows.find((candidate) => candidate.role === 'total')!, 20000, 'Dec 2026');
    saveSubtotal(f.services, asked[0]!.cell, { type: 'CAPITAL', reason: 'Quote' });
    model = pivot({ layout: 'FORECAST' });
    const adjustment = f.entries().find((rec) => rec.sourceType === 'ADJUSTMENT')!;
    const lines = cellList(f.services, model, model.rows.find((candidate) => candidate.role === 'total')!, col(model, 'Dec 2026')).lines;
    // The line of the activity opens the activity; the line of the adjustment is owned: no record of the ledger is offered.
    expect(lines.map((line) => [line.amount, line.open?.entity ?? null, line.owned?.id ?? null])).toEqual([[15000, 'activity', null], [5000, null, adjustment.id]]);
    expect(entryOpenedInExtension(f.services, model, lines[1]!.owned!)).toBe(true);
    expect(said[said.length - 1]).toBe(`edit:${adjustment.id}`);
    // An entry that is no adjustment is nobody's: the list opens its record.
    expect(entryOpenedInExtension(f.services, model, { scenario: 'FORECAST', dims: {}, month: nov, amount: 1, id: 'x' })).toBe(false);
  });

  it('R-BUD-46, R-BUD-62: the line of a subtotal typed in the ACTUAL says what it holds, as a double click on its Adjustment line does', () => {
    let model = pivot();
    type(model, model.rows.find((candidate) => candidate.role === 'total')!, 635000);
    saveSubtotal(f.services, asked[0]!.cell, { reason: 'Accrual' });
    model = pivot();
    const lines = cellList(f.services, model, model.rows.find((candidate) => candidate.role === 'total')!, col(model)).lines;
    const owned = lines.find((line) => line.owned);
    expect(owned).toMatchObject({ amount: 35000, open: null });
    // R-BUD-46 (Bmx_CellList.CellRows, LIST_ADJUSTMENT): an adjustment is listed as a line "Adjustment", never under the mark of its place in the rows.
    expect(owned!.values.join('|')).not.toContain('~');
    expect(owned!.values).toContain('Adjustment');
    // The list of an ACTUAL cell is not the list of a forecast: it says so, and the screen titles it "Entries of this Cell".
    expect(cellList(f.services, model, model.rows.find((candidate) => candidate.role === 'total')!, col(model)).computed).toBe(false);
    const forecast = pivot({ layout: 'FORECAST' });
    expect(cellList(f.services, forecast, forecast.rows[0]!, null).computed).toBe(true);
    expect([f.ws.i18n.t('budget.pivot.list.title'), f.ws.i18n.t('budget.pivot.list.title.entered')]).toEqual(['Forecast of the Cell', 'Entries of this Cell']);
    expect(lines.filter((line) => !line.owned).every((line) => line.open?.entity === 'budgetEntry')).toBe(true);
    expect(entryOpenedInExtension(f.services, model, owned!.owned!)).toBe(true);
    expect(said[said.length - 1]).toContain('Unknown PN Level / UNKNOWN / Adjustment (ACTUAL), Nov 2026: 350.00 USD.\nTotal typed: 6,350.00 USD.');
  });
});

describe('the rows of the adjustments in the Budget grid (Tst_GroupAdjust.TestActualGrid, TestForecastGrid, Tst_BudgetAdjust.TestRows)', () => {
  const shape = (model: PivotModel, header: string): string[] => model.rows.map((candidate) => `${'  '.repeat(candidate.indent)}${candidate.label.replace(/\s+/g, ' ')} [${candidate.role}] ${cellAmount(model, candidate, col(model, header)) ?? ''}`);
  const typeInto = (model: PivotModel, target: PivotRow, value: number, header: string, reason: string): void => {
    asked = [];
    expect(type(model, target, value, header)).toMatchObject({ taken: 1, refusals: [] });
    expect(saveSubtotal(f.services, asked[0]!.cell, { reason })).toEqual({ kind: 'done', changed: true });
  };

  it('Tst_GroupAdjust.TestActualGrid: TOOLING typed 10,000 over 8,500, then MANAGED typed 10,200: one Adjustment line per subtotal adjusted, every total above counts them', () => {
    const design = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    const build = f.activity({ transition: f.x1.id, type: f.partTypes[1]!.id });
    saveEntry(f.services, f.step(nov, '', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id }), { label: 'Entry' });
    saveEntry(f.services, f.step(nov, '5000', { type: 'MANAGED', category: 'TOOLING', item: design.id }), { label: 'Entry' });
    saveEntry(f.services, f.step(nov, '3500', { type: 'MANAGED', category: 'TOOLING', item: build.id }), { label: 'Entry' });
    typeInto(pivot(), row(pivot(), 'TOOLING', 'rollup'), 1000000, 'Nov 2026', 'Invoice to come');
    typeInto(pivot(), row(pivot(), 'MANAGED', 'rollup'), 1020000, 'Nov 2026', 'Accrual');
    // The amounts of the oracle, to the cent: 10,200 on the total, the PN Level and MANAGED; TOOLING shows the total typed; its lines as they were.
    // (The Adjustment of MANAGED sits under its reserved category: one row more than the original, the same amounts.)
    // (Two activities of one category come in the order of their keys: the two lines are read in either order.)
    const drawn = shape(pivot(), 'Nov 2026');
    expect([...drawn.slice(0, 4), ...drawn.slice(4, 6).sort(), ...drawn.slice(6)]).toEqual([
      'TOTAL PROJECT [total] 1020000',
      'P/N 0332417130 [rollup] 1020000',
      '  MANAGED [rollup] 1020000',
      '    TOOLING [rollup] 1000000',
      '      5012 Approval [direct] 350000',
      '      CR / CRAM Created [direct] 500000',
      '      Adjustment [direct] 150000',
      '    ADJUSTMENT [rollup] 20000',
      '      Adjustment [direct] 20000',
    ]);
    // "blank where none"; the lines still take their month, the Adjustment lines take nothing.
    const model = pivot();
    expect(cellAmount(model, model.rows[6]!, col(model, 'Dec 2026'))).toBeNull();
    expect(cellExtension(f.services, model, model.rows[4]!, col(model))).toBeUndefined();
    expect(cellExtension(f.services, model, model.rows[5]!, col(model))).toBeUndefined();
    expect(type(model, model.rows[6]!, 1, 'Nov 2026').refusals[0]!.reason).toContain('This line holds the adjustment of the subtotal above it.');
    // F-BUD-30: an Adjustment line takes no typing (the same words) and shows its facts on a double click; the subtotal above it is typed.
    expect(cellExtension(f.services, model, model.rows[6]!, col(model))?.locked).toContain('This line holds the adjustment of the subtotal above it.');
    expect(cellExtension(f.services, model, model.rows[6]!, col(model, 'Remaining 2027'))?.locked).toContain('Type the total of one month');
    expect(cellExtension(f.services, model, model.rows[3]!, col(model))).toMatchObject({ locked: undefined });
    said = [];
    expect(openedInExtension(f.services, model, model.rows[6]!, col(model))).toBe(true);
    expect(said[0]).toContain('1,500.00 USD');
    expect(said[0]).toContain('Invoice to come');
  });

  it('Tst_GroupAdjust.TestForecastGrid, Tst_BudgetAdjust.TestRows: the adjustment of the FORECAST total sits last, beside the PN Levels, under none: no subtotal counts it', () => {
    f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 10000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    const forecast = (): PivotModel => pivot({ layout: 'FORECAST' });
    typeInto(forecast(), row(forecast(), 'MANAGED', 'rollup'), 10700, 'Dec 2026', 'Quote');
    asked = [];
    type(forecast(), forecast().rows.find((candidate) => candidate.role === 'total')!, 11200, 'Dec 2026');
    expect(saveSubtotal(f.services, asked[0]!.cell, { type: 'MANAGED', reason: 'Reserve' })).toEqual({ kind: 'done', changed: true });
    // 100 + 7 + 5: "the total counts both"; the PN Level and MANAGED count "its adjustment, not that of the total".
    expect(shape(forecast(), 'Dec 2026')).toEqual([
      'TOTAL PROJECT [total] 11200',
      'P/N 0332417130 [rollup] 10700',
      '  MANAGED [rollup] 10700',
      '    OTHER [rollup] 10000',
      '      CR / CRAM Created [direct] 10000',
      '    ADJUSTMENT [rollup] 700',
      '      Adjustment [direct] 700',
      // TestRows: "the ADJUSTMENT line comes after every PN Level", "under none of them"; it shows the adjustment and takes nothing.
      'ADJUSTMENT [rollup] 500',
      '  MANAGED [rollup] 500',
      '    ADJUSTMENT [direct] 500',
    ]);
    // The subtotal typed again shows what the data gives: no stale total (R-BUD-55 (6)) though an adjustment of the total exists.
    asked = [];
    expect(type(forecast(), row(forecast(), 'MANAGED', 'rollup'), 10800, 'Dec 2026')).toMatchObject({ taken: 1, refusals: [] });
    expect(asked[0]!.window.notes).toContain('Its Adjustment line holds the difference, 8.00 USD (now 7.00 USD).');
    // R-PLN-37 (Tst_TotalAdjust.TestForecastRecord): the baseline taken from this forecast records every adjustment as ADJUSTMENT under its budget type,
    // without its PN Level (5 + 7), beside the lines too: the PN Level keeps what its activities forecast.
    startRevision(f.services, f.project.id, 'forecast');
    const baseline = pivot({ layout: 'BASELINE' });
    expect(shape(baseline, 'Dec 2026').slice(-3)).toEqual(['ADJUSTMENT [rollup] 1200', '  MANAGED [rollup] 1200', '    ADJUSTMENT [direct] 1200']);
    expect(cellAmount(baseline, row(baseline, 'P/N 0332417130', 'rollup'), col(baseline, 'Dec 2026'))).toBe(10000);
    expect(cellAmount(baseline, baseline.rows.find((candidate) => candidate.role === 'total')!, col(baseline, 'Dec 2026'))).toBe(11200);
  });
});

describe('the lines of the open draft in the Budget grid (F-BUD-33, R-BUD-82)', () => {
  it('the lines of the baseline take amounts while a revision is open; a rollup and an approved version stay locked', () => {
    const design = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    startRevision(f.services, f.project.id, 'forecast');
    const model = pivot({ layout: 'BASELINE' });
    const line = model.rows.find((candidate) => candidate.role === 'direct' && candidate.items.includes(design.id))!;
    const index = col(model, 'Dec 2026');
    expect(cellExtension(f.services, model, line, index)?.extension.id).toBe('budget-versions');
    expect(cellExtension(f.services, model, model.rows.find((candidate) => candidate.role === 'total')!, index)).toBeUndefined();
    expect(typedInExtensions(f.services, model, [{ rowId: line.id, column: index, value: 17550 }])).toMatchObject({ taken: 1, refusals: [] });
    expect(f.entries().find((rec) => rec.entryType === 'BASELINE' && rec.activity === design.id)).toMatchObject({ amount: 17550, sourceType: 'MANUAL' });
    // R-BUD-82: a double click says how the draft is typed.
    expect(openedInExtension(f.services, model, line, index)).toBe(true);
    expect(said[said.length - 1]).toContain('draft');
    // F-BUD-38, R-BUD-80: once approved the version is read-only; with a new draft open, the approved version chosen for display stays read-only.
    expect(applyRevision(f.services, f.project.id, { approvedBy: 'Lea' }).ok).toBe(true);
    const approved = pivot({ layout: 'BASELINE' });
    const lineOf = (shown: PivotModel): PivotRow => shown.rows.find((candidate) => candidate.role === 'direct' && candidate.items.includes(design.id))!;
    expect(cellExtension(f.services, approved, lineOf(approved), col(approved, 'Dec 2026'))).toBeUndefined();
    expect(openedInExtension(f.services, approved, lineOf(approved), col(approved, 'Dec 2026'))).toBe(true);
    expect(said[said.length - 1]).toBe('This baseline amount is frozen: it is the forecast as it was when the baseline was taken.\n\nBaseline > Start Revision takes the forecast of today into a new version; Update Draft from Forecast takes it again into the open revision.');
    startRevision(f.services, f.project.id, 'forecast');
    const chosen = pivot({ layout: 'BASELINE', versions: { [f.project.id]: '1' } });
    expect(chosen.version.shown).toBe('1');
    expect(cellExtension(f.services, chosen, lineOf(chosen), col(chosen, 'Dec 2026'))).toBeUndefined();
    expect(cellAmount(chosen, lineOf(chosen), col(chosen, 'Dec 2026'))).toBe(17550);
    const active = pivot({ layout: 'BASELINE' });
    expect(cellExtension(f.services, active, lineOf(active), col(active, 'Dec 2026'))?.extension.id).toBe('budget-versions');
  });
});
