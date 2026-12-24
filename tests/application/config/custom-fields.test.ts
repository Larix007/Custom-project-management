import { describe, expect, it } from 'vitest';
import { META } from '../../../src/domain/model/kernel';
import { customFieldKey } from '../../../src/application/config';
import { demoPack, open, reopen } from '../../support/config';

describe('custom fields added at run time (architecture § 5.1)', () => {
  it('forms the key from the label, unique in the entity', () => {
    expect(customFieldKey('Part weight (kg)', [])).toBe('cf_part_weight_kg');
    expect(customFieldKey('Coût estimé', [])).toBe('cf_cout_estime');
    expect(customFieldKey('???', [])).toBe('cf_field');
    expect(customFieldKey('Sponsor', ['cf_sponsor', 'CF_SPONSOR_2'])).toBe('cf_sponsor_3');
  });

  it('adds a field the store accepts and checks at once', async () => {
    const { ws } = await open();
    let notified = 0;
    ws.config.subscribe(() => {
      notified += 1;
    });
    const added = ws.config.addCustomField('project', { key: '', label: ' Risk score ', kind: 'integer', min: 0, max: 10 });
    expect(added).toEqual({
      ok: true, value: { key: 'cf_risk_score', label: 'Risk score', kind: 'integer', min: 0, max: 10, custom: true },
    });
    expect(notified).toBe(1);
    expect(ws.config.field('project', 'cf_risk_score')?.custom).toBe(true);
    expect(ws.store.entityDef('project')?.fields.map((f) => f.key)).toContain('cf_risk_score');
    expect(ws.store.getMeta(META.overrides)).toEqual({ entities: { project: { customFields: [added.ok && added.value] } } });
    const id = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', cf_risk_score: 7 }).id);
    expect(ws.store.table('project').get(id)?.cf_risk_score).toBe(7);
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', id, { cf_risk_score: 11 }))).toMatchObject({
      ok: false, refusal: { code: 'INVALID_VALUE', message: 'Risk score: the value cannot be above 10.' },
    });
    // The delivered pack is not touched.
    expect(ws.config.delivered().entities[0]!.fields.map((f) => f.key)).not.toContain('cf_risk_score');
  });

  it('supports list and reference fields, unique and required ones', async () => {
    const { ws } = await open();
    expect(ws.config.addCustomField('project', { key: '', label: 'Origin', kind: 'list', list: 'source' }).ok).toBe(true);
    expect(ws.config.addCustomField('project', { key: '', label: 'Main type', kind: 'ref', ref: 'activityType' }).ok).toBe(true);
    expect(ws.config.addCustomField('project', { key: 'cf_po', label: 'PO number', kind: 'code', unique: 'live' }).ok).toBe(true);
    const type = ws.store.table('activityType').all()[0]!.id;
    ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', cf_origin: 'cr', cf_main_type: type, cf_po: 'PO-1' }));
    expect(ws.store.table('project').all()[0]).toMatchObject({ cf_origin: 'CR', cf_main_type: type });
    expect(ws.store.tryTx({ label: 'Add' }, (w) => w.insert('project', { code: 'P2', name: 'Two', cf_po: 'po-1' }))).toMatchObject({
      ok: false, refusal: { code: 'DUPLICATE' },
    });
    expect(ws.store.tryTx({ label: 'Add' }, (w) => w.insert('project', { code: 'P3', name: 'Three', cf_main_type: 'ghost' }))).toMatchObject({
      ok: false, refusal: { code: 'REF_MISSING' },
    });
  });

  it('refuses a field without a name, of an unknown kind, without its list, or named like another', async () => {
    const { ws } = await open();
    const add = (field: Record<string, unknown>, entity = 'project') => {
      const result = ws.config.addCustomField(entity, { key: '', label: 'X', kind: 'text', ...field } as never);
      return result.ok ? 'ok' : result.refusal.code;
    };
    expect(add({ label: '  ' })).toBe('FIELD_NO_LABEL');
    expect(add({ kind: 'matrix' })).toBe('FIELD_BAD_KIND');
    expect(add({ kind: 'list' })).toBe('FIELD_NO_LIST');
    expect(add({ kind: 'multilist', list: 'GHOST' })).toBe('FIELD_NO_LIST');
    expect(add({ kind: 'ref' })).toBe('FIELD_NO_ENTITY');
    expect(add({ derived: 'something' })).toBe('FIELD_DERIVED');
    expect(add({ label: 'budget' })).toBe('FIELD_EXISTS');
    expect(add({ key: 'Name', label: 'Other name' })).toBe('FIELD_EXISTS');
    expect(add({}, 'ghost')).toBe('CONFIG_UNKNOWN_ENTITY');
    expect(ws.store.getMeta(META.overrides)).toBeUndefined();
    const refused = ws.config.addCustomField('project', { key: '', label: 'Budget', kind: 'text' });
    expect(refused.ok ? '' : refused.refusal.message).toBe("Project already has a field named 'Budget'.");
  });

  it('edits the label and the properties of a custom field; the kind only while it holds nothing', async () => {
    const { ws } = await open();
    ws.config.addCustomField('project', { key: '', label: 'Sponsor', kind: 'text' });
    expect(ws.config.editCustomField('project', 'cf_sponsor', { label: 'Executive sponsor', required: false, help: 'Who pays' })).toMatchObject({
      ok: true, value: { key: 'cf_sponsor', label: 'Executive sponsor', help: 'Who pays', custom: true },
    });
    expect(ws.config.field('project', 'cf_sponsor')?.label).toBe('Executive sponsor');
    expect(ws.config.editCustomField('project', 'cf_sponsor', { kind: 'longtext' }).ok).toBe(true);
    const id = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', cf_sponsor: 'Ann' }).id);
    expect(ws.config.editCustomField('project', 'cf_sponsor', { kind: 'integer' })).toMatchObject({
      ok: false,
      refusal: { code: 'FIELD_HAS_DATA', message: 'Executive sponsor holds a value on 1 record(s): its kind cannot change.' },
    });
    ws.store.tx({ label: 'Clear' }, (w) => w.update('project', id, { cf_sponsor: null }));
    expect(ws.config.editCustomField('project', 'cf_sponsor', { kind: 'integer' }).ok).toBe(true);
    expect(ws.config.editCustomField('project', 'cf_sponsor', { label: 'Name' })).toMatchObject({ ok: false, refusal: { code: 'FIELD_EXISTS' } });
    expect(ws.config.editCustomField('project', 'cf_sponsor', { label: '' })).toMatchObject({ ok: false, refusal: { code: 'FIELD_NO_LABEL' } });
    // A delivered field is not a custom field.
    expect(ws.config.editCustomField('project', 'name', { label: 'x' })).toMatchObject({
      ok: false, refusal: { code: 'FIELD_NOT_CUSTOM', message: "'name' is not a custom field of Project." },
    });
    expect(ws.config.removeCustomField('project', 'budget')).toMatchObject({ ok: false, refusal: { code: 'FIELD_NOT_CUSTOM' } });
  });

  it('removes a custom field and keeps its data unless asked to erase it', async () => {
    const { ws } = await open();
    ws.config.addCustomField('project', { key: '', label: 'Sponsor', kind: 'text' });
    ws.config.addCustomField('project', { key: '', label: 'Risk', kind: 'integer' });
    const id = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', cf_sponsor: 'Ann', cf_risk: 3 }).id);
    expect(ws.config.removeCustomField('project', 'cf_sponsor')).toEqual({ ok: true, value: undefined });
    expect(ws.config.field('project', 'cf_sponsor')).toBeUndefined();
    expect(ws.store.table('project').get(id)?.cf_sponsor).toBe('Ann'); // added back, the field finds its values
    expect(ws.config.addCustomField('project', { key: '', label: 'Sponsor', kind: 'text' }).ok).toBe(true);
    expect(ws.config.removeCustomField('project', 'cf_risk', { purge: true }).ok).toBe(true);
    expect(ws.store.table('project').get(id)?.cf_risk).toBeNull();
    expect(ws.config.overrides().entities?.project?.customFields?.map((f) => f.key)).toEqual(['cf_sponsor']);
    // Adapted: erasing the values used to empty the undo list; it is now ONE gesture with the removal of the
    // field (§ 8 bis A), and one undo brings back the field and what the records held.
    expect(ws.store.undoStack().filter((g) => !g.system).map((g) => g.label)).toEqual([
      'Add Field: Sponsor', 'Add Field: Risk', 'Add', 'Remove Field: Sponsor', 'Add Field: Sponsor', 'Remove Field: Risk',
    ]);
    expect(ws.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Remove Field: Risk', records: 1 } });
    expect(ws.config.field('project', 'cf_risk')).toMatchObject({ label: 'Risk', custom: true });
    expect(ws.store.table('project').get(id)?.cf_risk).toBe(3);
    expect(ws.store.redo().ok).toBe(true);
    expect(ws.config.field('project', 'cf_risk')).toBeUndefined();
    expect(ws.store.table('project').get(id)?.cf_risk).toBeNull();
  });

  it('keeps custom fields and their values when the workspace is reopened', async () => {
    const first = await open();
    first.ws.config.addCustomField('activityType', { key: '', label: 'Owner team', kind: 'text', default: 'PMO' });
    const id = first.ws.store.tx({ label: 'Add' }, (w) => w.insert('activityType', { code: 'QA', name: 'QA' }).id);
    const second = await reopen(first, demoPack());
    expect(second.ws.config.field('activityType', 'cf_owner_team')).toMatchObject({ label: 'Owner team', custom: true });
    expect(second.ws.store.table('activityType').get(id)?.cf_owner_team).toBe('PMO');
    expect(second.ws.store.tryTx({ label: 'Edit' }, (w) => w.update('activityType', id, { cf_owner_team: 12 })).ok).toBe(false);
  });
});

describe('updateOverrides', () => {
  it('applies a change, stores it and notifies', async () => {
    const { ws } = await open();
    let notified = 0;
    const stop = ws.config.subscribe(() => {
      notified += 1;
    });
    expect(ws.config.updateOverrides((draft) => {
      draft.labels = { 'app.name': 'Mine' };
      draft.features = { planning: { weekStart: 7 } };
      draft.removedViews = ['gantt'];
    }).ok).toBe(true);
    expect(ws.i18n.t('app.name')).toBe('Mine');
    expect(ws.config.feature<{ weekStart: number }>('planning')?.weekStart).toBe(7);
    expect(ws.config.pack().views.map((v) => v.id)).toEqual(['grid']);
    expect(ws.store.getMeta(META.overrides)).toEqual(ws.config.overrides());
    expect(notified).toBe(1);
    stop();
    ws.config.updateOverrides((draft) => {
      draft.labels = {};
    });
    expect(notified).toBe(1);
    expect(ws.i18n.t('app.name')).toBe('Demo tracker');
  });

  it('hands out copies: the stored overrides change only through the service', async () => {
    const { ws } = await open();
    ws.config.updateOverrides((draft) => {
      draft.labels = { a: 'A' };
    });
    const copy = ws.config.overrides();
    copy.labels!.a = 'tampered';
    expect(ws.config.overrides().labels).toEqual({ a: 'A' });
  });

  it('refuses in read-only mode and changes nothing', async () => {
    const { ws } = await open();
    ws.store.setReadOnly('archive');
    expect(ws.config.updateOverrides((draft) => {
      draft.labels = { 'app.name': 'Mine' };
    })).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    expect(ws.i18n.t('app.name')).toBe('Demo tracker');
    expect(ws.config.addCustomField('project', { key: '', label: 'Sponsor', kind: 'text' }).ok).toBe(false);
    expect(ws.config.field('project', 'cf_sponsor')).toBeUndefined();
  });
});
