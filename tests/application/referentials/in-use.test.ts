// A record that others still use is not deleted: the rule of the Tracker for
// its parts (Ref_Parties.DeletePart), declared by the pack and applied by the
// store whatever deletes. Suppliers and employees are deactivated, in the
// words of the Tracker.
import { describe, expect, it } from 'vitest';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { createRecord, deleteRecords } from '../../../src/application/records/actions';
import { REFERENTIALS_TEXTS } from '../../../src/application/referentials/texts';
import { inUseRefusal, livingUsers, useGuardsOf } from '../../../src/domain/records/in-use';
import { trackerPack } from '../../../src/packs/tracker';
import { genericFixture, trackerFixture } from '../work/support';

const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: REFERENTIALS_TEXTS });

describe('a part that a living PN Level names is not deleted (R-CFG-08, F-CFG-06)', () => {
  it('refuses the deletion in the words of Ref_Parties.DeletePart, and nothing is written (R-CFG-08)', async () => {
    const { ws, x1 } = await trackerFixture();
    const part = ws.store.table('part').get(String(x1.part))!;
    const before = ws.store.undoStack().length;
    const done = deleteRecords(ws.store, 'part', [part.id]);
    // The mass gesture reports the refusal on its line; the part stays.
    const refusal = done.ok ? done.value.failures[0]?.refusal : done.refusal;
    expect(refusal?.code).toBe('RECORD_IN_USE');
    expect(refusalText(i18n, refusal!)).toBe(`The part ${String(part.number)} cannot be deleted because PN Levels are still associated with it.`);
    expect(ws.store.isHidden('part', part.id)).toBe(false);
    expect(ws.store.undoStack().length).toBe(before);
  });

  it('deletes the part once its PN Level is deleted, and a part nobody names at once (R-CFG-08)', async () => {
    const { ws, x1 } = await trackerFixture();
    const free = createRecord(ws.store, 'part', { number: 'FREE-1', description: 'Nobody names it' });
    expect(free.ok && deleteRecords(ws.store, 'part', [free.value.id]).ok).toBe(true);
    expect(free.ok && ws.store.isHidden('part', free.value.id)).toBe(true);
    // A deleted PN Level keeps nothing: only living ones count (DeletePart reads the living rows).
    ws.store.softDelete('transition', [x1.id], { label: 'Delete PN Level' });
    expect(livingUsers(ws.store, { entity: 'transition', field: 'part' }, String(x1.part))).toEqual([]);
    const done = deleteRecords(ws.store, 'part', [String(x1.part)]);
    expect(done.ok && done.value.failures).toEqual([]);
    expect(ws.store.isHidden('part', String(x1.part))).toBe(true);
  });

  it('is data of the pack: the guard is declared on the entity, and an entity that declares none is free (R-CFG-08)', async () => {
    const { ws } = await trackerFixture();
    expect(useGuardsOf(ws.store.entityDef('part')!)).toEqual([{ entity: 'transition', field: 'part' }]);
    expect(useGuardsOf(ws.store.entityDef('project')!)).toEqual([]);
    const generic = await genericFixture();
    for (const def of generic.ws.store.schema()) expect(useGuardsOf(def)).toEqual([]);
    // Without a wording of the pack, the engine says it itself, in the language of the user.
    const part = ws.store.table('part').all()[0]!;
    const used = ws.store.table('transition').all().find((level) => !ws.store.isHidden('transition', level.id))!;
    const refusal = inUseRefusal(ws.store, ws.store.entityDef('part')!, ws.store.table('part').get(String(used.part)) ?? part)!;
    const plain = createI18n({ locale: 'fr', labels: {}, extra: REFERENTIALS_TEXTS });
    expect(refusalText(plain, { ...refusal, params: { ...refusal.params, variant: undefined } })).toContain("ne peut pas être supprimé");
  });
});

describe('a supplier is deactivated, never deleted (R-CFG-10)', () => {
  it('says so in the words of the Tracker (R-CFG-10, Ref_Main)', async () => {
    const { ws } = await trackerFixture();
    const supplier = createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    if (!supplier.ok) throw new Error('fixture');
    const deleted = deleteRecords(ws.store, 'supplier', [supplier.value.id]);
    expect(!deleted.ok && refusalText(i18n, deleted.refusal)).toBe('A supplier is deactivated, not deleted: in Suppliers > All Suppliers..., select it and click Deactivate.');
    // Another list that does not delete keeps the sentence of the engine.
    const employee = createRecord(ws.store, 'employee', { firstName: 'Lea', lastName: 'Roy' });
    const refused = employee.ok ? deleteRecords(ws.store, 'employee', [employee.value.id]) : null;
    expect(refused && !refused.ok && refusalText(i18n, refused.refusal)).toBe('This list does not delete: deactivate the item instead.');
  });
});
