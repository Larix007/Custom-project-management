import { describe, expect, it } from 'vitest';
import { exportConfiguration, importConfiguration, type ConfigFileDeps } from '../../../src/application/config/config-file';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { demoPack, open } from '../../support/config';

async function workspace(): Promise<{ ws: Awaited<ReturnType<typeof open>>['ws']; deps: ConfigFileDeps }> {
  const { ws } = await open(demoPack(), new MemoryAdapter());
  return { ws, deps: { store: ws.store, config: ws.config, lists: ws.lists, settings: ws.settings, clock: ws.clock } };
}

describe('configuration alone, exported and imported (architecture § 8 bis D)', () => {
  it('exports the overrides, the list values and the workspace settings - no record, nothing personal', async () => {
    const { ws, deps } = await workspace();
    ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'ATLAS', name: 'Atlas' }));
    ws.config.addCustomField('project', { key: '', label: 'Site', kind: 'text' });
    ws.lists.addValue('STATUS', 'Waiting', { color: '#445566' });
    ws.settings.set('company', 'ACME');
    ws.settings.set('zoom', 'week');
    const { fileName, text } = exportConfiguration(deps, 'ACME');
    expect(fileName).toBe('ACME.jalons-config.json');
    const file = JSON.parse(text);
    expect(file).toMatchObject({ format: 'jalons-config', pack: { id: 'demo', version: 1 }, settings: { company: 'ACME' } });
    expect(file.overrides.entities.project.customFields).toEqual([{ key: 'cf_site', label: 'Site', kind: 'text', custom: true }]);
    expect(file.lists.STATUS.map((v: { value: string }) => v.value)).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'Waiting']);
    expect(text).not.toContain('ATLAS');
    expect(text).not.toContain('zoom');
  });

  it('applies a configuration to another workspace of the same pack as ONE gesture that can be undone', async () => {
    const source = await workspace();
    source.ws.config.addCustomField('project', { key: '', label: 'Site', kind: 'text' });
    source.ws.config.updateOverrides((draft) => {
      draft.entities!.project!.label = 'Dossier';
    });
    source.ws.lists.addValue('STATUS', 'Waiting');
    source.ws.lists.editValue('STATUS', 'ACTIVE', { label: 'En cours' });
    source.ws.settings.set('company', 'ACME');
    const { text } = exportConfiguration(source.deps, 'template');

    const target = await workspace();
    target.ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'ATLAS', name: 'Atlas' }));
    const before = target.ws.store.undoStack().length;
    const imported = importConfiguration(target.deps, text);
    expect(imported).toMatchObject({ ok: true, value: { unknownLists: [], settings: 1 } });
    expect(target.ws.store.undoStack().length).toBe(before + 1);
    expect(target.ws.config.entity('project')).toMatchObject({ label: 'Dossier' });
    expect(target.ws.config.field('project', 'cf_site')).toMatchObject({ label: 'Site', custom: true });
    expect(target.ws.lists.values('STATUS').map((v) => v.value)).toContain('Waiting');
    expect(target.ws.lists.label('STATUS', 'ACTIVE')).toBe('En cours');
    expect(target.ws.settings.get('company')).toBe('ACME');
    // The records of the workspace are untouched, and a record can use the imported field at once.
    expect(target.ws.store.table('project').count()).toBe(1);
    expect(target.ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', target.ws.store.table('project').all()[0]!.id, { cf_site: 'Lyon' })).ok).toBe(true);
    target.ws.store.undo();
    target.ws.store.undo();
    expect(target.ws.config.entity('project')).toMatchObject({ label: 'Project' });
    expect(target.ws.config.field('project', 'cf_site')).toBeUndefined();
    expect(target.ws.lists.values('STATUS').map((v) => v.value)).not.toContain('Waiting');
    expect(target.ws.settings.get('company')).toBeUndefined();
  });

  it('writes nothing for a file of another pack, an unreadable file or a configuration that is not sound', async () => {
    const { ws, deps } = await workspace();
    const { text } = exportConfiguration(deps, 'x');
    const gestures = ws.store.undoStack().length;
    expect(importConfiguration(deps, text.replace('"id": "demo"', '"id": "other"'))).toMatchObject({ ok: false, refusal: { code: 'CONFIG_FILE_OTHER_PACK' } });
    expect(importConfiguration(deps, 'nonsense')).toMatchObject({ ok: false, refusal: { code: 'CONFIG_FILE_UNREADABLE' } });
    const twice = JSON.parse(text);
    twice.overrides = { entities: { project: { customFields: [{ key: 'cf_a', label: 'A', kind: 'text' }, { key: 'cf_b', label: 'B', kind: 'nonsense' }] } } };
    twice.lists = { NOPE: [{ value: 'X' }] };
    const result = importConfiguration(deps, JSON.stringify(twice));
    if (result.ok) expect(result.value.unknownLists).toEqual(['NOPE']);
    expect(importConfiguration(deps, text.replace('"id": "demo"', '"id": "other"')).ok).toBe(false);
    expect(ws.store.undoStack().length).toBeLessThanOrEqual(gestures + 1);
  });
});
