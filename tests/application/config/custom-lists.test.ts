// CONFIGURATION-GAPS: a value list is created in the application (not only in the file of the configuration); a custom
// field takes its values from it; creating and removing it are gestures of the history like any other.
import { describe, expect, it } from 'vitest';
import { customListId } from '../../../src/application/config/config-service';
import { isCustomList } from '../../../src/domain/config/effective-pack';
import { demoPack, open, reopen } from '../../support/config';

describe('value lists created at run time (CONFIGURATION-GAPS, architecture § 8 bis D)', () => {
  it('forms the id from the name, unique among the lists', () => {
    expect(customListId('Niveau de risque', [])).toBe('CL_NIVEAU_DE_RISQUE');
    expect(customListId('???', [])).toBe('CL_LIST');
    expect(customListId('Risk', ['CL_RISK'])).not.toBe('CL_RISK');
  });

  it('creates an empty list, gives it values, and lets a custom field take them; the store then refuses another value', async () => {
    const { ws } = await open();
    const before = ws.config.pack().lists.length;
    const added = ws.config.addCustomList('  Risk level ');
    expect(added).toMatchObject({ ok: true, value: { id: 'CL_RISK_LEVEL', label: 'Risk level' } });
    const list = ws.config.pack().lists.find((candidate) => candidate.id === 'CL_RISK_LEVEL')!;
    expect(ws.config.pack().lists).toHaveLength(before + 1);
    expect(isCustomList(list)).toBe(true);
    expect(ws.lists.values('CL_RISK_LEVEL')).toEqual([]);
    expect(ws.lists.addValue('CL_RISK_LEVEL', 'Low').ok).toBe(true);
    expect(ws.lists.addValue('CL_RISK_LEVEL', 'High').ok).toBe(true);
    expect(ws.lists.values('CL_RISK_LEVEL').map((value) => value.value)).toEqual(['Low', 'High']);

    expect(ws.config.addCustomField('project', { key: '', label: 'Risk', kind: 'list', list: 'CL_RISK_LEVEL' }).ok).toBe(true);
    const id = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', cf_risk: 'High' }).id);
    expect(ws.store.table('project').get(id)?.cf_risk).toBe('High');
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', id, { cf_risk: 'Extreme' })).ok).toBe(false);
  });

  it('refuses a list without a name or named as another, and says so', async () => {
    const { ws } = await open();
    expect(ws.config.addCustomList('   ')).toMatchObject({ ok: false, refusal: { code: 'LIST_NO_LABEL' } });
    expect(ws.config.addCustomList('Risk level').ok).toBe(true);
    expect(ws.config.addCustomList('risk LEVEL')).toMatchObject({ ok: false, refusal: { code: 'LIST_EXISTS', message: "A list named 'risk LEVEL' already exists." } });
    const delivered = ws.config.delivered().lists[0]!;
    expect(ws.config.addCustomList(delivered.label)).toMatchObject({ ok: false, refusal: { code: 'LIST_EXISTS' } });
  });

  it('is one gesture: undo removes the list, redo brings it back; it is found again after a reload', async () => {
    const opened = await open();
    const { ws } = opened;
    expect(ws.config.addCustomList('Risk level').ok).toBe(true);
    expect(ws.store.undoStack().at(-1)?.label).toBe('Add List: Risk level');
    ws.store.undo();
    expect(ws.config.pack().lists.some((list) => list.id === 'CL_RISK_LEVEL')).toBe(false);
    ws.store.redo();
    expect(ws.config.pack().lists.some((list) => list.id === 'CL_RISK_LEVEL')).toBe(true);
    const again = await reopen(opened, demoPack());
    expect(again.ws.config.pack().lists.find((list) => list.id === 'CL_RISK_LEVEL')?.label).toBe('Risk level');
  });

  it('is removed with its values in one gesture, never while a field takes its values from it, and never a delivered list', async () => {
    const { ws } = await open();
    ws.config.addCustomList('Risk level');
    ws.lists.addValue('CL_RISK_LEVEL', 'Low');
    const field = ws.config.addCustomField('project', { key: '', label: 'Risk', kind: 'list', list: 'CL_RISK_LEVEL' });
    expect(ws.config.removeCustomList('CL_RISK_LEVEL')).toMatchObject({ ok: false, refusal: { code: 'LIST_IN_USE' } });
    expect(ws.config.removeCustomList(ws.config.delivered().lists[0]!.id)).toMatchObject({ ok: false, refusal: { code: 'LIST_NOT_CUSTOM' } });
    expect(field.ok && ws.config.removeCustomField('project', field.value.key).ok).toBe(true);
    expect(ws.config.removeCustomList('CL_RISK_LEVEL').ok).toBe(true);
    expect(ws.config.pack().lists.some((list) => list.id === 'CL_RISK_LEVEL')).toBe(false);
    // One undo: the list and the value it held.
    ws.store.undo();
    expect(ws.lists.values('CL_RISK_LEVEL').map((value) => value.value)).toEqual(['Low']);
  });
});
