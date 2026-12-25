// What the work feature gives the windows of the Schedule, on a Tracker workspace: the three dates of the
// activity form, the lists of the sourcing, Set type, the gestures named in the Undo list, the Dependencies window.
import { describe, expect, it } from 'vitest';
import { formFollowUpWarnings } from '../../../src/application/agenda/form-follow-up';
import { liveItemBudget } from '../../../src/application/budget/item-form';
import { breakdownText, itemEstimateBreakdown } from '../../../src/application/imports/estimate-breakdown';
import { dependencyLine, dependencyLines, lineKeyOfItem, lineKeyOfRecord } from '../../../src/application/planning/dependency-lines';
import { createEach } from '../../../src/application/records/create-each';
import { createRecord } from '../../../src/application/records/actions';
import { otherSuppliers, quoteChoices } from '../../../src/application/work/form-lists';
import { liveDates, saveLive, typedStart, type FormEntries } from '../../../src/application/work/form-live';
import { massLeadTime, massRoleSuppliers, massSubset } from '../../../src/application/work/mass';
import { subsetOutcomeText } from '../../../src/domain/work/subset-text';
import { trackerFixture } from './support';

const entries = (record: FormEntries['record'], draft: Record<string, unknown>, typed: string[], opening: Record<string, unknown> = {}): FormEntries => ({ record, draft, opening, typed: new Set(typed) });
const lastLabel = (f: Awaited<ReturnType<typeof trackerFixture>>): string => f.ws.store.undoStack().at(-1)?.label ?? '';

describe('the windows of the Schedule: what the work feature computes for them', () => {
  it('F-SCH-14 the three dates of the activity form follow each other: a lead time typed moves the start, a start typed moves the lead time', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    const item = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-15', leadTime: 5 });
    const draft = { startDate: '2027-03-10', forecastedCompletionDate: '2027-03-15', leadTime: '10' };
    expect(liveDates(f.ws, entries(item, draft, ['leadTime']), 'leadTime')).toEqual({ startDate: '2027-03-05' });
    // The start typed with the end kept: the lead time follows.
    expect(liveDates(f.ws, entries(item, { ...draft, startDate: '2027-03-01', leadTime: '5' }, ['startDate']), 'startDate')).toEqual({ leadTime: '14' });
    // Another field left: nothing follows.
    expect(liveDates(f.ws, entries(item, draft, []), 'comments')).toBeUndefined();
  });

  it('F-SCH-12 a new activity opened on its type starts with the default lead time of that type, unless one was typed', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'lead' }, (w) => { w.update('activityType', type.id, { defaultLeadTime: 21 }); });
    expect(liveDates(f.ws, entries(undefined, { type: type.id, leadTime: '', startDate: '', forecastedCompletionDate: '' }, []), 'type')).toMatchObject({ leadTime: '21' });
    expect(liveDates(f.ws, entries(undefined, { type: type.id, leadTime: '3' }, ['leadTime']), 'type')).toBeUndefined();
  });

  it('F-SCH-13 F-SCH-14 C-SCH-52 the form saves its three dates in ONE gesture named as the pack words it; the start typed is read although the engine derives the field', async () => {
    const f = await trackerFixture();
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-15', leadTime: 5 });
    const typed = entries(item, { startDate: '2027-03-01', forecastedCompletionDate: '2027-03-15', leadTime: '14' }, ['startDate'], { startDate: '2027-03-10' });
    expect(typedStart(f.ws, typed)).toEqual({ startDate: '2027-03-01' });
    expect(typedStart(f.ws, entries(item, { startDate: '2027-03-10' }, [], { startDate: '2027-03-10' }))).toBeUndefined();
    const before = f.ws.store.undoStack().length;
    const saved = saveLive(f.ws, typed, { comments: 'moved' }, 'Edit Activity');
    expect(saved.ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(lastLabel(f)).toBe('Edit Activity');
    expect(f.get('activity', item.id)).toMatchObject({ comments: 'moved', leadTime: 14, forecastedCompletionDate: '2027-03-15' });
  });

  it('F-SCH-26 F-SCH-31 R-SCH-120 the PN Levels list names the other suppliers of a role; the form of a sourcing line offers the quotes of its supplier', async () => {
    const f = await trackerFixture();
    const made = f.ws.store.tx({ label: 'sourcing' }, (w) => {
      const a = w.insert('supplier', { number: 'S-1', name: 'Acme' });
      const b = w.insert('supplier', { number: 'S-2', name: 'Bolt' });
      const c = w.insert('supplier', { number: 'S-3', name: 'Cast' });
      for (const supplier of [a, b, c]) w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: supplier.id });
      w.insert('sourcing', { transition: f.x1.id, role: 'FUTURE', supplier: b.id });
      const quote = w.insert('quote', { supplier: b.id, transition: f.x1.id, number: 'Q-7' });
      return { a: a.id, b: b.id, quote: quote.id };
    });
    expect(otherSuppliers(f.ws, f.x1.id, 'CURRENT')).toBe('S-2, S-3');
    expect(otherSuppliers(f.ws, f.x1.id, 'FUTURE')).toBe('');
    expect(otherSuppliers(f.ws, f.x2.id, 'CURRENT')).toBe('');
    expect(quoteChoices(f.ws, { supplier: made.b, line: f.x1.id, held: undefined })?.map((choice) => choice.value)).toEqual([made.quote]);
    // No supplier picked: no quote offered; the quote the line holds stays offered under another supplier.
    expect(quoteChoices(f.ws, { supplier: '', line: f.x1.id, held: undefined })).toEqual([]);
    expect(quoteChoices(f.ws, { supplier: made.a, line: f.x1.id, held: made.quote })).toMatchObject([{ value: made.quote, held: true }]);
  });

  it('F-SCH-40 C-SCH-52 Set type: the Substantiation Type of several PN Levels in one gesture named "Set Substantiation Type"; the PN Levels deleted meanwhile are named', async () => {
    const f = await trackerFixture();
    const value = f.ws.lists.values('SUBSTANTIATION_TYPE')[0]!.value;
    const done = massSubset(f.ws, { lineIds: [f.x1.id, f.x2.id, 'gone-1'], value, label: 'Set Substantiation Type' });
    expect(done.ok && done.value.written).toBe(2);
    expect(lastLabel(f)).toBe('Set Substantiation Type');
    expect([f.get('transition', f.x1.id).substantiationType, f.get('transition', f.x2.id).substantiationType]).toEqual([value, value]);
    const say = (key: string, params: Record<string, unknown> = {}): string => ({
      'work.subset.done': `${params.count} PN Level(s) set to ${params.value}.`, 'work.subset.noValue': 'no type',
      'work.subset.skipped': `Some PN Levels were left out (deleted meanwhile):\n\n${params.lines}`, 'work.subset.gone': 'a PN Level no longer in the tracker',
    }[key] ?? key);
    const skipped = done.ok ? done.value.skipped : [];
    expect(subsetOutcomeText({ kept: 2, skipped }, 'Full', say, ['gone-1'])).toEqual({
      note: '2 PN Level(s) set to Full.', skipped: 'Some PN Levels were left out (deleted meanwhile):\n\n- a PN Level no longer in the tracker',
    });
    expect(subsetOutcomeText({ kept: 1, skipped: [] }, '', say)).toEqual({ note: '1 PN Level(s) set to no type.' });
  });

  it('F-SCH-22 F-SCH-33 C-SCH-52 the gestures of the guide carry the name of the pack in the Undo list: "Change Lead Time", "Set Suppliers"', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-15' });
    expect(massLeadTime(f.ws, { projectId: f.project.id, typeIds: [type.id], leadTime: 12, label: 'Change Lead Time' }).ok).toBe(true);
    expect(lastLabel(f)).toBe('Change Lead Time');
    const supplier = f.ws.store.tx({ label: 'supplier' }, (w) => w.insert('supplier', { number: 'S-9', name: 'Nine' }).id);
    expect(massRoleSuppliers(f.ws, { lineIds: [f.x1.id], role: 'FUTURE', suppliers: [{ supplier }], label: 'Set Suppliers' }).ok).toBe(true);
    expect(lastLabel(f)).toBe('Set Suppliers');
  });

  it('F-SCH-24 one record per value picked is ONE gesture; a value refused is named, the others are created', async () => {
    const f = await trackerFixture();
    const part = f.ws.store.tx({ label: 'part' }, (w) => w.insert('part', { number: '0332417139', description: 'Clamp' }).id);
    const before = f.ws.store.undoStack().length;
    // The first part already has its PN Level in the project: refused; the new one is created.
    const outcome = createEach(f.ws.store, { label: 'New PN Level' }, [String(f.x1.part), part], (picked) => createRecord(f.ws.store, 'transition', { project: f.project.id, part: picked }, { label: 'New PN Level' }));
    expect(outcome.created.map((rec) => rec.part)).toEqual([part]);
    expect(outcome.refused.map((item) => item.item)).toEqual([String(f.x1.part)]);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(lastLabel(f)).toBe('New PN Level');
  });

  it('F-SCH-34 the Dependencies window lists the lines of the living projects with their activities, then one line with due date, float and critical', async () => {
    const f = await trackerFixture();
    const [a, b] = f.partTypes;
    f.ws.store.tx({ label: 'links' }, (w) => {
      w.update('activityType', a!.id, { predecessors: [], taskTemplate: null });
      w.update('activityType', b!.id, { predecessors: [a!.id], taskTemplate: null });
    });
    const first = f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01', leadTime: 10 });
    f.activity({ type: b!.id, transition: f.x1.id, forecastedCompletionDate: '2027-04-15', leadTime: 10 });
    const lines = dependencyLines(f.ws);
    // The line of the project itself first, then its PN Levels, each with the number of its activities.
    expect(lines.map((line) => [line.root, line.own, line.count])).toEqual([[true, 'P-100', 0], [false, '0332417130', 2], [false, '0332417131', 0]]);
    expect(lines[1]).toMatchObject({ project: 'P-100', label: 'P-100 / 0332417130', level: 'PN Level' });
    const at = lineKeyOfItem(f.ws, first.id)!;
    expect(at).toEqual({ projectId: f.project.id, key: lines[1]!.key });
    expect(lineKeyOfRecord(f.ws, 'transition', f.x1.id)).toEqual(at);
    expect(lineKeyOfRecord(f.ws, 'transition', 'unknown')).toBeUndefined();
    const line = dependencyLine(f.ws, at.projectId, at.key)!;
    expect(line.activities.map((activity) => [activity.code, activity.status, activity.due])).toEqual([[a!.id, 'OPEN', '2027-03-01'], [b!.id, 'OPEN', '2027-04-15']]);
    expect(line.activities[0]!.float).toMatch(/^-?\d+ d$/);
    expect([line.problem, line.projectProblem]).toEqual(['', '']);
    expect(dependencyLine(f.ws, at.projectId, 'no-such-line')).toBeUndefined();
    // Two open activities of one type: the dates of the line are not calculated, and the window says why.
    f.ws.store.tx({ label: 'twin' }, (w) => { w.update('activity', first.id, { status: 'COMPLETED', completedOn: '2027-01-10' }); });
    expect(dependencyLine(f.ws, at.projectId, at.key)!.activities[0]).toMatchObject({ float: '', critical: false });
  });

  it('F-SCH-15 the Budget lines of the activity form: the gap follows the cost typed; months and not dated are "--" before the activity exists', async () => {
    const f = await trackerFixture();
    const created = liveItemBudget(f.ws, { draft: { forecastedTotalCost: '1200' } })!;
    expect([created.gap, created.months, created.notDated]).toEqual(['--', '--', '--']);
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-15', forecastedTotalCost: 120000 });
    f.ws.store.tx({ label: 'estimate' }, (w) => { w.update('activity', item.id, { estimatedCost: 100000 }); });
    const live = liveItemBudget(f.ws, { record: f.get('activity', item.id), draft: { forecastedTotalCost: '1300', currency: '' } })!;
    expect(live.gap).toMatch(/^\+300\.00/);
    expect(liveItemBudget(f.ws, { record: f.get('activity', item.id), draft: { forecastedTotalCost: '-5', currency: '' } })!.gap).toBe('negative, counted 0');
    // Budget (months) and Budget (not dated) follow what the form holds (ShowTypedSummary): the cost typed is spread at once...
    const saved = liveItemBudget(f.ws, { record: f.get('activity', item.id), draft: {} })!;
    expect(saved.months).toMatch(/^1,?200\.00/);
    expect([live.months, live.notDated].map((text) => text.replace(',', ''))).toEqual([saved.months.replace(',', '').replace('1200.00', '1300.00'), saved.notDated]);
    // ... and without an end date nothing is on a month any more: it is all "not dated".
    const undated = liveItemBudget(f.ws, { record: f.get('activity', item.id), draft: { forecastedTotalCost: '1300', forecastedCompletionDate: '' } })!;
    expect([undated.months.replace(',', ''), undated.notDated.replace(',', '')]).toEqual([saved.months.replace(',', '').replace('1200.00', '0.00'), saved.notDated.replace(',', '').replace(/^0\.00/, '1300.00')]);
    // A cancelled activity counts nothing.
    const cancelled = liveItemBudget(f.ws, { record: f.get('activity', item.id), draft: { status: 'CANCELLED' } })!;
    expect(cancelled.months).toMatch(/^0\.00/);
  });

  it('C-SCH-59 the ECE line of the activity form: Labour is hours x rate, the three amounts their value, Information costs nothing and is not counted', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    const item = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-15' });
    const words = { none: 'ECE: no row for this activity.', head: 'ECE', currency: 'CAD', amount: (value: number) => value.toFixed(2) };
    expect(breakdownText(itemEstimateBreakdown(f.ws, 'activity', item)!, words)).toBe('ECE: no row for this activity.');
    const row = { project: f.project.id, partNumber: '0332417130', eceCategory: 'ENGINEERING', eceType: 'Design', activityType: String(type.name), sourceFile: 'ece.xlsx', importedOn: '2027-01-10T00:00:00.000Z', dossier: 'ece.xlsx' };
    f.ws.store.tx({ label: 'ece' }, (w) => {
      w.insert('eceEntry', { ...row, workType: 'Design', hours: 10, costPerHour: 120, costCategory: 'Labour' });
      w.insert('eceEntry', { ...row, eceType: 'Steel', value: 45000, costCategory: 'Material' });
      w.insert('eceEntry', { ...row, eceType: 'Note', value: 99900, costCategory: 'Information' });
      // A row of another activity type of the same PN Level is not counted here.
      w.insert('eceEntry', { ...row, activityType: String(f.partTypes[1]!.name), value: 70000, costCategory: 'Tooling' });
    });
    const breakdown = itemEstimateBreakdown(f.ws, 'activity', item)!;
    expect(breakdown.rows).toBe(2);
    expect(breakdownText(breakdown, words)).toBe('ECE (CAD): Labour 1200.00 / Direct services 0.00 / Material 450.00 / Tooling 0.00');
    expect(breakdownText(breakdown, { ...words, currency: '' })).toMatch(/^ECE: Labour /);
    expect(itemEstimateBreakdown(f.ws, 'task', item)).toBeUndefined();
  });

  it('F-SCH-13 F-SCH-18 the follow-up typed in the form of an activity or of a task is judged before the save (the caption is "Next follow-up")', async () => {
    const f = await trackerFixture();
    const item = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-15' });
    expect(formFollowUpWarnings(f.ws, 'activity', { record: item, draft: { postponedUntil: '', forecastedCompletionDate: '2027-03-15' } })).toEqual([]);
    expect(Array.isArray(formFollowUpWarnings(f.ws, 'activity', { record: item, draft: { postponedUntil: '2027-06-01', forecastedCompletionDate: '2027-03-15' } }))).toBe(true);
  });
});
