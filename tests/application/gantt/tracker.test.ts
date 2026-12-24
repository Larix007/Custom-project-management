// The Gantt chart on a Tracker workspace: its rows by level, its texts in the
// wording of the Tracker, its settings (Tracker_Gantt*), the baseline it
// shows, and the gestures of the web chart (drag, link) as single undoable
// gestures through the planning.
import { describe, expect, it } from 'vitest';
import { ganttOptions, type GanttServices } from '../../../src/application/gantt/context';
import { applyDrag, canLink, closeItem, linkItems, ownLinksOf, planDrag, unlinkItems } from '../../../src/application/gantt/edits';
import { buildGantt, type GanttModel } from '../../../src/application/gantt/model';
import { loadGanttSettings, projectOfScope, saveGanttSettings, updateGanttOptions } from '../../../src/application/gantt/settings';
import { GANTT_TEXTS } from '../../../src/application/gantt/texts';
import { createI18n } from '../../../src/application/i18n/i18n';
import { baselineVersions, takeBaseline } from '../../../src/application/planning/baselines';
import { planningOptions } from '../../../src/application/planning/context';
import { chooseGanttBaseline, ganttData } from '../../../src/application/planning/gantt';
import { requestForItem, runPlan } from '../../../src/application/planning/plan';
import { PLANNING_TEXTS } from '../../../src/application/planning/texts';
import type { LevelFlags } from '../../../src/domain/gantt/rows';
import { toSerial } from '../../../src/domain/util/dates';
import { trackerFixture, type TrackerFixture } from '../work/support';

const BASE: LevelFlags = { root: true, line: true, item: true, stages: false, markers: false, subItems: false };
const end = (f: TrackerFixture, id: string): unknown => f.get('activity', id).forecastedCompletionDate;
/** The services as the interface gives them: the texts of the chart under the labels of the pack. */
const servicesOf = (f: TrackerFixture): GanttServices => ({
  ...f.ws, i18n: createI18n({ locale: 'en', labels: () => f.ws.config.pack().labels, extra: { en: { ...PLANNING_TEXTS.en, ...GANTT_TEXTS.en }, fr: { ...PLANNING_TEXTS.fr, ...GANTT_TEXTS.fr } } }),
});
const chart = (f: TrackerFixture, levels: Partial<LevelFlags> = {}, more: { all?: boolean; showClosed?: boolean; critical?: boolean } = {}): GanttModel =>
  buildGantt(servicesOf(f), { projectId: more.all ? undefined : f.project.id, levels: { ...BASE, ...levels }, showClosed: more.showClosed === true, critical: more.critical !== false, links: true });

/** The supplier kick-off of the project, the CR of each PN Level (20 and 35 days), then the CRAM approval of the project (30 days). */
function planned(f: TrackerFixture) {
  const kickoff = f.activity({ type: 'GB_SUPPLIER_KICKOFF', forecastedCompletionDate: '2027-03-01' });
  const cr1 = f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x1.id });
  const cr2 = f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x2.id, leadTime: 35 });
  const cram = f.activity({ type: 'LAUNCH_CRAM_CR_APPRO' });
  expect(runPlan(f.ws, requestForItem(f.ws, kickoff.id, 'all', 'selected')!).ok).toBe(true);
  return { kickoff, cr1, cr2, cram };
}

describe('the chart of a Tracker project', () => {
  it('F-PLN-27, F-PLN-28, F-PLN-29, R-PLN-43 draws the project, its steps, then each part with its activities', async () => {
    const f = await trackerFixture();
    const { kickoff, cr1, cr2, cram } = planned(f);
    const model = chart(f);
    expect(model.rows.map((row) => [row.depth, row.level, row.label])).toEqual([
      [0, 'root', 'P-100 - Alpha'], [1, 'item', 'Supplier Kick-off Meeting'], [1, 'item', 'CRAM/CR Approval'],
      [1, 'line', '0332417130'], [2, 'item', 'CR / CRAM Created'], [1, 'line', '0332417131'], [2, 'item', 'CR / CRAM Created'],
    ]);
    const row = (id: string) => model.rows.find((candidate) => candidate.itemId === id)!;
    // R-PLN-41: a bar from the end minus the lead time to the end.
    expect(row(cr2.id)).toMatchObject({ kind: 'bar', state: 'normal', start: toSerial('2027-03-01'), end: toSerial('2027-04-05'), line: '0332417131', status: 'OPEN', upper: false });
    expect(row(kickoff.id)).toMatchObject({ upper: true, line: '' });
    expect(row(cr1.id).end).toBe(toSerial('2027-03-21'));
    // R-PLN-48: the project sums everything up; a part its own activities.
    expect(model.rows[0]).toMatchObject({ state: 'rollup', start: row(kickoff.id).start, end: row(cram.id).end });
    expect(model.rows[5]).toMatchObject({ start: row(cr2.id).start, end: row(cr2.id).end });
    expect(model.extent).toEqual({ start: row(kickoff.id).start, end: toSerial('2027-05-05') });
    expect(model.available).toEqual({ root: true, line: true, item: true, stages: true, markers: true, subItems: true });
    expect([model.itemEntity, model.subEntity, model.rootEntity]).toEqual(['activity', 'task', 'project']);
  });

  it('F-PLN-34, R-PLN-53 writes the information line and the legend in the words of the Tracker', async () => {
    const f = await trackerFixture();
    planned(f);
    f.activity({ type: 'INIT_SSRB' });
    const model = chart(f);
    expect(model.info('week')).toMatch(/^Scope: P-100 - Alpha {2}\| {2}Weekly {2}\| {2}Closed activities hidden {2}\| {2}5 activities, 1 without an end date \(no bar\) {2}\| {2}As of 2027-01-15, generated 2027-01-15 \d\d:\d\d$/);
    expect(model.info('quarter')).toContain('Quarterly');
    expect(model.legendText).toBe('Red overdue, yellow within 14 days, blue completed, grey cancelled, \u25C6 no lead time, red line today, \u25B6 critical path');
    expect(chart(f, { markers: true }, { critical: false }).legendText).toBe("Red overdue, yellow within 14 days, blue completed, grey cancelled, \u25C6 no lead time, red line today, \u25B2 Milestone (its state's colour; orange border: required missing)");
    const all = chart(f, {}, { all: true });
    expect(all.info('week').startsWith('Scope: All projects')).toBe(true);
    const empty = buildGantt(servicesOf(f), { projectId: 'nope', levels: BASE, showClosed: false, critical: true, links: true });
    expect(empty.rows).toEqual([]);
    expect(empty.info('week')).toContain('No activity in this scope.');
  });

  it('R-PLN-42, C-PLN-34, C-PLN-35 colours an open activity by its date: overdue, near within 14 days, and follows the threshold set in the application', async () => {
    const f = await trackerFixture();
    const late = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-01-14' });
    const near = f.activity({ type: 'INIT_PN_LIST', forecastedCompletionDate: '2027-01-29' });
    const far = f.activity({ type: 'INIT_ERF', forecastedCompletionDate: '2027-01-30' });
    const done = f.activity({ type: 'GB_SUPPLIER_KICKOFF', forecastedCompletionDate: '2027-01-10', status: 'COMPLETED', completedOn: '2027-01-05' });
    const state = (model: GanttModel, id: string) => model.rows.find((row) => row.itemId === id)?.state;
    const model = chart(f, {}, { showClosed: true });
    expect([late, near, far, done].map((rec) => state(model, rec.id))).toEqual(['overdue', 'near', 'normal', 'completed']);
    // F-PLN-27: a closed activity is drawn only when the closed ones are shown, and ends on the day it was completed.
    expect(state(chart(f), done.id)).toBeUndefined();
    expect(model.rows.find((row) => row.itemId === done.id)!.end).toBe(toSerial('2027-01-05'));
    expect(updateGanttOptions(servicesOf(f), { nearDays: 15 }).ok).toBe(true);
    expect(planningOptions(f.ws).gantt.nearDays).toBe(15);
    expect(state(chart(f), far.id)).toBe('near');
  });

  it('R-PLN-45, C-PLN-38 adds the stage rows in the colours of the stages, only those that hold an activity', async () => {
    const f = await trackerFixture();
    planned(f);
    const model = chart(f, { stages: true });
    const stages = model.rows.filter((row) => row.level === 'stage');
    expect(stages.map((row) => [row.parent?.slice(0, 2), row.label])).toEqual([['p:', 'Project Launch']]);
    expect(model.legend).toEqual([{ rank: stages[0]!.stage, name: 'Project Launch', color: String(f.get('stage', 'S02').color).toLowerCase() }]);
    expect(model.stages.find((stage) => stage.rank === stages[0]!.stage)).toMatchObject({ id: 'S02', name: 'Project Launch' });
  });

  it('F-PLN-29, R-PLN-48 draws the tasks of an activity under it, by date, as marks on their date', async () => {
    const f = await trackerFixture();
    const { cr1 } = planned(f);
    f.ws.store.tx({ label: 'tasks' }, (w) => {
      w.insert('task', { activity: cr1.id, title: 'Send the file', forecastDate: '2027-03-10' });
      w.insert('task', { activity: cr1.id, title: 'Call the supplier', forecastDate: '2027-03-05' });
      w.insert('task', { activity: cr1.id, title: 'No date yet' });
    });
    const tasks = chart(f, { subItems: true }).rows.filter((row) => row.level === 'sub');
    expect(tasks.map((row) => [row.label, row.kind, row.start, row.itemId === cr1.id, row.depth])).toEqual([
      ['Call the supplier', 'milestone', toSerial('2027-03-05'), true, 3], ['Send the file', 'milestone', toSerial('2027-03-10'), true, 3], ['No date yet', 'none', 0, true, 3],
    ]);
    expect(chart(f).rows.some((row) => row.level === 'sub')).toBe(false);
  });

  it('F-PLN-30, R-PLN-49 places the milestones of the template of the project on the rows of their level, by the state of their closing activity', async () => {
    const f = await trackerFixture();
    // Gate B closes on its own activity; Initiating also requires the source selection, absent here; the transition is completed on its PN Level.
    f.activity({ type: 'LAUNCH_GATE_B', forecastedCompletionDate: '2027-01-20' });
    f.activity({ type: 'INIT_TRANSITION_REQUEST', forecastedCompletionDate: '2027-01-10' });
    f.activity({ type: 'TAKEOVER_SAPPC', transition: f.x1.id, forecastedCompletionDate: '2027-01-08', status: 'COMPLETED', completedOn: '2027-01-05' });
    f.activity({ type: 'LAUNCH_GATE_A' });
    f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x1.id, forecastedCompletionDate: '2027-03-01' });
    const model = chart(f, { markers: true });
    const marks = (level: string) => model.rows.filter((row) => row.level === level).flatMap((row) => model.markers.get(row.id) ?? []).map((mark) => [mark.name, mark.day, mark.state, mark.missing]);
    expect(marks('root')).toEqual([['Initiating', toSerial('2027-01-10'), 'late', true], ['Gate B', toSerial('2027-01-20'), 'soon', false]]);
    // Every activity of the scope counts, shown or not: the closed one places its milestone, done, on the day it was completed.
    expect(marks('line')).toEqual([['Post-Gate C - Transition Completed', toSerial('2027-01-05'), 'done', false]]);
    // The axis holds every milestone; none is placed without the level.
    expect(model.extent!.start).toBeLessThanOrEqual(toSerial('2027-01-05'));
    expect(chart(f).markers.size).toBe(0);
    expect(model.showsMarkers).toBe(true);
  });

  it('F-PLN-31, R-PLN-50 marks the critical path on the open activities, carries the floats and the links, and hides them when asked', async () => {
    const f = await trackerFixture();
    const { kickoff, cr1, cr2, cram } = planned(f);
    const model = chart(f);
    const of = (id: string) => model.rows.find((row) => row.itemId === id)!;
    // What the planning computes (its floats, its critical items) is what the rows carry.
    const bars = new Map(ganttData(f.ws, { projectId: f.project.id }).bars.map((bar) => [bar.itemId, bar]));
    for (const rec of [kickoff, cr1, cr2, cram]) expect([of(rec.id).critical, of(rec.id).float]).toEqual([bars.get(rec.id)!.critical, bars.get(rec.id)!.float]);
    expect(of(kickoff.id).float).toBeGreaterThan(0);
    expect(model.links).toContainEqual({ from: cr2.id, to: cram.id, critical: true });
    expect(model.links).toContainEqual(expect.objectContaining({ from: kickoff.id, to: cr1.id }));
    const hidden = chart(f, {}, { critical: false });
    expect(hidden.rows.some((row) => row.critical)).toBe(false);
    expect(hidden.showsCritical).toBe(false);
  });

  it('F-PLN-32, R-PLN-51 shows the baseline chosen for a project under its bars, notes it, and says when the version is gone', async () => {
    const f = await trackerFixture();
    const { cr1 } = planned(f);
    expect(chart(f).baselineNote).toBe('');
    expect(takeBaseline(f.ws, { projectIds: [f.project.id], name: 'Kick-off plan', reason: 'Start', approvedBy: 'Ana' }).ok).toBe(true);
    const version = baselineVersions(f.ws, f.project.id)[0]!;
    expect(chooseGanttBaseline(f.ws, f.project.id, version.id).ok).toBe(true);
    expect(f.ws.settings.get('Tracker_GanttBaseline')).toBe(`P-100=${version.id}`);
    f.ws.store.tx({ label: 'slip' }, (w) => w.update('activity', cr1.id, { forecastedCompletionDate: '2027-04-10' }));
    const model = chart(f);
    const row = model.rows.find((candidate) => candidate.itemId === cr1.id)!;
    expect(row.baseline!.end).toBe(toSerial('2027-03-21'));
    expect(row.end).toBe(toSerial('2027-04-10'));
    expect(model.rows[0]!.baseline).not.toBeNull();
    expect(model.baselineNote).toBe(`Baseline (dark line under the bars): P-100 ${version.label}`);
    expect(model.baselineWarning).toBe(false);
    // (none) removes the line.
    expect(chooseGanttBaseline(f.ws, f.project.id, '').ok).toBe(true);
    expect(chart(f).rows.some((candidate) => candidate.baseline !== null)).toBe(false);
    // A choice whose version no longer exists is said.
    f.ws.settings.set('Tracker_GanttBaseline', 'P-100=BL-GONE');
    const gone = chart(f);
    expect(gone.baselineNote).toBe('Baseline (dark line under the bars): P-100 the chosen version no longer exists');
    expect(gone.baselineWarning).toBe(true);
  });
});

describe('the Gantt Chart view of the Tracker', () => {
  it('F-PLN-23, C-PLN-43 is a view of the project named "Gantt Chart", drawn at once with the defaults of the pack and the columns of the sheet', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    expect(f.ws.config.pack().views.filter((view) => view.kind === 'gantt')).toMatchObject([{ id: 'gantt', label: 'Gantt Chart', scope: 'project' }]);
    // Never configured: no question is asked, the chart is built on the defaults (weekly, project + part + activity, closed hidden).
    planned(f);
    expect(loadGanttSettings(services).configured).toBe(false);
    expect(chart(f).rows.length).toBe(7);
    // The columns of the sheet with its headers; Item comes first, it carries the tree of the rows.
    const options = ganttOptions(services);
    expect(options.columns.map((id) => services.i18n.t(`gantt.col.${id}`))).toEqual(['Item', 'Project', 'Part', 'Stage', 'Status', 'Start', 'End']);
    expect(services.i18n.t('gantt.title')).toBe('Gantt Chart');
  });

  it('F-PLN-24 needs no Refresh: read again after a change, the chart shows it, with the settings as saved', async () => {
    const f = await trackerFixture();
    const { cr1 } = planned(f);
    const before = chart(f).rows.find((row) => row.itemId === cr1.id)!;
    f.ws.store.tx({ label: 'edit' }, (w) => w.update('activity', cr1.id, { forecastedCompletionDate: '2027-06-01', leadTime: 10 }));
    const after = chart(f).rows.find((row) => row.itemId === cr1.id)!;
    expect([before.end, after.end, after.start]).toEqual([toSerial('2027-03-21'), toSerial('2027-06-01'), toSerial('2027-05-22')]);
    expect(chart(f).extent!.end).toBe(toSerial('2027-06-01'));
    // An activity deleted leaves the chart; nothing is kept from the previous drawing.
    f.ws.store.tx({ label: 'delete' }, (w) => w.softDelete('activity', [cr1.id]));
    expect(chart(f).rows.some((row) => row.itemId === cr1.id)).toBe(false);
  });
});

describe('the settings of the chart (Tracker_Gantt*)', () => {
  it('R-PLN-52, C-PLN-29..33 reads the defaults of a tracker never set up, then what Gantt Settings saved, in ONE gesture', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    expect(ganttOptions(services).settings).toEqual({ scope: 'Tracker_GanttScope', scale: 'Tracker_GanttScale', showClosed: 'Tracker_GanttShowClosed', levels: 'Tracker_GanttLevels', critical: 'Tracker_GanttCriticalPath' });
    expect(loadGanttSettings(services)).toMatchObject({ configured: false, all: false, scale: 'week', showClosed: false, critical: true, levels: BASE });
    const before = f.ws.store.undoStack().length;
    const saved = saveGanttSettings(services, { all: true, scale: 'quarter', showClosed: true, critical: false, levels: { ...BASE, line: false, stages: true, subItems: true } });
    expect(saved.ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(['Scope', 'Scale', 'ShowClosed', 'Levels', 'CriticalPath'].map((key) => f.ws.settings.get(`Tracker_Gantt${key}`))).toEqual(['*ALL*', 'QUARTERS', true, ['PROJECT', 'ACTIVITY', 'STAGES', 'TASKS'], 'HIDDEN']);
    expect(loadGanttSettings(services)).toMatchObject({ configured: true, all: true, scale: 'quarter', showClosed: true, critical: false, levels: { root: true, line: false, item: true, stages: true, markers: false, subItems: true } });
    expect(f.ws.store.undo().ok).toBe(true);
    expect(loadGanttSettings(services)).toMatchObject({ configured: false, scale: 'week', critical: true });
    // Nothing changed: nothing written.
    expect(saveGanttSettings(services, { showClosed: false }).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before);
  });

  it('F-PLN-25, F-PLN-26 refuses settings without a level of rows, and scopes the chart to one project by its number or to all', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    expect(saveGanttSettings(services, { levels: { ...BASE, root: false, line: false, item: false, stages: true } })).toMatchObject({ ok: false, refusal: { code: 'GANTT_LEVELS' } });
    expect(saveGanttSettings(services, { all: false, projectId: f.project.id }).ok).toBe(true);
    expect(f.ws.settings.get('Tracker_GanttScope')).toBe('P-100');
    expect(loadGanttSettings(services)).toMatchObject({ configured: true, all: false, scopeText: 'P-100' });
    expect(projectOfScope(services, 'p-100')).toBe(f.project.id);
    expect(projectOfScope(services, 'P-999')).toBeUndefined();
    const refused = saveGanttSettings(services, { all: false, projectId: 'gone' });
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'GANTT_SCOPE_PROJECT' } });
    expect(!refused.ok && services.i18n.t(`refusal.${refused.refusal.code}`, refused.refusal.params)).toBe('The project gone is not in the project list: it cannot be the scope of the chart.');
    expect(saveGanttSettings(services, { all: true }).ok).toBe(true);
    expect(loadGanttSettings(services).all).toBe(true);
  });

  it('C-PLN-36..40 edits the colours, the symbols and the thresholds in the application: one gesture, refused whole on a bad value', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    expect(updateGanttOptions(services, { colors: { today: 'red' } })).toMatchObject({ ok: false, refusal: { code: 'GANTT_OPTION' } });
    expect(updateGanttOptions(services, { symbols: { milestone: '' } })).toMatchObject({ ok: false, refusal: { code: 'GANTT_OPTION' } });
    expect(updateGanttOptions(services, { soonDays: -1 })).toMatchObject({ ok: false, refusal: { code: 'GANTT_OPTION' } });
    expect(updateGanttOptions(services, { nearDays: 1.5 })).toMatchObject({ ok: false, refusal: { code: 'GANTT_OPTION' } });
    const before = f.ws.store.undoStack().length;
    const saved = updateGanttOptions(services, { colors: { today: '#00AA00', states: { overdue: { fill: '#ff0000', text: '#ffffff' } }, markers: { late: '#aa0000' } }, symbols: { milestone: 'M' }, soonDays: 10, nearDays: 21 });
    expect(saved.ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    const options = ganttOptions(services);
    expect([options.colors.today, options.colors.states.overdue.fill, options.colors.states.near.fill, options.colors.markers.late, options.colors.markers.done]).toEqual(['#00aa00', '#ff0000', '#ffffcc', '#aa0000', '#1e5631']);
    expect([options.symbols.milestone, options.symbols.critical, options.markers.soonDays, planningOptions(f.ws).gantt.nearDays]).toEqual(['M', '\u25B6', 10, 21]);
    // What the pack names is kept: only the options edited are overridden.
    expect(options.settings.scope).toBe('Tracker_GanttScope');
    expect(planningOptions(f.ws).gantt.baselineSetting).toBe('Tracker_GanttBaseline');
    expect(f.ws.store.undo().ok).toBe(true);
    expect([ganttOptions(services).colors.today, planningOptions(f.ws).gantt.nearDays]).toEqual(['#9e0000', 14]);
  });
});

describe('gestures on the bars', () => {
  it('F-PLN-36 moves a bar through the planning: the new date, the dates that follow in a preview, ONE gesture undone as one', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    const { kickoff, cr1, cr2, cram } = planned(f);
    const plan = planDrag(services, kickoff.id, 'move', 7);
    expect(plan).toMatchObject({ ok: true, value: {
      kind: 'move', patch: { forecastedCompletionDate: '2027-03-08' }, from: { start: '2027-02-14', end: '2027-03-01' }, to: { start: '2027-02-21', end: '2027-03-08' }, note: '',
    } });
    if (!plan.ok) return;
    expect(plan.value.downstream.map((row) => [row.itemId, row.line, row.oldDate, row.newDate, row.shift]).sort()).toEqual([
      [cram.id, '', '2027-05-05', '2027-05-12', 7], [cr1.id, 'P-100 / 0332417130', '2027-03-21', '2027-03-28', 7], [cr2.id, 'P-100 / 0332417131', '2027-04-05', '2027-04-12', 7],
    ].sort());
    // Nothing is written by the preview.
    expect(end(f, kickoff.id)).toBe('2027-03-01');
    const before = f.ws.store.undoStack().length;
    expect(applyDrag(services, plan.value, true)).toEqual({ ok: true, value: { written: 4 } });
    expect([kickoff, cr1, cr2, cram].map((rec) => end(f, rec.id))).toEqual(['2027-03-08', '2027-03-28', '2027-04-12', '2027-05-12']);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.ws.store.undo().ok).toBe(true);
    expect([kickoff, cr1, cr2, cram].map((rec) => end(f, rec.id))).toEqual(['2027-03-01', '2027-03-21', '2027-04-05', '2027-05-05']);
    // Without the cascade the item alone moves.
    expect(applyDrag(services, plan.value, false)).toEqual({ ok: true, value: { written: 1 } });
    expect([end(f, kickoff.id), end(f, cr1.id)]).toEqual(['2027-03-08', '2027-03-21']);
    // The plan is stale once a date changed: refused whole.
    expect(applyDrag(services, plan.value, true)).toMatchObject({ ok: false });
  });

  it('F-PLN-36 resizes a bar: its start changes its lead time, its end moves the date and keeps the start', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    const { cr2, cram } = planned(f);
    const start = planDrag(services, cr2.id, 'start', -5);
    expect(start).toMatchObject({ ok: true, value: { patch: { leadTime: 40 }, from: { start: '2027-03-01', end: '2027-04-05' }, to: { start: '2027-02-24', end: '2027-04-05' } } });
    const stretched = planDrag(services, cr2.id, 'end', 3);
    expect(stretched).toMatchObject({ ok: true, value: { patch: { leadTime: 38, forecastedCompletionDate: '2027-04-08' }, to: { start: '2027-03-01', end: '2027-04-08' } } });
    expect(stretched.ok && stretched.value.downstream.map((row) => [row.itemId, row.newDate])).toEqual([[cram.id, '2027-05-08']]);
    // A start dragged past the end stops on it: a bar of no duration.
    expect(planDrag(services, cr2.id, 'start', 400)).toMatchObject({ ok: true, value: { patch: { leadTime: 0 }, to: { start: '2027-04-05', end: '2027-04-05' } } });
    expect(start.ok && applyDrag(services, start.value, false).ok).toBe(true);
    expect(f.get('activity', cr2.id).leadTime).toBe(40);
  });

  it('F-PLN-36 writes nothing in a read-only workspace: a move, a link or a setting is refused whole, the chart still draws', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    const { kickoff, cram } = planned(f);
    const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
    const plan = planDrag(services, kickoff.id, 'move', 7);
    f.ws.store.setReadOnly('opened from an archive');
    const before = f.ws.store.undoStack().length;
    expect(plan.ok && applyDrag(services, plan.value, true)).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    expect(linkItems(services, ssrb.id, cram.id)).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    expect(closeItem(services, kickoff.id)).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    expect(saveGanttSettings(services, { showClosed: true })).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    expect([end(f, kickoff.id), f.ws.store.undoStack().length]).toEqual(['2027-03-01', before]);
    expect(chart(f).rows.length).toBe(8);
  });

  it('F-PLN-36 refuses to move a closed activity or one without a date, in the words of the Tracker', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    const undated = f.activity({ type: 'INIT_SSRB' });
    const done = f.activity({ type: 'INIT_PN_LIST', forecastedCompletionDate: '2027-01-10', status: 'COMPLETED', completedOn: '2027-01-05' });
    const say = (result: { ok: boolean; refusal?: { code: string } }): string => (result.ok ? '' : services.i18n.t(`refusal.${result.refusal!.code}`));
    expect(say(planDrag(services, undated.id, 'move', 1))).toBe('This activity has no Forecasted Completion Date: give it one in its form first.');
    expect(say(planDrag(services, done.id, 'move', 1))).toBe('A closed activity is not moved on the Gantt chart: reopen it first.');
    expect(say(planDrag(services, 'nope', 'move', 1))).toBe('This activity no longer exists.');
  });

  it('links two activities by dragging: an own predecessor of the second, refused when it exists or would loop; removed the same way', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    const { kickoff, cr1, cram } = planned(f);
    const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
    expect(canLink(services)).toBe(true);
    expect(linkItems(services, kickoff.id, kickoff.id)).toMatchObject({ ok: false, refusal: { code: 'GANTT_SAME_ITEM' } });
    expect(linkItems(services, cr1.id, cram.id)).toMatchObject({ ok: false, refusal: { code: 'GANTT_LINK_EXISTS' } });
    // The first step of the catalogue cannot follow the last one: the rule of the own predecessors says the loop.
    expect(linkItems(services, cram.id, ssrb.id)).toMatchObject({ ok: false, refusal: { code: 'WORK_OWN_PREDECESSOR_LOOP' } });
    const before = f.ws.store.undoStack().length;
    expect(linkItems(services, ssrb.id, cram.id).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    // The links it followed by its type are kept beside the new one.
    expect(f.get('activity', cram.id).predecessors).toEqual(expect.arrayContaining(['INIT_SSRB', 'LAUNCH_LINK_CR']));
    expect(ownLinksOf(services, cram.id).map((link) => link.fromId)).toContain(ssrb.id);
    expect(chart(f).links).toContainEqual(expect.objectContaining({ from: ssrb.id, to: cram.id }));
    expect(chart(f).links).toContainEqual(expect.objectContaining({ from: cr1.id, to: cram.id }));
    expect(unlinkItems(services, ssrb.id, cram.id).ok).toBe(true);
    expect(ownLinksOf(services, cram.id).map((link) => link.fromId)).not.toContain(ssrb.id);
    expect(unlinkItems(services, ssrb.id, cram.id)).toMatchObject({ ok: false, refusal: { code: 'GANTT_LINK_ABSENT' } });
    void kickoff;
  });

  it('F-PLN-35 closes an activity from its row: one gesture, the bar leaves the chart of the open activities', async () => {
    const f = await trackerFixture();
    const services = servicesOf(f);
    const { kickoff } = planned(f);
    const before = f.ws.store.undoStack().length;
    expect(closeItem(services, kickoff.id).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(chart(f).rows.some((row) => row.itemId === kickoff.id)).toBe(false);
    expect(chart(f, {}, { showClosed: true }).rows.find((row) => row.itemId === kickoff.id)).toMatchObject({ closed: true, state: 'completed' });
    expect(closeItem(services, 'nope')).toMatchObject({ ok: false, refusal: { code: 'GANTT_NO_ITEM' } });
  });
});
