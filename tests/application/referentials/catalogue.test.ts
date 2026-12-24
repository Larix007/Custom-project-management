// The catalogue of a pack on the generic referential rules: the code a name
// forms, the place a new type takes, activation, order, deactivation instead
// of deletion — on the Tracker pack, whose entities declare all of it.
import { describe, expect, it } from 'vitest';
import { createRecord, deleteRecords, moveRecord, setRecordsActive } from '../../../src/application/records/actions';
import { placeOf } from '../../../src/domain/records/placement';
import { listPolicy } from '../../../src/domain/records/policy';
import { trackerFixture } from '../work/support';

const orderOf = (rec: Record<string, unknown> | undefined): number => Number(rec?.sortOrder);

describe('where a new record goes in an ordered catalogue (R-CFG-19, C-CFG-24)', () => {
  it('goes after the last record of its stage, else after the nearest earlier stage, else before all (R-CFG-19)', () => {
    const rows = [{ order: 10, rank: 1 }, { order: 20, rank: 1 }, { order: 30, rank: 3 }];
    expect(placeOf(rows, 1)).toEqual({ order: 21 });
    expect(placeOf(rows, 2)).toEqual({ order: 21 });
    expect(placeOf(rows, 3)).toEqual({ order: 31 });
    expect(placeOf([{ order: 5, rank: 2 }, { order: 6, rank: 3 }], 1)).toEqual({ order: 5, shiftFrom: 5 });
    expect(placeOf([{ order: 10, rank: 1 }, { order: 11, rank: 2 }], 1)).toEqual({ order: 11, shiftFrom: 11 });
  });

  it('adds 10 to the highest order without a stage or in an empty catalogue (C-CFG-24)', () => {
    expect(placeOf([{ order: 10, rank: 1 }, { order: 45, rank: 0 }], 0)).toEqual({ order: 55 });
    expect(placeOf([], 2)).toEqual({ order: 10 });
  });

  it('places a new Activity Type of the Tracker after the last type of its stage, the next ones moving up, in ONE gesture (R-CFG-19, F-CFG-12)', async () => {
    const { ws } = await trackerFixture();
    const types = (): { id: string; stage?: unknown; sortOrder?: unknown }[] => ws.store.table('activityType').all();
    const stage = ws.store.table('stage').all().sort((a, b) => orderOf(a) - orderOf(b))[1]!;
    const inStage = types().filter((type) => type.stage === stage.id);
    expect(inStage.length).toBeGreaterThan(0);
    const last = Math.max(...inStage.map(orderOf));
    const taken = types().filter((type) => orderOf(type) === last + 1).map((type) => type.id);
    const before = ws.store.undoStack().length;
    const made = createRecord(ws.store, 'activityType', { name: 'Customer Witness', stage: stage.id });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(orderOf(ws.store.table('activityType').get(made.value.id))).toBe(last + 1);
    for (const id of taken) expect(orderOf(ws.store.table('activityType').get(id))).toBe(last + 2);
    expect(ws.store.undoStack().length).toBe(before + 1);
    const highest = Math.max(...types().map(orderOf));
    const loose = createRecord(ws.store, 'activityType', { name: 'Loose End' });
    expect(loose.ok && orderOf(ws.store.table('activityType').get(loose.value.id))).toBe(highest + 10);
  });
});

describe('the code of a catalogue record comes from its name (R-CFG-16, C-CFG-20, C-CFG-21)', () => {
  it('forms the code from the name, guards the reserved prefix and makes it unique by _2 (R-CFG-16, C-CFG-20, C-CFG-21)', async () => {
    const { ws } = await trackerFixture();
    const first = createRecord(ws.store, 'activityType', { name: 'Pilot Lot Review' });
    expect(first.ok && first.value.id).toBe('PILOT_LOT_REVIEW');
    const guarded = createRecord(ws.store, 'activityType', { name: 'Custom Review' });
    expect(guarded.ok && guarded.value.id).toBe('TYPE_CUSTOM_REVIEW');
    const twin = createRecord(ws.store, 'activityType', { name: 'Pilot-Lot / Review' });
    expect(twin.ok && twin.value.id).toBe('PILOT_LOT_REVIEW_2');
    const long = createRecord(ws.store, 'activityType', { name: 'A'.repeat(40) });
    expect(long.ok && long.value.id).toHaveLength(30);
  });

  it('starts a new type active, on the PN Levels, OPEN and without stage (C-CFG-25, F-CFG-12)', async () => {
    const { ws } = await trackerFixture();
    const made = createRecord(ws.store, 'activityType', { name: 'Bench Test' });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const rec = ws.store.table('activityType').get(made.value.id)!;
    const def = ws.store.entityDef('activityType')!;
    const read = (key: string): unknown => rec[key] ?? def.fields.find((field) => field.key === key)?.emptyMeans;
    expect([rec.isActive, read('level'), read('defaultStatus'), rec.stage ?? '']).toEqual([true, 'TRANSITION', 'OPEN', '']);
  });

  it('refuses a second type of the same name (R-CFG-17)', async () => {
    const { ws, partTypes } = await trackerFixture();
    const twin = createRecord(ws.store, 'activityType', { name: String(partTypes[0]!.name).toLowerCase() });
    expect(twin.ok).toBe(false);
  });
});

describe('order, activation and deactivation from the list (F-CFG-13, R-CFG-21, R-CFG-22)', () => {
  it('offers Move up/down and Activate/Deactivate on the types, the stages and the roles (F-CFG-13, F-CFG-15, F-CFG-09, R-CFG-21)', async () => {
    const { ws } = await trackerFixture();
    for (const entity of ['activityType', 'role']) {
      const policy = listPolicy(ws.store.entityDef(entity)!);
      expect([entity, policy.canMove, policy.canActivate]).toEqual([entity, true, true]);
    }
    expect(listPolicy(ws.store.entityDef('stage')!).canMove).toBe(true);
  });

  it('swaps a type with its neighbour and switches it off without deleting it, each in one gesture (F-CFG-13, R-CFG-22)', async () => {
    const { ws } = await trackerFixture();
    const [first, second] = ws.store.table('activityType').all().sort((a, b) => orderOf(a) - orderOf(b));
    const moved = moveRecord(ws.store, 'activityType', second!.id, -1, ws.store.table('activityType').all());
    expect(moved.ok).toBe(true);
    expect(orderOf(ws.store.table('activityType').get(second!.id))).toBeLessThan(orderOf(ws.store.table('activityType').get(first!.id)));
    const off = setRecordsActive(ws.store, 'activityType', [first!.id], false);
    expect(off.ok).toBe(true);
    expect(ws.store.table('activityType').get(first!.id)!.isActive).toBe(false);
    ws.store.undo();
    expect(ws.store.table('activityType').get(first!.id)!.isActive).toBe(true);
  });

  it('deactivates a supplier and an employee instead of deleting them (F-CFG-07, F-CFG-08, R-CFG-10, R-CFG-11)', async () => {
    const { ws } = await trackerFixture();
    const supplier = createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    const employee = createRecord(ws.store, 'employee', { firstName: 'Lea', lastName: 'Roy' });
    expect(supplier.ok && employee.ok).toBe(true);
    if (!supplier.ok || !employee.ok) return;
    expect(supplier.value.status ?? 'Active').toBe('Active');
    for (const [entity, id] of [['supplier', supplier.value.id], ['employee', employee.value.id]] as const) {
      const policy = listPolicy(ws.store.entityDef(entity)!);
      expect([entity, policy.canDelete, policy.canActivate]).toEqual([entity, false, true]);
      const deleted = deleteRecords(ws.store, entity, [id]);
      expect(!deleted.ok && deleted.refusal.code).toBe('LIST_NO_DELETE');
      expect(setRecordsActive(ws.store, entity, [id], false).ok).toBe(true);
    }
    expect(ws.store.table('supplier').get(supplier.value.id)!.status).toBe('Inactive');
    expect(ws.store.table('employee').get(employee.value.id)!.isActive).toBe(false);
  });
});
