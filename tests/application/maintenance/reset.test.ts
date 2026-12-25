// Reset Workbook Data (Set_Maintenance.ResetWorkbookData, PurgeWorkData) and the demonstration (Set_Demo) on the real packs.
import { describe, expect, it } from 'vitest';
import { demoBuilder, loadDemo, loadedDemo, removeDemo } from '../../../src/application/maintenance/demo';
import { emptyingOrder, previewReset, resetWorkspace } from '../../../src/application/maintenance/reset';
import { checkWorkspace } from '../../../src/application/maintenance/verify';
import type { DemoDef } from '../../../src/domain/maintenance/demo';
import type { ResetOptions } from '../../../src/domain/maintenance/reset';
import { ENGINE_SCHEMA } from '../../../src/domain/workspace/format';
import { demoRecords, GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { TODAY, undoDepth, workspaceOf } from './support';

const trackerDemo = (trackerPack.features.demo as DemoDef);
const trackerReset = (trackerPack.features.shell as { reset: ResetOptions }).reset;
const count = (ws: Awaited<ReturnType<typeof workspaceOf>>, entity: string): number => ws.store.table(entity).all({ includeDeleted: true }).length;

describe('demonstration of the Tracker (Set_Demo)', () => {
  it('F-APP-04 the demo loads in one gesture: 2 projects, 4 parts, 3 suppliers, 4 PN Levels with their sourcing lines, 3 employees', async () => {
    const ws = await workspaceOf(trackerPack);
    const build = demoBuilder(ws.store, trackerDemo);
    const depth = undoDepth(ws);
    const loaded = loadDemo(ws.store, build, TODAY, { label: 'Demo Workbook' });
    expect(loaded.ok, JSON.stringify(loaded)).toBe(true);
    expect(undoDepth(ws)).toBe(depth + 1);
    expect(['project', 'part', 'supplier', 'transition', 'sourcing', 'employee', 'assignment'].map((entity) => ws.store.table(entity).count())).toEqual([2, 4, 3, 4, 8, 3, 2]);
    expect(trackerDemo.summary).toBe('Sample data: 2 projects, 4 parts, 3 suppliers, 4 PN Levels with their sourcing lines, 3 employees.');
    expect(trackerDemo.warning).toBe('The names and numbers are fictitious: use it to try things, never as a working file.');
    // What was loaded verifies clean: every reference is there.
    expect(checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
    // The dates are counted from the day of the load.
    const projects = ws.store.table('project').all() as unknown as { number: string; startDate?: string }[];
    expect(projects.map((project) => project.number).sort()).toEqual(['DEMO-001', 'DEMO-002']);
    ws.store.undo();
    expect(ws.store.table('project').count()).toBe(0);
  });

  it('F-APP-04 a second load overwrites nothing; removing the demonstration is one gesture', async () => {
    const ws = await workspaceOf(trackerPack);
    const build = demoBuilder(ws.store, trackerDemo);
    expect(loadDemo(ws.store, build, TODAY, { label: 'Demo' }).ok).toBe(true);
    const second = loadDemo(ws.store, build, TODAY, { label: 'Demo' });
    expect(second.ok, JSON.stringify(second)).toBe(true);
    expect(ws.store.table('project').count()).toBe(4);
    expect(loadedDemo(ws.store, build, TODAY).filter((target) => target.entity === 'project')).toHaveLength(4);
    const depth = undoDepth(ws);
    const removed = removeDemo(ws.store, build, TODAY, { label: 'Remove demo' });
    expect(removed.ok, JSON.stringify(removed)).toBe(true);
    expect(undoDepth(ws)).toBe(depth + 1);
    expect(['project', 'part', 'supplier', 'transition', 'sourcing', 'employee', 'activity'].map((entity) => count(ws, entity))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(removeDemo(ws.store, build, TODAY, { label: 'Remove demo' })).toMatchObject({ ok: false, refusal: { code: 'DEMO_ABSENT' } });
    ws.store.undo();
    expect(ws.store.table('project').count()).toBe(4);
  });

  it('F-APP-04 the generic pack loads and removes its own demonstration through the same use cases', async () => {
    const ws = await workspaceOf(GENERIC_PACK);
    expect(loadDemo(ws.store, demoRecords, TODAY, { label: 'Demo' }).ok).toBe(true);
    expect(ws.store.table('project').count()).toBe(1);
    const removed = removeDemo(ws.store, demoRecords, TODAY, { label: 'Remove' });
    expect(removed.ok, JSON.stringify(removed)).toBe(true);
    expect(ws.store.table('project').count()).toBe(0);
    expect(ws.store.table('workItem').count()).toBe(0);
  });
});

describe('reset of the workspace data (Set_Maintenance.ResetWorkbookData)', () => {
  it('F-APP-20 R-APP-51 R-APP-52 keeping the reference lists: the work data is erased, the Gantt and Budget settings forgotten, one gesture', async () => {
    const ws = await workspaceOf(trackerPack);
    loadDemo(ws.store, demoBuilder(ws.store, trackerDemo), TODAY, { label: 'Demo' });
    expect(ws.settings.set('Tracker_GanttScope', ws.settings.def('Tracker_GanttScope')?.options ? 'PROJECT' : 'PROJECT').ok).toBe(true);
    const stages = ws.store.table('stage').count();
    const types = ws.store.table('activityType').count();
    const plan = previewReset({ services: ws, restore: false, options: trackerReset });
    expect(plan.restored).toEqual([]);
    expect(plan.emptied).toEqual(expect.arrayContaining(['project', 'part', 'supplier', 'transition', 'sourcing', 'activity', 'task', 'purchaseOrder', 'poLine', 'employee', 'assignment', 'budgetEntry', 'eceEntry']));
    expect(plan.emptied).not.toEqual(expect.arrayContaining(['stage']));
    const depth = undoDepth(ws);
    const done = resetWorkspace({ services: ws, restore: false, options: trackerReset, gesture: { label: 'Reset Workbook Data' } });
    expect(done.ok, JSON.stringify(done)).toBe(true);
    if (!done.ok) return;
    expect(done.value.erased).toBeGreaterThan(20);
    expect(done.value.forgotten).toBe(plan.forgotten.length);
    expect(done.value.restored).toBe(0);
    for (const entity of plan.emptied) expect(count(ws, entity), entity).toBe(0);
    expect([ws.store.table('stage').count(), ws.store.table('activityType').count()]).toEqual([stages, types]);
    expect(undoDepth(ws)).toBe(depth + 1);
    expect(checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
    // Undo brings everything back: the reset is one gesture.
    expect(ws.store.undo().ok).toBe(true);
    expect(ws.store.table('project').count()).toBe(2);
    expect(ws.store.table('sourcing').count()).toBe(8);
  });

  it('F-APP-20 R-APP-51 R-APP-52 restoring the reference lists: what the team added goes, the delivered values come back', async () => {
    const ws = await workspaceOf(trackerPack);
    const { store } = ws;
    const delivered = { stage: store.table('stage').count(), activityType: store.table('activityType').count(), role: store.table('role').count(), currency: store.table('currency').count() };
    const first = store.table('stage').all()[0]!;
    store.tx({ label: 'edit' }, (w) => void w.update('stage', first.id, { name: 'Renamed by the team' }));
    loadDemo(store, demoBuilder(store, trackerDemo), TODAY, { label: 'Demo' });
    const done = resetWorkspace({ services: ws, restore: true, options: trackerReset, gesture: { label: 'Reset Workbook Data' } });
    expect(done.ok, JSON.stringify(done)).toBe(true);
    if (!done.ok) return;
    expect(done.value.plan.restored).toEqual(expect.arrayContaining(['stage', 'activityType', 'role', 'currency']));
    expect({ stage: store.table('stage').count(), activityType: store.table('activityType').count(), role: store.table('role').count(), currency: store.table('currency').count() }).toEqual(delivered);
    expect((store.table('stage').get(first.id) as unknown as { name: string }).name).not.toBe('Renamed by the team');
    expect(store.table('project').count()).toBe(0);
    expect(checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
  });

  it('R-APP-51 (Set_Rules.REFERENCE_TABLES tb_value_lists) RESTORE gives the value lists their delivered values back; KEEP leaves them as the team made them', async () => {
    const tampered = async () => {
      const ws = await workspaceOf(trackerPack);
      const list = trackerPack.lists.find((def) => def.values.length > 2)!;
      const delivered = ws.lists.values(list.id).map((value) => [value.value, value.label ?? null, value.active]);
      const [first] = list.values;
      expect(ws.lists.addValue(list.id, 'ADDED BY THE TEAM').ok).toBe(true);
      expect(ws.lists.setActive(list.id, first!.value, false).ok).toBe(true);
      expect(ws.lists.values(list.id).map((value) => [value.value, value.label ?? null, value.active])).not.toEqual(delivered);
      return { ws, list, delivered, now: () => ws.lists.values(list.id).map((value) => [value.value, value.label ?? null, value.active]) };
    };
    const kept = await tampered();
    const keep = resetWorkspace({ services: kept.ws, restore: false, options: trackerReset, gesture: { label: 'Reset Workbook Data' } });
    expect(keep.ok && keep.value.listValues).toBe(0);
    expect(kept.now().some(([value]) => value === 'ADDED BY THE TEAM')).toBe(true);
    const back = await tampered();
    const depth = undoDepth(back.ws);
    const restore = resetWorkspace({ services: back.ws, restore: true, options: trackerReset, gesture: { label: 'Reset Workbook Data' } });
    expect(restore.ok, JSON.stringify(restore)).toBe(true);
    expect(restore.ok && restore.value.listValues).toBeGreaterThan(0);
    expect(back.now()).toEqual(back.delivered);
    expect(checkWorkspace(back.ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
    // One gesture: one undo gives the lists of the team back.
    expect(undoDepth(back.ws)).toBe(depth + 1);
    expect(back.ws.store.undo().ok).toBe(true);
    expect(back.now().some(([value]) => value === 'ADDED BY THE TEAM')).toBe(true);
  });

  it('F-APP-20 R-APP-51 the generic pack: tasks, phases and projects are erased, the people and the templates stay', async () => {
    const ws = await workspaceOf(GENERIC_PACK);
    loadDemo(ws.store, demoRecords, TODAY, { label: 'Demo' });
    const templates = ws.store.table('phaseTemplate').count();
    const done = resetWorkspace({ services: ws, restore: false, gesture: { label: 'Reset' } });
    expect(done.ok, JSON.stringify(done)).toBe(true);
    expect(['project', 'workItem', 'phase', 'gate'].map((entity) => count(ws, entity))).toEqual([0, 0, 0, 0]);
    expect(ws.store.table('phaseTemplate').count()).toBe(templates);
  });

  it('R-APP-51 the tables are emptied children first, so that no row is left citing nothing', async () => {
    const ws = await workspaceOf(trackerPack);
    const order = emptyingOrder(ws.store, ['project', 'transition', 'sourcing', 'activity']);
    expect(order.indexOf('sourcing')).toBeLessThan(order.indexOf('transition'));
    expect(order.indexOf('transition')).toBeLessThan(order.indexOf('project'));
    expect(order.indexOf('activity')).toBeLessThan(order.indexOf('project'));
  });
});
