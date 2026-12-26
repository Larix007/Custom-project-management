// The pivot view of the budget on a Tracker workspace and on the generic pack:
// its rows, what each cell takes and why, the notice and the line of filters
// with the exact words of the Tracker (Bmx_Text.FilterLines / NoticeText,
// Tst_BudgetFilters: TestFilterLines, TestForecastActualGrid, TestProjectTotal,
// TestActivityTexts; Tst_BudgetGroups.TestTexts).
import { beforeEach, describe, expect, it } from 'vitest';
import { chooseDisplayCurrency, setRate } from '../../../src/application/budget/currencies';
import { saveEntry } from '../../../src/application/budget/entries';
import { budgetGrid } from '../../../src/application/budget/grid';
import { cellList, cellOpening, rowRecord } from '../../../src/application/budget/pivot-cell';
import { entryDetails, entryList } from '../../../src/application/budget/pivot-entries';
import { buildPivot, cellAmount, pivotCell, pivotDefaults, type PivotModel, type PivotRow } from '../../../src/application/budget/pivot-model';
import { filterLines, pivotNotice } from '../../../src/application/budget/pivot-summary';
import type { PivotOptions } from '../../../src/domain/budget/pivot-state';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { budgetFixture, genericBudget, M, type BudgetFixture } from './support';

const OPTIONS = trackerPack.views.find((view) => view.id === 'budget')!.options as PivotOptions;
const gesture = { label: 'Budget Entry' };
let f: BudgetFixture;
let activity: string;

const pivot = (raw: Record<string, unknown> = {}): PivotModel => buildPivot(f.services, OPTIONS, raw, f.project.id)!;
const column = (model: PivotModel, header: string): number => model.headers.indexOf(header);
const rowOf = (model: PivotModel, label: string, role: string, scenario?: string): PivotRow =>
  model.rows.find((row) => row.label === label && row.role === role && (scenario === undefined || row.scenario === scenario))!;
const shape = (model: PivotModel): string[] => model.rows.map((row) => `${'  '.repeat(row.indent)}${row.label} [${row.role}]`);

beforeEach(async () => {
  f = await budgetFixture();
  // One activity of P/N 0332417130 whose months are typed (1,000.00, nothing dated yet), and an ACTUAL of 120.50 at the project level.
  activity = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 100000, spreadMode: 'MANUAL' }).id;
  saveEntry(f.services, f.step(M(2026, 11), 120.5), gesture);
});

describe('the rows of the pivot view (Bmx_View, Dom_BudgetGrid.BuildGrid)', () => {
  it('F-BUD-01 R-BUD-71 the pack declares the view: kind pivot, its five layouts, FORECAST first; the settings of the Tracker give the first values', () => {
    expect(trackerPack.views.find((view) => view.id === 'budget')).toMatchObject({ kind: 'pivot', label: 'Budget', scope: 'project' });
    expect(pivotDefaults(f.ctx(), OPTIONS)).toEqual({ layout: 'FORECAST', detailed: 12, depth: 4 });
    const model = pivot();
    expect(model.layouts.map((layout) => layout.key)).toEqual(['BASELINE', 'FORECAST', 'ACTUAL', 'FORECAST + ACTUAL', 'ALL']);
    expect(model.layout.key).toBe('FORECAST');
    expect(model.period).toEqual({ from: M(2026, 1), to: M(2028, 12) });
    expect(model.levels.map((level) => level.key)).toEqual(['line', 'type', 'category', 'item']);
  });

  it('R-BUD-71 C-BUD-06 C-BUD-07 C-BUD-09 a workspace left with its filters opens as it was: the settings are the first values of the view', () => {
    f.ws.settings.set('Tracker_BudgetView', 'forecast_actual');
    f.ws.settings.set('Tracker_BudgetLevel', 'CATEGORY');
    f.ws.settings.set('Tracker_BudgetPastMonths', 'By Year');
    f.ws.settings.set('Tracker_BudgetProjectTotal', true);
    f.ws.settings.set('Tracker_BudgetTypeFilter', 'CAPITAL');
    f.ws.settings.set('Tracker_BudgetActivityStatus', 'Completed');
    expect(pivotDefaults(f.ctx(), OPTIONS)).toMatchObject({ layout: 'forecast_actual', depth: 3, pastByYear: true, total: true, filter: { type: ['CAPITAL'] }, status: 'done' });
    const model = pivot();
    expect(model.layout.key).toBe('FORECAST + ACTUAL');
    expect(model.state).toMatchObject({ depth: 3, total: true, status: 'done' });
    // What the user chooses in the view wins over the settings.
    expect(pivot({ layout: 'ACTUAL', status: 'all' }).layout.key).toBe('ACTUAL');
  });

  it('F-BUD-06 R-BUD-01 C-BUD-09 one scenario: the tree of the Tracker, the rows that add up above the lines; the total hidden by default (TestProjectTotal)', () => {
    expect(shape(pivot({ layout: 'ACTUAL' }))).toEqual([
      'Project level [rollup]', '  MANAGED [rollup]', '    TOOLING [direct]',
      'P/N 0332417130 [rollup]', '  MANAGED [rollup]', '    OTHER [rollup]', '      CR / CRAM Created [direct]',
    ]);
    const shown = pivot({ layout: 'ACTUAL', total: true });
    expect(shown.rows[0]).toMatchObject({ label: 'TOTAL PROJECT', role: 'total' });
    expect(shown.rows.length).toBe(8);
    expect(shown.rows[0]!.amounts.total).toBe(12050);
    // The header of the rows names the levels of the tree, in the words of the pack.
    expect(shown.rowsTitle).toBe('PN Level / Budget Type / Expense Category / Activity');
  });

  it('F-BUD-04 C-BUD-02 several scenarios: a label per node and one row per scenario under it; two totals lead (TestForecastActualGrid)', () => {
    const model = pivot({ layout: 'FORECAST + ACTUAL', total: true });
    expect(model.rows.slice(0, 2).map((row) => [row.label, row.role, row.amounts.total])).toEqual([['TOTAL FORECAST', 'total', 100000], ['TOTAL ACTUAL', 'total', 12050]]);
    expect(model.rows.filter((row) => row.scenario === 'BASELINE')).toHaveLength(0);
    const node = model.rows.findIndex((row) => row.label === 'CR / CRAM Created' && row.role === 'structure');
    expect(model.rows.slice(node + 1, node + 3).map((row) => [row.scenario, row.role])).toEqual([['FORECAST', 'direct'], ['ACTUAL', 'direct']]);
    expect(model.rows[node + 1]!.amounts.total).toBe(100000);
    expect(pivot({ layout: 'ALL', total: true }).rows.slice(0, 3).map((row) => row.label)).toEqual(['TOTAL BASELINE', 'TOTAL FORECAST', 'TOTAL ACTUAL']);
  });

  it('F-BUD-10 C-BUD-06 the depth shown: at the level of the categories, the activity adds up into its category', () => {
    const model = pivot({ layout: 'FORECAST', depth: 3 });
    // The category adds up its activity: a row that adds up, never typed (R-BUD-01).
    expect(shape(model)).toEqual(['P/N 0332417130 [rollup]', '  MANAGED [rollup]', '    OTHER [rollup]']);
    expect(model.rows[2]!.amounts.total).toBe(100000);
    expect(model.rows[2]!.items).toEqual([activity]);
    expect(shape(pivot({ layout: 'FORECAST', depth: 1 }))).toEqual(['P/N 0332417130 [rollup]']);
  });

  it('F-BUD-10 a group folded hides its rows and keeps its amounts; the nodes that fold are known', () => {
    const open = pivot({ layout: 'ACTUAL' });
    const line = open.rows.find((row) => row.label === 'P/N 0332417130')!;
    expect(line.node).toBeDefined();
    expect(open.foldable).toContain(line.node);
    const folded = pivot({ layout: 'ACTUAL', collapsed: [line.node] });
    expect(shape(folded)).toEqual(['Project level [rollup]', '  MANAGED [rollup]', '    TOOLING [direct]', 'P/N 0332417130 [rollup]']);
    expect(folded.rows[3]).toMatchObject({ folded: true });
    expect(pivot({ layout: 'ACTUAL', collapsed: open.foldable }).rows.map((row) => row.label)).toEqual(['Project level', 'P/N 0332417130']);
  });

  it('F-BUD-07 R-BUD-70 C-BUD-10 the block of totals by Budget Type and Expense Category leads when the total is hidden, follows it otherwise (TestPlaceOfTheBlock, TestTexts)', () => {
    const model = pivot({ layout: 'ACTUAL', groups: true });
    expect(model.rows.slice(0, 2).map((row) => [row.label, row.role, row.amounts.total])).toEqual([['All PN Levels / MANAGED', 'grouped', 12050], ['TOOLING', 'grouped', 12050]]);
    expect(pivot({ layout: 'ACTUAL', groups: true, total: true }).rows.slice(0, 2).map((row) => row.role)).toEqual(['total', 'grouped']);
    const all = pivot({ layout: 'ALL', groups: true });
    expect(all.rows.filter((row) => row.role === 'grouped').map((row) => row.scenario)).toEqual(['BASELINE', 'BASELINE', 'BASELINE', 'FORECAST', 'FORECAST', 'FORECAST', 'ACTUAL', 'ACTUAL', 'ACTUAL']);
    // A value a scenario lacks: blank, not zero.
    expect(all.rows.find((row) => row.role === 'grouped' && row.scenario === 'BASELINE')!.amounts.total).toBeNull();
  });

  it('F-BUD-03 C-BUD-03 the filter of values keeps the lines of the Budget Type chosen', () => {
    saveEntry(f.services, f.step(M(2026, 11), 30, { type: 'CAPITAL', category: 'TOOLING' }), gesture);
    expect(pivot({ layout: 'ACTUAL', total: true }).rows[0]!.amounts.total).toBe(15050);
    const capital = pivot({ layout: 'ACTUAL', total: true, filter: { type: ['CAPITAL'] } });
    expect(capital.rows[0]!.amounts.total).toBe(3000);
    expect(shape(capital)).toEqual(['TOTAL PROJECT [total]', 'Project level [rollup]', '  CAPITAL [rollup]', '    TOOLING [direct]']);
  });

  it('F-BUD-09 R-BUD-63 R-BUD-64 C-BUD-05 C-BUD-28 the sliding columns: the detailed months then the years; no ceiling of columns (§ 8 bis A)', () => {
    const model = pivot({ layout: 'ACTUAL' });
    expect(model.headers.slice(0, 2)).toEqual(['Jan 2026', 'Feb 2026']);
    expect(model.headers.slice(-3)).toEqual(['Remaining 2027', 'Total 2027', '2028']);
    // Ten years month by month: 120 columns and the year totals, far beyond the 53 of the sheet.
    const wide = pivot({ layout: 'ACTUAL', from: M(2026, 1), to: M(2035, 12), detailed: 240 });
    expect(wide.tooMany).toBeUndefined();
    expect(wide.columns.filter((held) => held.kind === 'month').length).toBe(120);
    expect(budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: M(2026, 1), to: M(2035, 12), detailed: 240 })!.tooMany).toContain('53');
    expect(budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: M(2026, 1), to: M(2035, 12), detailed: 240, maxColumns: null })!.tooMany).toBeUndefined();
  });

  it('F-BUD-09 C-BUD-07 Past Months: month by month, or one column per past year', () => {
    const byMonth = pivot({ layout: 'ACTUAL', from: M(2025, 1), to: M(2027, 12) });
    expect(byMonth.headers.slice(0, 2)).toEqual(['Jan 2025', 'Feb 2025']);
    const byYear = pivot({ layout: 'ACTUAL', from: M(2025, 1), to: M(2027, 12), pastByYear: true });
    // The past is every month before the current one (December 2026): two columns instead of twenty-three.
    expect(byYear.headers.slice(0, 3)).toEqual(['Past 2025', 'Past 2026', 'Dec 2026']);
    expect(filterLines(f.services, byYear)[1]).toContain('Past Months: By Year');
  });

  it('F-BUD-09 R-BUD-65 R-BUD-66 an amount before the period shows in Before and counts in the total of its row', () => {
    const model = pivot({ layout: 'ACTUAL', from: M(2026, 12), to: M(2027, 12) });
    expect(model.headers).toContain('Before');
    const row = rowOf(model, 'TOOLING', 'direct');
    expect(cellAmount(model, row, column(model, 'Before'))).toBe(12050);
    expect(cellAmount(model, row, column(model, 'Dec 2026'))).toBeNull();
    expect(row.amounts.total).toBe(12050);
  });
});

describe('what each cell takes, and why (Bmx_Edit.HandleChange)', () => {
  const reason = (model: PivotModel, row: PivotRow, header: string): string => { const cell = pivotCell(f.services, model, row, column(model, header)); return cell.rule.mode === 'locked' ? cell.reason : cell.rule.mode; };

  it('R-BUD-69 a month of an ACTUAL line is typed; a month of the FORECAST line of an activity edits the activity', () => {
    const actual = pivot({ layout: 'ACTUAL' });
    expect(reason(actual, rowOf(actual, 'TOOLING', 'direct'), 'Nov 2026')).toBe('write');
    const forecast = pivot({ layout: 'FORECAST' });
    expect(reason(forecast, rowOf(forecast, 'CR / CRAM Created', 'direct'), 'Mar 2027')).toBe('computed');
  });

  it('R-BUD-69 R-BUD-76 every cell that takes nothing says why, in the words of the Tracker', () => {
    const actual = pivot({ layout: 'ACTUAL', total: true });
    expect(reason(actual, rowOf(actual, 'Project level', 'rollup'), 'Nov 2026')).toBe(
      'This row is a consolidation: it adds up the rows below it and holds no entry of its own.\n\n'
      + 'Open the ACTUAL row of the activity to change an amount; forecast amounts come from the activities, baseline amounts are typed on the lines of an open revision.');
    expect(reason(actual, rowOf(actual, 'TOOLING', 'direct'), 'Remaining 2027')).toBe(
      'This column adds up several months.\n\n'
      + 'An ACTUAL amount is entered one month at a time: type it in the cell of its month on the Budget sheet (double-click that cell to add a PO Number, a Source Reference or Comments).\n\n'
      + 'Show the month (Detailed Months, From / To in Budget Filters...) to type it.');
    const all = pivot({ layout: 'ALL' });
    expect(reason(all, rowOf(all, 'Project level', 'structure'), 'Nov 2026')).not.toBe('write');
    expect(pivotCell(f.services, all, rowOf(all, 'TOOLING', 'structure'), column(all, 'Nov 2026')).rule).toEqual({ mode: 'locked', code: 'structure' });
    expect(pivotCell(f.services, all, all.rows.find((row) => row.scenario === 'BASELINE' && row.role === 'direct')!, column(all, 'Nov 2026')).rule).toEqual({ mode: 'locked', code: 'snapshot' });
    for (const model of [actual, all]) {
      for (const row of model.rows) {
        model.columns.forEach((_column, index) => {
          const cell = pivotCell(f.services, model, row, index);
          if (cell.rule.mode === 'locked') expect(cell.reason, `${row.label} / ${model.headers[index]}`).not.toBe('');
        });
      }
    }
  });

  it('R-BUD-07 R-BUD-69 a category that holds an amount in a month closes that month on the activities under it, and says so', () => {
    saveEntry(f.services, f.step(M(2026, 11), 50, { type: 'MANAGED', category: 'OTHER', line: f.x1.id }), gesture);
    const model = pivot({ layout: 'ACTUAL' });
    const cell = pivotCell(f.services, model, rowOf(model, 'CR / CRAM Created', 'direct'), column(model, 'Nov 2026'));
    expect(cell.rule).toEqual({ mode: 'locked', code: 'heldElsewhere' });
    expect(cell.reason).not.toBe('');
    expect(pivotCell(f.services, model, rowOf(model, 'CR / CRAM Created', 'direct'), column(model, 'Oct 2026')).rule).toEqual({ mode: 'write' });
  });

  it('F-BUD-08 F-VAR-24 R-BUD-74 C-BUD-11 a view converted to another currency is read-only: every cell locked with that reason, the notice says how to return', () => {
    setRate(f.services, 'CAD', '0.8');
    expect(chooseDisplayCurrency(f.services, f.project.id, 'CAD').ok).toBe(true);
    const model = pivot({ layout: 'ACTUAL', total: true });
    expect(model.display).toMatchObject({ converted: true, shown: 'CAD' });
    expect(model.currency).toBe('CAD');
    // 120.50 USD at 1 USD = 1.25 CAD = 150.625, rounded as the Tracker rounds (Dom_Currency: Round(amount * factor, 2), half to even): 150.62.
    expect(model.rows[0]!.amounts.total).toBe(15062);
    expect(model.rows.every((row) => model.columns.every((_column, index) => pivotCell(f.services, model, row, index).rule.mode === 'locked'))).toBe(true);
    const cell = pivotCell(f.services, model, rowOf(model, 'TOOLING', 'direct'), column(model, 'Nov 2026'));
    expect(cell.rule).toEqual({ mode: 'locked', code: 'converted' });
    expect(cell.reason).toBe('The Budget shows the amounts converted from USD to CAD: it is read-only. Choose USD as the Currency in Budget Filters... to enter amounts.');
    expect(pivotNotice(f.services, model)).toBe(
      'READ-ONLY -- amounts converted from USD (the currency of the project) to CAD at 1 USD = 1.25 CAD. Choose USD as the Currency in Budget Filters... to enter amounts.');
    expect(filterLines(f.services, model)[0]).toContain('Currency: CAD (converted, read-only)');
    expect(cellOpening(f.services, model, rowOf(model, 'TOOLING', 'direct'), column(model, 'Nov 2026'))).toEqual({ kind: 'message', code: 'converted' });
    chooseDisplayCurrency(f.services, f.project.id, 'USD');
    expect(pivotCell(f.services, pivot({ layout: 'ACTUAL' }), rowOf(pivot({ layout: 'ACTUAL' }), 'TOOLING', 'direct'), column(model, 'Nov 2026')).rule).toEqual({ mode: 'write' });
  });
});

describe('the notice and the line of filters, in the words of the Tracker (Bmx_Text)', () => {
  it('R-BUD-75 C-BUD-01 C-BUD-08 the two lines of filters: the project shown, the version, every filter (TestFilterLines, TestActivityTexts)', () => {
    const lines = filterLines(f.services, pivot({ layout: 'FORECAST + ACTUAL' }));
    expect(lines[0]).toBe('Project: P-100 - Alpha  |  View: FORECAST + ACTUAL  |  Baseline Version: active  |  Currency: USD  |  Activity Types: all  |  Activity Status: All  |  Actuals closed through: Oct 2026');
    expect(lines[1]).toBe('Period: Jan 2026 to Dec 2028  |  Budget Type: ALL  |  Level: ACTIVITY  |  Detailed Months: 12  |  Past Months: By Month  |  Project total: hidden');
    const other = filterLines(f.services, pivot({ layout: 'ALL', from: M(2026, 1), to: M(2026, 6), filter: { type: ['CAPITAL'] }, depth: 1, detailed: 6, pastByYear: true, total: true, groups: true, status: 'active' }));
    expect(other[0]).toContain('View: ALL');
    expect(other[0]).toContain('Activity Types: all  |  Activity Status: Active  |  Lines without an activity: hidden');
    expect(other[1]).toBe('Period: Jan 2026 to Jun 2026  |  Budget Type: CAPITAL  |  Level: PN_LEVEL  |  Detailed Months: 6  |  Past Months: By Year  |  Project total: shown  |  Totals by Budget Type and Expense Category: shown');
  });

  it('R-BUD-75 the notice of each view (Bmx_Text.NoticeText)', () => {
    expect(pivotNotice(f.services, pivot({ layout: 'ACTUAL', total: true }))).toBe(
      "Amounts in USD. Blue cells are editable. A blank cell means no entry; zero is an explicit amount. Cream rows are subtotals; 'Not broken down' rows hold amounts entered above the detail level. "
      + 'Before, After and Not dated hold what falls outside the months shown; Total counts them.');
    expect(pivotNotice(f.services, pivot({ layout: 'FORECAST', total: true }))).toBe(
      'Amounts in USD. Cream rows are subtotals. FORECAST amounts come from the activities: type a month of an activity whose spread is Manual in amounts; for any other, open the activity. '
      + 'Before, After and Not dated hold what falls outside the months shown; Total counts them.');
    expect(pivotNotice(f.services, pivot({ layout: 'ALL', total: true }))).toContain('All three entry types.');
  });

  it('R-BUD-73 R-BUD-75 a filter by activity is said first; a hidden total last (TestTotalHiddenHint)', () => {
    const notice = pivotNotice(f.services, pivot({ layout: 'ACTUAL', status: 'cancelled' }));
    expect(notice.startsWith('ACTUAL ONLY')).toBe(true);
    expect(notice.split(' -- ').length).toBeGreaterThanOrEqual(2);
    expect(pivotNotice(f.services, pivot({ layout: 'ACTUAL', status: 'active' }))).not.toBe(notice);
    const hidden = pivotNotice(f.services, pivot({ layout: 'ACTUAL' }));
    expect(hidden).not.toBe(pivotNotice(f.services, pivot({ layout: 'ACTUAL', total: true })));
    expect(hidden.endsWith('The project total is hidden: tick Show the project total in Budget Filters... to show it.')).toBe(true);
  });
});

describe('the filter by activity (Bmx_ActivityFilter)', () => {
  it('F-BUD-05 R-BUD-73 C-BUD-12 C-BUD-13 a class of status keeps the lines of its activities; what is entered above the activities is hidden', () => {
    saveEntry(f.services, f.step(M(2026, 11), 10, { type: 'MANAGED', category: 'OTHER', item: activity }), gesture);
    const model = pivot({ layout: 'ACTUAL', status: 'active', total: true });
    expect(model.kept).toEqual(new Set([activity]));
    expect(model.rows[0]!.amounts.total).toBe(1000);
    expect(model.rows.some((row) => row.label === 'Project level')).toBe(false);
    expect(pivot({ layout: 'ACTUAL', status: 'cancelled', total: true }).rows[0]!.amounts.total ?? 0).toBe(0);
    const types = pivot({ layout: 'ACTUAL' }).types;
    expect(types.length).toBeGreaterThan(1);
    const mine = String(f.get('activity', activity).type);
    const code = types.find((type) => type.code.toUpperCase() === String(f.get('activityType', mine).code ?? mine).toUpperCase())?.code ?? types[0]!.code;
    expect(pivot({ layout: 'ACTUAL', types: [code] }).kept).not.toBeNull();
  });

  it('R-BUD-73 under a filter only the ACTUAL line of an activity stays open (V-253)', () => {
    const model = pivot({ layout: 'FORECAST + ACTUAL', status: 'active' });
    const actual = model.rows.find((row) => row.scenario === 'ACTUAL' && row.role === 'direct')!;
    const forecast = model.rows.find((row) => row.scenario === 'FORECAST' && row.role === 'direct')!;
    expect(pivotCell(f.services, model, actual, column(model, 'Nov 2026')).rule).toEqual({ mode: 'write' });
    expect(pivotCell(f.services, model, forecast, column(model, 'Mar 2027')).rule).toEqual({ mode: 'locked', code: 'filtered' });
  });
});

describe('what a cell adds up and what opens from it (Bmx_CellList, Bmx_Edit.HandleDoubleClick)', () => {
  it('R-BUD-46 F-BUD-25 the list of a cell: its context, its entries, the record each opens', () => {
    const model = pivot({ layout: 'ACTUAL', total: true });
    const list = cellList(f.services, model, model.rows[0]!, column(model, 'Nov 2026'));
    expect(list.context).toBe('ACTUAL - TOTAL PROJECT - Nov 2026 - amounts in USD');
    expect(list.lines).toHaveLength(1);
    expect(list.lines[0]).toMatchObject({ amount: 12050, month: 'Nov 2026', values: ['MANAGED', 'TOOLING', '', ''] });
    expect(list.lines[0]!.open).toEqual({ entity: 'budgetEntry', id: f.entries()[0]!.id });
    const forecast = pivot({ layout: 'FORECAST', total: true });
    const items = cellList(f.services, forecast, forecast.rows[0]!, column(forecast, 'Mar 2027'));
    // Nothing dated in March: the activity is listed at 0 so that it can be opened.
    expect(items.lines.map((line) => [line.amount, line.open])).toEqual([[0, { entity: 'activity', id: activity }]]);
    expect(items.lines[0]!.note).not.toBe('');
    expect(cellList(f.services, forecast, forecast.rows[0]!, null).lines.map((line) => line.amount)).toEqual([100000]);
  });

  it('R-BUD-78 a double click: the entry form on a month of an ACTUAL line, the activity on its FORECAST line, the list on a row that adds up', () => {
    const actual = pivot({ layout: 'ACTUAL' });
    expect(cellOpening(f.services, actual, rowOf(actual, 'TOOLING', 'direct'), column(actual, 'Nov 2026'))).toEqual({ kind: 'entry' });
    expect(cellOpening(f.services, actual, rowOf(actual, 'Project level', 'rollup'), column(actual, 'Nov 2026'))).toEqual({ kind: 'message', code: 'consolidation' });
    const forecast = pivot({ layout: 'FORECAST' });
    expect(cellOpening(f.services, forecast, rowOf(forecast, 'CR / CRAM Created', 'direct'), column(forecast, 'Mar 2027'))).toEqual({ kind: 'item' });
    expect(cellOpening(f.services, forecast, rowOf(forecast, 'P/N 0332417130', 'rollup'), column(forecast, 'Mar 2027'))).toEqual({ kind: 'list' });
  });

  it('F-BUD-44 R-BUD-92 the entries of the project, read-only: neither the forecast nor a hidden record; the period as yyyy-mm; the details of a line', () => {
    saveEntry(f.services, f.step(M(2026, 11), 40, { type: 'CAPITAL', category: 'TOOLING' }, { order: 'PO-7' }), { label: 'Entry' });
    const model = pivot();
    const list = entryList(f.services, model);
    expect(list.context).toBe('2 entry(ies) - amounts in USD');
    // Corrected: the lists of the original title the column "Activity" (Bud_EntryList.Configure, Bmx_CellList.Configure).
    expect(list.columns).toEqual(['Scenario', 'Budget Type', 'Expense Category', 'PN Level', 'Activity', 'Period', 'Amount']);
    expect(list.lines.map((line) => [...line.values.slice(0, 3), line.month, line.amount])).toEqual([['ACTUAL', 'CAPITAL', 'TOOLING', '2026-11', 4000], ['ACTUAL', 'MANAGED', 'TOOLING', '2026-11', 12050]]);
    // Nothing opens from the list: a line shows its details, and why it is not changed here.
    expect(list.lines.every((line) => line.open === null && line.entry !== '')).toBe(true);
    expect(entryDetails(f.services, model, list.lines[0]!.entry)).toBe([
      'Scenario: ACTUAL', 'Budget Type: CAPITAL', 'Expense Category: TOOLING', 'Period: 2026-11', 'Amount: 40.00 USD', 'PO Number: PO-7', '',
      'Budget entries are read-only here: amounts are written by the Budget sheet, where the baseline lifecycle decides what may be touched.',
    ].join('\n'));
    expect(entryDetails(f.services, model, 'gone')).toBe('This entry no longer exists.');
  });

  it('F-BUD-47 the records a row opens: its PN Level, its activity', () => {
    const model = pivot({ layout: 'FORECAST' });
    const line = rowOf(model, 'CR / CRAM Created', 'direct');
    expect(rowRecord(model, line, 'item')).toEqual({ entity: 'activity', id: activity });
    expect(rowRecord(model, line, 'line')).toEqual({ entity: 'transition', id: f.x1.id });
    const actual = pivot({ layout: 'ACTUAL' });
    expect(rowRecord(actual, rowOf(actual, 'TOOLING', 'direct'), 'line')).toBeNull();
    expect(rowRecord(actual, rowOf(actual, 'TOOLING', 'direct'), 'item')).toBeNull();
  });
});

describe('the same view on the generic pack', () => {
  it('F-BUD-01 the generic pack declares a pivot view with no option of the Tracker: one layout per scenario, then all', async () => {
    const view = GENERIC_PACK.views.find((held) => held.kind === 'pivot')!;
    expect(view).toMatchObject({ id: 'budget', scope: 'project' });
    const g = await genericBudget();
    const ids = g.ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { name: 'Atlas', code: 'ATLAS' });
      const task = w.insert('workItem', { project: project.id, title: 'Étude', start: '2027-01-01', due: '2027-03-31', cost: 90000, budgetCategory: 'SERVICES' });
      return { project: project.id, task: task.id };
    });
    saveEntry(g.services, { project: ids.project, scenario: 'ACTUAL', dims: { category: 'SERVICES' }, month: M(2026, 12), amount: '120.50' }, { label: 'Entry' });
    const model = buildPivot(g.services, view.options as PivotOptions, {}, ids.project)!;
    expect(model.layouts.map((layout) => layout.key)).toEqual(['PLAN', 'FORECAST', 'ACTUAL', 'ALL']);
    expect(model.layout.key).toBe('ACTUAL');
    expect(model.period).toEqual({ from: M(2026, 1), to: M(2027, 12) });
    // The category holds its own amount ("not broken down") above the task, which shows as a line to type on.
    expect(model.rows.map((row) => `${'  '.repeat(row.indent)}${row.label} [${row.role}] ${row.amounts.total}`)).toEqual(['Services [rollup] 12050', '  Non ventilé (tâche) [direct] 12050', '  Étude [direct] null']);
    expect(model.rows.every((row) => row.label !== '' && !row.label.startsWith('budget.'))).toBe(true);
    // No word of the pack for the header of the rows: the labels of its dimensions.
    expect(model.rowsTitle).toBe(model.levels.map((level) => level.name).join(' / '));
    expect(model.rowsTitle).not.toContain('budget.');
    const all = buildPivot(g.services, view.options as PivotOptions, { layout: 'ALL', total: true }, ids.project)!;
    expect(all.rows.filter((row) => row.role === 'total').map((row) => row.amounts.total)).toEqual([0, 90000, 12050]);
    expect(all.rows.every((row) => row.label !== '' && !row.label.startsWith('budget.'))).toBe(true);
    expect(pivotNotice(g.services, all)).not.toContain('budget.');
    expect(filterLines(g.services, all).join(' ')).not.toContain('budget.');
  });
});
