// The purchase orders gesture by gesture, through the use cases the list and the form call (Bud_Orders.bas):
// the list (F-BUD-39), an order and its lines created and edited (F-BUD-40), orders deleted (F-BUD-41).
import { beforeEach, describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { entriesOfOrder, orderImpacts } from '../../../src/application/budget/order-report';
import { derivedOrderFields, linesOfOrder } from '../../../src/application/budget/orders';
import { createRecord, deleteRecords, updateRecord } from '../../../src/application/records/actions';
import { effective } from '../../../src/domain/data/effective';
import type { ChangeSet, Rec } from '../../../src/domain/model/records';
import { budgetFixture, type BudgetFixture } from './support';

let f: BudgetFixture;
let supplier: Rec;
beforeEach(async () => {
  f = await budgetFixture();
  supplier = made(createRecord(f.ws.store, 'supplier', { number: 'S-200', name: 'Acme' }));
});

function made<T>(result: { ok: true; value: T } | { ok: false; refusal: { code: string; message: string } }): T {
  if (!result.ok) throw new Error(result.refusal.message);
  return result.value;
}
const refusedWith = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): string =>
  (result.ok ? '' : refusalText(f.services.i18n, result.refusal as never));
const order = (values: Record<string, unknown> = {}): Rec => made(createRecord(f.ws.store, 'purchaseOrder', { number: 'PO-1', project: f.project.id, supplier: supplier.id, ...values }));
const line = (orderId: string, transition: string, amount: unknown) => createRecord(f.ws.store, 'poLine', { purchaseOrder: orderId, transition, amount });
const get = (id: string): Rec => f.get('purchaseOrder', id);
const read = (rec: Rec, field: string): unknown => effective(f.ws.store, f.ws.settings, 'purchaseOrder', rec, field);
/** The columns of the list of the Tracker: PO Number, Project, Supplier, Description, Amount with its currency, Status, PN Levels. */
function listRow(id: string): unknown[] {
  const rec = get(id);
  const parts = linesOfOrder(f.ws.store, f.ctx().options.orders!, id).map((one) => effective(f.ws.store, f.ws.settings, 'poLine', one, 'partNumber'));
  return [rec.number, read(rec, 'projectNumber'), read(rec, 'supplierNumber'), rec.description ?? '', rec.amount ?? 0, read(rec, 'currency'), read(rec, 'status'), parts];
}

describe('purchase orders, gesture by gesture (Bud_Orders.bas)', () => {
  it('F-BUD-39 the list reads an order with the number of its project and of its supplier, its amount in its currency, its status (OPEN when blank) and the parts of its lines', () => {
    const first = order({ description: 'Tooling', amount: 150000 });
    const second = order({ number: 'PO-2', status: 'CLOSED' });
    made(line(second.id, f.x1.id, 10000));
    made(line(second.id, f.x2.id, 2500));
    expect(listRow(first.id)).toEqual(['PO-1', 'P-100', 'S-200', 'Tooling', 150000, 'USD', 'OPEN', []]);
    expect(listRow(second.id)).toEqual(['PO-2', 'P-100', 'S-200', '', 12500, 'USD', 'CLOSED', ['0332417130', '0332417131']]);
    // The list is the one of the entity: every order of the workspace, in the order they were made.
    expect(f.ws.store.table('purchaseOrder').all().map((rec) => rec.number)).toEqual(['PO-1', 'PO-2']);
  });

  it('F-BUD-40 an order is saved with its number, its project and its supplier; its lines are added one by one and its amount becomes their sum', () => {
    expect(refusedWith(createRecord(f.ws.store, 'purchaseOrder', { project: f.project.id, supplier: supplier.id }))).not.toBe('');
    expect(refusedWith(createRecord(f.ws.store, 'purchaseOrder', { number: 'PO-1', project: f.project.id }))).not.toBe('');
    const saved = order({ amount: 90000, description: 'Tooling' });
    // A new order counts in the currency of its project (C-BUD-37); a second one cannot take its number, whatever its case.
    expect(read(get(saved.id), 'currency')).toBe('USD');
    expect(refusedWith(createRecord(f.ws.store, 'purchaseOrder', { number: 'po-1', project: f.project.id, supplier: supplier.id }))).toBe("The purchase order 'po-1' already exists.");
    // Without lines the amount typed stays, and nothing is locked.
    expect(get(saved.id).amount).toBe(90000);
    expect(derivedOrderFields(f.services, 'purchaseOrder', get(saved.id))).toBeUndefined();
    // Each line is one gesture; the amount of the order follows the sum of its lines, and is locked from then on.
    const before = f.ws.store.undoStack().length;
    const first = made(line(saved.id, f.x1.id, 10000));
    made(line(saved.id, f.x2.id, 2500));
    expect(f.ws.store.undoStack().length).toBe(before + 2);
    expect(get(saved.id).amount).toBe(12500);
    expect(Object.keys(derivedOrderFields(f.services, 'purchaseOrder', get(saved.id)) ?? {})).toEqual(['amount']);
    // The same PN Level twice, or a line without its PN Level, is refused in the words of the Tracker.
    expect(refusedWith(line(saved.id, f.x1.id, 500))).toBe('The PN Level of part 0332417130 is already in this purchase order: edit its line instead.');
    expect(refusedWith(line(saved.id, '', 500))).not.toBe('');
    // A line edited: the order follows; a line deleted: the order follows too.
    made(updateRecord(f.ws.store, 'poLine', first.id, { amount: 40000 }));
    expect(get(saved.id).amount).toBe(42500);
    made(deleteRecords(f.ws.store, 'poLine', [first.id]));
    expect(get(saved.id).amount).toBe(2500);
  });

  it('F-BUD-40, R-BUD-88 an order edited says which budget entries cite its number; none of them is changed', () => {
    const saved = order({ amount: 90000 });
    f.ws.store.tx({ label: 'fixture' }, (w) => { w.insert('budgetEntry', { project: f.project.id, entryType: 'ACTUAL', budgetType: 'MANAGED', expenseCategory: 'OTHER', periodMonth: '2026-11', amount: 25000, poNumber: 'po-1' }); });
    expect(entriesOfOrder(f.ctx(), f.project.id, 'PO-1')).toEqual({ count: 1, total: 25000 });
    let change: ChangeSet | undefined;
    const off = f.ws.store.subscribe((seen) => { change = seen; });
    made(updateRecord(f.ws.store, 'purchaseOrder', saved.id, { amount: 120000 }));
    off();
    const [said] = orderImpacts(f.services, change!);
    expect(said).toContain('1 budget entry(ies) of project P-100 cite this number, for 250.00.');
    expect(f.entries().map((rec) => [rec.poNumber, rec.amount])).toEqual([['po-1', 25000]]);
    // Nothing is said when what changed is not the amount, the status or the project.
    change = undefined;
    const again = f.ws.store.subscribe((seen) => { change = seen; });
    made(updateRecord(f.ws.store, 'purchaseOrder', saved.id, { description: 'Tooling' }));
    again();
    expect(orderImpacts(f.services, change!)).toEqual([]);
  });

  it('F-BUD-41 the orders selected are deleted with their lines in one gesture; the budget entries keep the number they cite; one undo brings everything back', () => {
    const first = order();
    const second = order({ number: 'PO-2' });
    const kept = order({ number: 'PO-3' });
    made(line(first.id, f.x1.id, 10000));
    made(line(first.id, f.x2.id, 2500));
    made(line(second.id, f.x1.id, 700));
    f.ws.store.tx({ label: 'fixture' }, (w) => { w.insert('budgetEntry', { project: f.project.id, entryType: 'ACTUAL', budgetType: 'MANAGED', expenseCategory: 'OTHER', periodMonth: '2026-11', amount: 25000, poNumber: 'PO-1' }); });
    // The question of the Tracker, with the number of orders selected.
    expect(f.services.i18n.t('records.deleteMany.purchaseOrder', { count: 2 })).toBe('Delete the 2 selected purchase order(s)?');
    const before = f.ws.store.undoStack().length;
    made(deleteRecords(f.ws.store, 'purchaseOrder', [first.id, second.id]));
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.ws.store.table('purchaseOrder').all().map((rec) => rec.id)).toEqual([kept.id]);
    expect(f.ws.store.table('poLine').all()).toEqual([]);
    expect(f.entries().map((rec) => [rec.poNumber, rec.amount])).toEqual([['PO-1', 25000]]);
    f.ws.store.undo();
    expect(f.ws.store.table('purchaseOrder').all().map((rec) => rec.number)).toEqual(['PO-1', 'PO-2', 'PO-3']);
    expect(linesOfOrder(f.ws.store, f.ctx().options.orders!, first.id)).toHaveLength(2);
    expect(get(first.id).amount).toBe(12500);
  });
});
