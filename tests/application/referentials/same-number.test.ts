// A number that lost its leading zeros in a spreadsheet is the same number (Tracker Dom_Rules.SameNumber,
// Ref_Main.RowOfNumber): "7" is refused when "0007" exists, in the form, the grid, a pasted list and an
// import alike - the rule is the uniqueness rule of the store (R-CFG-02, R-CFG-03, R-CFG-09).
import { describe, expect, it } from 'vitest';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { createRecord } from '../../../src/application/records/actions';
import { createFromList } from '../../../src/application/referentials/paste';
import { REFERENTIALS_TEXTS } from '../../../src/application/referentials/texts';
import { numberKey, sameNumber } from '../../../src/domain/util/text';
import { trackerPack } from '../../../src/packs/tracker';
import { trackerFixture } from '../work/support';

const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: REFERENTIALS_TEXTS });
const say = (key: string, params?: Record<string, unknown>): string => i18n.t(key, params);

describe('a lost leading zero is the same number - R-CFG-02, R-CFG-03, R-CFG-09 (Dom_Rules.SameNumber)', () => {
  it('R-SCH-10 compares as the Tracker: case and spaces aside, digits that lost ALL their zeros - "007" is not "0007"', () => {
    expect([sameNumber('0007', '7'), sameNumber('7', '0007'), sameNumber('ab 12', 'AB12'), sameNumber('007', '0007'), sameNumber('A7', '0A7'), sameNumber('', '')])
      .toEqual([true, true, true, false, false, false]);
    expect([numberKey('0007'), numberKey('7'), numberKey('000'), numberKey('0a7')]).toEqual(['7', '7', '0', '0A7']);
  });

  it('R-CFG-03 refuses the part "7" when "0007" exists (and the reverse), naming the number as it is stored; "007" beside "0007" is another number', async () => {
    const { ws } = await trackerFixture();
    expect(createRecord(ws.store, 'part', { number: '0007', description: 'Seal' }).ok).toBe(true);
    const lost = createRecord(ws.store, 'part', { number: '7', description: 'Seal again' });
    expect(lost.ok).toBe(false);
    expect(!lost.ok && lost.refusal.code).toBe('DUPLICATE');
    expect(!lost.ok && refusalText(i18n, lost.refusal)).toBe('- Part Number already exists: 0007.');
    expect(createRecord(ws.store, 'part', { number: '42', description: 'Bolt' }).ok).toBe(true);
    const padded = createRecord(ws.store, 'part', { number: '00042', description: 'Bolt again' });
    expect(!padded.ok && refusalText(i18n, padded.refusal)).toBe('- Part Number already exists: 42.');
    expect(createRecord(ws.store, 'part', { number: '007', description: 'Other' }).ok).toBe(true);
    // The same rule whatever writes: a raw write of the store (grid, import) is refused too.
    expect(ws.store.tryTx({ label: 'Import' }, (w) => void w.insert('part', { number: ' 7 ', description: 'x' })).ok).toBe(false);
  });

  it('R-CFG-02 / R-CFG-03 the same for a project, a supplier and an employee; a deleted twin keeps its number', async () => {
    const { ws } = await trackerFixture();
    expect(createRecord(ws.store, 'project', { number: '0100', name: 'Old' }).ok).toBe(true);
    const project = createRecord(ws.store, 'project', { number: '100', name: 'New' });
    expect(!project.ok && refusalText(i18n, project.refusal)).toBe("A project with Project Number '100' already exists.");
    expect(createRecord(ws.store, 'supplier', { number: '004512', name: 'ACME' }).ok).toBe(true);
    const supplier = createRecord(ws.store, 'supplier', { number: '4512', name: 'ACME 2' });
    expect(!supplier.ok && refusalText(i18n, supplier.refusal)).toBe('- Supplier Number already exists.');
    const gone = createRecord(ws.store, 'part', { number: '0550', description: 'Gone' });
    if (gone.ok) ws.store.softDelete('part', [gone.value.id], { label: 'Delete Part' });
    const taken = createRecord(ws.store, 'part', { number: '550', description: 'Back' });
    expect(!taken.ok && taken.refusal.code).toBe('TAKEN_BY_DELETED');
  });

  it('R-CFG-09 Paste a list skips the number that lost its zeros: already in the tracker, twice in the list, of a deleted part', async () => {
    const { ws } = await trackerFixture();
    const gone = createRecord(ws.store, 'part', { number: '0550', description: 'Gone' });
    if (gone.ok) ws.store.softDelete('part', [gone.value.id], { label: 'Delete Part' });
    const done = createFromList(ws, 'part', '332417130\tBracket\n0007\tSeal\n7\tSeal again\n550\tBack\n007\tOther\n9001\tNew', say);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.skipped).toEqual([
      '332417130: already in the tracker.', '7: twice in the list.',
      '550: belongs to a deleted part (Setup > Restore Deleted... brings it back).',
    ]);
    expect(done.value.created.map((id) => ws.store.table('part').get(id)!.number)).toEqual(['0007', '007', '9001']);
  });
});
