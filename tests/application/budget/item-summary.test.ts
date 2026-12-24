// The Budget section of the form of a work item and Open Budget (Sch_ActivityBudget.GapTexts,
// ShowTypedSummary; Sch_RibbonState.OpenBudgetOfRow), on a Tracker workspace.
import { beforeEach, describe, expect, it } from 'vitest';
import { addCurrency } from '../../../src/application/budget/currencies';
import { budgetProjectOf, itemBudgetSummary } from '../../../src/application/budget/item-summary';
import { itemDeletionWarning } from '../../../src/application/budget/order-report';
import { gapText, noRateText } from '../../../src/domain/budget/item-summary';
import { budgetFixture, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture('2027-03-15'); });

describe('the budget of a work item in its form', () => {
  it('R-SCH-99 Gap to Estimate = Forecasted Cost - Estimated Cost, with the texts of the Tracker', () => {
    // Sch_ActivityBudget.GapTexts: "+200.00 CAD" / "-300.00 CAD" / "0.00 CAD", "--" without an estimate or when the cost is no number.
    expect(gapText(120000, 100000, 'CAD')).toBe('+200.00 CAD');
    expect(gapText(70000, 100000, 'CAD')).toBe('-300.00 CAD');
    expect(gapText(100000, 100000, 'CAD')).toBe('0.00 CAD');
    expect(gapText(123456789, 0, '')).toBe('+1,234,567.89');
    expect(gapText(120000, null, 'CAD')).toBe('--');
    expect(gapText(undefined, 100000, 'CAD')).toBe('--');
    // A blank cost counts 0: the gap is the estimate, negative.
    expect(gapText(null, 100000, 'CAD')).toBe('-1,000.00 CAD');
    // V-231: a negative Forecasted Cost is counted 0 by the budget.
    expect(gapText(-5000, 100000, 'CAD')).toBe('negative, counted 0');
    expect(noRateText(['EUR', 'USD'])).toBe('no rate (EUR, USD)');
  });

  it('F-SCH-15 shows the cost, the estimate, the gap, Budget (months) and Budget (not dated) in the currency of the project', () => {
    const type = f.partTypes[0]!;
    const item = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-06-30', leadTime: 91, forecastedTotalCost: 120000, estimatedCost: 100000, spreadMode: 'EQUAL' });
    const summary = itemBudgetSummary(f.services, item.id)!;
    expect(summary).toMatchObject({
      projectId: f.project.id, currency: 'USD', projectCurrency: 'USD', cost: '1,200.00 USD', estimate: '1,000.00 USD', gap: '+200.00 USD',
      months: '1,200.00 USD', notDated: '0.00 USD', manual: false, review: false,
    });
    // Without a date nothing is put on months: the whole cost is not dated.
    const undated = f.activity({ type: f.partTypes[1]!.id, transition: f.x1.id, forecastedTotalCost: 50000 });
    expect(itemBudgetSummary(f.services, undated.id)).toMatchObject({ cost: '500.00 USD', estimate: '--', gap: '--', months: '0.00 USD', notDated: '500.00 USD' });
    // R-SCH-100: the Spread... tool applies in the Manual mode only.
    f.ws.store.tx({ label: 'manual' }, (w) => { w.update('activity', item.id, { spreadMode: 'MANUAL' }); });
    expect(itemBudgetSummary(f.services, item.id)!.manual).toBe(true);
    // A cancelled activity counts 0 on both parts.
    f.ws.store.tx({ label: 'cancel' }, (w) => { w.update('activity', undated.id, { status: 'CANCELLED' }); });
    expect(itemBudgetSummary(f.services, undated.id)).toMatchObject({ months: '0.00 USD', notDated: '0.00 USD' });
    expect(itemBudgetSummary(f.services, 'nothing')).toBeUndefined();
  });

  it('F-SCH-15 a currency without rate reads "no rate (SEK)" on both parts', () => {
    expect(addCurrency(f.ws, 'SEK', '').ok).toBe(true);
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-06-30', leadTime: 91, forecastedTotalCost: 120000, currency: 'SEK' });
    const summary = itemBudgetSummary(f.services, item.id)!;
    expect([summary.currency, summary.months, summary.notDated, summary.cost]).toEqual(['SEK', 'no rate (SEK)', 'no rate (SEK)', '1,200.00 SEK']);
  });

  it('F-SCH-05, C-SCH-49 Open Budget shows the project of the line, of the activity or of the project selected', () => {
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id });
    expect(budgetProjectOf(f.services, { entity: 'activity', ids: [item.id] })).toBe(f.project.id);
    expect(budgetProjectOf(f.services, { entity: 'transition', ids: [f.x2.id] })).toBe(f.project.id);
    expect(budgetProjectOf(f.services, { entity: 'project', ids: [f.project.id] })).toBe(f.project.id);
    expect(budgetProjectOf(f.services, { entity: 'part', ids: [String(f.x1.part)] })).toBeUndefined();
    expect(budgetProjectOf(f.services, { entity: 'activity', ids: [] })).toBeUndefined();
    expect(budgetProjectOf(f.services, undefined)).toBeUndefined();
  });

  it('F-SCH-11, R-SCH-62 Delete Activity: a soft deletion, undone as one gesture; an activity that holds a budget is warned about first, whatever the screen', () => {
    const plain = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id });
    const costed = f.activity({ type: f.partTypes[1]!.id, transition: f.x1.id, forecastedTotalCost: 50000 });
    // The delete command of any screen asks the plugged warnings (budget: itemDeletionWarning) before it deletes.
    expect(itemDeletionWarning(f.services, [plain.id])).toBe('');
    expect(itemDeletionWarning(f.services, [costed.id])).toContain('Deleting it also takes its budget out of the totals, actual and baseline included.');
    f.ws.store.tx({ label: 'Delete Activity' }, (w) => { w.softDelete('activity', [costed.id]); });
    expect(f.ws.store.isHidden('activity', costed.id)).toBe(true);
    expect(f.get('activity', costed.id)._deletedOn).toBeTruthy();
    // Out of the budget once deleted, back with one undo.
    expect(itemBudgetSummary(f.services, costed.id)).toMatchObject({ months: '0.00 USD', notDated: '0.00 USD' });
    f.ws.store.undo();
    expect(f.ws.store.isHidden('activity', costed.id)).toBe(false);
    expect(itemBudgetSummary(f.services, costed.id)!.notDated).toBe('500.00 USD');
  });
});
