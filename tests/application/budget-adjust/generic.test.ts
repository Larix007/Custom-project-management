// The same adjustments on the generic pack: no Budget Type, one adjustment of
// the computed total per month, the subtotal of a category typed over its
// tasks. Nothing of the Tracker is named: the pack declares its own lists.
import { describe, expect, it } from 'vitest';
import { adjustContext } from '../../../src/application/budget-adjust/context';
import { saveSubtotal, subtotalQuestion, type SubtotalCell } from '../../../src/application/budget-adjust/group';
import { adjustmentList } from '../../../src/application/budget-adjust/overview';
import { saveEntry } from '../../../src/application/budget/entries';
import { budgetGrid } from '../../../src/application/budget/grid';
import { genericBudget, M } from '../budget/support';

describe('the adjustments on the generic pack (F-BUD-26, F-BUD-29, R-BUD-47, R-BUD-54)', () => {
  it('F-BUD-26, R-BUD-47 the forecast total typed for a month: its adjustment holds the difference, with no type to choose', async () => {
    const { ws, services } = await genericBudget();
    const ids = ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { name: 'Atlas', code: 'ATLAS' });
      const task = w.insert('workItem', { project: project.id, title: 'Étude', start: '2027-01-01', due: '2027-03-31', cost: 90000, budgetCategory: 'SERVICES' });
      return { project: project.id, task: task.id };
    });
    const a = adjustContext(services)!;
    expect(a).toBeDefined();
    const jan = M(2027, 1);
    const cell: SubtotalCell = { project: ids.project, node: { role: 'total', nature: 'computed', line: '', type: '', category: '' }, path: '', month: jan, filter: '', typed: { cents: 35000 } };
    const asked = subtotalQuestion(services, cell);
    expect(asked.kind).toBe('ask');
    const before = ws.store.undoStack().length;
    expect(saveSubtotal(services, cell, { reason: 'Devis reçu' })).toEqual({ kind: 'done', changed: true });
    // One gesture, one row: 350.00 typed over 300.00 computed.
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(ws.store.table('budgetEntry').all().map((rec) => [rec.scenario, rec.category, rec.month, rec.amount, rec.source, rec.scope, rec.target, rec.comments])).toEqual([['FORECAST', 'ADJUSTMENT', '2027-01', 5000, 'ADJUSTMENT', 'ALL', 35000, 'Devis reçu']]);
    const grid = budgetGrid(services, { project: ids.project, scenarios: ['FORECAST'], from: M(2026, 12), to: M(2027, 12), detailed: 4, total: true })!;
    expect(grid.rows[0]!.amounts.total).toBe(95000);
    expect(adjustmentList(services, ids.project).map((line) => [line.kind, line.amount, line.target])).toEqual([['total', 5000, 35000]]);
    // The same total typed again leaves the amounts as they are; a blank removes the adjustment.
    saveSubtotal(services, cell, { reason: 'Devis reçu' });
    expect(ws.store.table('budgetEntry').all().map((rec) => [rec.amount, rec.target])).toEqual([[5000, 35000]]);
    expect(ws.store.undoStack().length).toBeLessThanOrEqual(before + 2);
    expect(saveSubtotal(services, { ...cell, typed: '' }, {})).toMatchObject({ kind: 'done', changed: true });
    expect(ws.store.table('budgetEntry').all()).toHaveLength(0);
  });

  it('F-BUD-29, R-BUD-54 the subtotal of a category typed over the actuals of its tasks', async () => {
    const { ws, services } = await genericBudget();
    const ids = ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { name: 'Atlas', code: 'ATLAS' });
      const task = w.insert('workItem', { project: project.id, title: 'Étude', start: '2026-10-01', due: '2026-12-31', cost: 90000, budgetCategory: 'SERVICES' });
      return { project: project.id, task: task.id };
    });
    const dec = M(2026, 12);
    expect(saveEntry(services, { project: ids.project, scenario: 'ACTUAL', dims: { category: 'SERVICES', item: ids.task }, month: dec, amount: '100' }, { label: 'Entry' }).kind).toBe('written');
    const cell: SubtotalCell = { project: ids.project, node: { role: 'rollup', nature: 'actual', line: '', type: '', category: 'SERVICES' }, path: 'Services', month: dec, filter: '', shown: 10000, typed: { cents: 12550 } };
    expect(subtotalQuestion(services, cell).kind).toBe('ask');
    expect(saveSubtotal(services, cell, { reason: 'Facture à venir' })).toEqual({ kind: 'done', changed: true });
    const rows = ws.store.table('budgetEntry').all().filter((rec) => rec.source === 'ADJUSTMENT');
    expect(rows.map((rec) => [rec.scenario, rec.category, rec.month, rec.amount, rec.scope, rec.target])).toEqual([['ACTUAL', 'SERVICES', '2026-12', 2550, 'GROUP', 12550]]);
    const grid = budgetGrid(services, { project: ids.project, scenarios: ['ACTUAL'], from: M(2026, 10), to: M(2027, 3), detailed: 6, total: true })!;
    expect(grid.rows[0]!.amounts.total).toBe(12550);
  });
});
