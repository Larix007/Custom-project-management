// The same engine on the generic pack: a budget declared by the pack alone
// (a planned cost on each task, two dimensions, three scenarios), no name of
// the Tracker anywhere.
import { describe, expect, it } from 'vitest';
import { saveEntry } from '../../../src/application/budget/entries';
import { projectForecast } from '../../../src/application/budget/forecast';
import { budgetGrid } from '../../../src/application/budget/grid';
import { closeMonth, monthOffered, periodStatus } from '../../../src/application/budget/periods';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { genericBudget, M } from './support';

describe('the budget of the generic pack (F-DAT-14, R-BUD-01)', () => {
  it('F-DAT-14, R-BUD-01 a forecast computed from the cost of the tasks over their dates, actual amounts by month, periods that close', async () => {
    const { ws, services, ctx } = await genericBudget();
    expect(ctx()).toBeDefined();
    const ids = ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { name: 'Atlas', code: 'ATLAS' });
      const task = w.insert('workItem', { project: project.id, title: 'Étude', start: '2027-01-01', due: '2027-03-31', cost: 90000, budgetCategory: 'SERVICES' });
      const other = w.insert('workItem', { project: project.id, title: 'Achat', due: '2027-02-15', cost: 5000 });
      w.insert('workItem', { project: project.id, title: 'Sans coût', due: '2027-02-15' });
      return { project: project.id, task: task.id, other: other.id };
    });
    // 900.00 from January to March: each month weighs the part of it the task covers, here three whole months.
    const forecast = projectForecast(services, ids.project)!;
    expect(forecast.entries.map((entry) => [entry.month, entry.amount, entry.dims.category])).toEqual([
      [M(2027, 1), 30000, 'SERVICES'], [M(2027, 2), 30000, 'SERVICES'], [M(2027, 3), 30000, 'SERVICES'], [M(2027, 2), 5000, 'LABOUR'],
    ]);
    expect(forecast.entries.reduce((sum, entry) => sum + entry.amount, 0)).toBe(95000);
    // The computed scenario is never typed; an actual amount sits on a category or on a task, never both in a month.
    const step = (dims: Record<string, string>, amount: unknown, month = M(2026, 12)) => ({ project: ids.project, scenario: 'ACTUAL', dims, month, amount });
    expect(saveEntry(services, { ...step({ category: 'SERVICES' }, '10'), scenario: 'FORECAST' }, { label: 'Entry' }).kind).toBe('refused');
    expect(saveEntry(services, step({ category: 'SERVICES' }, '120.50'), { label: 'Entry' }).kind).toBe('written');
    expect(saveEntry(services, step({ category: 'SERVICES', item: ids.task }, '10'), { label: 'Entry' }).kind).toBe('refused');
    expect(saveEntry(services, step({ category: 'SERVICES' }, '10', M(2027, 2)), { label: 'Entry' })).toMatchObject({ kind: 'refused', refusal: { code: 'BUD_FUTURE_MONTH' } });
    expect(ws.store.table('budgetEntry').all().map((rec) => [rec.scenario, rec.category, rec.month, rec.amount])).toEqual([['ACTUAL', 'SERVICES', '2026-12', 12050]]);
    const grid = budgetGrid(services, { project: ids.project, scenarios: ['FORECAST', 'ACTUAL'], from: M(2026, 12), to: M(2027, 12), detailed: 4, total: true })!;
    expect(grid.rows.slice(0, 2).map((row) => row.amounts.total)).toEqual([95000, 12050]);
    // The periods: November closes on a day of December; the setting is the pack's own.
    expect(periodStatus(services)!.toClose).toBe(M(2026, 11));
    expect(closeMonth(services, 'Clore le mois').ok).toBe(true);
    expect(ws.settings.get('budgetClosedThrough')).toBeTruthy();
    ws.store.undo();
    expect(periodStatus(services)!.toClose).toBe(M(2026, 11));
  });

  it('R-BUD-24 the closing is offered for a month that holds actuals only: never before the first entry of a new project', async () => {
    const { ws, services } = await genericBudget(GENERIC_PACK, '2026-12-26T10:00:00.000Z');
    const project = ws.store.tx({ label: 'fixture' }, (w) => w.insert('project', { name: 'Atlas', code: 'ATLAS' }).id);
    expect(monthOffered(services)).toBeNull();
    const step = { project, scenario: 'ACTUAL', dims: { category: 'SERVICES' }, month: M(2026, 11), amount: '10' };
    expect(saveEntry(services, step, { label: 'Entry' }).kind).toBe('written');
    expect(monthOffered(services)).toBe(M(2026, 11));
  });
});
