// What a new activity costs (R-SCH-87, Sch_Activities.AddRowWith: "t.SetValue r, COST_COLUMN, 0") and the question
// asked before the Spread window opens on months already above an amount typed in a locked cost cell
// (R-SMX-49, Smx_CostView.AdjustSpread, Dom_CostView.RaisedQuestion, V-285).
import { describe, expect, it } from 'vitest';
import { raisedTotal, saveSpread } from '../../../src/application/budget/spread-tool';
import { amountWithCode } from '../../../src/domain/budget/manual';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';
import { budgetFixture, genericBudget, M } from './support';

describe('the cost a new item starts with (R-SCH-87, V-234)', () => {
  it('R-SCH-87 a new activity is written with a Forecasted Cost of 0, whatever creates it; an estimate given with it is its first cost; a cost typed is kept', async () => {
    const f = await budgetFixture();
    const type = (n: number): string => f.partTypes[n]!.id;
    // No estimate: 0, written - not an empty cell (an activity without estimate costs 0).
    const plain = f.activity({ transition: f.x1.id, type: type(0) });
    expect(plain.forecastedTotalCost).toBe(0);
    expect(plain.estimatedCost ?? null).toBeNull();
    // The estimate that comes afterwards (the ECE import) is followed: 0 was never typed by hand (Dom_Forecast.FollowsEstimate).
    f.ws.store.tx({ label: 'ECE' }, (w) => { w.update('activity', plain.id, { estimatedCost: 45000 }); });
    expect(f.get('activity', plain.id).forecastedTotalCost).toBe(45000);
    // Created with its estimate, or with a cost typed (0 included): unchanged rules (R-DAT-18).
    expect(f.activity({ transition: f.x1.id, type: type(1), estimatedCost: 123456 }).forecastedTotalCost).toBe(123456);
    expect(f.activity({ transition: f.x1.id, type: type(2), forecastedTotalCost: 700 }).forecastedTotalCost).toBe(700);
    // One gesture all the same: the 0 is part of the creation, and leaves with it.
    const depth = f.ws.store.undoStack().length;
    const again = f.activity({ transition: f.x2.id, type: type(0) });
    expect(f.ws.store.undoStack().length).toBe(depth + 1);
    f.ws.store.undo();
    expect(f.ws.store.table('activity').get(again.id)).toBeUndefined();
  });

  it('R-SCH-87 a record that comes back as it was stored (an archive) keeps an empty cost; a pack that does not ask for it leaves the cost of a new item empty', async () => {
    const f = await budgetFixture();
    const stored = f.ws.store.tx({ label: 'archive', asStored: true }, (w) => w.insert('activity', { project: f.project.id, transition: f.x1.id, type: f.partTypes[0]!.id }));
    expect(stored.forecastedTotalCost ?? null).toBeNull();
    // The rule is an option of the pack (`forecast.costStartsAtZero`): the generic pack does not set it, and the same
    // Tracker schema without it leaves the cost of a new activity empty - empty is not zero (architecture § 4, principle 4).
    expect(f.ctx().options.forecast?.costStartsAtZero).toBe(true);
    expect((await genericBudget()).ctx()?.options.forecast?.costStartsAtZero ?? false).toBe(false);
    const budget = trackerPack.features.budget as { forecast: Record<string, unknown> };
    const { costStartsAtZero: _dropped, ...forecast } = budget.forecast;
    const pack = { ...trackerPack, features: { ...trackerPack.features, budget: { ...budget, forecast } } };
    const ws = await openWorkspace({ pack, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-12-10T10:00:00.000Z', user: () => 'Ana' });
    const made = ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { number: 'P-100', name: 'Alpha' });
      const part = w.insert('part', { number: '0332417130', description: 'Bracket' });
      const line = w.insert('transition', { project: project.id, part: part.id });
      const type = ws.store.table('activityType').all().find((candidate) => candidate.level !== 'PROJECT')!;
      return w.insert('activity', { project: project.id, transition: line.id, type: type.id });
    });
    expect(made.forecastedTotalCost ?? null).toBeNull();
  });
});

describe('an amount typed in a locked cost cell, months already above it (R-SMX-49, V-285)', () => {
  it('R-SMX-49 the months of a manual spread in amounts above the amount typed: the question of the Tracker, word for word, with both amounts and the currency', async () => {
    const f = await budgetFixture();
    const a = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    expect(saveSpread(f.services, a.id, { entries: [{ month: M(2027, 1), text: '400' }, { month: M(2027, 2), text: '350.50' }], percent: false, total: '1000' }, 'Spread').ok).toBe(true);
    // 750.50 in the months: 500 typed is below them, 750.50 and 900 are not.
    const raised = raisedTotal(f.ctx(), a.id, '500');
    expect(raised).toEqual({ months: 75050, typed: 50000, currency: 'USD' });
    expect(raisedTotal(f.ctx(), a.id, 500)).toEqual(raised);
    expect(raisedTotal(f.ctx(), a.id, '750.50')).toBeUndefined();
    expect(raisedTotal(f.ctx(), a.id, '900')).toBeUndefined();
    const said = { months: amountWithCode(raised!.months, raised!.currency), typed: amountWithCode(raised!.typed, raised!.currency) };
    expect(f.ws.i18n.t('budget.spread.raisedQuestion', said)).toBe(
      'The months of this activity already add up to 750.50 USD, more than the 500.00 USD typed: the Spread window opens with a Total of 750.50 USD. Lower the months there to reach your amount. Continue?',
    );
  });

  it('R-SMX-49 nothing is asked without an amount typed, without months, or for months in percentages (Dom_ManualSpread.TryAmountTotal)', async () => {
    const f = await budgetFixture();
    const type = (n: number): string => f.partTypes[n]!.id;
    const none = f.activity({ transition: f.x1.id, type: type(0), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    expect(raisedTotal(f.ctx(), none.id, '10')).toBeUndefined();
    const percent = f.activity({ transition: f.x1.id, type: type(1), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    expect(saveSpread(f.services, percent.id, { entries: [{ month: M(2027, 1), text: '60 %' }], percent: true, total: '1000' }, 'Spread').ok).toBe(true);
    expect(raisedTotal(f.ctx(), percent.id, '10')).toBeUndefined();
    const amounts = f.activity({ transition: f.x1.id, type: type(2), forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    expect(saveSpread(f.services, amounts.id, { entries: [{ month: M(2027, 1), text: '400' }], percent: false, total: '1000' }, 'Spread').ok).toBe(true);
    expect(raisedTotal(f.ctx(), amounts.id, undefined)).toBeUndefined();
    expect(raisedTotal(f.ctx(), amounts.id, '')).toBeUndefined();
    expect(raisedTotal(f.ctx(), amounts.id, 'abc')).toBeUndefined();
    expect(raisedTotal(f.ctx(), 'no-such-activity', '10')).toBeUndefined();
    expect(raisedTotal(f.ctx(), amounts.id, '399.99')).toMatchObject({ months: 40000, typed: 39999 });
  });
});
