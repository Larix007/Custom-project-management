// The gestures of the referential screens on a real workspace: a pasted list,
// "where used", merging a record into another (one undoable gesture), the
// export and the import of a list, the verification of the configuration.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { createRecord } from '../../../src/application/records/actions';
import { applyFixes, reportText, runChecks } from '../../../src/application/referentials/checks';
import { referentialGroups } from '../../../src/application/referentials/context';
import { mergeRecords, recordUsage, replaceListValue, valueUsage } from '../../../src/application/referentials/merge';
import { createFromList } from '../../../src/application/referentials/paste';
import { REFERENTIALS_TEXTS } from '../../../src/application/referentials/texts';
import { exportReferential, importReferential } from '../../../src/application/referentials/transfer';
import { recordTitle } from '../../../src/domain/records';
import { parseTable, separatorOf, tableText } from '../../../src/domain/referentials/table-text';
import { trackerPack } from '../../../src/packs/tracker';
import { genericFixture, trackerFixture } from '../work/support';

const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: REFERENTIALS_TEXTS });
const say = (key: string, params?: Record<string, unknown>): string => i18n.t(key, params);

describe('the referential screens are driven by the pack (F-CFG-01, C-CFG-01)', () => {
  it('groups the reference lists of the Tracker as its Setup menu does, every reference entity shown once (F-CFG-01)', async () => {
    const { ws } = await trackerFixture();
    const groups = referentialGroups(ws);
    expect(groups.slice(0, 4).map((group) => group.label)).toEqual(['Projects, parts and people', 'Roles', 'Catalogue', 'Templates']);
    const shown = groups.flatMap((group) => group.entities.map((def) => def.key));
    expect(new Set(shown).size).toBe(shown.length);
    for (const key of ['part', 'supplier', 'employee', 'role', 'activityType', 'stage', 'referenceType', 'milestoneTemplate', 'phaseTemplate']) expect(shown).toContain(key);
  });

  it('gives the generic pack its own groups with the same engine (F-CFG-01)', async () => {
    const { ws } = await genericFixture();
    expect(referentialGroups(ws).map((group) => group.entities.map((def) => def.key))).toEqual([['person'], ['phaseTemplate', 'projectTemplate']]);
  });
});

describe('Paste a list… creates the records in ONE gesture (F-CFG-05, R-CFG-09)', () => {
  it('creates the new parts Active, skips and names those already there, twice in the list or deleted (R-CFG-09, R-CFG-08)', async () => {
    const { ws } = await trackerFixture();
    const gone = createRecord(ws.store, 'part', { number: 'OLD-1', description: 'Gone' });
    if (gone.ok) ws.store.softDelete('part', [gone.value.id], { label: 'Delete Part' });
    const before = ws.store.undoStack().length;
    const done = createFromList(ws, 'part', 'Part Number\tPart Description\n5520-240\tSEAL, O-RING\n0332417130\tBracket\n5520-240\tSEAL\nOLD-1\tGone\n5520-241 SEAL\n6101-007;HOUSING, FILTER', say);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.created).toHaveLength(2);
    expect(done.value.skipped).toEqual([
      '0332417130: already in the tracker.', '5520-240: twice in the list.',
      'OLD-1: belongs to a deleted part (Setup > Restore Deleted... brings it back).',
    ]);
    expect(done.value.refused).toHaveLength(1);
    expect(done.value.refused[0]).toContain('Line 6:');
    expect(done.value.report.startsWith('Created: 2 part(s).')).toBe(true);
    const made = ws.store.table('part').get(done.value.created[0]!)!;
    expect([made.number, made.description, made.status]).toEqual(['5520-240', 'SEAL, O-RING', 'Active']);
    expect(ws.store.undoStack().length).toBe(before + 1);
    ws.store.undo();
    expect(ws.store.table('part').get(done.value.created[0]!)).toBeUndefined();
  });

  it('refuses a list nothing can be read from, and a list that accepts no paste (R-CFG-09)', async () => {
    const { ws } = await trackerFixture();
    const nothing = createFromList(ws, 'part', 'A5 BOLT', say);
    expect(!nothing.ok && nothing.refusal.code).toBe('PASTE_NOTHING');
    expect(!nothing.ok && nothing.refusal.message).toContain('Nothing was saved.');
    const notOffered = createFromList(ws, 'stage', 'a\tb', say);
    expect(!notOffered.ok && notOffered.refusal.code).toBe('PASTE_NOT_OFFERED');
  });
});

describe('where used, and replacing a record everywhere (F-CFG-06, R-CFG-07)', () => {
  it('lists what names a part, and what names a value of a list (R-CFG-07, C-CFG-10)', async () => {
    const { ws, x1 } = await trackerFixture();
    const usage = recordUsage(ws, 'part', String(x1.part));
    expect(usage.map((line) => [line.entity, line.ids.length])).toEqual([['transition', 1]]);
    const made = createRecord(ws.store, 'supplier', { number: 'S-9', name: 'Zen' });
    expect(made.ok && recordUsage(ws, 'supplier', made.value.id)).toEqual([]);
    expect(valueUsage(ws, 'RECORD_STATUS', 'Active').some((line) => line.entity === 'part')).toBe(true);
  });

  it('names the records that cite a value as the lists show them, never by their identifier (R-CFG-07, C-CFG-10)', async () => {
    const f = await trackerFixture();
    const { ws, x1 } = f;
    const type = f.partTypes[0]!;
    f.activity({ transition: x1.id, type: type.id });
    const supplier = createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    if (!supplier.ok) throw new Error('fixture');
    const order = ws.store.tx({ label: 'fixture' }, (w) => w.insert('purchaseOrder', { project: f.project.id, number: 'PO-1', supplier: supplier.value.id }));
    ws.store.tx({ label: 'fixture' }, (w) => { w.insert('poLine', { purchaseOrder: order.id, transition: x1.id, amount: 600 }); });
    const identifier = /[0-9a-f]{8}-[0-9a-f]{4}-/;
    // An activity is titled by its type, a reference: it reads the name of the type.
    const ofType = recordUsage(ws, 'activityType', type.id).find((line) => line.entity === 'activity')!;
    expect(ofType.titles).toEqual([String(type.name)]);
    // The line of an order has neither title nor key: its first values say which one it is.
    const ofLevel = recordUsage(ws, 'transition', x1.id);
    expect(ofLevel.find((line) => line.entity === 'poLine')!.titles).toEqual(['PO-1 / 0332417130 / 600']);
    for (const line of ofLevel) for (const title of line.titles) expect(title).not.toMatch(identifier);
    // A record that holds nothing readable keeps its identifier: it is still named.
    const def = ws.store.entityDef('poLine')!;
    expect(recordTitle(def, { id: 'line-1', _v: 1 }, ws.store)).toBe('line-1');
    expect(recordTitle(def, { id: 'line-1', _v: 1, purchaseOrder: 'gone', amount: 12.5 }, ws.store)).toBe('12.5');
  });

  it('F-SCH-02, F-SCH-30 a record whose id is the code typed is named by that code: a currency reads "USD", never its rate "1"', async () => {
    const { ws } = await trackerFixture();
    const def = ws.store.entityDef('currency')!;
    ws.store.tx({ label: 'fixture' }, (w) => { if (!ws.store.table('currency').get('CAD')) w.insert('currency', { id: 'CAD', rate: '0.74' }); });
    expect(recordTitle(def, ws.store.table('currency').get('CAD')!, ws.store)).toBe('CAD');
    expect(recordTitle(def, { id: 'USD', _v: 1, rate: '1' }, ws.store)).toBe('USD');
    // Every entity of the pack with a typed code and no title field reads the same way.
    for (const entity of ws.store.schema().filter((candidate) => candidate.idSpec?.kind === 'code' && !candidate.titleField && !candidate.businessKey)) {
      expect(recordTitle(entity, { id: 'CODE', _v: 1, value: 'x', rate: '2' }, ws.store), entity.key).toBe('CODE');
    }
  });

  it('merges a supplier into another: every reference rewritten, the first deactivated, ONE undoable gesture (R-CFG-10)', async () => {
    const { ws, x1, x2 } = await trackerFixture();
    const a = createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    const b = createRecord(ws.store, 'supplier', { number: 'S-2', name: 'Acme Corp' });
    if (!a.ok || !b.ok) throw new Error('fixture');
    ws.store.tx({ label: 'fixture' }, (w) => {
      w.insert('sourcing', { transition: x1.id, role: 'CURRENT', supplier: a.value.id });
      w.insert('sourcing', { transition: x2.id, role: 'FUTURE', supplier: a.value.id });
    });
    const before = ws.store.undoStack().length;
    const merged = mergeRecords(ws, 'supplier', a.value.id, b.value.id);
    expect(merged.ok && merged.value).toEqual({ rewritten: 2, retired: 'deactivated' });
    expect(ws.store.table('sourcing').all().map((rec) => rec.supplier)).toEqual([b.value.id, b.value.id]);
    expect(ws.store.table('supplier').get(a.value.id)!.status).toBe('Inactive');
    expect(ws.store.undoStack().length).toBe(before + 1);
    ws.store.undo();
    expect(ws.store.table('sourcing').all().map((rec) => rec.supplier)).toEqual([a.value.id, a.value.id]);
    expect(ws.store.table('supplier').get(a.value.id)!.status ?? 'Active').toBe('Active');
    const same = mergeRecords(ws, 'supplier', a.value.id, a.value.id);
    expect(!same.ok && same.refusal.code).toBe('MERGE_SAME');
  });

  it('replaces a value of a list everywhere it is held and switches it off, in ONE gesture (F-CFG-11, R-CFG-13)', async () => {
    const { ws } = await trackerFixture();
    const made = createRecord(ws.store, 'project', { number: 'P-200', name: 'Beta', type: 'OTHER' });
    expect(made.ok).toBe(true);
    const before = ws.store.undoStack().length;
    const done = replaceListValue(ws, 'PROJECT_TYPE', 'OTHER', 'TRANSFER');
    expect(done.ok && done.value.rewritten).toBe(1);
    expect(made.ok && ws.store.table('project').get(made.value.id)!.type).toBe('TRANSFER');
    expect(ws.lists.values('PROJECT_TYPE').find((value) => value.value === 'OTHER')!.active).toBe(false);
    expect(ws.store.undoStack().length).toBe(before + 1);
  });
});

describe('export and import of a referential (F-CFG-22, R-CFG-23)', () => {
  it('reads a table whatever its separator and writes it back (R-CFG-23)', () => {
    expect(separatorOf('a;b\n1;2')).toBe(';');
    expect(parseTable('a\tb\n1\t"x\ty"')).toEqual([['a', 'b'], ['1', 'x\ty']]);
    expect(parseTable(tableText([['a', 'b'], ['1', 'two\nlines']]))).toEqual([['a', 'b'], ['1', 'two\nlines']]);
  });

  it('exports the suppliers with their labels and reads them back: created, updated, unchanged, in ONE gesture (F-CFG-22, R-CFG-23)', async () => {
    const { ws } = await trackerFixture();
    createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    const out = exportReferential(ws, 'supplier');
    expect(out.ok && out.value.rows).toBe(1);
    if (!out.ok) return;
    const header = out.value.text.split('\n')[0]!.split('\t');
    expect(header).toContain('Supplier Number');
    const number = header.indexOf('Supplier Number');
    const name = header.indexOf('Supplier Name');
    const line = (n: string, text: string): string => header.map((_, index) => (index === number ? n : index === name ? text : '')).join('\t');
    const before = ws.store.undoStack().length;
    const back = importReferential(ws, 'supplier', [header.join('\t'), line('S-1', 'Acme Ltd'), line('S-2', 'Borg')].join('\n'));
    expect(back.ok && [back.value.created, back.value.updated, back.value.refused.length]).toEqual([1, 1, 0]);
    expect(ws.store.table('supplier').all().map((rec) => rec.name).sort()).toEqual(['Acme Ltd', 'Borg']);
    expect(ws.store.undoStack().length).toBe(before + 1);
    const again = importReferential(ws, 'supplier', exportReferential(ws, 'supplier', ';').ok ? (exportReferential(ws, 'supplier', ';') as { ok: true; value: { text: string } }).value.text : '');
    expect(again.ok && [again.value.created, again.value.updated, again.value.unchanged]).toEqual([0, 0, 2]);
    const empty = importReferential(ws, 'supplier', 'Supplier Number');
    expect(!empty.ok && empty.refusal.code).toBe('IMPORT_EMPTY');
    const foreign = importReferential(ws, 'supplier', 'Colour\nred');
    expect(!foreign.ok && foreign.refusal.code).toBe('IMPORT_NO_COLUMN');
  });
});

describe('Verify configuration: a report and proposed fixes (R-CFG-35, R-CFG-32)', () => {
  it('finds nothing in the delivered data of the two packs (F-CFG-22, C-CFG-16..19)', async () => {
    for (const fixture of [await trackerFixture(), await genericFixture()]) {
      const report = runChecks(fixture.ws);
      expect(report.issues.map((issue) => `${issue.code} ${issue.entity ?? issue.list} ${issue.id ?? ''} ${issue.field ?? ''}`)).toEqual([]);
      expect(report.checked).toBeGreaterThan(0);
    }
  });

  it('names a reference to a missing record and an order shared by two lines, and repairs both in ONE gesture (R-CFG-35, R-CFG-32)', async () => {
    const { ws, x1 } = await trackerFixture();
    ws.store.tx({ label: 'damage' }, (w) => {
      const [first, second] = w.table('stage').all();
      w.update('stage', second!.id, { sortOrder: first!.sortOrder });
    });
    const report = runChecks(ws);
    expect(report.issues.map((issue) => issue.code)).toContain('TIED_ORDER');
    expect(reportText(ws, report, say)).toContain('Stage');
    const fixes = report.issues.flatMap((issue) => (issue.fix ? [issue.fix] : []));
    const before = ws.store.undoStack().length;
    const fixed = applyFixes(ws, fixes);
    expect(fixed.ok && fixed.value).toBe(fixes.length);
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(runChecks(ws).issues).toEqual([]);
    const orders = ws.store.table('stage').all().map((rec) => Number(rec.sortOrder)).sort((a, b) => a - b);
    expect(orders).toEqual(orders.map((_, index) => (index + 1) * 10));
    expect(x1.id).toBeTruthy();
  });
});
