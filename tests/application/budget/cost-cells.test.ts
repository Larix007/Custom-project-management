// The cost cells of the Schedule matrix (Dom_CostView): what an activity
// brings to the budget of its project, its state, its note, the total of the
// row, and what a locked cell answers.
import { describe, expect, it } from 'vitest';
import { addCurrency, setRate } from '../../../src/application/budget/currencies';
import { budgetContext } from '../../../src/application/budget/context';
import { costCell, costTotal } from '../../../src/application/budget/cost-cells';
import { saveSpread } from '../../../src/application/budget/spread-tool';
import { refusalText } from '../../../src/application/i18n/i18n';
import { DEFAULT_LOOKS } from '../../../src/domain/matrix/options';
import { trackerPack } from '../../../src/packs/tracker';
import { matrixFixture } from '../matrix/support';

const item = (rowId: string, typeId: string) => ({ kind: 'item' as const, rowId, typeId });

describe('the cost cells of the matrix (R-SMX-22..24, R-SMX-48, R-SMX-49)', () => {
  it('R-SMX-22, R-SMX-23, R-SMX-24 the amount in the currency of the project, the state by priority, the note, the total without the items no rate converts', async () => {
    const fx = await matrixFixture();
    const [a, b, c, d] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string, string];
    expect(setRate(fx.ws, 'CAD', '0.8').ok).toBe(true);
    expect(addCurrency(fx.ws, 'SEK', '').ok).toBe(true);
    const plain = fx.activity({ transition: fx.x1.id, type: a, forecastedTotalCost: 100000 });
    const converted = fx.activity({ transition: fx.x1.id, type: b, forecastedTotalCost: 100000, currency: 'CAD' });
    const done = fx.activity({ transition: fx.x1.id, type: c, forecastedTotalCost: 5000, status: 'COMPLETED', actualCompletionDate: '2026-01-10' });
    const noRate = fx.activity({ transition: fx.x1.id, type: d, forecastedTotalCost: 7000, currency: 'SEK' });
    const ctx = budgetContext(fx.ws)!;
    const read = (id: string) => costCell(ctx, fx.get('activity', id));
    expect(read(plain.id)).toMatchObject({ value: 100000, state: 'editable', tool: null });
    // 1,000.00 CAD at 0.8 USD for 1 CAD: 800.00 USD.
    expect(read(converted.id)).toMatchObject({ value: 80000, state: 'converted', tool: 'form', currency: 'CAD', projectCurrency: 'USD' });
    expect(read(done.id)).toMatchObject({ value: 5000, state: 'closed', closed: 'done', tool: 'form' });
    expect(read(noRate.id)).toMatchObject({ value: null, noRate: ['SEK'], state: 'converted' });
    expect(costTotal([plain, converted, done, noRate].map((rec) => read(rec.id)))).toEqual({ value: 185000, noRate: 1 });
    expect(costTotal([])).toEqual({ value: null, noRate: 0 });
    // The matrix shows the same: the value, the state that colours it, the note under it.
    const model = fx.model('line', { mode: 'cost' });
    expect(model.cell(fx.x1.id, a).shown).toEqual({ value: 100000 });
    expect(model.cell(fx.x1.id, b).shown).toEqual({ value: 80000, state: 'converted', note: '(CAD)' });
    expect(model.cell(fx.x1.id, c).shown).toEqual({ value: 5000, state: 'done', note: '(Completed)' });
    expect(model.cell(fx.x1.id, d).shown).toEqual({ value: 'no rate (SEK)', state: 'locked' });
    expect(model.total(fx.x1.id)).toBe(185000);
    expect(model.totalNote(fx.x1.id)).toBe('(no rate: 1)');
    expect(model.total(fx.x2.id)).toBeNull();
  });

  it('R-SMX-48, R-SMX-49, C-SMX-52, C-SMX-53 a manual, converted or closed cost is not typed in the cell: the refusal of the Tracker and the tool to open', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string];
    expect(setRate(fx.ws, 'CAD', '0.8').ok).toBe(true);
    const manual = fx.activity({ transition: fx.x1.id, type: a, forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    const converted = fx.activity({ transition: fx.x1.id, type: b, forecastedTotalCost: 100000, currency: 'CAD' });
    const done = fx.activity({ transition: fx.x1.id, type: c, forecastedTotalCost: 5000, status: 'COMPLETED', actualCompletionDate: '2026-01-10' });
    expect(saveSpread(fx.ws, manual.id, { entries: [{ month: '2027-02', text: '400' }], percent: false }, 'Spread').ok).toBe(true);
    const said = (typeId: string): { text: string; params: Record<string, unknown> } => {
      const refusal = fx.type('line', 'cost', [{ target: item(fx.x1.id, typeId), value: '250' }]).refusals[0]!.refusal;
      return { text: refusalText(fx.ws.i18n, refusal), params: refusal.params ?? {} };
    };
    expect(said(a)).toMatchObject({
      text: 'The spread of this activity is manual: its Forecasted Cost is the sum of its months. Nothing was changed.',
      params: { tool: 'spread', item: manual.id },
    });
    expect(said(b).text).toBe('The amounts of this activity are in CAD: the cell shows its Forecasted Cost converted to USD, the currency of its project, and is changed in its form. Nothing was changed.');
    expect(said(b).params).toMatchObject({ tool: 'form' });
    expect(said(c)).toMatchObject({ text: 'This activity is COMPLETED: its Forecasted Cost is not changed here. Nothing was changed.', params: { tool: 'form', item: done.id } });
    expect(fx.get('activity', manual.id).forecastedTotalCost).toBe(100000);
    expect(fx.get('activity', converted.id).forecastedTotalCost).toBe(100000);
    // The manual cell is locked (grey), the converted one yellow; the legend says so.
    expect(fx.model('line', { mode: 'cost' }).cell(fx.x1.id, a).shown).toMatchObject({ value: 100000, state: 'locked' });
    expect(DEFAULT_LOOKS.converted).toEqual({ background: '#FFF2CC', italic: true });
    expect(DEFAULT_LOOKS.locked).toEqual({ background: '#D9D9D9', color: '#595959', italic: true });
    const modes = (trackerPack.features!.matrix as { modes: { key: string; legend?: string }[] }).modes;
    expect(modes.find((mode) => mode.key === 'cost')!.legend).toBe('grey: locked, yellow: converted');
    // An open cost in the currency of the project is typed as before.
    const plain = fx.activity({ transition: fx.x2.id, type: a });
    expect(fx.type('line', 'cost', [{ target: item(fx.x2.id, a), value: '1250.50' }])).toMatchObject({ written: 1, refusals: [] });
    expect(fx.get('activity', plain.id).forecastedTotalCost).toBe(125050);
  });
});
