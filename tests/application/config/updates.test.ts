import { describe, expect, it } from 'vitest';
import { META } from '../../../src/domain/model/kernel';
import type { ConfigPack, PackUpdate } from '../../../src/domain/model/pack';
import { runPackUpdates, seedWorkspace } from '../../../src/application/config';
import { demoPack, open, reopen } from '../../support/config';

const withUpdates = (...updates: PackUpdate[]): ConfigPack => demoPack((pack) => {
  pack.version = 2;
  pack.updates = updates;
});

const ADD_TEST_TYPE: PackUpdate = {
  number: 1, description: 'Test activity type',
  ops: [{ op: 'addMissing', entity: 'activityType', match: ['code'], records: [{ code: 'TEST', name: 'Test', leadTime: 5 }] }],
};
const ADD_CANCELLED: PackUpdate = {
  number: 2, description: 'Cancelled status',
  ops: [{ op: 'addListValues', list: 'status', values: [{ value: 'CANCELLED', roles: ['closed', 'cancelled'] }, { value: 'on hold' }] }],
};

describe('pack updates — R-APP-57..61', () => {
  it('runs every update at the creation of a workspace', async () => {
    const { ws, logs } = await open(withUpdates(ADD_TEST_TYPE, ADD_CANCELLED));
    expect(ws.updates.done).toEqual([1, 2]);
    expect(ws.updates.labels).toEqual(['1 Activity type added', 'Status: 1 value added']);
    expect(ws.updates.summary).toBe('Workspace data updated: 1 Activity type added, Status: 1 value added.');
    expect(ws.store.getMeta(META.packUpdateDone)).toBe(2);
    expect(ws.store.table('activityType').byKey({ code: 'test' })).toMatchObject({ name: 'Test', leadTime: 5 });
    expect(ws.lists.values('STATUS').map((v) => [v.value, v.sort])).toEqual([
      ['ACTIVE', 10], ['ON_HOLD', 20], ['COMPLETED', 30], ['CANCELLED', 40],
    ]);
    expect(ws.lists.hasRole('STATUS', 'cancelled', 'cancelled')).toBe(true);
    expect(logs).toContain('INFO Pack update 1 done (Test activity type): 1 Activity type added');
    // Adapted: seeding and pack updates used to stay out of the list; they are system entries of the history.
    expect(ws.store.undoStack().map((g) => [g.label, g.system])).toEqual([
      ['Delivered data', true], ['Pack update 1: Test activity type', true], ['Pack update 2: Cancelled status', true],
    ]);
  });

  it('runs only what an existing workspace has not received, once', async () => {
    const first = await open();
    expect(first.ws.updates.done).toEqual([]);
    const second = await reopen(first, withUpdates(ADD_TEST_TYPE));
    expect(second.ws.updates.done).toEqual([1]);
    expect(second.ws.store.table('activityType').count()).toBe(3);
    const third = await reopen(second, withUpdates(ADD_TEST_TYPE, ADD_CANCELLED));
    expect(third.ws.updates.done).toEqual([2]);
    expect(third.ws.store.getMeta(META.packUpdateDone)).toBe(2);
    const fourth = await reopen(third, withUpdates(ADD_TEST_TYPE, ADD_CANCELLED));
    expect(fourth.ws.updates).toMatchObject({ done: [], labels: [], summary: '' });
    expect(fourth.ws.store.table('activityType').count()).toBe(3);
  });

  it('adds what is missing and never touches what exists, changed or deleted', async () => {
    const first = await open(demoPack((pack) => {
      pack.entities[1] = { ...pack.entities[1]!, removal: 'soft' };
    }));
    const store = first.ws.store;
    const design = store.table('activityType').byKey({ code: 'DESIGN' })!;
    store.tx({ label: 'edit' }, (w) => w.update('activityType', design.id, { name: 'Our design', leadTime: 99 }));
    const build = store.table('activityType').byKey({ code: 'BUILD' })!;
    store.softDelete('activityType', [build.id], { label: 'Delete' });
    const update: PackUpdate = {
      number: 1, description: 'Types again',
      ops: [{
        op: 'addMissing', entity: 'activityType', match: ['code'], label: 'activity types completed',
        records: [
          { code: ' design ', name: 'Design', leadTime: 10 }, { code: 'build', name: 'Build', leadTime: 20 },
          { code: 'TEST', name: 'Test' },
        ],
      }],
    };
    const second = await reopen(first, demoPack((pack) => {
      pack.entities[1] = { ...pack.entities[1]!, removal: 'soft' };
      pack.updates = [update];
    }));
    const types = second.ws.store.table('activityType');
    expect(types.get(design.id)).toMatchObject({ name: 'Our design', leadTime: 99 });
    expect(types.get(build.id)?._deletedOn).toBeDefined(); // deleted on purpose: it stays deleted
    expect(types.all().map((t) => t.code).sort()).toEqual(['DESIGN', 'TEST']);
    expect(second.ws.updates.labels).toEqual(['activity types completed']);
  });

  it('corrects a delivered value only while it is still as delivered', async () => {
    const first = await open();
    const store = first.ws.store;
    const build = store.table('activityType').byKey({ code: 'BUILD' })!;
    store.tx({ label: 'edit' }, (w) => w.update('activityType', build.id, { leadTime: 45 }));
    const update: PackUpdate = {
      number: 1, description: 'Lead times',
      ops: [
        { op: 'fixDelivered', entity: 'activityType', match: { code: 'design' }, field: 'leadTime', from: [10], to: 15 },
        { op: 'fixDelivered', entity: 'activityType', match: { code: 'BUILD' }, field: 'leadTime', from: [20, null], to: 25 },
        { op: 'fixDelivered', entity: 'activityType', match: { code: 'GHOST' }, field: 'leadTime', from: [1], to: 2 },
        { op: 'fixDelivered', entity: 'activityType', match: { code: 'DESIGN' }, field: 'name', from: ['Other'], to: 'Design' },
      ],
    };
    const second = await reopen(first, withUpdates(update));
    const types = second.ws.store.table('activityType');
    expect(types.byKey({ code: 'DESIGN' })?.leadTime).toBe(15);
    expect(types.byKey({ code: 'BUILD' })?.leadTime).toBe(45); // the team's value is kept
    expect(second.ws.updates.labels).toEqual(['Activity type design: Lead time corrected']);
    expect(second.ws.updates.kept).toEqual(['Activity type BUILD: Lead time was changed, left as it is']);
    expect(second.logs).toContain('INFO Pack update 1: Activity type BUILD: Lead time was changed, left as it is');
  });

  it('R-IMP-75 (Dom_ESyncList.RenameStep) a delivered text is recognised case and spaces aside; the exact new text is already done', async () => {
    const first = await open();
    const store = first.ws.store;
    const design = store.table('activityType').byKey({ code: 'DESIGN' })!;
    store.tx({ label: 'edit' }, (w) => w.update('activityType', design.id, { name: ' design  study' }));
    const rename: PackUpdate = { number: 1, description: 'Name', ops: [{ op: 'fixDelivered', entity: 'activityType', match: { code: 'DESIGN' }, field: 'name', from: ['Design Study'], to: 'Design review' }] };
    const second = await reopen(first, withUpdates(rename));
    expect(second.ws.store.table('activityType').byKey({ code: 'DESIGN' })?.name).toBe('Design review');
    expect(second.ws.updates.kept).toEqual([]);
    const again = runPackUpdates({ store: second.ws.store, pack: second.ws.config.pack(), settings: second.ws.settings }, { fromZero: true });
    expect([again.labels, again.kept]).toEqual([[], []]);
  });

  it('R-IMP-75, R-APP-58 a correction the rules refuse is left out alone: the rest of the update and the next ones go on, the reason is said and logged', async () => {
    const pack = withUpdates(
      { number: 1, description: 'Names', ops: [
        { op: 'fixDelivered', entity: 'activityType', match: { code: 'DESIGN' }, field: 'name', from: ['Design'], to: 'Build' },
        { op: 'fixDelivered', entity: 'activityType', match: { code: 'BUILD' }, field: 'leadTime', from: [20], to: 25 },
      ] },
      { number: 2, description: 'After', ops: [{ op: 'setSettingIfUnset', key: 'company', value: 'ACME' }] },
    );
    pack.entities.find((def) => def.key === 'activityType')!.uniques = [{ fields: ['name'], scope: 'all' }];
    const base = withUpdates();
    base.entities = pack.entities;
    const second = await reopen(await open(base), pack);
    const { updates, store, settings } = second.ws;
    expect(updates.done).toEqual([1, 2]);
    expect(store.table('activityType').byKey({ code: 'DESIGN' })?.name).toBe('Design');
    expect(store.table('activityType').byKey({ code: 'BUILD' })?.leadTime).toBe(25);
    expect(settings.get('company')).toBe('ACME');
    expect(updates.refused).toHaveLength(1);
    expect(updates.refused[0]).toMatch(/^Activity type DESIGN: Name 'Design' not changed to 'Build' \(.*already used/);
    expect(updates.summary).toContain(updates.refused[0]);
    expect(second.logs).toContain(`WARN Pack update 1: ${updates.refused[0]}`);
    // R-APP-60: the lines are kept in the report for the log that opens after the workspace.
    expect(updates.journal.map((line) => `${line.level} ${line.message}`)).toEqual(second.logs.filter((line) => line.includes('Pack update')));
  });

  it('removes a delivered record only while it is exactly as delivered', async () => {
    const first = await open();
    const store = first.ws.store;
    const build = store.table('activityType').byKey({ code: 'BUILD' })!;
    store.tx({ label: 'edit' }, (w) => w.update('activityType', build.id, { name: 'Assembly' }));
    const update: PackUpdate = {
      number: 1, description: 'Retired types',
      ops: [
        { op: 'removeDelivered', entity: 'activityType', match: { code: 'DESIGN' }, asDelivered: { name: 'Design', leadTime: 10 } },
        { op: 'removeDelivered', entity: 'activityType', match: { code: 'BUILD' }, asDelivered: { name: 'Build', leadTime: 20 } },
        { op: 'removeDelivered', entity: 'activityType', match: { code: 'GHOST' }, asDelivered: {} },
      ],
    };
    const second = await reopen(first, withUpdates(update));
    expect(second.ws.store.table('activityType').all().map((t) => t.code)).toEqual(['BUILD']);
    expect(second.ws.updates.labels).toEqual(['Activity type DESIGN removed']);
    expect(second.ws.updates.kept).toEqual(['Activity type BUILD was changed, left as it is']);
  });

  it('sets a setting only where none is stored', async () => {
    const first = await open();
    first.ws.settings.set('defaultCurrency', 'CAD');
    const update: PackUpdate = {
      number: 1, description: 'Settings',
      ops: [
        { op: 'setSettingIfUnset', key: 'defaultCurrency', value: 'EUR', label: 'currency set' },
        { op: 'setSettingIfUnset', key: 'company', value: 'ACME', label: 'company set' },
      ],
    };
    const second = await reopen(first, withUpdates(update));
    expect(second.ws.settings.get('defaultCurrency')).toBe('CAD');
    expect(second.ws.settings.get('company')).toBe('ACME');
    expect(second.ws.updates.labels).toEqual(['company set']);
  });

  it('runs the procedures the pack registered, and shows their warnings', async () => {
    const update: PackUpdate = {
      number: 1, description: 'Rename',
      ops: [{ op: 'custom', handler: 'rename', args: { from: 'DESIGN', to: 'Study' } }],
    };
    const calls: unknown[] = [];
    const first = await open();
    const second = await reopen(first, withUpdates(update), {
      handlers: {
        rename(w, args) {
          calls.push(args);
          const rec = w.table('activityType').byKey({ code: args.from });
          if (rec) w.update('activityType', rec.id, { name: args.to });
          return ['1 type renamed', 'WARNING: check the lead times of Study'];
        },
      },
    });
    expect(calls).toEqual([{ from: 'DESIGN', to: 'Study' }]);
    expect(second.ws.store.table('activityType').byKey({ code: 'DESIGN' })?.name).toBe('Study');
    expect(second.ws.updates.warnings).toEqual(['WARNING: check the lead times of Study']);
    expect(second.ws.updates.summary).toBe('Workspace data updated: 1 type renamed, WARNING: check the lead times of Study.');
  });

  it('rolls a failed update back whole, leaves its counter, makes the next ones wait and stays writable', async () => {
    const broken: PackUpdate = {
      number: 2, description: 'Broken',
      ops: [
        { op: 'addMissing', entity: 'activityType', match: ['code'], records: [{ code: 'HALF', name: 'Half done' }] },
        { op: 'addMissing', entity: 'activityType', match: ['code'], records: [{ code: 'NONAME' }] },
      ],
    };
    const third: PackUpdate = {
      number: 3, description: 'After', ops: [{ op: 'setSettingIfUnset', key: 'company', value: 'ACME' }],
    };
    const first = await open();
    const second = await reopen(first, withUpdates(ADD_TEST_TYPE, broken, third));
    const report = second.ws.updates;
    expect(report.done).toEqual([1]);
    expect(report.failed).toEqual({ number: 2, problem: 'Name is required.' });
    expect(second.ws.store.getMeta(META.packUpdateDone)).toBe(1);
    expect(second.ws.store.table('activityType').byKey({ code: 'HALF' })).toBeUndefined();
    expect(second.ws.store.table('activityType').byKey({ code: 'TEST' })).toBeDefined();
    expect(second.ws.settings.isStored('company')).toBe(false);
    expect(second.logs).toContain(
      'WARN Pack update 2 (Broken) not done: Name is required. It and the next ones wait for the next opening.',
    );
    expect(second.ws.store.readOnly().on).toBe(false);
    second.ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }));
    // Once the update is repaired, it and the next ones run.
    const repaired: PackUpdate = { ...broken, ops: [broken.ops[0]!] };
    const thirdOpening = await reopen(second, withUpdates(ADD_TEST_TYPE, repaired, third));
    expect(thirdOpening.ws.updates.done).toEqual([2, 3]);
    expect(thirdOpening.ws.store.table('activityType').byKey({ code: 'HALF' })).toBeDefined();
    expect(thirdOpening.ws.settings.get('company')).toBe('ACME');
  });

  it('reports an unknown procedure, entity or list as a failure of the update', async () => {
    const first = await open();
    const failing = (ops: PackUpdate['ops']) => runPackUpdates({
      store: first.ws.store, pack: withUpdates({ number: 1, description: 'x', ops }), settings: first.ws.settings,
    });
    expect(failing([{ op: 'custom', handler: 'ghost' }]).failed).toEqual({ number: 1, problem: "unknown procedure 'ghost'" });
    expect(failing([{ op: 'addMissing', entity: 'ghost', match: ['a'], records: [] }]).failed?.problem).toBe("unknown entity 'ghost'");
    expect(failing([{ op: 'addListValues', list: 'ghost', values: [] }]).failed?.problem).toBe("unknown list 'ghost'");
    expect(first.ws.store.getMeta(META.packUpdateDone)).toBeUndefined();
  });

  it('runs nothing when the registry is not numbered 1, 2, 3', async () => {
    const first = await open();
    const second = await reopen(first, withUpdates(ADD_TEST_TYPE, { ...ADD_CANCELLED, number: 3 }));
    expect(second.ws.updates).toMatchObject({ done: [], deferred: 'wrong registry (update 2 is numbered 3)' });
    expect(second.logs).toContain('WARN Pack updates not run: wrong registry (update 2 is numbered 3)');
    expect(second.ws.store.table('activityType').count()).toBe(2);
  });

  it('waits while the workspace is read-only', async () => {
    const first = await open();
    first.ws.store.setReadOnly('another session holds the write lock');
    const report = runPackUpdates({ store: first.ws.store, pack: withUpdates(ADD_TEST_TYPE), settings: first.ws.settings });
    expect(report).toMatchObject({ done: [], deferred: 'the workspace is read-only' });
    first.ws.store.setReadOnly(null);
    expect(runPackUpdates({ store: first.ws.store, pack: withUpdates(ADD_TEST_TYPE), settings: first.ws.settings }).done).toEqual([1]);
  });

  it('can run again from zero without doing anything twice (restoration of the delivered data)', async () => {
    const { ws } = await open(withUpdates(ADD_TEST_TYPE, ADD_CANCELLED));
    const again = runPackUpdates(
      { store: ws.store, pack: ws.config.pack(), settings: ws.settings }, { fromZero: true },
    );
    expect(again.done).toEqual([1, 2]);
    expect(again.labels).toEqual([]);
    expect(again.summary).toBe('');
    expect(ws.store.table('activityType').count()).toBe(3);
    expect(ws.store.getMeta(META.packUpdateDone)).toBe(2);
    // What was removed on purpose comes back: that is what the restoration is for.
    ws.store.tx({ label: 'purge', undoable: false }, (w) =>
      w.remove('activityType', w.table('activityType').byKey({ code: 'TEST' })!.id, { purge: true }));
    expect(runPackUpdates({ store: ws.store, pack: ws.config.pack(), settings: ws.settings }).done).toEqual([]);
    expect(runPackUpdates({ store: ws.store, pack: ws.config.pack(), settings: ws.settings }, { fromZero: true }).labels)
      .toEqual(['1 Activity type added']);
  });
});

describe('seeding — written once, into an empty table only', () => {
  it('does nothing the second time', async () => {
    const { ws } = await open();
    expect(seedWorkspace(ws.store, ws.config.pack())).toEqual({ ok: true, value: { lists: {}, records: {} } });
    expect(ws.store.getMeta<string[]>(META.seeded)).toEqual(['list:STATUS', 'list:SOURCE', 'entity:activityType']);
  });

  it('does not seed a table that already holds records, and remembers it', async () => {
    const first = await open(demoPack((pack) => {
      pack.seeds = {};
    }));
    first.ws.store.tx({ label: 'Add' }, (w) => w.insert('activityType', { code: 'OWN', name: 'Our own' }));
    const second = await reopen(first, demoPack());
    expect(second.ws.seed.records).toEqual({});
    expect(second.ws.store.table('activityType').all().map((t) => t.code)).toEqual(['OWN']);
    // Emptied later, it is still not refilled.
    second.ws.store.tx({ label: 'purge', undoable: false }, (w) =>
      w.remove('activityType', w.table('activityType').all()[0]!.id, { purge: true }));
    const third = await reopen(second, demoPack());
    expect(third.ws.store.table('activityType').count()).toBe(0);
  });

  it('writes nothing at all when a delivered record is refused', async () => {
    const broken = demoPack((pack) => {
      pack.seeds.activityType = [{ code: 'OK', name: 'Fine' }, { code: 'BAD' }];
    });
    const { ws, logs } = await open(broken);
    expect(logs).toContain('WARN Seeding refused: Name is required.');
    expect(ws.store.table('activityType').count()).toBe(0);
    expect(ws.store.getMeta(META.seeded)).toBeUndefined();
    expect(ws.lists.values('STATUS')).toHaveLength(3); // the delivered values are still read
  });
});
