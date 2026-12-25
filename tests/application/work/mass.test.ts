// Changes in bulk and read models on a Tracker workspace (R-SCH-107, R-SCH-111, R-SCH-121, R-SCH-137, R-SCH-78).
// Inventory: R-SCH-82 (types in the order of the catalogue, by level), C-SCH-17 (values of the subset list offered).
import { beforeEach, describe, expect, it } from 'vitest';
import { massLeadTime, massRoleSuppliers, massSubset, subsetChoices } from '../../../src/application/work/mass';
import { predecessorsOf, projectLines, typesOfLevel } from '../../../src/application/work/queries';
import { daysLeft, timeState } from '../../../src/domain/work/states';
import { statusContext } from '../../../src/domain/work/model';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
beforeEach(async () => { f = await trackerFixture(); });
const tx = <T>(run: (w: Parameters<Parameters<TrackerFixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);

describe('lead time in bulk (R-SCH-107)', () => {
  it('R-SCH-107 writes only the open items whose lead time differs, in one gesture', () => {
    const type = f.partTypes[0]!;
    tx((w) => w.update('activityType', type.id, { defaultLeadTime: 10 }));
    const a = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-31' });
    const b = f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-31', leadTime: 4 });
    // R-SCH-87: a creation copies the default of the type; emptied, the lead time follows it.
    tx((w) => w.update('activity', a.id, { leadTime: null }));
    expect(massLeadTime(f.services, { projectId: f.project.id, typeIds: [type.id], leadTime: 'x' }).ok).toBe(false);
    expect(massLeadTime(f.services, { projectId: f.project.id, typeIds: [], leadTime: 5 }).ok).toBe(false);
    const none = massLeadTime(f.services, { projectId: f.project.id, typeIds: [f.partTypes[1]!.id], leadTime: 5 });
    expect(!none.ok && none.refusal.message).toBe(`P-100 has no open '${f.partTypes[1]!.name}' item.`);
    // An empty cell already says 10 days: only the other one is written.
    const ten = massLeadTime(f.services, { projectId: f.project.id, typeIds: [type.id, type.id], leadTime: 10 });
    expect(ten.ok && ten.value).toEqual({ written: 1, types: 1 });
    expect([f.get('activity', a.id).leadTime ?? null, f.get('activity', b.id).leadTime]).toEqual([null, 10]);
    expect(f.get('activity', b.id).startDate).toBe('2027-03-21');
    const empty = massLeadTime(f.services, { projectId: f.project.id, typeIds: [type.id], leadTime: '' });
    expect(empty.ok && empty.value.written).toBe(1);
    const again = massLeadTime(f.services, { projectId: f.project.id, typeIds: [type.id], leadTime: '' });
    expect(again.ok && again.value.written).toBe(0);
  });
});

describe('subset value in bulk (R-SCH-111, R-SCH-137)', () => {
  it('R-SCH-111, R-SCH-137 writes the spelling of the list, skips what already has it, refuses a value not offered', () => {
    expect(subsetChoices(f.services)).toContain('CR');
    const bad = massSubset(f.services, { lineIds: [f.x1.id], value: 'Nope' });
    expect(!bad.ok && bad.refusal.message).toBe("Unknown Substantiation Type: 'Nope'. Nothing was changed.");
    const done = massSubset(f.services, { lineIds: [f.x1.id, f.x2.id, 'gone'], value: ' cr ' });
    expect(done.ok && done.value).toEqual({ written: 2, skipped: ['gone'] });
    expect(f.get('transition', f.x1.id).substantiationType).toBe('CR');
    const same = massSubset(f.services, { lineIds: [f.x1.id], value: 'CR' });
    expect(same.ok && same.value.written).toBe(0);
    // No activity is created by this gesture.
    expect(f.ws.store.table('activity').all()).toHaveLength(0);
    f.ws.store.undo();
    expect(f.get('transition', f.x1.id).substantiationType ?? null).toBeNull();
  });
});

describe('suppliers of a role in bulk (F-SCH-33, R-SCH-44, R-SCH-121)', () => {
  it('R-SCH-121 plans every line before writing: a supplier that stays keeps its line, a new one gets a line, one that leaves is erased', () => {
    const [s1, s2, s3] = tx((w) => ['100200', '100300', '100400'].map((number) => w.insert('supplier', { number, name: `Supplier ${number}` })));
    tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: s1!.id, leadTimeDays: 30 }));
    const shares = massRoleSuppliers(f.services, { lineIds: [f.x1.id, f.x2.id], role: 'current', suppliers: [{ supplier: '100200' }, { supplier: s2!.id }] });
    expect(!shares.ok && shares.refusal.code).toBe('WORK_SHARE_MISSING');
    const unknown = massRoleSuppliers(f.services, { lineIds: [f.x1.id], role: 'CURRENT', suppliers: [{ supplier: '999' }] });
    expect(!unknown.ok && unknown.refusal.message).toBe("The CURRENT supplier '999' does not exist.");
    const done = massRoleSuppliers(f.services, { lineIds: [f.x1.id, f.x2.id], role: 'CURRENT', suppliers: [{ supplier: '100200', share: 60 }, { supplier: s2!.id, share: 40 }] });
    expect(done.ok && done.value).toEqual({ lines: 2, created: 3, erased: 0, updated: 1 });
    const onX1 = f.ws.store.table('sourcing').find('transition', f.x1.id);
    expect(onX1.map((rec) => [rec.supplier, rec.dualSourcePercent, rec.leadTimeDays ?? null])).toEqual([[s1!.id, 60, 30], [s2!.id, 40, null]]);
    const swap = massRoleSuppliers(f.services, { lineIds: [f.x1.id], role: 'CURRENT', suppliers: [{ supplier: s3!.id }] });
    expect(swap.ok && swap.value).toEqual({ lines: 1, created: 1, erased: 2, updated: 0 });
    expect(f.ws.store.table('sourcing').find('transition', f.x1.id).map((rec) => rec.supplier)).toEqual([s3!.id]);
    f.ws.store.undo();
    expect(f.ws.store.table('sourcing').find('transition', f.x1.id)).toHaveLength(2);
  });
});

describe('read models (R-SCH-78, R-SCH-104)', () => {
  it('the state of an item relative to today: closed, late, soon, on time, undated', () => {
    const s = statusContext(f.ctx());
    const state = (status: string, end: string | null): string => timeState(s, status, end, '2027-01-15', 7);
    expect([state('COMPLETED', '2027-01-01'), state('OPEN', '2027-01-14'), state('OPEN', '2027-01-15'), state('OPEN', '2027-01-22'), state('OPEN', '2027-01-23'), state('OPEN', null)])
      .toEqual(['closed', 'late', 'soon', 'soon', 'onTime', 'undated']);
    expect([daysLeft('2027-01-10', '2027-01-15'), daysLeft('2027-01-20', '2027-01-15'), daysLeft(null, '2027-01-15')]).toEqual([-5, 5, null]);
  });

  it('R-SCH-78, R-SCH-104 the lines of a project with their items by type, effective values and predecessors', () => {
    const [a, b] = f.partTypes;
    tx((w) => { w.update('activityType', a!.id, { defaultLeadTime: 10, taskTemplate: 'One|Two', predecessors: [] }); w.update('activityType', b!.id, { predecessors: [a!.id], taskTemplate: null }); });
    const first = f.activity({ transition: f.x1.id, type: a!.id, forecastedCompletionDate: '2027-01-10' });
    const second = f.activity({ transition: f.x1.id, type: b!.id, forecastedCompletionDate: '2027-02-20' });
    // R-SCH-87: the creation copied the default of the type; emptied, the lead time is the effective one of the type.
    tx((w) => w.update('activity', first.id, { leadTime: null }));
    const lines = projectLines(f.services, f.project.id);
    expect(lines.map((line) => line.label)).toEqual(['P-100', 'P-100 / 0332417130', 'P-100 / 0332417131']);
    const view = lines[1]!.byType.get(a!.id)!;
    expect([view.item.id, view.start, view.leadTime, view.ownLeadTime, view.state, view.daysLeft, view.progress.total]).toEqual([first.id, '2026-12-31', 10, false, 'late', -5, 2]);
    expect([lines[1]!.late, lines[1]!.soon, lines[2]!.items.length]).toEqual([1, 0, 0]);
    f.setToday('2027-01-05');
    expect(projectLines(f.services, f.project.id)[1]!.byType.get(a!.id)!.state).toBe('soon');
    expect(typesOfLevel(f.services, 'TRANSITION').map((type) => type.id)).toEqual(f.partTypes.map((type) => type.id));
    expect(predecessorsOf(f.services, second.id).map((link) => [link.item?.id, link.sourceKey])).toEqual([[first.id, 'work.links.source.type']]);
  });
});
