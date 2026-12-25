// The purchase order as the Tracker keeps it (Bud_Orders.bas): reopening a closed order is asked
// first, a line is typed with its amount, and it covers a PN Level of the project of its order.
import { describe, expect, it } from 'vitest';
import { reopenQuestion } from '../../../src/application/budget/orders';
import { refusalText } from '../../../src/application/i18n/i18n';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, type BudgetFixture } from './support';

function order(f: BudgetFixture, status?: string): Rec {
  const insert = (entity: string, values: Record<string, unknown>): Rec => f.ws.store.tx({ label: 'fixture' }, (w) => w.insert(entity, values));
  const supplier = insert('supplier', { number: 'S01', name: 'Acme' });
  return insert('purchaseOrder', { project: f.project.id, number: 'PO-1', supplier: supplier.id, amount: 100000, ...(status ? { status } : {}) });
}

describe('purchase orders - R-BUD-86, R-BUD-87 (Bud_Orders.bas)', () => {
  it('R-BUD-87 asks before a CLOSED or CANCELLED order goes back to an open status, in the words of the Tracker; nothing is asked otherwise', async () => {
    const f = await budgetFixture();
    const closed = order(f, 'CLOSED');
    expect(reopenQuestion(f.services, 'purchaseOrder', closed, { status: 'OPEN' }))
      .toBe('This order was CLOSED and goes back to OPEN: it counts again in the committed amount of its project.\n\nContinue?');
    // An emptied status reads OPEN (Bud_Orders.StatusOf).
    expect(reopenQuestion(f.services, 'purchaseOrder', closed, { status: '' })).toContain('This order was CLOSED and goes back to OPEN');
    // Closed stays closed, the status is not touched, a new order, another record: no question.
    expect(reopenQuestion(f.services, 'purchaseOrder', closed, { status: 'CANCELLED' })).toBeUndefined();
    expect(reopenQuestion(f.services, 'purchaseOrder', closed, { amount: 5 })).toBeUndefined();
    expect(reopenQuestion(f.services, 'purchaseOrder', undefined, { status: 'OPEN' })).toBeUndefined();
    expect(reopenQuestion(f.services, 'project', f.project, { status: 'OPEN' })).toBeUndefined();
    f.ws.store.tx({ label: 'cancel' }, (w) => w.update('purchaseOrder', closed.id, { status: 'CANCELLED' }));
    expect(reopenQuestion(f.services, 'purchaseOrder', f.get('purchaseOrder', closed.id), { status: 'OPEN' })).toContain('This order was CANCELLED and goes back to OPEN');
    f.ws.store.tx({ label: 'open' }, (w) => w.update('purchaseOrder', closed.id, { status: 'OPEN' }));
    expect(reopenQuestion(f.services, 'purchaseOrder', f.get('purchaseOrder', closed.id), { status: 'CLOSED' })).toBeUndefined();
    // The form of the order of the Tracker names the part that asks (features.forms), and the question is said in French too.
    expect(f.ws.config.pack().features?.forms).toMatchObject({ forms: { purchaseOrder: { parts: ['budget.order'] } } });
  });

  it('R-BUD-86 a line without an amount is refused: "Enter the amount of the line (0 when it is not known yet)."; 0 is an amount', async () => {
    const f = await budgetFixture();
    const po = order(f);
    const text = (result: ReturnType<typeof f.ws.store.tryTx>) => (result.ok ? '' : refusalText(f.ws.i18n, result.refusal));
    const none = f.ws.store.tryTx({ label: 'line' }, (w) => void w.insert('poLine', { purchaseOrder: po.id, transition: f.x1.id }));
    expect(none.ok).toBe(false);
    expect(!none.ok && [none.refusal.code, none.refusal.field]).toEqual(['BUD_PO_LINE_NO_AMOUNT', 'amount']);
    expect(text(none)).toBe('Enter the amount of the line (0 when it is not known yet).');
    // The PN Level first, as the form asks (Bud_Orders.EditLine).
    expect(text(f.ws.store.tryTx({ label: 'line' }, (w) => void w.insert('poLine', { purchaseOrder: po.id, amount: 5 })))).not.toBe('');
    const zero = f.ws.store.tryTx({ label: 'line' }, (w) => w.insert('poLine', { purchaseOrder: po.id, transition: f.x1.id, amount: 0 }));
    expect(zero.ok).toBe(true);
    // Emptying the amount of a line is refused the same way; an archive brings a line back as it was stored.
    expect(zero.ok && text(f.ws.store.tryTx({ label: 'empty' }, (w) => void w.update('poLine', zero.value.id, { amount: null })))).toBe('Enter the amount of the line (0 when it is not known yet).');
    expect(f.ws.store.tryTx({ label: 'archive', asStored: true }, (w) => void w.insert('poLine', { purchaseOrder: po.id, transition: f.x2.id })).ok).toBe(true);
  });

  it('R-BUD-86 a line on a PN Level of another project is refused in the words of the Tracker', async () => {
    const f = await budgetFixture();
    const po = order(f);
    const other = f.ws.store.tx({ label: 'other' }, (w) => {
      const project = w.insert('project', { number: 'P-200', name: 'Beta' });
      return w.insert('transition', { project: project.id, part: f.x1.part });
    });
    const refused = f.ws.store.tryTx({ label: 'line' }, (w) => void w.insert('poLine', { purchaseOrder: po.id, transition: other.id, amount: 10 }));
    expect(!refused.ok && refused.refusal.code).toBe('BUD_PO_LINE_OTHER_PROJECT');
    expect(!refused.ok && refusalText(f.ws.i18n, refused.refusal)).toBe("The part '0332417130' has no PN Level in project P-100: a purchase order only covers PN Levels of its own project.");
  });
});
