// The queries of the Budget grid and of the Variance report on a Tracker
// workspace, the purchase orders, and the cost cells of the Schedule matrix.
// Oracles: Tst_BudgetGrid.bas (rows, labels, editable cells), Tst_Budget.bas (TestPurchaseOrders), Dom_CostView.bas.
import { beforeEach, describe, expect, it } from 'vitest';
import { addCurrency } from '../../../src/application/budget/currencies';
import { saveEntry } from '../../../src/application/budget/entries';
import { budgetGrid, cellState, type BudgetGrid, type GridRow } from '../../../src/application/budget/grid';
import { citedOrderWarning, orderImpact, orderImpacts } from '../../../src/application/budget/order-report';
import { checkOrders, fixOrderAmounts, ordersCovering } from '../../../src/application/budget/orders';
import { closeMonth } from '../../../src/application/budget/periods';
import { projectEvents } from '../../../src/application/work/events';
import { effective } from '../../../src/domain/data/effective';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture('2026-11-10'); });
const type = (n: number): string => f.partTypes[n]!.id;
const insert = (entity: string, values: Record<string, unknown>): Rec => {
  const id = f.ws.store.tx({ label: 'New' }, (w) => w.insert(entity, values).id);
  return f.get(entity, id);
};
const refused = (entity: string, run: () => void): string => {
  const result = f.ws.store.tryTx({ label: entity }, () => run());
  return result.ok ? '' : result.refusal.message;
};
const actual = (month: ReturnType<typeof M>, amount: unknown, dims: Record<string, string>): void => {
  const outcome = saveEntry(f.services, f.step(month, amount, dims), { label: 'Entry' });
  expect(outcome.kind).toBe('written');
};
const grid = (scenarios: string[], more: Partial<Parameters<typeof budgetGrid>[1]> = {}): BudgetGrid =>
  budgetGrid(f.services, { project: f.project.id, scenarios, from: M(2026, 11), to: M(2027, 12), detailed: 3, total: true, ...more })!;
const labels = (rows: readonly GridRow[]): string[] => rows.map((row) => `${row.role}:${row.label}`);

describe('the rows and the columns of the budget (R-BUD-63..69)', () => {
  it('R-BUD-63, R-BUD-67 the computed scenario by PN Level, budget type, category and activity, with the sliding columns', () => {
    const design = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 15000, forecastedCompletionDate: '2026-12-20', leadTime: 30, spreadMode: 'END' });
    f.activity({ transition: f.x2.id, type: type(1), forecastedTotalCost: 4000 });
    const shown = grid(['FORECAST']);
    expect(shown.headers).toEqual(['Nov 2026', 'Dec 2026', 'Jan 2027', 'Remaining 2027', 'Total 2027', 'Not dated']);
    expect(shown.rows[0]).toMatchObject({ role: 'total', label: 'TOTAL PROJECT' });
    expect(shown.rows[0]!.amounts).toMatchObject({ cells: [0, 15000, 0, 0, 0], notDated: 4000, total: 19000 });
    expect(shown.rows[1]).toMatchObject({ role: 'rollup', label: 'P/N 0332417130', depth: 1 });
    const leaf = shown.rows.find((row) => row.role === 'direct' && row.entries.some((entry) => entry.entry.dims.item === design.id))!;
    expect(leaf.depth).toBe(4);
    expect(leaf.amounts.cells).toEqual([null, 15000, null, null, null]);
    // R-BUD-69: a cell of the computed scenario is typed through its item; a subtotal takes nothing.
    expect(cellState(f.services, shown, leaf, shown.columns[1]!, f.project.id)).toBe('computed');
    expect(cellState(f.services, shown, shown.rows[1]!, shown.columns[1]!, f.project.id)).toBe('locked');
    expect(cellState(f.services, shown, leaf, shown.columns[3]!, f.project.id)).toBe('locked');
    // The level asked cuts the rows: nothing disappears.
    const cut = grid(['FORECAST'], { depth: 1 });
    expect(labels(cut.rows)).toEqual(['total:TOTAL PROJECT', 'rollup:P/N 0332417130', 'rollup:P/N 0332417131']);
    expect(cut.rows[1]!.amounts.total).toBe(15000);
  });

  it('R-BUD-67 the activities of a line follow their names, upper case compared byte by byte, whatever their identifiers (Dom_BudgetRows.ChildKeys)', async () => {
    // Created in every order, each time in a new workspace: the identifiers are random, the rows must not follow them.
    const names: string[][] = [];
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1], [0, 2, 1], [1, 0, 2]]) {
      f = await budgetFixture('2026-11-10');
      const made = order.map((n) => f.activity({ transition: f.x1.id, type: type(n), forecastedTotalCost: 100 + n, forecastedCompletionDate: '2026-12-20', leadTime: 0 }));
      const rows = grid(['FORECAST']).rows.filter((row) => row.role === 'direct' && row.depth === 4);
      names.push(rows.map((row) => row.label));
      expect(rows.map((row) => row.amounts.total)).toEqual(rows.map((row) => 100 + [0, 1, 2].find((n) => made[order.indexOf(n)]!.id === row.entries[0]!.entry.dims.item)!));
    }
    const sorted = [...names[0]!].sort((a, b) => (a.toUpperCase() < b.toUpperCase() ? -1 : a.toUpperCase() > b.toUpperCase() ? 1 : 0));
    expect(names[0]).toHaveLength(3);
    for (const found of names) expect(found).toEqual(sorted);
  });

  it('R-BUD-67, R-BUD-68 the typed entries: Project level first, budget types in their order, a "Not broken down" child for what a parent holds itself', () => {
    actual(M(2026, 11), '300', { type: 'CAPITAL' });
    actual(M(2026, 10), '30', { type: 'MANAGED' });
    actual(M(2026, 11), '40', { type: 'MANAGED', category: 'ENGINEERING' });
    actual(M(2026, 11), '200', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id });
    const shown = grid(['ACTUAL'], { from: M(2026, 10) });
    expect(labels(shown.rows)).toEqual([
      'total:TOTAL PROJECT', 'rollup:Project level', 'rollup:Managed', 'direct:Not broken down to category', 'direct:Engineering', 'direct:Capital',
      'rollup:P/N 0332417130', 'rollup:Managed', 'direct:Tooling',
    ].map((label) => label.replace('Managed', shown.rows[2]!.label).replace('Capital', shown.rows[5]!.label).replace('Engineering', shown.rows[4]!.label).replace('Tooling', shown.rows[8]!.label)));
    expect(shown.rows[1]!.amounts.total).toBe(37000);
    expect(shown.rows[3]!.amounts.cells[0]).toBe(3000);
    // R-BUD-69, R-BUD-07: a slot another level already holds is closed; an open month is typed; a closed one asks for a reason.
    const notBroken = shown.rows[3]!;
    expect(cellState(f.services, shown, notBroken, shown.columns[0]!, f.project.id)).toBe('editable');
    expect(cellState(f.services, shown, notBroken, shown.columns[1]!, f.project.id)).toBe('locked');
    expect(cellState(f.services, shown, shown.rows[8]!, shown.columns[2]!, f.project.id)).toBe('future');
    expect(closeMonth(f.services, 'Close Month').ok).toBe(true);
    expect(cellState(f.services, shown, notBroken, shown.columns[0]!, f.project.id)).toBe('reason');
    // The filter by dimension follows through the totals.
    const capital = grid(['ACTUAL'], { filter: { type: ['CAPITAL'] } });
    expect(capital.rows.map((row) => row.amounts.cells[0])).toEqual([30000, 30000, 30000]);
  });

  it('R-BUD-67 several scenarios: a total each, a label per node and one row per scenario with its total (the measures of the variance)', () => {
    const item = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 15000, forecastedCompletionDate: '2026-11-20', leadTime: 0 });
    actual(M(2026, 11), '90', { type: 'MANAGED', category: 'TOOLING', item: item.id });
    const shown = grid(['FORECAST', 'ACTUAL']);
    expect(shown.rows.slice(0, 2).map((row) => row.label)).toEqual(['TOTAL FORECAST', 'TOTAL ACTUAL']);
    const node = shown.rows[2]!;
    expect(node).toMatchObject({ role: 'structure', scenario: null, label: 'P/N 0332417130' });
    expect(shown.rows[3]!.totals).toMatchObject({ FORECAST: 15000 });
    expect(shown.rows[4]!.totals).toMatchObject({ ACTUAL: 9000 });
  });

  it('R-BUD-64 a period beyond the columns the grid may show builds no row and says how to narrow it', () => {
    const shown = budgetGrid(f.services, { project: f.project.id, scenarios: ['ACTUAL'], from: M(2020, 1), to: M(2026, 12), detailed: 120 })!;
    expect(shown.rows).toEqual([]);
    expect(shown.tooMany).toBe('The period produces 84 columns; the sheet layout supports at most 53. Narrow the From/To months or lower Detailed Months, or set Past Months to By Year.');
  });
});

describe('purchase orders (R-BUD-85..91)', () => {
  const supplier = (): Rec => insert('supplier', { number: 'S1', name: 'Acme' });
  const order = (values: Record<string, unknown> = {}): Rec => insert('purchaseOrder', { number: 'PO1', project: f.project.id, supplier: supplier().id, ...values });

  it('R-BUD-85 an order needs its number, its project and its supplier, an amount of 0 or more, and a number of its own (TestPurchaseOrders)', () => {
    const s = supplier();
    expect(refused('purchaseOrder', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('purchaseOrder', { number: 'PO1', project: f.project.id })))).toBe('The supplier is required.');
    expect(refused('purchaseOrder', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('purchaseOrder', { number: 'PO1', project: f.project.id, supplier: s.id, amount: -100 })))).toBe('The amount cannot be negative.');
    insert('purchaseOrder', { number: 'PO1', project: f.project.id, supplier: s.id });
    expect(refused('purchaseOrder', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('purchaseOrder', { number: 'po1', project: f.project.id, supplier: s.id })))).toBe("The purchase order 'po1' already exists.");
  });

  it('F-BUD-42, R-BUD-86, R-BUD-87, R-BUD-89 a line names its PN Level once per order, never negative, 0 allowed; the amount of the order is the sum of its lines', () => {
    const po = order({ amount: 99900 });
    expect(refused('poLine', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('poLine', { purchaseOrder: po.id, amount: 100 })))).toBe('Choose the PN Level the line covers.');
    insert('poLine', { purchaseOrder: po.id, transition: f.x1.id, amount: 10000 });
    expect(f.get('purchaseOrder', po.id).amount).toBe(10000);
    expect(refused('poLine', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('poLine', { purchaseOrder: po.id, transition: f.x1.id, amount: 500 })))).toBe('The PN Level of part 0332417130 is already in this purchase order: edit its line instead.');
    expect(refused('poLine', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('poLine', { purchaseOrder: po.id, transition: f.x2.id, amount: -1 })))).toBe('The amount of a purchase order line cannot be negative (part 0332417131).');
    const second = insert('poLine', { purchaseOrder: po.id, transition: f.x2.id, amount: 0 });
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('poLine', second.id, { amount: 5000 }); });
    expect(f.get('purchaseOrder', po.id).amount).toBe(15000);
    // A typed amount never stands against the lines; a line removed leaves the sum of the others.
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('purchaseOrder', po.id, { amount: 1 }); });
    expect(f.get('purchaseOrder', po.id).amount).toBe(15000);
    f.ws.store.tx({ label: 'x' }, (w) => { w.remove('poLine', second.id); });
    expect(f.get('purchaseOrder', po.id).amount).toBe(10000);
    expect(checkOrders(f.ctx())).toEqual({ gaps: [], orphans: [] });
    expect(fixOrderAmounts(f.services, 'Check Orders')).toEqual({ ok: true, value: 0 });
  });

  it('F-BUD-43, R-BUD-90 an amount typed on a line open orders cover asks first: the count, the PN Level and the amounts by currency; a closed order no longer commits', () => {
    const po = order();
    insert('poLine', { purchaseOrder: po.id, transition: f.x1.id, amount: 1200000 });
    expect(ordersCovering(f.ctx(), f.x1.id)).toMatchObject({ count: 1, amounts: '12,000.00 USD', label: '0332417130' });
    const step = f.step(M(2026, 11), '50', { type: 'MANAGED', category: 'TOOLING', line: f.x1.id });
    const asked = saveEntry(f.services, step, { label: 'Entry' });
    expect(asked).toMatchObject({ kind: 'ask', question: 'underOrder', coverage: { count: 1 } });
    expect(f.entries()).toHaveLength(0);
    expect(saveEntry(f.services, step, { label: 'Entry' }, { underOrder: true }).kind).toBe('written');
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('purchaseOrder', po.id, { status: 'CANCELLED' }); });
    expect(ordersCovering(f.ctx(), f.x1.id)).toBeNull();
  });

  it('C-BUD-37 a new order: status OPEN, amount 0, the currency of its project (USD when the project names none); a currency given is kept', () => {
    addCurrency(f.services, 'CAD', '1.25');
    const plain = order();
    expect([plain.currency, effective(f.ws.store, f.ws.settings, 'purchaseOrder', plain, 'status'), effective(f.ws.store, f.ws.settings, 'purchaseOrder', plain, 'amount')]).toEqual(['USD', 'OPEN', 0]);
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('project', f.project.id, { budgetCurrency: 'CAD' }); });
    expect(insert('purchaseOrder', { number: 'PO2', project: f.project.id, supplier: plain.supplier }).currency).toBe('CAD');
    expect(insert('purchaseOrder', { number: 'PO3', project: f.project.id, supplier: plain.supplier, currency: 'USD' }).currency).toBe('USD');
    // An order that exists keeps its currency when its project changes its own.
    expect(f.get('purchaseOrder', plain.id).currency).toBe('USD');
  });

  it('R-BUD-88, R-BUD-91 the entries keep the number they cite: the report after a change, the word about another currency', () => {
    addCurrency(f.services, 'CAD', '1.25'); // seeded by the pack, or added here
    const po = order({ currency: 'CAD', amount: 10000 });
    actual(M(2026, 11), '50', { type: 'MANAGED', category: 'TOOLING' });
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('budgetEntry', f.entries()[0]!.id, { poNumber: 'po1' }); });
    expect(citedOrderWarning(f.services, f.project.id, 'PO1')).toBe(
      'The entry was saved in USD, the currency of project P-100, but purchase order PO1 is in CAD: nothing is converted.\n\n'
      + 'Check that the amount was typed in USD; the Budget Variance shows this order as OTHER CURRENCY, outside the totals.');
    expect(citedOrderWarning(f.services, f.project.id, 'PO-none')).toBe('');
    const before = f.get('purchaseOrder', po.id);
    f.ws.store.tx({ label: 'x' }, (w) => { w.update('purchaseOrder', po.id, { amount: 25000, status: 'CANCELLED' }); });
    expect(orderImpact(f.services, before, f.get('purchaseOrder', po.id))).toBe(
      'This order is cancelled.\nAmount: 100.00 -> 250.00 CAD\n\n1 budget entry(ies) of project P-100 cite this number, for 50.00.\n\n'
      + 'None was changed: the link is a number in text, not a calculated amount.');
    expect(orderImpact(f.services, before, before)).toBe('');
    // R-BUD-88: the screens say it for the gesture that changed the order, never for its undo; an order nothing cites says nothing.
    const said: string[] = [];
    const off = f.ws.store.subscribe((change) => { said.push(...orderImpacts(f.services, change)); });
    f.ws.store.tx({ label: 'Order' }, (w) => { w.update('purchaseOrder', po.id, { amount: 30000 }); });
    expect(said).toEqual(['Amount: 250.00 -> 300.00 CAD\n\n1 budget entry(ies) of project P-100 cite this number, for 50.00.\n\nNone was changed: the link is a number in text, not a calculated amount.']);
    f.ws.store.undo();
    f.ws.store.tx({ label: 'Order' }, (w) => { w.update('purchaseOrder', po.id, { description: 'Tooling, second batch' }); });
    off();
    expect(said).toHaveLength(1);
    // The order deleted, the entry keeps its number.
    f.ws.store.tx({ label: 'Delete' }, (w) => { w.remove('purchaseOrder', po.id); });
    expect(f.entries()[0]!.poNumber).toBe('po1');
  });
});

describe('project events (R-BUD-93)', () => {
  it('F-BUD-45, R-BUD-93 an event explains a month of the budget: dated, described, listed for its project and its month, deleted softly, each gesture undone', () => {
    const event = insert('projectEvent', { project: f.project.id, eventDate: '2026-11-05', budgetMonth: '2026-11', description: 'Tool rework' });
    insert('projectEvent', { project: f.project.id, eventDate: '2026-12-02', description: 'Supplier change' });
    expect(projectEvents(f.services, f.project.id).map((rec) => rec.description)).toEqual(['Tool rework', 'Supplier change']);
    expect(projectEvents(f.services, f.project.id, M(2026, 11)).map((rec) => rec.id)).toEqual([event.id]);
    expect(refused('projectEvent', () => f.ws.store.tx({ label: 'x' }, (w) => w.insert('projectEvent', { project: f.project.id, eventDate: '2026-11-05' })))).not.toBe('');
    f.ws.store.softDelete('projectEvent', [event.id], { label: 'Delete Project Event' });
    expect(projectEvents(f.services, f.project.id, M(2026, 11))).toEqual([]);
    f.ws.store.undo();
    expect(projectEvents(f.services, f.project.id, M(2026, 11))).toHaveLength(1);
  });
});
