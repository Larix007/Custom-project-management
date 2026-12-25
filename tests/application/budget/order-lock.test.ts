// R-BUD-87: the amount of an order that has lines is their sum, never typed. The rule the store
// applies is said where the order is edited: the budget names the field and the reason, the
// generated form and the list lock it (plugins.fieldLocks).
import { describe, expect, it } from 'vitest';
import { derivedOrderFields } from '../../../src/application/budget/orders';
import { createPlugins, fieldLocksFor } from '../../../src/application/plugins/plugins';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, genericBudget, type BudgetFixture } from './support';

function order(f: BudgetFixture): { rec(): Rec; line(amount: number, transition: string): Rec } {
  const insert = (entity: string, values: Record<string, unknown>): Rec => f.ws.store.tx({ label: 'fixture' }, (w) => w.insert(entity, values));
  const supplier = insert('supplier', { number: 'S01', name: 'Acme' });
  const made = insert('purchaseOrder', { project: f.project.id, number: 'PO-1', supplier: supplier.id, amount: 100000 });
  return { rec: () => f.get('purchaseOrder', made.id), line: (amount, transition) => insert('poLine', { purchaseOrder: made.id, transition, amount }) };
}

describe('the amount of an order with lines takes no typing (R-BUD-87)', () => {
  it('R-BUD-87: an order without lines keeps the amount typed and locks nothing; with lines its amount is locked, the reason said with their number', async () => {
    const f = await budgetFixture();
    const po = order(f);
    expect(derivedOrderFields(f.services, 'purchaseOrder', po.rec())).toBeUndefined();
    po.line(60000, f.x1.id);
    expect(po.rec().amount).toBe(60000);
    expect(derivedOrderFields(f.services, 'purchaseOrder', po.rec())).toEqual({ amount: 'The amount of an order is the sum of its lines: this order has 1 line, change the amount there.' });
    const second = po.line(2500, f.x2.id);
    expect(po.rec().amount).toBe(62500);
    expect(derivedOrderFields(f.services, 'purchaseOrder', po.rec())).toEqual({ amount: 'The amount of an order is the sum of its lines: this order has 2 lines, change the amounts there.' });
    // The lock says what the store does: an amount typed over lines is replaced by their sum.
    f.ws.store.tx({ label: 'typed' }, (w) => { w.update('purchaseOrder', po.rec().id, { amount: 1 }); });
    expect(po.rec().amount).toBe(62500);
    // Another record is nobody's, and the lock leaves with the last line.
    expect(derivedOrderFields(f.services, 'poLine', second)).toBeUndefined();
    f.ws.store.tx({ label: 'no line' }, (w) => { for (const line of f.ws.store.table('poLine').all()) w.remove('poLine', line.id); });
    expect(derivedOrderFields(f.services, 'purchaseOrder', po.rec())).toBeUndefined();
  });

  it('a pack without orders locks nothing; the locks of several features add up, the first reason of a field kept', async () => {
    const generic = await genericBudget();
    expect(derivedOrderFields(generic.services, 'project', { id: 'p', _v: 1 })).toBeUndefined();
    const plugins = createPlugins();
    plugins.fieldLocks.register('a', (_host, entity) => (entity === 'order' ? { amount: 'sum of the lines', total: ' ' } : undefined));
    plugins.fieldLocks.register('b', () => ({ amount: 'another reason', status: 'follows the lines' }));
    expect(fieldLocksFor(plugins, {} as never, 'order', { id: 'o', _v: 1 })).toEqual({ amount: 'sum of the lines', status: 'follows the lines' });
    expect(fieldLocksFor(plugins, {} as never, 'task', { id: 't', _v: 1 })).toEqual({ amount: 'another reason', status: 'follows the lines' });
    expect(fieldLocksFor(createPlugins(), {} as never, 'order', { id: 'o', _v: 1 })).toEqual({});
  });
});
