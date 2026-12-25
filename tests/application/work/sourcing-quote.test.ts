// R-SCH-120, R-IMP-68 (Sch_Sourcing.QuoteChoiceRows, CheckLine): a sourcing
// line designates a quote of its OWN PN Level and of its own supplier, whatever
// writes the line: the form (its list), the grid, a paste or an import.
import { describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { createRecord, updateRecord } from '../../../src/application/records/actions';
import { writeCells } from '../../../src/application/records/cell-edits';
import { quoteChoices } from '../../../src/application/work/form-lists';
import { trackerFixture } from './support';

describe('the quote a sourcing line designates', () => {
  it('R-SCH-120 R-IMP-68 a quote of another PN Level is neither offered by the form nor taken from a grid, a paste or an import', async () => {
    const f = await trackerFixture();
    const made = f.ws.store.tx({ label: 'fixture' }, (w) => {
      const acme = w.insert('supplier', { number: 'S-1', name: 'Acme' });
      const bolt = w.insert('supplier', { number: 'S-2', name: 'Bolt' });
      const own = w.insert('quote', { supplier: acme.id, transition: f.x1.id, number: 'Q-OWN' });
      const other = w.insert('quote', { supplier: acme.id, transition: f.x2.id, number: 'Q-OTHER' });
      const stranger = w.insert('quote', { supplier: bolt.id, transition: f.x1.id, number: 'Q-BOLT' });
      const line = w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: acme.id });
      return { acme: acme.id, own: own.id, other: other.id, stranger: stranger.id, line: line.id };
    });
    // The form: the quotes of THIS PN Level from that supplier, as Sch_Sourcing.QuoteChoiceRows listed them.
    expect(quoteChoices(f.ws, { supplier: made.acme, line: f.x1.id, held: undefined })?.map((choice) => choice.value)).toEqual([made.own]);
    expect(quoteChoices(f.ws, { supplier: made.acme, line: f.x2.id, held: undefined })?.map((choice) => choice.value)).toEqual([made.other]);
    // The form save, a typed or pasted cell and a new line (an import) take the same refusal; nothing is written.
    const form = updateRecord(f.ws.store, 'sourcing', made.line, { quote: made.other });
    expect(!form.ok && form.refusal).toMatchObject({ code: 'WORK_QUOTE_OTHER_LINE', field: 'quote' });
    expect(!form.ok && refusalText(f.ws.i18n, form.refusal)).toBe('The quote Q-OTHER is a quote of another PN Level: choose a quote of this PN Level, or none.');
    const pasted = writeCells(f.ws.store, 'sourcing', [{ id: made.line, field: 'quote', value: made.other }], { label: 'Paste' });
    expect(pasted.ok && [pasted.value.written, pasted.value.refusals.map((refused) => refused.refusal.code)]).toEqual([0, ['WORK_QUOTE_OTHER_LINE']]);
    const imported = createRecord(f.ws.store, 'sourcing', { transition: f.x2.id, role: 'CURRENT', supplier: made.acme, quote: made.own });
    expect(!imported.ok && imported.refusal.code).toBe('WORK_QUOTE_OTHER_LINE');
    expect(f.ws.store.table('sourcing').get(made.line)!.quote ?? null).toBeNull();
    // The supplier is still checked first (CheckLine), and the quote of the line itself is taken.
    const stranger = updateRecord(f.ws.store, 'sourcing', made.line, { quote: made.stranger });
    expect(!stranger.ok && stranger.refusal.code).toBe('WORK_QUOTE_OTHER_SUPPLIER');
    expect(updateRecord(f.ws.store, 'sourcing', made.line, { quote: made.own }).ok).toBe(true);
    // A line that already holds its quote is edited freely.
    expect(updateRecord(f.ws.store, 'sourcing', made.line, { comments: 'Negotiated' }).ok).toBe(true);
  });
});
