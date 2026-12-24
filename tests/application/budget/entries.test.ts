// Writing the ledger on a Tracker workspace: the order of the checks, the exact messages of the Tracker,
// one level per slot (hidden entries included), several ACTUAL per cell, the periods, the journal.
// Oracles: tests/Tst_Budget.bas (TestGranularity, TestOverlap, TestConflictScope), Tst_BudgetPeriod.bas, Tst_ActualCorrection.bas.
import { beforeEach, describe, expect, it } from 'vitest';
import { corrections } from '../../../src/application/budget/corrections';
import { applyPlan, deleteLine, saveEntry, splitCells, type PlanOutcome } from '../../../src/application/budget/entries';
import { projectEntries } from '../../../src/application/budget/ledger';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture(); });
const gesture = { label: 'Budget Entry' };
const message = (outcome: PlanOutcome): string => (outcome.kind === 'refused' ? outcome.refusal.message : outcome.kind);
const TOOLING = { type: 'MANAGED', category: 'TOOLING' };

describe('the validity of an entry (R-BUD-06, R-BUD-08, R-BUD-09, R-BUD-11)', () => {
  it('R-BUD-06 the refusals of the Tracker, word for word, in its order', () => {
    const item = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    const save = (scenario: string, dims: Record<string, string>, month = M(2026, 12)) => message(saveEntry(f.services, { ...f.step(month, 10, dims), scenario }, gesture));
    expect(save('PLAN', TOOLING)).toBe("Invalid Entry Type value: 'PLAN'.");
    expect(save('ACTUAL', { type: '', category: '' })).toBe('written');
    expect(save('ACTUAL', { type: 'OPEX', category: '' })).toBe("Invalid Budget Type value: 'OPEX'.");
    expect(save('ACTUAL', { type: 'MANAGED', category: 'ADJUSTMENT' })).toBe("Invalid Expense Category value: 'ADJUSTMENT'.");
    expect(save('ACTUAL', { type: 'MANAGED', category: 'TOOLING', item: item.id, line: f.x1.id }))
      .toBe('A budget entry carries an activity OR a PN Level, not both: the activity already carries its part.');
    expect(save('ACTUAL', { type: 'CAPITAL', category: '', line: f.x1.id })).toBe('A PN Level entry needs an expense category: it is the amount of a category of its PN Level.');
    expect(save('ACTUAL', { type: 'CAPITAL', category: '', item: item.id })).toBe('Expense Category is required when an activity is selected.');
    expect(message(saveEntry(f.services, { ...f.step(M(2026, 12), 10), month: null }, gesture))).toBe('Period Month is required for all budget entries.');
  });

  it('R-BUD-08 a computed scenario is never typed; the baseline only on its open revision', () => {
    expect(message(saveEntry(f.services, { ...f.step(M(2026, 12), 10), scenario: 'FORECAST' }, gesture))).toBe('Forecast amounts come from the activities: open the activity to change one.');
    expect(message(saveEntry(f.services, { ...f.step(M(2026, 12), 10), scenario: 'BASELINE' }, gesture))).toContain('The baseline is typed in the cells of the Budget, on the BASELINE rows of the open revision');
  });

  it('R-BUD-09 empty is not zero: a blank deletes the entry, 0 is stored; a text is refused; the amount is stored to the cent', () => {
    expect(message(saveEntry(f.services, f.step(M(2026, 12), 'abc'), gesture))).toBe('Budget amounts must be numeric.');
    expect(saveEntry(f.services, f.step(M(2026, 12), 1000.005), gesture).kind).toBe('written');
    expect(f.entries().map((rec) => rec.amount)).toEqual([100001]);
    saveEntry(f.services, f.step(M(2026, 12), 0), gesture);
    expect(f.entries().map((rec) => rec.amount)).toEqual([0]);
    const outcome = saveEntry(f.services, f.step(M(2026, 12), ''), gesture);
    expect(outcome).toMatchObject({ kind: 'written', deleted: 1 });
    expect(f.entries()).toHaveLength(0);
    expect(saveEntry(f.services, f.step(M(2026, 12), null), gesture)).toMatchObject({ kind: 'written', written: 0, deleted: 0 });
  });

  it('F-BUD-13, R-BUD-10, R-BUD-12 a new row is MANUAL and takes the Budget Type its line already carries, else the default', () => {
    saveEntry(f.services, f.step(M(2026, 12), 10, { type: 'CAPITAL', category: 'QUALITY' }, { order: 'PO-1', comments: 'first' }), gesture);
    saveEntry(f.services, f.step(M(2026, 11), 20, { type: '', category: 'QUALITY' }), gesture);
    saveEntry(f.services, f.step(M(2026, 11), 30, { type: '', category: 'TOOLING' }), gesture);
    const rows = f.entries().map((rec) => [rec.expenseCategory, rec.budgetType, rec.sourceType, rec.poNumber ?? '', rec.amount]);
    expect(rows).toEqual([['QUALITY', 'CAPITAL', 'MANUAL', 'PO-1', 1000], ['QUALITY', 'CAPITAL', 'MANUAL', '', 2000], ['TOOLING', 'MANAGED', 'MANUAL', '', 3000]]);
    // The notes are written only when given: an amount typed in the grid keeps them.
    saveEntry(f.services, f.step(M(2026, 12), 15, { type: 'CAPITAL', category: 'QUALITY' }), gesture);
    expect(f.entries()[0]).toMatchObject({ amount: 1500, poNumber: 'PO-1', comments: 'first' });
  });

  it('R-BUD-11 the project, the activity and the PN Level exist and belong together', () => {
    const other = f.ws.store.tx({ label: 'x' }, (w) => w.insert('project', { number: 'P-200', name: 'Beta' }));
    const item = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    expect(message(saveEntry(f.services, { ...f.step(M(2026, 12), 10), project: 'nope' }, gesture))).toBe("The project 'nope' does not exist.");
    expect(message(saveEntry(f.services, f.step(M(2026, 12), 10, { ...TOOLING, item: 'gone' }), gesture))).toBe('The budget activity does not exist: gone.');
    expect(message(saveEntry(f.services, { ...f.step(M(2026, 12), 10, { ...TOOLING, item: item.id }), project: other.id }, gesture))).toBe(`The activity ${item.id} belongs to project P-100, not to P-200.`);
    expect(message(saveEntry(f.services, { ...f.step(M(2026, 12), 10, { ...TOOLING, line: f.x1.id }), project: other.id }, gesture))).toBe(`The PN Level '${f.x1.id}' does not exist in project P-200.`);
  });
});

describe('one level per entry type, budget type and month (R-BUD-07, R-BUD-15)', () => {
  it('R-BUD-07 category against activity, PN Level against category or activity, budget type against anything', () => {
    const a = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    const b = f.activity({ transition: f.x1.id, type: f.partTypes[1]!.id });
    const jan = M(2026, 11);
    expect(saveEntry(f.services, f.step(jan, 1, TOOLING), gesture).kind).toBe('written');
    expect(message(saveEntry(f.services, f.step(jan, 1, { ...TOOLING, item: a.id }), gesture)))
      .toBe("Category-level and activity-level amounts cannot coexist for category 'TOOLING' within the same entry type, budget type, and period.");
    expect(message(saveEntry(f.services, f.step(jan, 1, { ...TOOLING, line: f.x1.id }), gesture)))
      .toBe("PN Level and category-level amounts cannot coexist for category 'TOOLING' within the same entry type, budget type, and period.");
    expect(message(saveEntry(f.services, f.step(jan, 1, { type: 'MANAGED', category: '' }), gesture)))
      .toBe('A budget-type level amount cannot coexist with category or activity amounts for the same entry type, budget type, and period.');
    // Another category, month, budget type: never in the way. Two activities, two PN Levels side by side.
    expect(saveEntry(f.services, f.step(jan, 1, { type: 'MANAGED', category: 'QUALITY', item: a.id }), gesture).kind).toBe('written');
    expect(saveEntry(f.services, f.step(jan, 1, { type: 'MANAGED', category: 'QUALITY', item: b.id }), gesture).kind).toBe('written');
    expect(saveEntry(f.services, f.step(M(2026, 12), 1, { ...TOOLING, item: a.id }), gesture).kind).toBe('written');
    expect(saveEntry(f.services, f.step(jan, 1, { type: 'CAPITAL', category: 'TOOLING', item: a.id }), gesture).kind).toBe('written');
    expect(message(saveEntry(f.services, f.step(jan, 1, { type: 'MANAGED', category: 'QUALITY', line: f.x1.id }), gesture)))
      .toBe("PN Level and activity-level amounts cannot coexist for category 'QUALITY' within the same entry type, budget type, and period.");
    expect(saveEntry(f.services, f.step(jan, 1, { type: 'CAPITAL', category: 'QUALITY', line: f.x1.id }), gesture).kind).toBe('written');
    expect(saveEntry(f.services, f.step(jan, 1, { type: 'CAPITAL', category: 'QUALITY', line: f.x2.id }), gesture).kind).toBe('written');
    // The line itself never objects.
    expect(saveEntry(f.services, f.step(jan, 99, TOOLING), gesture).kind).toBe('written');
  });

  it('R-BUD-15 the entry of a deleted activity is hidden, neither shown nor deleted, and still in the way', () => {
    const a = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    saveEntry(f.services, f.step(M(2026, 11), 50, { ...TOOLING, item: a.id }), gesture);
    f.ws.store.softDelete('activity', [a.id], { label: 'Delete Activity' });
    expect(projectEntries(f.ctx(), f.project.id)).toHaveLength(0);
    expect(projectEntries(f.ctx(), f.project.id, { includeHidden: true })).toHaveLength(1);
    const refusal = message(saveEntry(f.services, f.step(M(2026, 11), 1, TOOLING), gesture));
    expect(refusal).toContain("Category-level and activity-level amounts cannot coexist for category 'TOOLING'");
    expect(refusal).toContain('The amount in the way belongs to a deleted activity or PN Level: it is hidden, not erased. Restore it (Setup > Restore Deleted...) to see it.');
  });
});

describe('several ACTUAL entries in a cell (R-BUD-16, R-BUD-17)', () => {
  it('R-BUD-16, R-BUD-17 a cell holds several entries; typing on it is refused: the form chooses the entry', () => {
    saveEntry(f.services, f.step(M(2026, 12), 100, TOOLING, { order: 'PO-1' }), gesture);
    expect(saveEntry(f.services, f.step(M(2026, 12), 40, TOOLING, { order: 'PO-2', target: 'new' }), gesture).kind).toBe('written');
    expect(f.entries().map((rec) => rec.amount)).toEqual([10000, 4000]);
    expect([...splitCells(f.ctx(), f.project.id).values()]).toEqual([2]);
    expect(message(saveEntry(f.services, f.step(M(2026, 12), 5), gesture))).toBe(
      'This cell holds several ACTUAL entries: an amount typed, pasted or deleted here would change only one of them. '
      + 'Double-click the cell and choose the entry to change in the entry form, or use Add Entry to add another one.');
    const second = f.entries()[1]!;
    expect(saveEntry(f.services, f.step(M(2026, 12), 45, TOOLING, { target: { id: second.id } }), gesture).kind).toBe('written');
    expect(f.get('budgetEntry', second.id).amount).toBe(4500);
    expect(message(saveEntry(f.services, f.step(M(2026, 12), 45, TOOLING, { target: { id: 'gone' } }), gesture))).toBe('This budget entry no longer exists.');
  });
});

describe('the periods and the journal (R-BUD-13, R-BUD-20..25)', () => {
  it('R-BUD-22 a month to come takes no new ACTUAL; what it holds can still be deleted', () => {
    expect(message(saveEntry(f.services, f.step(M(2027, 1), 10), gesture))).toBe(
      'Jan 2027 has not started: an ACTUAL amount is entered in the current month (Dec 2026) or in a month before it, never in a month to come.\n\n'
      + 'An amount a month to come already holds can still be deleted.');
    expect(saveEntry(f.services, f.step(M(2027, 1), 10), { ...gesture, userGesture: false }).kind).toBe('written');
    expect(saveEntry(f.services, f.step(M(2027, 1), ''), gesture)).toMatchObject({ kind: 'written', deleted: 1 });
  });

  it('F-BUD-20, R-BUD-25 a closed month asks for a reason when an amount really changes, and writes the journal in the same gesture', () => {
    const closed = f.step(M(2026, 10), 90);
    const asked = saveEntry(f.services, closed, gesture);
    expect(asked).toMatchObject({ kind: 'ask', question: 'reason', months: [M(2026, 10)], changes: [{ old: null, next: 9000 }] });
    expect(f.entries()).toHaveLength(0);
    expect(saveEntry(f.services, closed, gesture, { reason: 'Late invoice' }).kind).toBe('written');
    // The same amount again (90.004 on 90.00) is no change: no reason, no line.
    expect(saveEntry(f.services, f.step(M(2026, 10), 90.004), gesture).kind).toBe('written');
    saveEntry(f.services, f.step(M(2026, 10), 95), gesture, { reason: 'Credit note' });
    const lines = corrections(f.ctx(), f.project.id);
    expect(lines.map((line) => [line.old, line.next, line.reason, line.by, line.month])).toEqual(expect.arrayContaining([[null, 9000, 'Late invoice', 'Ana', M(2026, 10)], [9000, 9500, 'Credit note', 'Ana', M(2026, 10)]]));
    expect(lines).toHaveLength(2);
    expect(corrections(f.ctx(), f.project.id, { entry: { scenario: 'ACTUAL', dims: { type: 'MANAGED', category: 'TOOLING' } }, month: M(2026, 10) })).toHaveLength(2);
    expect(corrections(f.ctx(), f.project.id, { entry: { scenario: 'ACTUAL', dims: { type: 'MANAGED', category: 'QUALITY' } }, month: M(2026, 10) })).toHaveLength(0);
    // One gesture: undoing it takes the amount and its journal line away together.
    f.ws.store.undo();
    expect([f.entries()[0]!.amount, corrections(f.ctx(), f.project.id).length]).toEqual([9000, 1]);
  });

  it('R-BUD-13 a plan of several months is written whole or not at all, the refusal naming its month', () => {
    const outcome = applyPlan(f.services, [f.step(M(2026, 11), 10), f.step(M(2026, 12), 20), f.step(M(2027, 2), 30)], gesture);
    expect(message(outcome)).toContain('Nothing was written.\n\n2027-02: Feb 2027 has not started');
    expect(f.entries()).toHaveLength(0);
    expect(applyPlan(f.services, [f.step(M(2026, 11), 10), f.step(M(2026, 12), 20)], gesture)).toMatchObject({ kind: 'written', written: 2 });
    expect(f.ws.store.undoStack().filter((entry) => entry.label === 'Budget Entry')).toHaveLength(1);
  });

  it('R-BUD-20 Delete Line removes every direct entry of the line in one gesture; its closed months ask for one reason', () => {
    for (const month of [M(2026, 9), M(2026, 10)]) saveEntry(f.services, f.step(month, 10), gesture, { reason: 'load' });
    saveEntry(f.services, f.step(M(2026, 12), 10), gesture);
    saveEntry(f.services, f.step(M(2026, 12), 7, { type: 'MANAGED', category: 'QUALITY' }), gesture);
    const line = { scenario: 'ACTUAL', dims: TOOLING };
    expect(deleteLine(f.services, f.project.id, line, { label: 'Delete Line' })).toMatchObject({ kind: 'ask', question: 'reason', months: [M(2026, 9), M(2026, 10)] });
    expect(deleteLine(f.services, f.project.id, line, { label: 'Delete Line' }, { reason: 'Wrong line' })).toMatchObject({ kind: 'written', deleted: 3 });
    expect(f.entries().map((rec) => rec.expenseCategory)).toEqual(['QUALITY']);
    expect(corrections(f.ctx(), f.project.id).filter((entry) => entry.reason === 'Wrong line').map((entry) => entry.month).sort()).toEqual([M(2026, 9), M(2026, 10)]);
    expect(message(deleteLine(f.services, f.project.id, { scenario: 'FORECAST', dims: TOOLING }, { label: 'Delete Line' }))).toBe('Forecast amounts come from the activities: open the activity to change one.');
    expect(message(deleteLine(f.services, f.project.id, line, { label: 'Delete Line' }))).toBe('This row is a label or a consolidation. Select an ACTUAL row to delete.');
  });
});
