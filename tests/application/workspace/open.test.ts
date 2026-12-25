import { describe, expect, it } from 'vitest';
import { DEFAULT_HISTORY_CHANGES, LIST_VALUE_ENTITY, META, SETTING_ENTITY, HISTORY_SETTINGS } from '../../../src/domain/model/kernel';
import type { Snapshot } from '../../../src/domain/model/records';
import { ENGINE_SCHEMA } from '../../../src/domain/workspace/format';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { createStore } from '../../../src/infrastructure/store/store';
import { demoPack, open, reopen } from '../../support/config';

describe('creating a workspace', () => {
  it('seeds the delivered lists and records, stamps the workspace and stores it at once', async () => {
    const { ws, adapter } = await open();
    expect(ws.created).toBe(true);
    expect(ws.verdict).toBe('CURRENT');
    expect(ws.notices).toEqual([]);
    expect(ws.seed).toEqual({ lists: { STATUS: 3, SOURCE: 1 }, records: { activityType: 2 } });
    expect(ws.store.table('activityType').all().map((t) => t.code)).toEqual(['DESIGN', 'BUILD']);
    expect(ws.store.table(LIST_VALUE_ENTITY).count()).toBe(4);
    expect(ws.store.getMeta(META.schemaVersion)).toBe(ENGINE_SCHEMA);
    expect(ws.store.getMeta(META.pack)).toEqual({ id: 'demo', version: 1 });
    expect(ws.store.getMeta(META.createdBy)).toBe('alex');
    expect(ws.store.getMeta(META.createdOn)).toMatch(/^2026-06-01T08:/);
    expect(ws.store.readOnly()).toEqual({ on: false });
    // Seeding is not a gesture of the user: a system entry of the history, that Ctrl+Z never undoes.
    // Adapted: it used to stay out of the list (§ 8 bis A journals every write).
    expect(ws.store.undoStack().map((g) => [g.label, g.system])).toEqual([['Delivered data', true]]);
    expect(ws.store.undo()).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    const saved = await adapter.load();
    expect(saved).toMatchObject({ format: 'jalons', schemaVersion: ENGINE_SCHEMA, pack: { id: 'demo', version: 1 } });
    expect(saved!.tables.activityType).toHaveLength(2);
    expect(ws.i18n.t('app.name')).toBe('Demo tracker');
    expect(ws.i18n.t('demo.hello', { name: 'Sam' })).toBe('Hello Sam');
    expect(ws.user()).toBe('alex');
  });

  it('binds the kernel services together', async () => {
    const { ws } = await open();
    expect(ws.lists.hasRole('STATUS', 'completed', 'closed')).toBe(true);
    expect(ws.settings.get('defaultCurrency')).toBe('USD');
    expect(ws.config.entity('project')?.label).toBe('Project');
    expect(ws.config.field('project', 'budget')?.kind).toBe('money');
    expect(ws.config.feature<{ weekStart: number }>('planning')?.weekStart).toBe(1);
    // List fields are checked against the stored lists.
    const refused = ws.store.tryTx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', status: 'Nope' }));
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'LIST_VALUE_UNKNOWN' } });
    const id = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', status: 'on hold' }).id);
    expect(ws.store.table('project').get(id)?.status).toBe('ON_HOLD');
  });

  it('takes the depth of the history from its setting, and follows it when it changes', async () => {
    // Adapted: the depth was a pack option (features.core.undoLimit); it is a setting, empty = every gesture kept.
    const { ws } = await open();
    expect(ws.settings.def(HISTORY_SETTINGS.limit)).toMatchObject({ kind: 'integer', scope: 'workspace' });
    for (const code of ['A', 'B', 'C']) ws.store.tx({ label: code }, (w) => w.insert('project', { code, name: code }));
    expect(ws.store.undoStack().map((g) => g.label)).toEqual(['Delivered data', 'A', 'B', 'C']);
    expect(ws.settings.set(HISTORY_SETTINGS.limit, 2).ok).toBe(true);
    // The change of setting is itself a gesture; the oldest are folded into the checkpoint.
    expect(ws.store.undoStack().map((g) => g.label)).toEqual(['C', 'Setting: Gestures kept in the history']);
    expect(ws.store.exportHistory().checkpoint).toMatchObject({ gestures: 3, records: 8 });
    ws.settings.reset(HISTORY_SETTINGS.limit);
    for (const code of ['D', 'E']) ws.store.tx({ label: code }, (w) => w.insert('project', { code, name: code }));
    expect(ws.store.undoStack()).toHaveLength(4);
  });

  it('keeps the history within a size by default: the saved workspace does not grow without end; the size is a setting, 0 lifts it', async () => {
    const { ws } = await open();
    expect(ws.settings.def(HISTORY_SETTINGS.maxChanges)).toMatchObject({ kind: 'integer', scope: 'workspace', default: DEFAULT_HISTORY_CHANGES });
    const add = (count: number, prefix: string): void => {
      for (let index = 0; index < count; index++) ws.store.tx({ label: `${prefix}${index}` }, (w) => w.insert('project', { code: `${prefix}${index}`, name: prefix }));
    };
    add(6, 'A');
    const before = ws.store.undoStack().length;
    // A small size: the oldest gestures are folded into the checkpoint, the last ones are still undone one by one.
    expect(ws.settings.set(HISTORY_SETTINGS.maxChanges, 5).ok).toBe(true);
    const kept = ws.store.undoStack().map((gesture) => gesture.label);
    expect(kept.length).toBeLessThan(before);
    expect(kept.slice(-2)).toEqual(['A5', 'Setting: Size of the history (record changes)']);
    expect(ws.store.exportHistory().checkpoint?.gestures).toBeGreaterThan(0);
    add(20, 'B');
    const weight = ws.store.exportHistory().undo.reduce((sum, entry) => sum + entry.changes.length, 0);
    expect(weight).toBeLessThanOrEqual(5);
    expect(ws.store.undo().ok).toBe(true);
    expect(ws.store.table('project').all().some((project) => project.code === 'B19')).toBe(false);
    // Every project folded is still there: only the way back one by one is gone.
    expect(ws.store.table('project').all().filter((project) => project.name === 'A')).toHaveLength(6);
    // 0: no size any more.
    expect(ws.settings.set(HISTORY_SETTINGS.maxChanges, 0).ok).toBe(true);
    const from = ws.store.undoStack().length;
    add(30, 'C');
    expect(ws.store.undoStack()).toHaveLength(from + 30);
  });

  it('saves nothing by itself when persistence is off', async () => {
    const adapter = new MemoryAdapter();
    const { ws } = await open(demoPack(), adapter, { persist: false });
    expect(ws.persistence).toBeNull();
    expect(adapter.saves).toBe(0);
  });
});

describe('reopening a workspace', () => {
  it('finds everything again, and seeds nothing twice', async () => {
    const first = await open();
    const id = first.ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', budget: 0 }).id);
    first.ws.settings.set('company', 'ACME');
    const second = await reopen(first, demoPack());
    expect(second.ws.created).toBe(false);
    expect(second.ws.seed).toEqual({ lists: {}, records: {} });
    expect(second.ws.store.table('project').get(id)).toMatchObject({ code: 'P1', budget: 0 });
    expect(second.ws.settings.get('company')).toBe('ACME');
    expect(second.ws.store.table('activityType').count()).toBe(2);
    expect(second.ws.store.getMeta(META.createdBy)).toBe('alex');
  });

  it('never refills a table or a list the team emptied or edited', async () => {
    const first = await open();
    first.ws.store.tx({ label: 'purge', undoable: false }, (w) => {
      for (const type of w.table('activityType').all()) w.remove('activityType', type.id, { purge: true });
    });
    first.ws.lists.setActive('STATUS', 'ON_HOLD', false);
    first.ws.lists.addValue('STATUS', 'Paused');
    const second = await reopen(first, demoPack());
    expect(second.ws.store.table('activityType').count()).toBe(0);
    expect(second.ws.lists.values('STATUS').map((v) => [v.value, v.active])).toEqual([
      ['ACTIVE', true], ['ON_HOLD', false], ['COMPLETED', true], ['Paused', true],
    ]);
  });

  it('seeds the tables and lists a newer pack brings, and nothing else', async () => {
    const first = await open();
    const newer = demoPack((pack) => {
      pack.version = 2;
      pack.entities.push({
        key: 'holiday', label: 'Holiday', labelPlural: 'Holidays', removal: 'hard', undo: true,
        fields: [{ key: 'day', label: 'Day', kind: 'date', required: true }],
      });
      pack.seeds.holiday = [{ day: '2026-12-25' }];
      pack.seeds.activityType!.push({ code: 'TEST', name: 'Test' }); // a new delivered row needs an update
      pack.lists.push({ id: 'PHASE', label: 'Phase', values: [{ value: 'PLANNING' }] });
      pack.lists[0]!.values.push({ value: 'CANCELLED' });
    });
    const second = await reopen(first, newer);
    expect(second.ws.seed).toEqual({ lists: { PHASE: 1 }, records: { holiday: 1 } });
    expect(second.ws.store.table('holiday').all()[0]?.day).toBe('2026-12-25');
    expect(second.ws.store.table('activityType').count()).toBe(2);
    expect(second.ws.lists.resolve('STATUS', 'cancelled')).toBeUndefined();
    expect(second.ws.store.getMeta(META.pack)).toEqual({ id: 'demo', version: 2 });
    // The opening changed the workspace: it is saved without waiting for a gesture.
    expect((await second.adapter.load())!.pack.version).toBe(2);
  });

  it('keeps what the user changed in the configuration across a newer pack', async () => {
    const first = await open();
    first.ws.config.updateOverrides((draft) => {
      draft.labels = { 'app.name': 'My tracker' };
      draft.entities = { project: { fields: { name: { label: 'Title' } } } };
    });
    first.ws.config.addCustomField('project', { key: '', label: 'Sponsor', kind: 'text' });
    const id = first.ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', cf_sponsor: 'Ann' }).id);
    const newer = demoPack((pack) => {
      pack.version = 2;
      pack.labels['app.name'] = 'Demo tracker 2';
      pack.entities[0]!.fields[1]!.label = 'Project name';
    });
    const second = await reopen(first, newer);
    expect(second.ws.i18n.t('app.name')).toBe('My tracker');
    expect(second.ws.config.field('project', 'name')?.label).toBe('Title');
    expect(second.ws.config.field('project', 'cf_sponsor')).toMatchObject({ label: 'Sponsor', custom: true });
    expect(second.ws.store.table('project').get(id)?.cf_sponsor).toBe('Ann');
    expect(second.ws.config.delivered().labels['app.name']).toBe('Demo tracker 2');
  });
});

describe('compatibility at opening — R-DAT-13', () => {
  async function stored(change: (snapshot: Snapshot) => void): Promise<MemoryAdapter> {
    const first = await open();
    first.ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    await first.ws.persistence?.stop();
    const snapshot = (await first.adapter.load())!;
    change(snapshot);
    return new MemoryAdapter(snapshot);
  }

  it('opens read-only a workspace that asks for a newer application, and never writes it', async () => {
    const adapter = await stored((snapshot) => {
      snapshot.schemaVersion = ENGINE_SCHEMA + 2;
      snapshot.minEngineSchema = ENGINE_SCHEMA + 1;
    });
    const newer = demoPack((pack) => {
      pack.updates = [{ number: 1, description: 'x', ops: [{ op: 'addListValues', list: 'STATUS', values: [{ value: 'NEW' }] }] }];
    });
    const { ws } = await open(newer, adapter);
    expect(ws.verdict).toBe('TOO_OLD');
    expect(ws.store.readOnly()).toEqual({
      on: true, reason: 'this workspace was written by a newer version of the application: update the application to change it',
    });
    expect(ws.updates.done).toEqual([]);
    expect(ws.store.table('project').count()).toBe(1); // it reads on
    expect(ws.store.tryTx({ label: 'x' }, (w) => w.insert('project', { code: 'P2', name: 'Two' }))).toMatchObject({
      ok: false, refusal: { code: 'READ_ONLY' },
    });
    expect(ws.settings.set('company', 'X')).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    await ws.persistence?.stop();
    expect(adapter.saves).toBe(0);
  });

  it('opens for writing a workspace written by a newer schema, with one notice, and holds the updates back', async () => {
    const adapter = await stored((snapshot) => {
      snapshot.schemaVersion = ENGINE_SCHEMA + 1;
    });
    const newer = demoPack((pack) => {
      pack.updates = [{ number: 1, description: 'x', ops: [{ op: 'addListValues', list: 'STATUS', values: [{ value: 'NEW' }] }] }];
    });
    const first = await open(newer, adapter);
    expect(first.ws.verdict).toBe('NEWER');
    expect(first.ws.store.readOnly().on).toBe(false);
    expect(first.ws.notices).toEqual([
      'This workspace was written by a newer version of the application: some of its data may not show here.',
    ]);
    expect(first.ws.updates.deferred).toBe('the workspace schema is not the schema of this application');
    expect(first.logs).toContain('INFO Pack updates left for the next opening: the workspace schema is not the schema of this application');
    // The stored version is kept: this engine does not claim a schema it does not know.
    expect(first.ws.store.getMeta(META.schemaVersion)).toBe(ENGINE_SCHEMA + 1);
    const second = await reopen(first, newer);
    expect(second.ws.verdict).toBe('NEWER');
    expect(second.ws.notices).toEqual([]);
  });

  it('converts an older workspace step by step, then runs on', async () => {
    const adapter = await stored(() => undefined);
    const ran: number[] = [];
    const migrations = [
      { to: 3, description: 'third', run: () => void ran.push(3) },
      { to: 2, description: 'second', run: (store: { setMeta(k: string, v: unknown): void }) => { ran.push(2); store.setMeta('converted', true); } },
      { to: 4, description: 'not yet', run: () => void ran.push(4) },
      { to: 1, description: 'already there', run: () => void ran.push(1) },
    ];
    const { ws } = await open(demoPack(), adapter, { engineSchema: 3, migrations });
    expect(ws.verdict).toBe('MIGRATE');
    expect(ran).toEqual([2, 3]);
    expect(ws.store.getMeta(META.schemaVersion)).toBe(3);
    expect(ws.store.getMeta('converted')).toBe(true);
    expect(ws.store.readOnly().on).toBe(false);
    expect((await adapter.load())!.schemaVersion).toBe(3);
  });

  it('stays read-only at the last good step when a conversion fails', async () => {
    const adapter = await stored(() => undefined);
    const migrations = [
      { to: 2, description: 'fine', run: () => undefined },
      { to: 3, description: 'broken', run: () => { throw new Error('bad data'); } },
    ];
    const { ws, logs } = await open(demoPack(), adapter, { engineSchema: 3, migrations });
    expect(ws.store.getMeta(META.schemaVersion)).toBe(2);
    expect(ws.store.readOnly()).toEqual({ on: true, reason: 'the conversion to schema 3 failed (bad data)' });
    expect(logs).toContain('WARN Conversion to schema 3 (broken) failed: bad data');
  });

  it('refuses to write a workspace made with another configuration', async () => {
    const first = await open();
    const other = demoPack((pack) => {
      pack.id = 'other';
    });
    const second = await reopen(first, other);
    expect(second.ws.store.readOnly()).toEqual({
      on: true, reason: "this workspace was made with the configuration 'demo', not 'other'",
    });
  });
});

describe('settings — R-DAT-32, R-CFG-33, R-CFG-34', () => {
  it('reads the stored value, else the declared default, else the fallback', async () => {
    const { ws } = await open();
    const s = ws.settings;
    expect(s.get('defaultCurrency')).toBe('USD');
    expect(s.get('company')).toBeUndefined();
    expect(s.get('company', 'none')).toBe('none');
    expect(s.get('unknown.key', 7)).toBe(7);
    expect(s.getText('company', '(unnamed)')).toBe('(unnamed)');
    expect(s.getText('zoom')).toBe('month');
    expect(s.getNumber('workWeek')).toBe(5);
    expect(s.getNumber('unknown.key', 3)).toBe(3);
    expect(s.getBool('showWeekends')).toBe(true);
    expect(s.getBool('unknown.key')).toBe(false);
    expect(s.def('workWeek')).toMatchObject({ kind: 'integer', scope: 'workspace', default: 5 });
    expect(s.def('unknown.key')).toBeUndefined();
  });

  it('writes at once, as a gesture of the history that can be undone', async () => {
    const { ws } = await open();
    expect(ws.settings.set('defaultCurrency', 'CAD')).toEqual({ ok: true, value: undefined });
    expect(ws.settings.get('defaultCurrency')).toBe('CAD');
    expect(ws.settings.isStored('defaultCurrency')).toBe(true);
    expect(ws.store.table(SETTING_ENTITY).get('w:defaultCurrency')).toMatchObject({
      key: 'defaultCurrency', scope: 'workspace', value: 'CAD',
    });
    // Adapted: a setting used to stay outside the undo list (R-DAT-31, replaced by § 8 bis A).
    expect(ws.store.undoStack().filter((g) => !g.system).map((g) => g.label)).toEqual(['Setting: Default currency']);
    expect(ws.store.undo().ok).toBe(true);
    expect(ws.settings.get('defaultCurrency')).toBe('USD');
    expect(ws.store.redo().ok).toBe(true);
    ws.settings.set('defaultCurrency', 'EUR');
    expect(ws.store.table(SETTING_ENTITY).count()).toBe(1);
    expect(ws.settings.get('defaultCurrency')).toBe('EUR');
  });

  it('stores nothing for a value equal to the default: the setting follows it', async () => {
    const { ws } = await open();
    ws.settings.set('workWeek', 6);
    expect(ws.settings.isStored('workWeek')).toBe(true);
    ws.settings.set('workWeek', 5);
    expect(ws.settings.isStored('workWeek')).toBe(false);
    expect(ws.store.table(SETTING_ENTITY).count()).toBe(0);
    ws.settings.set('showWeekends', true);
    ws.settings.set('zoom', 'month');
    expect(ws.store.table(SETTING_ENTITY).count()).toBe(0);
    // Following the default means following its changes too.
    ws.config.updateOverrides((draft) => {
      draft.settings = { workWeek: { default: 4 } };
    });
    expect(ws.settings.getNumber('workWeek')).toBe(4);
  });

  it('clears a setting with an empty value or a reset', async () => {
    const { ws } = await open();
    ws.settings.set('company', 'ACME');
    ws.settings.set('company', '');
    expect(ws.settings.isStored('company')).toBe(false);
    ws.settings.set('defaultCurrency', 'CAD');
    expect(ws.settings.reset('defaultCurrency').ok).toBe(true);
    expect(ws.settings.get('defaultCurrency')).toBe('USD');
    expect(ws.settings.reset('never.stored').ok).toBe(true);
    // false and 0 are values, not emptiness.
    ws.settings.set('showWeekends', false);
    expect(ws.settings.getBool('showWeekends')).toBe(false);
    expect(ws.settings.isStored('showWeekends')).toBe(true);
  });

  it('keeps one value per user for a user setting, one for all for a workspace setting', async () => {
    let user = 'alex';
    const { ws } = await open(demoPack(), new MemoryAdapter(), { user: () => user });
    ws.settings.set('zoom', 'week');
    ws.settings.set('company', 'ACME');
    expect(ws.store.table(SETTING_ENTITY).get('u:alex:zoom')).toMatchObject({ scope: 'user', user: 'alex', value: 'week' });
    user = 'sam';
    expect(ws.settings.get('zoom')).toBe('month');
    expect(ws.settings.get('company')).toBe('ACME');
    ws.settings.set('zoom', 'day');
    user = 'alex';
    expect(ws.settings.get('zoom')).toBe('week');
  });

  it('refuses a value that does not fit the declared kind, and a setting without a key', async () => {
    const { ws } = await open();
    expect(ws.settings.set('workWeek', 'five')).toMatchObject({
      ok: false, refusal: { code: 'INVALID_VALUE', message: 'Days per week: a whole number is expected.' },
    });
    expect(ws.settings.set('workWeek', 8)).toMatchObject({
      ok: false, refusal: { message: 'Days per week: the value cannot be above 7.' },
    });
    expect(ws.settings.set('showWeekends', 'yes').ok).toBe(false);
    expect(ws.settings.set('  ', 1)).toEqual({ ok: false, refusal: { code: 'SETTING_NO_KEY', message: 'A setting needs a key.' } });
    expect(ws.store.table(SETTING_ENTITY).count()).toBe(0);
    // A key the pack does not declare is stored as it is, for the workspace.
    expect(ws.settings.set('view.grid.widths', { name: 240 }).ok).toBe(true);
    expect(ws.settings.get('view.grid.widths')).toEqual({ name: 240 });
  });

  it('reads the default when the stored value is unreadable', async () => {
    const { ws } = await open();
    ws.store.tx({ label: 'raw', undoable: false }, (w) => {
      w.insert(SETTING_ENTITY, { id: 'w:workWeek', key: 'workWeek', scope: 'workspace', value: 'many' });
      w.insert(SETTING_ENTITY, { id: 'u:alex:showWeekends', key: 'showWeekends', scope: 'user', user: 'alex', value: 'perhaps' });
      w.insert(SETTING_ENTITY, { id: 'w:company', key: 'company', scope: 'workspace', value: 42 });
    });
    expect(ws.settings.getNumber('workWeek')).toBe(5);
    expect(ws.settings.getBool('showWeekends')).toBe(true);
    expect(ws.settings.getText('company')).toBe('42');
  });
});

describe('history across a reload — architecture § 8 bis A', () => {
  it('finds the gestures again after the workspace is closed and reopened', async () => {
    const first = await open();
    const id = first.ws.store.tx({ label: 'Add Project' }, (w) => w.insert('project', { code: 'P1', name: 'One' }).id);
    first.ws.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed' }));
    first.ws.store.softDelete('project', [id], { label: 'Delete Project' });
    first.ws.store.undo();
    const second = await reopen(first, demoPack());
    // Adapted: the seeding of the workspace is now the first entry of its history.
    expect(second.ws.store.undoStack().map((g) => [g.label, g.by, g.records])).toEqual([
      ['Delivered data', 'alex', 6], ['Add Project', 'alex', 1], ['Rename', 'alex', 1],
    ]);
    expect(second.ws.store.redoStack().map((g) => g.label)).toEqual(['Delete Project']);
    expect(second.ws.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Rename' } });
    expect(second.ws.store.table('project').get(id)?.name).toBe('One');
  });

  it('keeps every gesture unless the setting caps the history', async () => {
    // Adapted: no pack option is needed any more to lift the limit.
    const { ws } = await open();
    for (let i = 0; i < 25; i++) ws.store.tx({ label: `Add ${i}` }, (w) => w.insert('project', { code: `P${i}`, name: 'x' }));
    expect(ws.store.undoStack().filter((g) => !g.system)).toHaveLength(25);
  });
});

describe('what the composition root hands to an opening — architecture § 8 bis C', () => {
  const labelled = (): ReturnType<typeof demoPack> => demoPack((pack) => {
    pack.entities[0]!.fields.push({ key: 'label', label: 'Label', kind: 'text', derived: 'projectLabel' });
  });

  it('computes a derived field with the calculation plugged in under its name, from the first write on', async () => {
    const { ws } = await open(labelled(), undefined, {
      derivations: [['projectLabel', (rec) => `${String(rec.code)} - ${String(rec.name)}`], ['unused', () => 'never']],
    });
    const id = ws.store.tx({ label: 'Add Project' }, (w) => w.insert('project', { code: 'P1', name: 'One' }).id);
    expect(ws.store.table('project').get(id)?.label).toBe('P1 - One');
    ws.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed' }));
    expect(ws.store.table('project').get(id)?.label).toBe('P1 - Renamed');
  });

  it('leaves a derived field alone when no calculation is plugged in under its name', async () => {
    const { ws } = await open(labelled());
    const id = ws.store.tx({ label: 'Add Project' }, (w) => w.insert('project', { code: 'P1', name: 'One' }).id);
    expect(ws.store.table('project').get(id)?.label ?? null).toBeNull();
  });

  it('builds its store with the factory, the clock and the ids it is given, never with ones of its own', async () => {
    const made: string[] = [];
    let next = 0;
    const { ws } = await open(demoPack(), undefined, {
      createStore: (options) => {
        made.push(options.entities.map((entity) => entity.key).join(','));
        return createStore(options);
      },
      clock: () => '2031-01-02T03:04:05Z',
      newId: () => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`,
    });
    expect(made).toHaveLength(1);
    expect(made[0]).toContain('project');
    const rec = ws.store.tx({ label: 'Add Project' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    expect(rec.id).toMatch(/^00000000-0000-4000-8000-\d{12}$/);
    expect(rec.createdOn).toBe('2031-01-02T03:04:05Z');
    // The seeds of the pack were written with the same clock and ids.
    expect(ws.store.table('activityType').all()).toHaveLength(2);
    expect(ws.store.table('activityType').all().every((seed) => seed.createdOn === '2031-01-02T03:04:05Z' && seed.id.startsWith('00000000-0000-4000-8000-'))).toBe(true);
  });
});
