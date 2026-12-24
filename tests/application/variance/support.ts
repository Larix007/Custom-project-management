// A Tracker project with a baseline in force, a forecast computed from two
// activities, actuals on an order and off it, and an event of a month: what
// the tests of the variance report read.
import type { Rec } from '../../../src/domain/model/records';
import type { MonthKey } from '../../../src/domain/util/dates';
import { budgetFixture, type BudgetFixture } from '../budget/support';

export interface VarianceFixture extends BudgetFixture {
  a: Rec;
  b: Rec;
  order: Rec;
  insert(entity: string, values: Record<string, unknown>): Rec;
  entry(scenario: string, type: string, category: string, month: MonthKey | null, amount: number, more?: Record<string, unknown>): Rec;
  version(number: number, status: string): Rec;
}

export async function varianceFixture(today = '2026-12-10'): Promise<VarianceFixture> {
  const f = await budgetFixture(today);
  const { store } = f.ws;
  const insert = (entity: string, values: Record<string, unknown>): Rec => {
    const id = store.tx({ label: 'fixture' }, (w) => w.insert(entity, values).id);
    return store.table(entity).get(id)!;
  };
  const versions = new Map<number, string>();
  // `baselineVersion` is given as a number: the row names the record of that version.
  const entry: VarianceFixture['entry'] = (scenario, type, category, month, amount, more = {}) => insert('budgetEntry', {
    project: f.project.id, entryType: scenario, budgetType: type, expenseCategory: category, periodMonth: month, amount, ...more,
    ...(typeof more.baselineVersion === 'number' ? { baselineVersion: versions.get(more.baselineVersion) } : {}),
  });
  const version = (number: number, status: string): Rec => {
    const rec = insert('baselineVersion', { project: f.project.id, version: number, status });
    versions.set(number, rec.id);
    return rec;
  };
  // 1,000.00 over Jan-Mar 2027 (61.22, 632.65, 306.13); 400.00 in Oct 2026, completed.
  const a = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
  const b = f.activity({ transition: f.x2.id, type: f.partTypes[0]!.id, forecastedTotalCost: 40000, forecastedCompletionDate: '2026-10-20', leadTime: 0 });
  const supplier = insert('supplier', { number: 'S01', name: 'Acme' });
  const order = insert('purchaseOrder', { project: f.project.id, number: 'PO-1', supplier: supplier.id, amount: 100000 });
  insert('poLine', { purchaseOrder: order.id, transition: f.x1.id, amount: 60000 });
  return { ...f, a, b, order, insert, entry, version };
}
