// The draft of the baseline the demonstration takes (Set_Demo.CreateDemo,
// V-223; F-APP-04): the baseline of a demonstration project is a snapshot of
// its forecast, taken as a draft and left to approve — never typed.
import { describe, expect, it } from 'vitest';
import { DEMO_DRAFT_STEP, demoDrafts } from '../../../src/application/budget-versions/demo';
import { versionList } from '../../../src/application/budget-versions/compare';
import { demoBuilder, loadDemoRecords, loadDemoWithSteps, loadedDemo, removeDemo } from '../../../src/application/maintenance/demo';
import type { DemoDef } from '../../../src/domain/maintenance/demo';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { TODAY, undoDepth, workspaceOf } from '../maintenance/support';

const trackerDemo = trackerPack.features.demo as DemoDef;

describe('F-APP-04 the Demo Workbook takes the baseline of its projects from the forecast, as a draft', () => {
  it('the pack asks for the step; the load and its drafts are ONE gesture, said in the words of the Tracker', async () => {
    expect(trackerDemo.steps).toEqual([DEMO_DRAFT_STEP]);
    const ws = await workspaceOf(trackerPack);
    const build = demoBuilder(ws.store, trackerDemo);
    const depth = undoDepth(ws);
    const loaded = loadDemoWithSteps(ws.store, build, TODAY, { label: 'Demo Workbook' }, (records) => demoDrafts(ws, records));
    expect(loaded.ok, JSON.stringify(loaded)).toBe(true);
    const lines = loaded.ok ? loaded.value.lines : [];
    expect(undoDepth(ws)).toBe(depth + 1);
    // Forecasted Cost 13 500 on two activities: each of their projects gets its draft, nothing is refused.
    const costed = new Set(ws.store.table('activity').all().filter((rec) => Number(rec.forecastedTotalCost) > 0).map((rec) => String(rec.project)));
    expect(costed.size).toBeGreaterThan(0);
    expect(lines).toEqual([`Baseline drafts taken from the forecast: ${costed.size} (Budget > Baseline > Apply Revision approves them).`]);
    for (const project of costed) expect(versionList(ws, project).map((version) => [version.number, version.state])).toEqual([[1, 'draft']]);
    // The draft holds the forecast to the cent; no project without a cost got a version.
    const baseline = ws.store.table('budgetEntry').all().filter((rec) => rec.entryType === 'BASELINE');
    expect(baseline.reduce((sum, rec) => sum + Number(rec.amount), 0)).toBe(2 * 1350000);
    expect(ws.store.table('baselineVersion').count()).toBe(costed.size);
    // One Undo takes the demonstration and its drafts back.
    ws.store.undo();
    expect([ws.store.table('project').count(), ws.store.table('baselineVersion').count(), ws.store.table('budgetEntry').count()]).toEqual([0, 0, 0]);
  });

  it('removing the demonstration removes its drafts with it; a pack whose demonstration asks for no step gets none', async () => {
    const ws = await workspaceOf(trackerPack);
    const build = demoBuilder(ws.store, trackerDemo);
    const loaded = loadDemoRecords(ws.store, build, TODAY, { label: 'Demo Workbook' });
    if (loaded.ok) demoDrafts(ws, loaded.value.records);
    expect(ws.store.table('baselineVersion').count()).toBeGreaterThan(0);
    expect(removeDemo(ws.store, build, TODAY, { label: 'Remove' }).ok).toBe(true);
    expect([loadedDemo(ws.store, build, TODAY).length, ws.store.table('baselineVersion').count(), ws.store.table('budgetEntry').count()]).toEqual([0, 0, 0]);
    expect((GENERIC_PACK.features?.demo as DemoDef | undefined)?.steps).toBeUndefined();
  });
});
