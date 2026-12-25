// R-SCH-108: "Set Start Date" of the guide (Sch_Dates.DateFromAnchor): every
// open activity of the anchor type receives the date and the project is
// calculated from it — previewed first, written in ONE gesture; a project
// whose anchor step is completed starts from its date, which is kept.
import { describe, expect, it } from 'vitest';
import { applyAnchorDate, previewAnchorDate } from '../../../src/application/planning/anchor-date';
import { projectDates } from '../../../src/application/guide/dates';
import { anchorDay, completedStepDate } from '../../../src/domain/planning/anchor-date';
import { trackerFixture } from '../work/support';

const step = (over: Partial<Parameters<typeof completedStepDate>[0][number]>) => ({ done: true, deleted: false, kept: false, completedOn: null, end: null, ...over });

describe('the date of a completed step a project starts from (R-SCH-108, Sch_Dates.CompletedStepDate)', () => {
  it('takes Completed On, else the forecast; the latest of several; never a deleted, kept or cancelled step', () => {
    expect(completedStepDate([step({ completedOn: '2027-02-01', end: '2027-03-01' })])).toBe('2027-02-01');
    expect(completedStepDate([step({ end: '2027-03-01' })])).toBe('2027-03-01');
    expect(completedStepDate([step({ completedOn: '2027-02-01' }), step({ completedOn: '2027-02-09' })])).toBe('2027-02-09');
    expect(completedStepDate([step({ completedOn: '2027-02-01', deleted: true }), step({ completedOn: '2027-02-02', kept: true }), step({ completedOn: '2027-02-03', done: false })])).toBeNull();
    expect(completedStepDate([step({})])).toBeNull();
  });

  it('reads the day asked whatever it was typed as', () => {
    expect(anchorDay('2027-03-01')).toBe('2027-03-01');
    expect(anchorDay('')).toBeNull();
    expect(anchorDay('soon')).toBeNull();
  });
});

describe('Set Start Date (R-SCH-108, Sch_Dates.DateFromAnchor)', () => {
  it('refuses, in the words of the Tracker: no date, a project or a type that no longer exists, nothing to start from', async () => {
    const f = await trackerFixture();
    const anchor = f.projectTypes[0]!;
    const refusal = (input: Parameters<typeof previewAnchorDate>[1]): string => { const r = previewAnchorDate(f.ws, input); return r.ok ? '' : r.refusal.message; };
    expect(refusal({ projectId: f.project.id, anchorId: anchor.id, date: '' })).toBe('Choose the date of the anchor activity.');
    expect(refusal({ projectId: 'nope', anchorId: anchor.id, date: '2027-03-01' })).toBe('The project no longer exists.');
    expect(refusal({ projectId: f.project.id, anchorId: 'NOPE', date: '2027-03-01' })).toBe("The activity type 'NOPE' no longer exists.");
    expect(refusal({ projectId: f.project.id, anchorId: anchor.id, date: '2027-03-01' }))
      .toBe(`P-100 has no open '${String(anchor.name)}' activity, nor a completed project step with a date, to start from.`);
    f.ws.store.softDelete('project', [f.project.id], { label: 'Delete' });
    expect(refusal({ projectId: f.project.id, anchorId: anchor.id, date: '2027-03-01' })).toBe('The project no longer exists.');
  });

  it('shows the anchors and the dates calculated, writes nothing before Yes, then everything in ONE gesture', async () => {
    const f = await trackerFixture();
    const [first, second] = f.projectTypes;
    const anchor = f.activity({ type: first!.id, forecastedCompletionDate: '2027-02-01' });
    const next = f.activity({ type: second!.id });
    const before = f.ws.store.undoStack().length;
    const preview = previewAnchorDate(f.ws, { projectId: f.project.id, anchorId: first!.id.toLowerCase(), date: '2027-03-01' });
    if (!preview.ok) throw new Error(preview.refusal.message);
    // Nothing written, nothing in the history: the preview is put back.
    expect(f.get('activity', anchor.id).forecastedCompletionDate).toBe('2027-02-01');
    expect(f.ws.store.undoStack().length).toBe(before);
    expect(preview.value.anchors).toEqual([{ itemId: anchor.id, label: `P-100 - ${String(first!.name)}`, oldDate: '2027-02-01', newDate: '2027-03-01' }]);
    const calculated = preview.value.plan?.rows.length ?? 0;
    expect(preview.value.heading).toBe(`Anchor: ${String(first!.name)} on 2027-03-01 (1 activity(ies) of P-100)\n  P-100 - ${String(first!.name)} : 2027-02-01 -> 2027-03-01`);
    expect(preview.value.question.startsWith(`${1 + calculated} forecast date(s) will be written in P-100: the anchor and ${calculated} calculated.`)).toBe(true);
    expect(preview.value.question.endsWith(' Continue?')).toBe(true);
    const done = applyAnchorDate(f.ws, preview.value);
    if (!done.ok) throw new Error(done.refusal.message);
    expect(done.value).toMatchObject({ anchors: 1, dated: 1, calculated });
    expect(done.value.text).toBe(`${1 + calculated} forecast date(s) written in P-100.`);
    expect(f.get('activity', anchor.id).forecastedCompletionDate).toBe('2027-03-01');
    if (calculated > 0) expect(String(f.get('activity', next.id).forecastedCompletionDate ?? '')).not.toBe('');
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    f.ws.store.undo();
    expect(f.get('activity', anchor.id).forecastedCompletionDate).toBe('2027-02-01');
    expect(String(f.get('activity', next.id).forecastedCompletionDate ?? '')).toBe('');
  });

  it('an anchor that had no date is shown "(none)"; one already on the date is counted and not rewritten', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    const a = f.activity({ transition: f.x1.id, type: type.id });
    const b = f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-01' });
    const preview = previewAnchorDate(f.ws, { projectId: f.project.id, anchorId: type.id, date: '2027-03-01' });
    if (!preview.ok) throw new Error(preview.refusal.message);
    expect(preview.value.anchors.map((anchor) => anchor.itemId).sort()).toEqual([a.id, b.id].sort());
    const lines = preview.value.heading.split('\n');
    expect(lines[0]).toBe(`Anchor: ${String(type.name)} on 2027-03-01 (2 activity(ies) of P-100)`);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith(' : (none) -> 2027-03-01')).toBe(true);
    const done = applyAnchorDate(f.ws, preview.value);
    expect(done.ok && [done.value.anchors, done.value.dated]).toEqual([2, 1]);
  });

  it('a project whose anchor step is completed starts from its date, kept: another date is refused, that date calculates (V-252)', async () => {
    const f = await trackerFixture();
    const [first, second] = f.projectTypes;
    const closed = f.activity({ type: first!.id, forecastedCompletionDate: '2027-02-01' });
    f.ws.store.tx({ label: 'Complete' }, (w) => w.update('activity', closed.id, { status: 'COMPLETED', completedOn: '2027-02-10' }));
    const next = f.activity({ type: second!.id });
    // The anchor of the pack stays offered by the guide although no open row carries it.
    expect(projectDates(f.ws, f.project.id, { anchor: first!.id }).anchors.map((choice) => choice.value)).toContain(first!.id);
    const other = previewAnchorDate(f.ws, { projectId: f.project.id, anchorId: first!.id, date: '2027-03-01' });
    expect(!other.ok && other.refusal.message).toBe(`'${String(first!.name)}' of P-100 is completed on 2027-02-10: that date is kept. Calculate from it, or choose an open activity.`);
    const preview = previewAnchorDate(f.ws, { projectId: f.project.id, anchorId: first!.id, date: '2027-02-10' });
    if (!preview.ok) throw new Error(preview.refusal.message);
    expect(preview.value.anchors).toEqual([]);
    expect(preview.value.completedOn).toBe('2027-02-10');
    expect(preview.value.heading).toBe(`Start: ${String(first!.name)} of P-100, completed on 2027-02-10 (kept).`);
    const calculated = preview.value.plan!.rows.length;
    expect(preview.value.question.startsWith(`${calculated} forecast date(s) will be written in P-100, calculated from '${String(first!.name)}' completed on 2027-02-10.`)).toBe(true);
    const done = applyAnchorDate(f.ws, preview.value);
    expect(done.ok && done.value.anchors).toBe(0);
    expect(f.get('activity', closed.id).completedOn).toBe('2027-02-10');
    if (calculated > 0) expect(String(f.get('activity', next.id).forecastedCompletionDate ?? '')).not.toBe('');
  });

  it('refuses a preview that the data left behind: nothing is written', async () => {
    const f = await trackerFixture();
    const type = f.projectTypes[0]!;
    const anchor = f.activity({ type: type.id, forecastedCompletionDate: '2027-02-01' });
    const preview = previewAnchorDate(f.ws, { projectId: f.project.id, anchorId: type.id, date: '2027-03-01' });
    if (!preview.ok) throw new Error(preview.refusal.message);
    f.ws.store.tx({ label: 'Edit' }, (w) => w.update('activity', anchor.id, { forecastedCompletionDate: '2027-02-05' }));
    expect(applyAnchorDate(f.ws, preview.value).ok).toBe(false);
    expect(f.get('activity', anchor.id).forecastedCompletionDate).toBe('2027-02-05');
  });
});
