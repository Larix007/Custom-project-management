// F-SMX-24 (Smx_CostView, Dom_CostView): an amount typed on a locked cost
// cell is refused, and the refusal names the tool that changes it - the
// spread of the activity opened with the amount typed as its Total, else
// the form of the activity. One gesture, one undo.
import { describe, expect, it } from 'vitest';
import { saveSpread, spreadOf } from '../../../src/application/budget/spread-tool';
import { budgetContext } from '../../../src/application/budget/context';
import { refusalText } from '../../../src/application/i18n/i18n';
import { MATRIX_TEXTS } from '../../../src/application/matrix/texts';
import { fillTemplate } from '../../../src/domain/util/text';
import { labels } from '../../../src/packs/tracker/labels';
import { matrixFixture } from './support';

// The state is said as the cell shows it (Smx_Logic.ClosedFamily: "Completed", "Cancelled"), not as it is stored.
describe('a locked cost cell offers its tool (F-SMX-24)', () => {
  it('F-SMX-24 manual spread: "Adjust the spread?" opens the spread with the amount typed as Total; closed: "Open the activity?"', async () => {
    const fx = await matrixFixture();
    const [a, b] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string];
    const manual = fx.activity({ transition: fx.x1.id, type: a, forecastedTotalCost: 100000, forecastedCompletionDate: '2027-03-15', leadTime: 45 });
    const closed = fx.activity({ transition: fx.x1.id, type: b, forecastedTotalCost: 5000, status: 'COMPLETED' });
    expect(saveSpread(fx.ws, manual.id, { entries: [{ month: '2027-02', text: '400' }], percent: false }, 'Spread').ok).toBe(true);
    const refused = (typeId: string, value: string) => fx.type('line', 'cost', [{ target: { kind: 'item' as const, rowId: fx.x1.id, typeId }, value }]).refusals[0]!.refusal;
    const texts = { ...MATRIX_TEXTS.en, ...labels };
    const question = (typeId: string, value: string): string => {
      const refusal = refused(typeId, value);
      const said = refusalText(fx.ws.i18n, refusal).replace(texts['matrix.nothingChanged']!, '').trim();
      return `${said} ${fillTemplate(texts[refusal.params?.tool === 'spread' ? 'matrix.cost.adjustSpread' : 'matrix.cost.openItem']!, { item: 'activity' })}`;
    };
    expect(question(a, '600')).toBe('The spread of this activity is manual: its Forecasted Cost is the sum of its months. Adjust the spread?');
    expect(question(b, '600')).toBe('This activity is Completed: its Forecasted Cost is not changed here. Open the activity?');
    expect(refused(a, '600').params).toMatchObject({ tool: 'spread', item: manual.id });
    expect(refused(b, '600').params).toMatchObject({ tool: 'form', item: closed.id });
    // Yes: the Spread window holds the months of the activity; OK with the amount typed as its Total writes the cost, in one gesture.
    const view = spreadOf(budgetContext(fx.ws)!, manual.id)!;
    expect(view.target).toBe(100000);
    const history = (): number => fx.ws.store.undoStack().length;
    const before = history();
    expect(saveSpread(fx.ws, manual.id, { entries: [{ month: '2027-02', text: '400' }], percent: false, total: '600' }, 'Spread')).toEqual({ ok: true, cost: 60000, lines: 1 });
    expect(history()).toBe(before + 1);
    expect(fx.get('activity', manual.id).forecastedTotalCost).toBe(60000);
    fx.ws.store.undo();
    expect(fx.get('activity', manual.id).forecastedTotalCost).toBe(100000);
    // A Total typed below the months is raised to them: never refused by the rule of the form (R-SCH-94).
    expect(saveSpread(fx.ws, manual.id, { entries: [{ month: '2027-02', text: '400' }], percent: false, total: '250' }, 'Spread')).toEqual({ ok: true, cost: 40000, lines: 1 });
  });
});
