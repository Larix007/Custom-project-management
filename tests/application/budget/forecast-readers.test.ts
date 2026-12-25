// The forecast of a project is what its items compute AND its stored adjustments
// (Tracker Dat_Forecast.ProjectEntries: the computed entries, then the adjustments of the
// total, V-222, then those of the subtotals, V-271). Every reader counts the same thing:
// the grid, the variance report, the snapshot of a version of the baseline.
import { beforeEach, describe, expect, it } from 'vitest';
import { saveSubtotal } from '../../../src/application/budget-adjust/group';
import { saveTotal } from '../../../src/application/budget-adjust/total';
import { startRevision } from '../../../src/application/budget-versions/revisions';
import { forecastEntries, projectForecast } from '../../../src/application/budget/forecast';
import { budgetGrid } from '../../../src/application/budget/grid';
import { varianceReport } from '../../../src/application/variance/report';
import { totalsOf } from '../../../src/domain/variance/entries';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
const dec = M(2026, 12);
const sum = (entries: readonly { amount: number }[]): number => entries.reduce((total, entry) => total + entry.amount, 0);

beforeEach(async () => {
  f = await budgetFixture('2026-11-10');
  // 150.00 whole in Dec 2026; the MANAGED total of Dec typed 200.00 (+50.00); the subtotal of the first PN Level typed 180.00 (+30.00).
  f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
  expect(saveTotal(f.services, { project: f.project.id, month: dec, filter: 'MANAGED', typed: '200' }, { reason: 'Quote' })).toEqual({ kind: 'done', changed: true });
  expect(saveSubtotal(f.services, { project: f.project.id, node: { nature: 'computed', role: 'rollup', line: f.x1.id, type: '', category: '' }, path: 'row', month: dec, filter: 'ALL', typed: '180' }, { reason: 'Level' }))
    .toEqual({ kind: 'done', changed: true });
});

describe('the forecast of a project counts its stored adjustments (R-BUD-47, R-BUD-53, R-DAT-70)', () => {
  it('R-BUD-47, R-BUD-53: the forecast holds the computed part and, apart, the adjustments of the total and of the subtotals, in the order of the table', () => {
    const forecast = projectForecast(f.services, f.project.id)!;
    expect(sum(forecast.entries)).toBe(15000);
    expect(forecast.adjustments.map((entry) => [entry.adjustment, entry.month, entry.amount])).toEqual([['total', dec, 5000], ['group', dec, 3000]]);
    expect(forecast.adjustmentRows.map((row) => row.id)).toEqual(forecast.adjustments.map((entry) => entry.id));
    expect(sum(forecastEntries(forecast))).toBe(23000);
    // The computed part alone: the copy "without adjustments" of the Tracker.
    expect(forecastEntries(forecast, { adjustments: false })).toBe(forecast.entries);
    expect(forecastEntries(undefined)).toEqual([]);
  });

  it('R-BUD-47, R-VAR-03, R-PLN-37: the grid, the variance report and the snapshot of a version all count that same total', () => {
    const whole = sum(forecastEntries(projectForecast(f.services, f.project.id)));
    const grid = budgetGrid(f.services, { project: f.project.id, scenarios: ['FORECAST'], from: dec, to: dec, detailed: 1, total: true })!;
    expect(grid.rows[0]!.amounts.total).toBe(whole);
    expect(totalsOf(varianceReport(f.services, f.project.id)!.entries).forecast).toBe(whole);
    expect(startRevision(f.services, f.project.id, 'forecast')).toMatchObject({ ok: true });
    expect(sum(f.entries().filter((rec) => rec.entryType === 'BASELINE').map((rec) => ({ amount: Number(rec.amount) })))).toBe(whole);
  });

  it('R-DAT-70: the forecast kept for a project is read again as soon as an adjustment changes', () => {
    expect(sum(projectForecast(f.services, f.project.id)!.adjustments)).toBe(8000);
    saveTotal(f.services, { project: f.project.id, month: dec, filter: 'MANAGED', typed: '' }, {});
    expect(projectForecast(f.services, f.project.id)!.adjustments.map((entry) => entry.adjustment)).toEqual(['group']);
    f.ws.store.undo();
    expect(sum(forecastEntries(projectForecast(f.services, f.project.id)))).toBe(23000);
  });
});
