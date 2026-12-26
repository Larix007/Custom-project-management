// The setup guide on a real workspace: its facts computed from the data, what
// is kept (answers, steps set aside, "not now"), the quick creation of the
// lines of a project, the suppliers of several lines, the lead times and the
// start date — each write ONE gesture, with the rules of the kernel.
import { describe, expect, it } from 'vitest';
import { factsOf, guideOf, guideProgress, guideState, metricRecords, setGuideState } from '../../../src/application/guide/context';
import { projectDates, setLeadTimes, setStartDate } from '../../../src/application/guide/dates';
import { createLines, freeSubjects, isClosedLine, plannedLines, type LineOptions } from '../../../src/application/guide/lines';
import { leavesOut, ROLE_ROWS, roleKey, sameRole, setSuppliers, supplierTargets } from '../../../src/application/guide/suppliers';
import { createI18n } from '../../../src/application/i18n/i18n';
import { GUIDE_TEXTS } from '../../../src/application/guide/texts';
import { createRecord } from '../../../src/application/records/actions';
import { emptyText, firstStep, nextStep, sentences, stepOf } from '../../../src/domain/guide/model';
import { genericFixture, trackerFixture } from '../work/support';

const lineOptions = (ws: { config: { feature<T>(name: string): T | undefined } }): LineOptions => (ws.config.feature<{ lines: LineOptions }>('guide')!).lines;

describe('the guide reads the workspace (R-CFG-36, R-CFG-44)', () => {
  it('opens on Source once the tracker holds a project, and counts what the Ready page speaks of (R-CFG-44)', async () => {
    const { ws, x1, activity, partTypes } = await trackerFixture();
    const guide = guideOf(ws)!;
    activity({ transition: x1.id, type: partTypes[0]!.id, forecastedCompletionDate: '2027-03-01' });
    const facts = factsOf(ws, guide);
    expect(firstStep(guide, facts)).toBe('source');
    expect(facts.metrics).toMatchObject({ projects: 1, parts: 2, levels: 2, activities: 1, dated: 1, missing: 0, untypedServed: 1, untypedWaiting: 1, noSupplierLevels: 2, bareProjects: 0, noEceProjects: 1, undatedProjects: 0 });
    expect(metricRecords(ws, guide, 'untypedServed')).toEqual([x1.id]);
    expect(sentences(stepOf(guide, 'ready')!.summary, facts)).toEqual([
      'Your tracker holds 1 project(s), 2 PN Level(s) and 1 activity(ies): 1 dated, 0 Missing.',
      // Dom_GuideDates.ReadyText, drawn under the summary by Set_GuideDates.AddReadyStep.
      'Everything is in the Schedule. From here you work there: update a status, enter a date, add a comment.',
    ]);
    expect(facts.answers).toEqual({ source: 'MANUAL' });
  });

  it('keeps the answer, the steps set aside and "not now" in the workspace, each as an undoable gesture (F-CFG-39, R-CFG-37)', async () => {
    const { ws } = await trackerFixture();
    const guide = guideOf(ws)!;
    expect(guideState(ws)).toEqual({ answers: {}, skipped: [], later: false });
    expect(setGuideState(ws, { answers: { source: 'WATS' } }, { label: 'Guide: answer' }).ok).toBe(true);
    expect(nextStep(guide, 'source', factsOf(ws, guide))).toBe('wats');
    setGuideState(ws, { skipped: ['ece'], later: true }, { label: 'Guide: later' });
    const progress = guideProgress(ws)!;
    expect(progress.later).toBe(true);
    expect(progress.title).toBe('Getting Started');
    expect(progress.steps.find((step) => step.id === 'ece')!.state).toBe('skipped');
    expect(progress.steps.find((step) => step.id === 'projects')!.state).toBe('done');
    ws.store.undo();
    expect(guideState(ws)).toEqual({ answers: { source: 'WATS' }, skipped: [], later: false });
  });

  it('writes nothing while the workspace is read-only (R-CFG-37)', async () => {
    const { ws } = await trackerFixture();
    ws.store.setReadOnly('Opened read-only.');
    const refused = setGuideState(ws, { later: true }, { label: 'Guide: later' });
    expect(refused.ok).toBe(false);
    expect(guideProgress(ws)!.steps.length).toBeGreaterThan(0);
  });

  it('gives the generic pack a short onboarding on the same engine (F-CFG-25)', async () => {
    const { ws } = await genericFixture();
    const guide = guideOf(ws)!;
    const progress = guideProgress(ws)!;
    expect(guide.steps.map((step) => step.id)).toEqual(['welcome', 'people', 'project', 'phases', 'tasks', 'ready']);
    expect(progress.steps.filter((step) => step.state === 'done').map((step) => step.id)).toEqual(['project']);
    expect(progress.current).toBe('people');
    expect(firstStep(guide, factsOf(ws, guide))).toBe('welcome');
  });
});

describe('quick creation of the PN Levels of a project (F-SCH-28, F-CFG-31, R-CFG-40)', () => {
  it('offers the parts no living PN Level uses, and creates one PN Level per part chosen in ONE gesture (F-SCH-28, R-CFG-40)', async () => {
    const { ws, project } = await trackerFixture();
    const options = lineOptions(ws);
    const a = createRecord(ws.store, 'part', { number: 'N-1', description: 'New one' });
    const b = createRecord(ws.store, 'part', { number: 'N-2', description: 'New two' });
    if (!a.ok || !b.ok) throw new Error('fixture');
    expect(freeSubjects(ws, options).map((row) => row.title)).toEqual(['N-1', 'N-2']);
    const before = ws.store.undoStack().length;
    const done = createLines(ws, options, project.id, [a.value.id, b.value.id]);
    expect(done.ok && done.value.created).toHaveLength(2);
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(freeSubjects(ws, options)).toEqual([]);
    const made = ws.store.table('transition').get(done.ok ? done.value.created[0]! : '')!;
    expect([made.project, made.part, made.substantiationType ?? '']).toEqual([project.id, a.value.id, '']);
    const again = createLines(ws, options, project.id, [a.value.id]);
    expect(again.ok && again.value).toEqual({ created: [], skipped: 1 });
    ws.store.undo();
    expect(freeSubjects(ws, options)).toHaveLength(2);
    const none = createLines(ws, options, project.id, []);
    expect(!none.ok && none.refusal.code).toBe('SELECT_SOME');
  });

  it('R-CFG-40 gives the new parts their PN Level when the step opens: only project, new parts in no project, once (AutoCreate)', async () => {
    const { ws, project } = await trackerFixture();
    const options = lineOptions(ws);
    const ids = (entity: string): string[] => ws.store.table(entity).all().map((rec) => rec.id);
    const baseline = { project: ids('project'), part: ids('part') };
    // Nothing typed since the guide opened: nothing by itself, the parts already there included.
    expect(plannedLines(ws, options, { baseline, tried: [] })).toBeUndefined();
    const made = [createRecord(ws.store, 'part', { number: 'N-1', description: 'New one' }), createRecord(ws.store, 'part', { number: 'N-2', description: 'New two' })];
    const parts = made.map((one) => (one.ok ? one.value.id : ''));
    const plan = plannedLines(ws, options, { baseline, tried: [] })!;
    expect([plan.parentId, plan.subjects]).toEqual([project.id, parts]);
    // A PN Level removed is not created again.
    expect(plannedLines(ws, options, { baseline, tried: plan.tried })).toBeUndefined();
    // The only project CREATED in this opening wins over the others; with two of them, nothing is automatic.
    const second = createRecord(ws.store, 'project', { number: 'P-200', name: 'Second' });
    expect(plannedLines(ws, options, { baseline, tried: [] })!.parentId).toBe(second.ok ? second.value.id : '');
    createRecord(ws.store, 'project', { number: 'P-300', name: 'Third' });
    expect(plannedLines(ws, options, { baseline, tried: [] })).toBeUndefined();
    ws.store.undo();
    ws.store.setReadOnly('Read-only.');
    expect(plannedLines(ws, options, { baseline, tried: [] })).toBeUndefined();
  });

  it('R-CFG-40 an empty list of PN Levels says what is missing first (MissingForLevels), never "No project yet" when there is one', async () => {
    const { ws } = await trackerFixture();
    const guide = guideOf(ws)!;
    const list = stepOf(guide, 'levels')!.list!;
    const said = (projects: number, parts: number): string | undefined => emptyText(list, { ...factsOf(ws, guide), metrics: { projects, parts, levels: 0 } });
    expect([said(0, 0), said(0, 1), said(1, 0), said(1, 1)]).toEqual([
      'No project and no part yet: click < Back to add them.', 'No project yet: click < Back twice to add one at Projects.', 'No part yet: click < Back to add one at Parts.',
      'No PN Level yet: click Add to give a project its parts.',
    ]);
    const i18n = createI18n({ locale: 'en', labels: ws.config.pack().labels, extra: GUIDE_TEXTS });
    expect(i18n.t('guide.lines.auto', { count: 1, project: 'P-1', noun: 'PN Levels' })).toBe("1 PN Level created for P-1: remove it if it doesn't belong.");
    expect(i18n.t('guide.lines.auto', { count: 3, project: 'P-1', noun: 'PN Levels' })).toBe("3 PN Levels created for P-1: remove those that don't belong.");
  });

  it('reads a PN Level COMPLETED, COMPLETE, CANCELLED or CANCELED as closed (C-CFG-48, R-CFG-40)', async () => {
    const { ws, x1 } = await trackerFixture();
    const options = lineOptions(ws);
    for (const status of ['COMPLETED', 'complete', 'CANCELLED', 'Canceled']) expect(isClosedLine(options, { ...x1, status })).toBe(true);
    for (const status of ['', 'OPEN', 'IN PROGRESS']) expect(isClosedLine(options, { ...x1, status })).toBe(false);
  });
});

describe('the suppliers of several PN Levels (F-CFG-32, R-CFG-41)', () => {
  it('leaves closed PN Levels out among several, writes one alone whatever its status (R-CFG-41)', () => {
    expect([leavesOut(1, true), leavesOut(2, true), leavesOut(2, false)]).toEqual([false, true, false]);
    expect(sameRole([roleKey([{ supplier: 'a', share: '' }]), roleKey([{ supplier: 'A', share: '50' }])])).toBe(true);
    expect(sameRole([roleKey([{ supplier: 'a', share: '60' }, { supplier: 'b', share: '40' }]), roleKey([{ supplier: 'a', share: '50' }, { supplier: 'b', share: '50' }])])).toBe(false);
    expect(sameRole([])).toBe(true);
    expect(ROLE_ROWS).toBe(3);
  });

  it('gives the lines selected the same suppliers in ONE gesture, a role left as it is not written (F-CFG-32, R-CFG-41)', async () => {
    const { ws, x1, x2 } = await trackerFixture();
    const acme = createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    const borg = createRecord(ws.store, 'supplier', { number: 'S-2', name: 'Borg' });
    if (!acme.ok || !borg.ok) throw new Error('fixture');
    const targets = supplierTargets(ws, lineOptions(ws), [x1.id, x2.id]);
    expect(targets.ok).toBe(true);
    if (!targets.ok) return;
    expect(targets.value.roles.map((state) => [state.role, state.picks.length, state.mixed])).toEqual([['CURRENT', 0, false], ['FUTURE', 0, false]]);
    const before = ws.store.undoStack().length;
    const done = setSuppliers(ws, targets.value, { CURRENT: [{ supplier: acme.value.id, share: '' }], FUTURE: [{ supplier: acme.value.id, share: '60' }, { supplier: borg.value.id, share: '40' }] }, 'Set suppliers');
    expect(done.ok && done.value.created).toBe(6);
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(ws.store.table('transition').get(x1.id)!.currentSupplierName).toBe('Acme');
    const after = supplierTargets(ws, lineOptions(ws), [x1.id, x2.id]);
    expect(after.ok && after.value.roles[1]!.picks).toEqual([{ supplier: acme.value.id, share: '60' }, { supplier: borg.value.id, share: '40' }]);
    const untouched = after.ok ? setSuppliers(ws, after.value, { CURRENT: after.value.roles[0]!.picks, FUTURE: after.value.roles[1]!.picks }, 'Set suppliers') : undefined;
    expect(untouched?.ok && untouched.value.created + untouched.value.erased + untouched.value.updated).toBe(0);
    ws.store.undo();
    expect(ws.store.table('sourcing').all()).toHaveLength(0);
  });

  it('refuses when every line selected is closed, and when shares do not total 100: nothing written (R-CFG-41)', async () => {
    const { ws, x1, x2 } = await trackerFixture();
    const acme = createRecord(ws.store, 'supplier', { number: 'S-1', name: 'Acme' });
    const borg = createRecord(ws.store, 'supplier', { number: 'S-2', name: 'Borg' });
    if (!acme.ok || !borg.ok) throw new Error('fixture');
    const open = supplierTargets(ws, lineOptions(ws), [x1.id, x2.id]);
    const bad = open.ok ? setSuppliers(ws, open.value, { CURRENT: [{ supplier: acme.value.id, share: '' }], FUTURE: [{ supplier: acme.value.id, share: '60' }, { supplier: borg.value.id, share: '30' }] }, 'Set suppliers') : undefined;
    expect(bad?.ok).toBe(false);
    expect(ws.store.table('sourcing').all()).toHaveLength(0);
    ws.store.tx({ label: 'close' }, (w) => { w.update('transition', x1.id, { status: 'CANCELLED' }); w.update('transition', x2.id, { status: 'COMPLETED' }); });
    const closed = supplierTargets(ws, lineOptions(ws), [x1.id, x2.id]);
    expect(!closed.ok && closed.refusal.code).toBe('GUIDE_ALL_CLOSED');
    const alone = supplierTargets(ws, lineOptions(ws), [x1.id]);
    expect(alone.ok && alone.value.written).toEqual([x1.id]);
  });
});

describe('lead times and start date of a project (F-SCH-23, F-CFG-35, R-CFG-43)', () => {
  it('shows the open activities by type and writes a lead time in this project only (R-CFG-43)', async () => {
    const { ws, project, x1, x2, activity, partTypes } = await trackerFixture();
    const type = partTypes.find((candidate) => typeof candidate.defaultLeadTime === 'number') ?? partTypes[0]!;
    activity({ transition: x1.id, type: type.id });
    activity({ transition: x2.id, type: type.id, leadTime: 7 });
    const before = projectDates(ws, project.id, { anchor: 'LAUNCH_GATE_A' });
    expect(before.activities).toBe('2, none dated');
    expect(before.start).toBe('not set');
    expect(before.rows).toHaveLength(1);
    expect(before.rows[0]!.cell.startsWith('mixed')).toBe(true);
    const written = setLeadTimes(ws, project.id, [type.id], 12);
    expect(written.ok).toBe(true);
    expect(projectDates(ws, project.id).rows[0]!.cell).toBe('12');
  });

  it('R-CFG-43 the After column names the predecessor TYPES by their name - never the activity of one line, never a code (Tst_Guide.TestLeadTimes, LT_AFTER)', async () => {
    const { ws, project, x1, x2, activity, partTypes } = await trackerFixture();
    const [first, second, third] = partTypes;
    ws.store.tx({ label: 't' }, (w) => { w.update('activityType', second!.id, { predecessors: [first!.id] }); w.update('activityType', third!.id, { predecessors: [first!.id, second!.id] }); });
    // The predecessor exists on one line only, and not at all for the third type: the row still names the types.
    activity({ transition: x1.id, type: first!.id });
    activity({ transition: x1.id, type: second!.id });
    activity({ transition: x2.id, type: second!.id });
    activity({ transition: x2.id, type: third!.id });
    const rows = projectDates(ws, project.id).rows;
    const after = (code: string): string => rows.find((row) => row.code === code)!.after;
    expect(after(second!.id)).toBe(String(first!.name));
    expect(after(third!.id)).toBe(`${String(first!.name)}, ${String(second!.name)}`);
    for (const row of rows) {
      expect(row.after).not.toContain('P-100');
      expect(row.after).not.toContain(first!.id);
    }
  });

  it('writes the start date on the anchor and calculates the project from it, as ONE gesture (F-SCH-23, C-CFG-45)', async () => {
    const { ws, project, activity, projectTypes } = await trackerFixture();
    const anchor = projectTypes.find((type) => type.id === 'LAUNCH_GATE_A') ?? projectTypes[0]!;
    const item = activity({ type: anchor.id });
    expect(projectDates(ws, project.id, { anchor: 'LAUNCH_GATE_A' }).anchor).toBe(anchor.id);
    const before = ws.store.undoStack().length;
    const done = setStartDate(ws, { projectId: project.id, anchorId: anchor.id, date: '2027-03-01' }, 'Set a start date');
    expect(done.ok && done.value.dated).toBe(1);
    expect(ws.store.table('activity').get(item.id)!.forecastedCompletionDate).toBe('2027-03-01');
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(projectDates(ws, project.id, { anchor: anchor.id }).start).toBe(`${String(anchor.name)}: 2027-03-01`);
    ws.store.undo();
    expect(ws.store.table('activity').get(item.id)!.forecastedCompletionDate ?? '').toBe('');
    const noAnchor = setStartDate(ws, { projectId: project.id, anchorId: 'NOPE', date: '2027-03-01' });
    expect(!noAnchor.ok && noAnchor.refusal.code).toBe('GUIDE_NO_ANCHOR');
    const badDate = setStartDate(ws, { projectId: project.id, anchorId: anchor.id, date: 'soon' });
    expect(!badDate.ok && badDate.refusal.code).toBe('GUIDE_BAD_DATE');
  });
});
