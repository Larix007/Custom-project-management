// R-BUD-87 on every path: the question the form of a purchase order asks before a closed order goes back
// to an open status is asked the same for a cell typed in the list and for a block pasted (one hook,
// plugins.writeQuestions), and a No leaves that order as it was. One history entry for what is written.
import { describe, expect, it } from 'vitest';
import { reopenQuestion } from '../../../../src/application/budget/orders';
import { createPlugins, writeQuestionsFor } from '../../../../src/application/plugins/plugins';
import { cellPatches } from '../../../../src/application/records/cell-edits';
import { levelQuestionOf } from '../../../../src/application/work/level-question';
import type { Rec } from '../../../../src/domain/model/records';
import { cellAsks, takenCells, writeAskedCells, writeAsks, writeTakeover, type AskingHost } from '../../../../src/ui/views/records/asked-writes';
import { budgetFixture, type BudgetFixture } from '../../../application/budget/support';

const QUESTION = (was: string): string => `This order was ${was} and goes back to OPEN: it counts again in the committed amount of its project.\n\nContinue?`;

/** The running interface as the asking sees it: the budget plugged in as its register does, and scripted answers. */
function host(f: BudgetFixture, answers: boolean[]): { app: AskingHost; asked: string[] } {
  const plugins = createPlugins();
  plugins.writeQuestions.register('budget.orders', (_app, entity, write) => reopenQuestion(f.services, entity, write.before, write.values));
  const asked: string[] = [];
  const notifier = { confirm: async (text: string) => { asked.push(text); return answers.shift() ?? false; } };
  return { app: { plugins, ws: f.ws, notifier } as unknown as AskingHost, asked };
}

function orders(f: BudgetFixture, statuses: string[]): Rec[] {
  return f.ws.store.tx({ label: 'fixture' }, (w) => {
    const supplier = w.insert('supplier', { number: 'S01', name: 'Acme' });
    return statuses.map((status, index) => w.insert('purchaseOrder', { project: f.project.id, number: `PO-${index + 1}`, supplier: supplier.id, amount: 1000, status }));
  });
}
const statusOf = (f: BudgetFixture, order: Rec): unknown => f.get('purchaseOrder', order.id).status;

describe('a question before a write, the same for the form, the grid and a paste', () => {
  it('R-BUD-87 the features are asked record by record; the same question about the same record is asked once', () => {
    const plugins = createPlugins();
    expect(writeQuestionsFor(plugins, 'app', 'order', [{ id: 'a', values: { status: 'OPEN' } }])).toEqual([]);
    plugins.writeQuestions.register('reopen', (_host, entity, write) => (entity === 'order' && write.values.status === 'OPEN' ? `Reopen ${write.id ?? 'the new order'}?` : undefined));
    plugins.writeQuestions.register('same', (_host, entity, write) => (entity === 'order' && write.values.status === 'OPEN' ? ` Reopen ${write.id ?? 'the new order'}? ` : ' '));
    expect(writeQuestionsFor(plugins, 'app', 'order', [{ id: 'a', values: { status: 'OPEN' } }, { id: 'b', values: { amount: 1 } }, { values: { status: 'OPEN' } }]))
      .toEqual([{ id: 'a', question: 'Reopen a?' }, { question: 'Reopen the new order?' }]);
    expect(writeQuestionsFor(plugins, 'app', 'task', [{ id: 'a', values: { status: 'OPEN' } }])).toEqual([]);
    // What a grid gesture changes of each record: the last value given to a cell wins.
    expect([...cellPatches([{ id: 'a', field: 'status', value: 'X' }, { id: 'b', field: 'amount', value: 1 }, { id: 'a', field: 'status', value: 'OPEN' }])])
      .toEqual([['a', { status: 'OPEN' }], ['b', { amount: 1 }]]);
  });

  it('R-BUD-87 a status typed in the list of the orders asks the question of the form (Bud_Orders.ConfirmReopen); Yes writes it in one gesture, No writes nothing', async () => {
    const f = await budgetFixture();
    const [closed] = orders(f, ['CLOSED']);
    const cells = [{ id: closed!.id, field: 'status', value: 'OPEN' }];
    const no = host(f, [false]);
    // The form asks the same question of the same hook.
    expect(writeAsks(no.app, 'purchaseOrder', [{ id: closed!.id, before: closed, values: { status: 'OPEN' } }])).toEqual([{ id: closed!.id, question: QUESTION('CLOSED') }]);
    const asks = cellAsks(no.app, 'purchaseOrder', cells);
    expect(asks).toEqual([{ id: closed!.id, question: QUESTION('CLOSED') }]);
    const depth = f.ws.store.undoStack().length;
    const declined = await writeAskedCells(no.app, 'purchaseOrder', cells, asks, { label: 'Edit Purchase Order' }, 'Edit Purchase Order');
    expect(no.asked).toEqual([QUESTION('CLOSED')]);
    expect(declined).toEqual({ ok: true, value: { written: 0, refusals: [], declined: 1 } });
    expect(statusOf(f, closed!)).toBe('CLOSED');
    expect(f.ws.store.undoStack().length).toBe(depth);

    const yes = host(f, [true]);
    const written = await writeAskedCells(yes.app, 'purchaseOrder', cells, cellAsks(yes.app, 'purchaseOrder', cells), { label: 'Edit Purchase Order' }, 'Edit Purchase Order');
    expect(written.ok && [written.value.written, written.value.declined]).toEqual([1, 0]);
    expect(statusOf(f, closed!)).toBe('OPEN');
    expect(f.ws.store.undoStack().length).toBe(depth + 1);
    f.ws.store.undo();
    expect(statusOf(f, closed!)).toBe('CLOSED');
  });

  it('R-BUD-87 a block pasted over several orders asks once per order that reopens; the orders answered No stay closed, the rest is ONE history entry', async () => {
    const f = await budgetFixture();
    const [closed, cancelled, open, issued] = orders(f, ['CLOSED', 'CANCELLED', 'OPEN', 'ISSUED']);
    // Pasted: OPEN over the two closed orders, CLOSED over the open one (closing asks nothing), an amount beside.
    const cells = [
      { id: closed!.id, field: 'status', value: 'OPEN' }, { id: closed!.id, field: 'amount', value: 2500 },
      { id: cancelled!.id, field: 'status', value: 'ISSUED' }, { id: open!.id, field: 'status', value: 'CLOSED' }, { id: issued!.id, field: 'amount', value: 700 },
    ];
    const { app, asked } = host(f, [false, true]);
    const asks = cellAsks(app, 'purchaseOrder', cells);
    expect(asks.map((ask) => ask.id)).toEqual([closed!.id, cancelled!.id]);
    expect(asks[1]!.question).toBe('This order was CANCELLED and goes back to ISSUED: it counts again in the committed amount of its project.\n\nContinue?');
    const depth = f.ws.store.undoStack().length;
    const result = await writeAskedCells(app, 'purchaseOrder', cells, asks, { label: 'Paste' }, 'Paste');
    expect(asked).toHaveLength(2);
    expect(result.ok && [result.value.written, result.value.declined, result.value.refusals]).toEqual([3, 2, []]);
    // The order answered No is as it was, amount included; the others are written.
    expect([statusOf(f, closed!), f.get('purchaseOrder', closed!.id).amount]).toEqual(['CLOSED', 1000]);
    expect([statusOf(f, cancelled!), statusOf(f, open!), f.get('purchaseOrder', issued!.id).amount]).toEqual(['ISSUED', 'CLOSED', 700]);
    expect(f.ws.store.undoStack().length).toBe(depth + 1);
    f.ws.store.undo();
    expect([statusOf(f, cancelled!), statusOf(f, open!), f.get('purchaseOrder', issued!.id).amount]).toEqual(['CANCELLED', 'OPEN', 1000]);
  });

  it('R-BUD-87 a gesture that reopens nothing asks nothing: the list writes it at once', async () => {
    const f = await budgetFixture();
    const [open] = orders(f, ['OPEN']);
    const { app } = host(f, []);
    expect(cellAsks(app, 'purchaseOrder', [{ id: open!.id, field: 'status', value: 'CLOSED' }, { id: open!.id, field: 'amount', value: 5 }])).toEqual([]);
    expect(cellAsks(app, 'project', [{ id: f.project.id, field: 'name', value: 'Beta' }])).toEqual([]);
  });
});

describe('a write a feature saves itself (R-CFG-23)', () => {
  it('R-CFG-23 the level of a type typed or pasted in the list leaves the gesture and opens the question of its form; the other cells are written as usual', async () => {
    const f = await budgetFixture();
    const type = f.partTypes[0]!;
    const other = f.partTypes[1]!;
    f.activity({ type: type.id, transition: f.x1.id });
    const { app } = host(f, []);
    app.plugins.writeTakeovers.register('work.level', (_app, entity, write, whole) =>
      (levelQuestionOf(f.services, entity, write, whole) ? async () => false : undefined));
    const cells = [{ id: type.id, field: 'level', value: 'PROJECT' }, { id: other.id, field: 'name', value: 'Renamed' }];
    const { saves, rest } = takenCells(app, 'activityType', cells);
    expect([saves.length, rest]).toEqual([1, [cells[1]]]);
    // A type without activity on its old level is written as any cell; and a form saved with a name alone asks nothing.
    expect(takenCells(app, 'activityType', [{ id: other.id, field: 'level', value: 'PROJECT' }]).saves).toHaveLength(0);
    expect(writeTakeover(app, 'activityType', { id: type.id, before: f.get('activityType', type.id), values: { name: 'X' } }, true)).toBeUndefined();
    expect(writeTakeover(app, 'activityType', { id: type.id, before: f.get('activityType', type.id), values: { level: 'PROJECT' } }, true)).toBeDefined();
  });
});
