// The date calculation as use cases, on a Tracker workspace (two levels, a catalogue of types):
// Update Line / Update All in the three modes, the preview, one undoable gesture, the refusals.
import { describe, expect, it } from 'vitest';
import { applyPlan, previewPlan, requestForItem, runPlan, PLAN_COMMAND } from '../../../src/application/planning/plan';
import { criticalItems, itemFloats } from '../../../src/application/planning/floats';
import { ganttData, chooseGanttBaseline } from '../../../src/application/planning/gantt';
import { takeBaseline } from '../../../src/application/planning/baselines';
import { trackerFixture, type TrackerFixture } from '../work/support';

const end = (f: TrackerFixture, id: string): unknown => f.get('activity', id).forecastedCompletionDate;

/** Three steps of the project in a chain: SSRB (30 d) -> Part Number List (15 d) -> Export Review Form (15 d). */
function steps(f: TrackerFixture, first: string | null = '2027-02-01') {
  const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: first });
  const list = f.activity({ type: 'INIT_PN_LIST' });
  const erf = f.activity({ type: 'INIT_ERF', forecastedCompletionDate: '2027-01-20' });
  return { ssrb, list, erf };
}

/** The supplier kick-off of the project, then on each PN Level the CR (20 d), then the project's CRAM approval (30 d). */
function twoLevels(f: TrackerFixture) {
  const kickoff = f.activity({ type: 'GB_SUPPLIER_KICKOFF', forecastedCompletionDate: '2027-03-01' });
  const cr1 = f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x1.id });
  const cr2 = f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x2.id, leadTime: 35 });
  const cram = f.activity({ type: 'LAUNCH_CRAM_CR_APPRO' });
  return { kickoff, cr1, cr2, cram };
}

describe('Update Line (F-PLN-01..03, F-PLN-07)', () => {
  it('F-PLN-01 R-PLN-13 R-PLN-18 previews From Selected Date: the anchor kept, each date old -> new, nothing written', async () => {
    const f = await trackerFixture();
    const { ssrb, list, erf } = steps(f);
    const preview = previewPlan(f.ws, requestForItem(f.ws, ssrb.id, 'line', 'selected')!);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.value.anchor).toBe('Anchor: SSRB Sourcing Strategy of P-100 on 2027-02-01 (kept).');
    expect(preview.value.rows.map((row) => [row.itemId, row.type, row.oldDate, row.newDate, row.shift])).toEqual([
      [list.id, 'Part Number List', null, '2027-02-16', null],
      [erf.id, 'Export Review Form', '2027-01-20', '2027-03-03', 42],
    ]);
    expect(preview.value.question).toBe('2 forecast date(s) will be replaced. 2 project step date(s) change; no PN Level date changes. Continue?');
    expect(end(f, list.id)).toBeFalsy();
    expect(end(f, erf.id)).toBe('2027-01-20');
  });

  it('R-PLN-20 R-PLN-22 writes the dates of a confirmed preview in one gesture, undone as one', async () => {
    const f = await trackerFixture();
    const { ssrb, list, erf } = steps(f);
    const before = f.ws.store.undoStack().length;
    const preview = previewPlan(f.ws, requestForItem(f.ws, ssrb.id, 'line', 'selected')!);
    if (!preview.ok) throw new Error(preview.refusal.message);
    const applied = applyPlan(f.ws, preview.value, 'Update Line - From Selected Date');
    expect(applied).toEqual({ ok: true, value: { written: 2 } });
    expect([end(f, ssrb.id), end(f, list.id), end(f, erf.id)]).toEqual(['2027-02-01', '2027-02-16', '2027-03-03']);
    const stack = f.ws.store.undoStack();
    expect(stack.length).toBe(before + 1);
    expect(stack[stack.length - 1]).toMatchObject({ label: 'Update Line - From Selected Date', command: PLAN_COMMAND });
    // Only the end date is written: the lead time and the status stay as they were.
    expect(f.get('activity', list.id).status).toBe(list.status);
    expect(f.ws.store.undo().ok).toBe(true);
    expect([end(f, list.id) ?? null, end(f, erf.id)]).toEqual([null, '2027-01-20']);
  });

  it('R-PLN-19 says there is nothing to update when every date already matches', async () => {
    const f = await trackerFixture();
    const { ssrb } = steps(f);
    const request = requestForItem(f.ws, ssrb.id, 'line', 'selected')!;
    expect(runPlan(f.ws, request)).toMatchObject({ ok: true, value: { written: 2 } });
    const again = previewPlan(f.ws, request);
    expect(again).toMatchObject({ ok: true, value: { rows: [], nothing: 'Every date of P-100 and its PN Levels already matches the lead times. Nothing to update.' } });
  });

  it('R-PLN-20 refuses to write a preview computed on dates that changed since (nothing is written)', async () => {
    const f = await trackerFixture();
    const { ssrb, list, erf } = steps(f);
    const preview = previewPlan(f.ws, requestForItem(f.ws, ssrb.id, 'line', 'selected')!);
    if (!preview.ok) throw new Error(preview.refusal.message);
    f.ws.store.tx({ label: 'edit' }, (w) => w.update('activity', erf.id, { forecastedCompletionDate: '2027-01-25' }));
    const applied = applyPlan(f.ws, preview.value);
    expect(applied).toMatchObject({ ok: false, refusal: { code: 'PLAN_STALE' } });
    expect(end(f, list.id)).toBeFalsy();
  });

  it('R-PLN-13 refuses From Selected Date on an item without a date, and on a line without an open item', async () => {
    const f = await trackerFixture();
    const { list } = steps(f);
    const noDate = previewPlan(f.ws, requestForItem(f.ws, list.id, 'line', 'selected')!);
    expect(noDate).toMatchObject({ ok: false, refusal: { code: 'PLAN_ANCHOR_NO_DATE' } });
    expect(previewPlan(f.ws, { scope: 'line', mode: 'first', projectId: f.project.id, lineKey: `TRANSITION:${f.x1.id}` })).toMatchObject({ ok: false });
  });

  it('F-PLN-02 R-PLN-14 dates forward From First Date: the first open dated item, kept', async () => {
    const f = await trackerFixture();
    const { ssrb, list, erf } = steps(f);
    const preview = previewPlan(f.ws, { scope: 'line', mode: 'first', projectId: f.project.id });
    if (!preview.ok) throw new Error(preview.refusal.message);
    // The earliest open date names the first date; every item follows its predecessors, a start without a dated predecessor keeps its own date.
    expect(preview.value.anchor).toContain('Forward from the first date: Export Review Form of P-100 on 2027-01-20.');
    expect(preview.value.rows.map((row) => [row.itemId, row.oldDate, row.newDate])).toEqual([[list.id, null, '2027-02-16'], [erf.id, '2027-01-20', '2027-03-03']]);
    expect(preview.value.notes).toEqual(['1 start(s) kept their own date: no dated activity precedes them.']);
    expect(preview.value.rows.some((row) => row.itemId === ssrb.id)).toBe(false);
  });

  it('F-PLN-03 R-PLN-15 lands the latest open item on the last date with From Last Date', async () => {
    const f = await trackerFixture();
    const ssrb = f.activity({ type: 'INIT_SSRB' });
    const list = f.activity({ type: 'INIT_PN_LIST' });
    const erf = f.activity({ type: 'INIT_ERF', forecastedCompletionDate: '2027-06-30' });
    const done = runPlan(f.ws, { scope: 'line', mode: 'last', projectId: f.project.id });
    expect(done).toMatchObject({ ok: true, value: { written: 2 } });
    expect([end(f, ssrb.id), end(f, list.id), end(f, erf.id)]).toEqual(['2027-05-31', '2027-06-15', '2027-06-30']);
  });

  it('R-PLN-12 R-PLN-09 couples the two levels: the lines follow the project step, the next project step waits for the latest line', async () => {
    const f = await trackerFixture();
    const { kickoff, cr1, cr2, cram } = twoLevels(f);
    const preview = previewPlan(f.ws, requestForItem(f.ws, kickoff.id, 'line', 'selected')!);
    if (!preview.ok) throw new Error(preview.refusal.message);
    expect(preview.value.counts).toEqual({ upper: 1, lower: 2, lines: 2, projects: 1 });
    expect(preview.value.question).toBe('3 forecast date(s) will be replaced. Both levels change: 1 project step date(s) and 2 date(s) in 2 PN Level(s). Continue?');
    expect(applyPlan(f.ws, preview.value).ok).toBe(true);
    // 2027-03-01 + 20 d and + 35 d (own lead time); the approval of the project follows the later one: + 30 d.
    expect([end(f, cr1.id), end(f, cr2.id), end(f, cram.id)]).toEqual(['2027-03-21', '2027-04-05', '2027-05-05']);
    expect(preview.value.rows.find((row) => row.itemId === cr1.id)).toMatchObject({ line: 'P-100 / 0332417130', upper: false });
  });

  it('R-PLN-08 a completed item is held on its completion date, what follows starts from it', async () => {
    const f = await trackerFixture();
    const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01', status: 'COMPLETED', completedOn: '2027-02-10' });
    const list = f.activity({ type: 'INIT_PN_LIST' });
    const done = runPlan(f.ws, requestForItem(f.ws, ssrb.id, 'line', 'selected')!);
    expect(done).toMatchObject({ ok: true, value: { written: 1 } });
    expect(done.ok && done.value.preview.anchor).toBe('Start: SSRB Sourcing Strategy of P-100, completed on 2027-02-10 (kept).');
    expect([end(f, ssrb.id), end(f, list.id)]).toEqual(['2027-02-01', '2027-02-25']);
  });

  it('R-PLN-05 refuses a line whose item has no lead time, its own or the default of its type', async () => {
    const f = await trackerFixture();
    const { ssrb, list } = steps(f);
    // R-SCH-87: a new activity COPIES the default of its type; this one holds no lead time of its own (emptied), and its type none either.
    f.ws.store.tx({ label: 'edit' }, (w) => { w.update('activity', list.id, { leadTime: null }); w.update('activityType', 'INIT_PN_LIST', { defaultLeadTime: null }); });
    const refused = previewPlan(f.ws, requestForItem(f.ws, ssrb.id, 'line', 'selected')!);
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'PLAN_LEAD_NO_DEFAULT', message: "'Part Number List' has no lead time, and its activity type has no Default Lead Time." } });
  });
});

describe('Update All (F-PLN-04..06)', () => {
  it('F-PLN-05 R-PLN-17 calculates every project from its first date and lists those without a date to start from', async () => {
    const f = await trackerFixture();
    const { list } = steps(f);
    const other = f.ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { number: 'P-200', name: 'Beta' });
      w.insert('activity', { project: project.id, type: 'INIT_SSRB' });
      return project.id;
    });
    const preview = previewPlan(f.ws, { scope: 'all', mode: 'first' });
    if (!preview.ok) throw new Error(preview.refusal.message);
    expect(preview.value.rows.some((row) => row.itemId === list.id)).toBe(true);
    expect(preview.value.rows.every((row) => row.projectId === f.project.id)).toBe(true);
    expect(preview.value.skips).toEqual([{ label: 'P-200', text: 'no dated activity and no Project Start Date.', kind: 'noDate' }]);
    expect(preview.value.question).toContain('Across 1 project(s).');
    expect(other).toBeTruthy();
  });

  it('F-PLN-04 F-PLN-09 runs Update All from a selected type in one gesture for every project', async () => {
    const f = await trackerFixture();
    const { ssrb, list } = steps(f);
    const before = f.ws.store.undoStack().length;
    const done = runPlan(f.ws, { ...requestForItem(f.ws, ssrb.id, 'all', 'selected')!, projectId: undefined, lineKey: undefined });
    expect(done.ok).toBe(true);
    expect(end(f, list.id)).toBe('2027-02-16');
    expect(f.ws.store.undoStack().length).toBe(before + 1);
  });
});

describe('float, critical path and what the Gantt reads (F-PLN-08)', () => {
  it('R-PLN-24 C-PLN-15 gives each open dated item its float; none of float is critical', async () => {
    const f = await trackerFixture();
    const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
    const list = f.activity({ type: 'INIT_PN_LIST', forecastedCompletionDate: '2027-02-16' });
    const erf = f.activity({ type: 'INIT_ERF', forecastedCompletionDate: '2027-03-13' });
    const floats = itemFloats(f.ws, f.project.id);
    // The Export Review Form needs 15 days after 2027-02-16 and ends 25 days after: 10 days of float before it.
    expect([floats.get(ssrb.id), floats.get(list.id), floats.get(erf.id)]).toEqual([10, 10, 0]);
    expect([...criticalItems(f.ws, f.project.id)]).toEqual([erf.id]);
    f.ws.store.tx({ label: 'edit' }, (w) => w.update('activity', erf.id, { forecastedCompletionDate: '2027-03-03' }));
    expect([...criticalItems(f.ws)].sort()).toEqual([ssrb.id, list.id, erf.id].sort());
  });

  it('R-PLN-41 R-PLN-50 R-PLN-51 gives the Gantt its bars, links, critical flags and the bars of the chosen baseline', async () => {
    const f = await trackerFixture();
    const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
    const list = f.activity({ type: 'INIT_PN_LIST', forecastedCompletionDate: '2027-02-16' });
    const taken = takeBaseline(f.ws, { projectIds: [f.project.id], name: 'Gate 2', reason: 'Approved plan', approvedBy: 'Ann Smith' });
    if (!taken.ok) throw new Error(taken.refusal.message);
    expect(chooseGanttBaseline(f.ws, f.project.id, taken.value.taken[0]!.baselineId).ok).toBe(true);
    expect(f.ws.settings.get('Tracker_GanttBaseline')).toBe(`P-100=${taken.value.taken[0]!.baselineId}`);
    f.ws.store.tx({ label: 'edit' }, (w) => w.update('activity', list.id, { forecastedCompletionDate: '2027-02-26' }));
    const data = ganttData(f.ws, { projectId: f.project.id, links: true });
    const bar = data.bars.find((candidate) => candidate.itemId === list.id)!;
    expect(bar).toMatchObject({ kind: 'bar', start: '2027-02-11', end: '2027-02-26', label: 'Part Number List', upper: true, critical: true, float: 0 });
    // The baseline bar ends on the frozen day and is as long as the current bar (15 days).
    expect(bar.baseline).toEqual({ start: '2027-02-01', end: '2027-02-16' });
    expect(data.bars.find((candidate) => candidate.itemId === ssrb.id)).toMatchObject({ start: '2027-01-02', end: '2027-02-01', float: 10, critical: false });
    expect(data.links).toContainEqual(expect.objectContaining({ from: ssrb.id, to: list.id }));
    expect(data.baselines).toEqual([{ projectId: f.project.id, label: 'Version 1 - Gate 2 (2027-01-15)', altered: false }]);
    expect(data.criticalShown).toBe(true);
  });
});

describe('Update All > From Last Date... (F-PLN-06)', () => {
  it('F-PLN-06 (Dom_Cpm, Dom_CpmLevels) every project is calculated as from its first date, then moved to end on its last open dated activity, else on its Project End Date; one gesture', async () => {
    const f = await trackerFixture();
    // P-100: the last open dated activity is the Export Review Form, on 2027-06-30.
    const ssrb = f.activity({ type: 'INIT_SSRB' });
    const list = f.activity({ type: 'INIT_PN_LIST' });
    const erf = f.activity({ type: 'INIT_ERF', forecastedCompletionDate: '2027-06-30' });
    // P-200 holds no dated activity: its chain ends on its Project End Date.
    const other = f.ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { number: 'P-200', name: 'Beta', endDate: '2027-09-30' });
      const first = w.insert('activity', { project: project.id, type: 'INIT_SSRB' });
      const second = w.insert('activity', { project: project.id, type: 'INIT_PN_LIST' });
      const third = w.insert('activity', { project: project.id, type: 'INIT_ERF' });
      return { project: project.id, ids: [first.id, second.id, third.id] };
    });
    // P-300 has neither: it is listed, and nothing of it is written.
    f.ws.store.tx({ label: 'fixture' }, (w) => { const project = w.insert('project', { number: 'P-300', name: 'Gamma' }); w.insert('activity', { project: project.id, type: 'INIT_SSRB' }); });

    const preview = previewPlan(f.ws, { scope: 'all', mode: 'last' });
    if (!preview.ok) throw new Error(preview.refusal.message);
    expect(preview.value.counts.projects).toBe(2);
    expect(preview.value.skips.map((skip) => skip.label)).toEqual(['P-300']);
    const before = f.ws.store.undoStack().length;
    expect(applyPlan(f.ws, preview.value).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    // 30 d, 15 d, 15 d: the chain is laid out forward, then moved so that its end lands on the date to reach.
    expect([end(f, ssrb.id), end(f, list.id), end(f, erf.id)]).toEqual(['2027-05-31', '2027-06-15', '2027-06-30']);
    expect(other.ids.map((id) => end(f, id))).toEqual(['2027-08-31', '2027-09-15', '2027-09-30']);
    f.ws.store.undo();
    expect([ssrb.id, list.id, ...other.ids].map((id) => end(f, id) ?? null)).toEqual([null, null, null, null, null]);
    expect(end(f, erf.id)).toBe('2027-06-30');
  });
});
