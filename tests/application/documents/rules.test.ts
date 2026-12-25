// The rules of the document references, of their types and of the quotes, through the store: the
// same rule serves the form, the grid, a paste and an import (they all write through it).
import { describe, expect, it } from 'vitest';
import { designatingLines, designationOf, quoteLabel, quoteState, restoreDefaultTypes, supplierChoices } from '../../../src/application/documents/quotes';
import { moveRecord, setRecordsActive } from '../../../src/application/records/actions';
import type { Rec } from '../../../src/domain/model/records';
import { orderBySort } from '../../../src/domain/records/listing';
import { docFixture } from './support';

describe('document references through the store (Doc_ReferenceForm)', () => {
  it('R-IMP-55 R-IMP-56 F-IMP-15: a reference needs a type, a number and exactly one parent of the level of its type', async () => {
    const f = await docFixture();
    const w = f.ws.store;
    const insert = (values: Record<string, unknown>) => f.refusal(() => w.tx({ label: 'x' }, (tx) => tx.insert('externalRef', values)));
    expect(insert({ number: '1', project: f.project })).toBe('The document type is required.');
    expect(insert({ type: 'ERF', number: ' ', project: f.project })).toBe('The document number is required.');
    expect(insert({ type: 'ERF', number: '1' })).toContain('attached to a project or');
    expect(insert({ type: 'ERF', number: '1', project: f.project, transition: f.x1 })).toContain('both');
    expect(insert({ type: 'ERF', number: '1', transition: f.x1 })).toContain('project-level');
    expect(insert({ type: 'QN', number: '1', project: f.project })).toContain('PN Level document');
    const made = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    expect(made.number).toBe('ERF-1');
    // An empty status reads DRAFT (C-IMP-31).
    expect(f.ws.store.entityDef('externalRef')!.fields.find((field) => field.key === 'status')!.emptyMeans).toBe('DRAFT');
  });

  it('R-IMP-56: an inactive type is refused for a new document, kept on a document that has it', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    f.ws.store.tx({ label: 'Deactivate' }, (w) => w.update('referenceType', 'ERF', { isActive: false }));
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('externalRef', { type: 'ERF', number: 'ERF-2', project: f.project })))).toContain('is inactive');
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('externalRef', doc.id, { comments: 'kept' }));
    expect(f.get('externalRef', doc.id).comments).toBe('kept');
  });

  it('R-IMP-56 R-IMP-57 C-IMP-31 F-IMP-15: the type and the parent of a filed reference no longer change; becoming APPROVED dates it', async () => {
    const f = await docFixture();
    const doc = f.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.update('externalRef', doc.id, { type: 'CRAM' })))).not.toBe('');
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.update('externalRef', doc.id, { number: '' })))).toBe('The document number is required.');
    f.ws.store.tx({ label: 'Approve' }, (w) => w.update('externalRef', doc.id, { status: 'APPROVED' }));
    expect(f.get('externalRef', doc.id).approvedOn).toBe('2026-11-07');
    f.ws.store.tx({ label: 'Blank' }, (w) => w.update('externalRef', doc.id, { approvedOn: null }));
    expect(f.get('externalRef', doc.id).approvedOn ?? null).toBeNull();
    const dated = f.insert('externalRef', { type: 'ERF', number: 'ERF-2', project: f.project, status: 'APPROVED', approvedOn: '2026-01-02' });
    expect(dated.approvedOn).toBe('2026-01-02');
  });

  it('R-IMP-58 R-IMP-59 C-IMP-32 C-IMP-33 C-IMP-34 F-IMP-19: a type code names a folder; the scope of a type in use no longer changes', async () => {
    const f = await docFixture();
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('referenceType', { id: 'A/B', name: 'New', scope: 'PROJECT' })))).toContain('folder');
    // R-IMP-58, C-IMP-34: a code in capitals, a name, a known scope; a type added comes after the last one, 10 further.
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('referenceType', { id: 'new_type', name: 'New', scope: 'PROJECT' })))).toBe('A type code is written in capitals: type NEW_TYPE.');
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('referenceType', { id: 'NEW_TYPE', scope: 'PROJECT' })))).not.toBe('');
    const highest = Math.max(...f.ws.store.table('referenceType').all().map((rec) => Number(rec.sortOrder) || 0));
    expect(f.insert('referenceType', { id: 'NEW_TYPE', name: 'New', scope: 'PROJECT' }).sortOrder).toBe(highest + 10);
    // R-IMP-58: no deletion — Activate / Deactivate; Undo still takes back the type just added.
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.remove('referenceType', 'NEW_TYPE')))).toBe('A type of document is not deleted: deactivate \'New\' instead. The documents that have it keep it.');
    expect(setRecordsActive(f.ws.store, 'referenceType', ['NEW_TYPE'], false).ok).toBe(true);
    expect(f.get('referenceType', 'NEW_TYPE').isActive).toBe(false);
    // Move Up / Move Down exchange the Sort Order of two neighbours.
    const ordered = (): Rec[] => orderBySort(f.ws.store.table('referenceType').all(), 'sortOrder');
    const [first, second] = ordered();
    expect(moveRecord(f.ws.store, 'referenceType', first!.id, 1, ordered()).ok).toBe(true);
    expect([f.get('referenceType', first!.id).sortOrder, f.get('referenceType', second!.id).sortOrder]).toEqual([second!.sortOrder, first!.sortOrder]);
    expect(ordered().slice(0, 2).map((rec) => rec.id)).toEqual([second!.id, first!.id]);
    expect(moveRecord(f.ws.store, 'referenceType', second!.id, -1, ordered()).ok).toBe(false);
    f.ws.store.undo(); f.ws.store.undo(); f.ws.store.undo();
    expect(f.ws.store.table('referenceType').get('NEW_TYPE')).toBeUndefined();
    f.ws.store.redo();
    // R-IMP-59, C-IMP-33: the six phases a type is classed under; C-IMP-32: its two scopes, TRANSITION shown "PN Level".
    expect(f.ws.lists.values('DOCUMENT_PHASE').map((value) => value.value)).toEqual(['Initiating', 'Defining', 'Planning', 'Launching', 'Executing', 'Closing']);
    expect(f.ws.lists.values('REFERENCE_SCOPE').map((value) => [value.value, value.label])).toEqual([['PROJECT', 'Project'], ['TRANSITION', 'PN Level']]);
    f.ws.store.tx({ label: 'Scope' }, (w) => w.update('referenceType', 'NEW_TYPE', { scope: 'TRANSITION' }));
    f.insert('externalRef', { type: 'NEW_TYPE', number: 'N-1', transition: f.x1 });
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.update('referenceType', 'NEW_TYPE', { scope: 'PROJECT' })))).toContain('1 document(s) use it');
  });

  it('R-IMP-58 C-IMP-30 F-IMP-20: Restore Default Types adds the delivered types that are missing, and changes none that exists', async () => {
    const f = await docFixture();
    expect(f.ws.store.table('referenceType').count()).toBe(28);
    f.ws.store.tx({ label: 'Rename' }, (w) => w.update('referenceType', 'ERF', { name: 'Mine' }));
    // A type is never deleted here: a tracker taken over from an older file is what lacks a delivered one.
    const tables = f.ws.store.exportTables();
    f.ws.store.load({ ...tables, referenceType: tables.referenceType!.filter((rec) => rec.id !== 'CRAM') }, f.ws.store.metaEntries());
    expect(f.ws.store.table('referenceType').count()).toBe(27);
    const restored = restoreDefaultTypes(f.ws);
    expect(restored.ok && restored.value.added).toBe(1);
    expect(restored.ok && restored.value.text).toContain('1');
    expect(f.get('referenceType', 'ERF').name).toBe('Mine');
    expect(f.get('referenceType', 'CRAM')).toBeDefined();
    f.ws.store.undo();
    expect(f.ws.store.table('referenceType').get('CRAM')).toBeUndefined();
    const again = restoreDefaultTypes(f.ws);
    const none = restoreDefaultTypes(f.ws);
    expect(again.ok && again.value.added).toBe(1);
    expect(none.ok && none.value.added).toBe(0);
  });
});

describe('quotes through the store (Doc_QuoteForm)', () => {
  it('R-IMP-64 R-IMP-65 C-IMP-39 F-IMP-17: a quote needs one piece of information; an expiry before the receipt and a negative amount are refused', async () => {
    const f = await docFixture();
    const insert = (values: Record<string, unknown>) => f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('quote', { transition: f.x1, ...values })));
    expect(insert({})).toContain('at least one piece of information');
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('quote', { number: 'Q-0' })))).toBe('A quote belongs to a PN Level: choose the PN Level.');
    expect(insert({ supplier: f.s1, receivedOn: '2026-05-02', expiresOn: '2026-05-01' })).toContain('is before Received On');
    expect(insert({ supplier: f.s1, unitPrice: -300 })).not.toBe('');
    // R-GAP-07 (Doc_Rules.QuoteProblem): the reasons of a quote are said together, one line per reason, in the order of the form.
    expect(insert({ supplier: f.s1, receivedOn: '2026-05-02', expiresOn: '2026-05-01', unitPrice: -300, nre: -5 })).toBe([
      'Expires On (2026-05-01) is before Received On (2026-05-02).',
      'Unit Price cannot be negative (got -3).',
      'NRE cannot be negative (got -0.05).',
    ].join('\n'));
    const together = f.ws.store.tryTx({ label: 'x' }, (w) => w.insert('quote', { transition: f.x1, receivedOn: '2026-05-02', expiresOn: '2026-05-01', nre: -5 }));
    expect(together.ok ? [] : together.refusal.reasons?.map((reason) => [reason.code, reason.field])).toEqual([['QUOTE_EXPIRES_BEFORE', 'expiresOn'], ['QUOTE_AMOUNT_NEGATIVE', 'nre']]);
    // One reason alone stays a plain refusal.
    const alone = f.ws.store.tryTx({ label: 'x' }, (w) => w.insert('quote', { transition: f.x1, nre: -5 }));
    expect(alone.ok ? '' : [alone.refusal.message, alone.refusal.field, alone.refusal.reasons]).toEqual(['NRE cannot be negative (got -0.05).', 'nre', undefined]);
    const draft = f.insert('quote', { transition: f.x1, number: 'Q-1' });
    expect(quoteLabel(f.ws, 'quote', draft)).toBe('Q-1');
    expect(quoteState(f.ws, 'quote', draft)).toBe('noExpiry');
    const dated = f.insert('quote', { transition: f.x1, supplier: f.s1, receivedOn: '2026-05-02', expiresOn: '2026-11-07' });
    expect(quoteLabel(f.ws, 'quote', dated)).toBe('S1 2026-05-02');
    expect(quoteState(f.ws, 'quote', dated)).toBe('valid');
    f.setNow('2026-11-08T08:00:00.000Z');
    expect(quoteState(f.ws, 'quote', dated)).toBe('expired');
  });

  it('R-IMP-64 R-IMP-66: the supplier of a quote is chosen among the active ones; its own inactive supplier stays offered, marked', async () => {
    const f = await docFixture();
    expect(supplierChoices(f.ws, 'quote').map((choice) => choice.id)).toEqual(['', f.s1]);
    const kept = supplierChoices(f.ws, 'quote', f.s2);
    expect(kept.map((choice) => choice.id)).toEqual(['', f.s1, f.s2]);
    expect(kept[2]!.label).toContain('inactive');
    expect(supplierChoices(f.ws, 'quote')[0]!.label).toBe('(none)');
    // R-IMP-64: a supplier that is not offered is refused on a new quote; the one a quote already carries may stay.
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.insert('quote', { transition: f.x1, supplier: f.s2 })))).toBe('The supplier S2 - Bolt is not active: choose an active supplier, or none.');
    const quote = f.insert('quote', { transition: f.x1, supplier: f.s1 });
    f.ws.store.tx({ label: 'Deactivate' }, (w) => w.update('supplier', f.s1, { status: 'Inactive' }));
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('quote', quote.id, { number: 'Q-2' }));
    expect(supplierChoices(f.ws, 'quote', f.s1).map((choice) => choice.label)).toEqual(['(none)', 'S1 - Acme (inactive)']);
  });

  it('R-IMP-67 R-IMP-68 C-IMP-39: a designated quote cannot be deleted; the line shows what it no longer shares with it', async () => {
    const f = await docFixture();
    const quote = f.insert('quote', { transition: f.x1, supplier: f.s1, number: 'Q-9', unitPrice: 1000, nre: 50000, currency: 'USD', expiresOn: '2026-12-31' });
    const line = f.insert('sourcing', { transition: f.x1, role: 'FUTURE', supplier: f.s1, unitCost: 1000, nre: 50000, currency: 'USD', quote: quote.id });
    expect(designatingLines(f.ws, 'quote', quote.id)).toHaveLength(1);
    expect(f.refusal(() => f.ws.store.tx({ label: 'x' }, (w) => w.remove('quote', quote.id)))).toContain('This quote is designated by the sourcing line');
    expect(designationOf(f.ws, 'sourcing', f.get('sourcing', line.id))).toMatchObject({ status: 'valid', statusText: 'Valid', differences: [] });
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('sourcing', line.id, { nre: 60000 }));
    const changed = designationOf(f.ws, 'sourcing', f.get('sourcing', line.id))!;
    expect(changed.statusText).toBe('Changed');
    expect(changed.detail).toBe('Valid until 2026-12-31 - NRE differs from the quote');
    f.setNow('2027-01-02T08:00:00.000Z');
    expect(designationOf(f.ws, 'sourcing', f.get('sourcing', line.id))!.statusText).toBe('Expired, changed');
    // The line freed, the quote can go; the line then names no quote.
    f.ws.store.tx({ label: 'Free' }, (w) => w.update('sourcing', line.id, { quote: null }));
    f.ws.store.tx({ label: 'Delete' }, (w) => w.remove('quote', quote.id));
    expect(designationOf(f.ws, 'sourcing', f.get('sourcing', line.id))!.status).toBe('');
  });
});
