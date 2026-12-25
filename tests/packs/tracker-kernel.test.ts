// The Tracker pack loaded by the kernel: checked, seeded into an empty store,
// updated, and used to create records.
import { describe, expect, it } from 'vitest';
import { packProblems } from '../../src/domain/config/effective-pack';
import type { ConfigPack } from '../../src/domain/model/pack';
import { effective } from '../../src/domain/data/effective';
import { MemoryAdapter } from '../../src/infrastructure/storage/adapters';
import { openWorkspace } from '../support/workspace';
import { pack, seed } from './tracker-helpers';

let tick = 0;
const clock = (): string => new Date(Date.UTC(2026, 5, 1, 8, 0, tick++)).toISOString().replace(/\.\d+Z$/, 'Z');
const open = (adapter = new MemoryAdapter()) =>
  openWorkspace({ pack, adapter, clock, user: () => 'alex', debounceMs: 0, log: () => undefined })
    .then((ws) => ({ ws, adapter }));

describe('Tracker pack: loaded by the kernel', () => {
  it('is sound, in English, plain data, with its two Schedule views, empty import profiles and feature options', () => {
    expect(packProblems(pack)).toEqual([]);
    expect(pack).toMatchObject({ id: 'tracker', version: 1, locale: 'en', importProfiles: [], features: {} });
    // Adapted with the Schedule lot: the pack was delivered without views; it now declares exactly the two matrix views of the Schedule.
    expect(pack.views.map((view) => [view.id, view.kind, view.label])).toEqual([['pnSchedule', 'matrix', 'PN Level Schedule'], ['projectSchedule', 'matrix', 'Project Schedule'],
      // Adapted with the Gantt lot: the Gantt chart of the project, drawn by the gantt view kind.
      ['gantt', 'gantt', 'Gantt Chart'],
      // Adapted with the Milestones and Agenda lot: the two views of that lot, configured on the shared grid.
      ['agenda', 'agenda', 'Agenda'], ['milestones', 'checkpoints', 'Milestones'],
      // Adapted with the project views lot: the tree of the activities, the WBS diagram and the overview, on the generic engine.
      ['activityTree', 'tree', 'Activity Tree'], ['wbs', 'wbs', 'WBS'], ['overview', 'dashboard', 'Overview'],
      // Adapted with the Budget lot: the Budget, a pivot tree with a time axis drawn by the pivot view kind.
      ['budget', 'pivot', 'Budget'],
      // Adapted with the variance lot: the Budget Variance, a derived multi-section report drawn by the report view kind.
      ['budgetVariance', 'report', 'Budget Variance'],
      // Adapted with the Documents lot: the document references and the quotes of a project, on the shared grid with their files.
      ['documents', 'documents', 'Documents'], ['quotes', 'documents', 'Quotes']]);
    expect(JSON.parse(JSON.stringify(pack))).toEqual(pack);
    for (const key of ['tracker.level.transition', 'tracker.milestone.closingActivity', 'tracker.schedule.mode.nextDeadline',
      'tracker.view.documents', 'tracker.view.partSchedule', 'tracker.field.nextDeadlineDate']) {
      expect(pack.labels[key], key).toBeTruthy();
    }
    expect(pack.labels['tracker.level.transition']).toBe('PN Level');
    expect(pack.labels['tracker.milestone.closingActivity']).toBe('Closing Activity');
  });

  it('seeds an empty workspace once, and its update finds nothing to correct', async () => {
    const { ws, adapter } = await open();
    expect(ws.created).toBe(true);
    expect(ws.seed.records).toEqual({
      currency: 2, stage: 5, referenceType: 28, activityType: 76, role: 23, milestoneTemplate: 1, milestone: 7,
      phaseTemplate: 1, phaseTemplateItem: 55,
    });
    expect(Object.keys(ws.seed.lists).sort()).toEqual(pack.lists.map((l) => l.id).sort());
    // Update 2 (Tracker data update 8, F-CFG-41) has nothing to do either: the delivered catalogue is already right.
    expect(ws.updates).toMatchObject({ done: [1, 2], labels: [], kept: [], warnings: [] });
    expect(ws.updates.failed).toBeUndefined();
    for (const [key, rows] of Object.entries(pack.seeds)) {
      expect(ws.store.table(key).count(), key).toBe(rows.length);
    }
    for (const def of pack.entities) {
      if (!(def.key in pack.seeds)) expect(ws.store.table(def.key).count({ includeDeleted: true }), def.key).toBe(0);
    }
    expect(ws.store.table('activityType').get('LAUNCH_GATE_B')).toMatchObject({
      name: 'Gate B Completion (NNPO Placed)', level: 'PROJECT', stage: 'S02', defaultStatus: 'OPEN',
    });
    expect(ws.store.table('milestone').get('DEFAULT-05')).toMatchObject({ closingType: 'TAKEOVER_GCA', level: 'TRANSITION' });
    expect(ws.store.table('role').all().every((r) => /^[0-9a-f-]{36}$/.test(r.id))).toBe(true);
    // Every setting reads its delivered default.
    for (const def of pack.settings) {
      if ('default' in def) expect(ws.settings.get(def.key), def.key).toEqual(def.default);
    }
    expect(ws.settings.get('Tracker_DefaultCurrency')).toBe('USD');
    expect(ws.settings.get('Tracker_VarianceAlertAmount')).toBe(3000000);
    await ws.persistence?.stop();

    const again = await open(adapter);
    expect(again.ws.created).toBe(false);
    expect(again.ws.seed).toEqual({ lists: {}, records: {} });
    expect(again.ws.updates.done).toEqual([]);
    expect(again.ws.store.table('activityType').count()).toBe(76);
    await again.ws.persistence?.stop();
  });

  it('lets the kernel create a project, a PN Level and its activities on the seeded catalogue', async () => {
    const { ws } = await open();
    const made = ws.store.tx({ label: 'Create project' }, (w) => {
      const project = w.insert('project', { number: 'RSG20260001', name: 'Demo' });
      const part = w.insert('part', { number: '3118759-01', description: 'Bracket' });
      const transition = w.insert('transition', { project: project.id, part: part.id, substantiationType: 'CR' });
      const step = w.insert('activity', { project: project.id, type: 'LAUNCH_GATE_A' });
      const activity = w.insert('activity', { project: project.id, transition: transition.id, type: 'DEV_SHD' });
      const next = w.insert('stage', { name: 'Extra', color: '#445566' });
      return { project, part, transition, step, activity, next };
    });
    // A new project takes the DEFAULT Milestone Template; ids follow the Tracker formats.
    expect(made.project['milestoneTemplate']).toBe('DEFAULT');
    expect(made.project.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(made.next.id).toBe('S07');
    // Empty = follows the default: the type, the project, then the setting.
    const eff = (entityKey: string, rec: typeof made.project, key: string): unknown =>
      effective(ws.store, ws.settings, entityKey, rec, key);
    expect(eff('project', made.project, 'budgetCurrency')).toBe('USD');
    expect(eff('project', made.project, 'status')).toBe('ACTIVE');
    expect(eff('activity', made.activity, 'leadTime')).toBe(ws.store.table('activityType').get('DEV_SHD')?.['defaultLeadTime']);
    expect(eff('activity', made.activity, 'predecessors')).toEqual(ws.store.table('activityType').get('DEV_SHD')?.['predecessors']);
    expect(eff('activity', made.activity, 'currency')).toBe('USD');
    expect(eff('activity', made.activity, 'budgetType')).toBe('MANAGED');
    expect(eff('activity', made.activity, 'expenseCategory')).toBe('OTHER');
    expect(eff('activity', made.activity, 'partNumber')).toBe('3118759-01');
    expect(eff('transition', made.transition, 'projectNumber')).toBe('RSG20260001');

    // R-DAT-94: one PN Level per project and part, one activity per type and PN Level, one project per number.
    expect(ws.store.tryTx({ label: 'Twin PN Level' }, (w) => w.insert('transition', { project: made.project.id, part: made.part.id })).ok).toBe(false);
    expect(ws.store.tryTx({ label: 'Twin activity' }, (w) =>
      w.insert('activity', { project: made.project.id, transition: made.transition.id, type: 'DEV_SHD' })).ok).toBe(false);
    expect(ws.store.tryTx({ label: 'Twin step' }, (w) => w.insert('activity', { project: made.project.id, type: 'LAUNCH_GATE_A' })).ok).toBe(false);
    expect(ws.store.tryTx({ label: 'Twin project' }, (w) => w.insert('project', { number: 'rsg20260001', name: 'Other' })).ok).toBe(false);
    expect(ws.store.tryTx({ label: 'Unknown type' }, (w) => w.insert('activity', { project: made.project.id, type: 'NOPE' })).ok).toBe(false);
    expect(ws.store.tryTx({ label: 'Unknown status' }, (w) => w.insert('task', { activity: made.activity.id, title: 'T', status: 'DONE?' })).ok).toBe(false);
    // The legacy spelling of a status is read as the current one.
    const task = ws.store.tx({ label: 'Task' }, (w) => w.insert('task', { activity: made.activity.id, title: 'T', status: 'complete' }));
    expect(ws.store.table('task').get(task.id)?.['status']).toBe('COMPLETED');
    await ws.persistence?.stop();
  });

  it('corrects a delivered name only where it is still as delivered', async () => {
    const older: ConfigPack = {
      ...pack,
      seeds: {
        ...pack.seeds,
        activityType: seed('activityType').map((t) =>
          t['id'] === 'DEV_DVPM' ? { ...t, name: 'DVPM Completion' } : t['id'] === 'DEV_HPOD' ? { ...t, name: 'Our dock promise' } : t),
        stage: seed('stage').map((s) => (s['id'] === 'S06' ? { ...s, name: 'Production Take-Over' } : s)),
        referenceType: seed('referenceType').map((r) => (r['id'] === 'QN' ? { ...r, name: 'QN / RFA' } : r)),
      },
    };
    const ws = await openWorkspace({ pack: older, adapter: new MemoryAdapter(), clock, user: () => 'alex', debounceMs: 0 });
    expect(ws.updates.done).toEqual([1, 2]);
    expect(ws.store.table('activityType').get('DEV_DVPM')?.['name']).toBe('DVPM Approval');
    expect(ws.store.table('activityType').get('DEV_HPOD')?.['name']).toBe('Our dock promise');
    expect(ws.store.table('stage').get('S06')?.['name']).toBe('Project Take over');
    expect(ws.store.table('referenceType').get('QN')?.['name']).toBe('QN');
    expect(ws.updates.labels).toHaveLength(3);
    expect(ws.updates.kept).toHaveLength(1);
    await ws.persistence?.stop();
  });
});
