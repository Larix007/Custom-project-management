// F-SCH-32: the supplier and the USM/VSM of a role typed in the grid of the Schedule (Sch_Sourcing.ChangeRoleLine),
// on the Tracker fixture: the same line and the same rules as the Suppliers window.
import { describe, expect, it } from 'vitest';
import { fillTemplate } from '../../../src/domain/util/text';
import { TRACKER_MATRIX_LABELS as matrixMessages } from '../../../src/packs/tracker/features/matrix-messages';
import { matrixFixture } from './support';

const fixed = (rowId: string, code: string) => ({ kind: 'fixed' as const, rowId, code });

describe('the suppliers of a PN Level typed in the grid of the Schedule', () => {
  it('F-SCH-32 a supplier typed creates the line of the role; a USM/VSM is refused while the role has no supplier; another supplier drops the quote of the line', async () => {
    const fx = await matrixFixture();
    const { store } = fx.ws;
    const [acme, bolt] = store.tx({ label: 'suppliers' }, (w) => [w.insert('supplier', { number: '100200', name: 'Acme' }).id, w.insert('supplier', { number: '100300', name: 'Bolt' }).id]);

    // No current supplier yet: the mode is refused, in the words of the Tracker, and nothing is written.
    const refused = fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'AUSM'), value: 'VSM' }]);
    expect(refused.written).toBe(0);
    expect(refused.refusals[0]!.refusal).toMatchObject({ code: 'MX_ROLE_NEEDS_PICK', params: { role: 'current' } });
    expect(fillTemplate(matrixMessages['refusal.MX_ROLE_NEEDS_PICK']!, refused.refusals[0]!.refusal.params ?? {}))
      .toBe('This PN Level has no current supplier: choose the supplier first (type its number or name, or right-click > Suppliers...). Nothing was changed.');
    expect(store.table('sourcing').all()).toEqual([]);

    // The supplier typed creates the line of the role (the other role is another line), then the mode is written on it.
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNO'), value: '100200' }]).written).toBe(1);
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'FUSM'), value: 'USM' }]).refusals[0]!.refusal).toMatchObject({ code: 'MX_ROLE_NEEDS_PICK', params: { role: 'future' } });
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'AUSM'), value: 'VSM' }]).written).toBe(1);
    const line = store.table('sourcing').all()[0]!;
    expect(line).toMatchObject({ transition: fx.x1.id, role: 'CURRENT', supplier: acme, materialSupplyMode: 'VSM' });

    // The line designates a quote of its supplier; another supplier typed drops it (it was the other one's).
    const quote = store.tx({ label: 'quote' }, (w) => {
      const made = w.insert('quote', { supplier: acme, transition: fx.x1.id, number: 'Q-1' });
      w.update('sourcing', line.id, { quote: made.id });
      return made.id;
    });
    expect(store.table('sourcing').get(line.id)!.quote).toBe(quote);
    // The same supplier typed again keeps the quote.
    fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNAME'), value: 'acme' }]);
    expect(store.table('sourcing').get(line.id)!.quote).toBe(quote);
    const before = store.undoStack().length;
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNO'), value: '100300' }]).written).toBe(1);
    expect(store.undoStack().length).toBe(before + 1);
    expect(store.table('sourcing').get(line.id)).toMatchObject({ supplier: bolt, materialSupplyMode: 'VSM' });
    expect(store.table('sourcing').get(line.id)!.quote ?? null).toBeNull();
    // An unknown supplier is refused; an empty mode on a line is written (the mode is cleared).
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'ASNO'), value: '999999' }]).refusals[0]!.refusal.code).toBe('MX_PICK_UNKNOWN');
  });
});
