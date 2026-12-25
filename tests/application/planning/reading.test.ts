// What a calculation reads of a Tracker workspace: the catalogue of types as configuration, the lines of a project,
// which activity counts, the bounds of the project; and that nothing is ever recalculated by itself.
import { describe, expect, it } from 'vitest';
import { bookOf } from '../../../src/application/planning/context';
import { previewPlan, requestForItem, runPlan, type PlanRequest } from '../../../src/application/planning/plan';
import { PLANNING_TEXTS } from '../../../src/application/planning/texts';
import { movingText } from '../../../src/domain/planning/anchors';
import { labelOf } from '../../../src/domain/planning/reading';
import { trackerFixture, type TrackerFixture } from '../work/support';

const rowsOf = (f: TrackerFixture, request: PlanRequest): unknown[][] => {
  const preview = previewPlan(f.ws, request);
  if (!preview.ok) throw new Error(preview.refusal.message);
  return preview.value.rows.map((row) => [row.type, row.newDate]);
};
function steps(f: TrackerFixture, values: Record<string, unknown> = {}) {
  const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
  const list = f.activity({ type: 'INIT_PN_LIST', ...values });
  const erf = f.activity({ type: 'INIT_ERF' });
  return { ssrb, list, erf, selected: requestForItem(f.ws, ssrb.id, 'line', 'selected')! };
}
const edit = (f: TrackerFixture, entity: string, id: string, values: Record<string, unknown>): void => { f.ws.store.tx({ label: 'edit' }, (w) => w.update(entity, id, values)); };

describe('what a calculation reads (Dom_CpmGroups)', () => {
  it('R-PLN-03 C-PLN-05 groups the activities in lines: the steps of the project, then each PN Level', async () => {
    const f = await trackerFixture();
    steps(f);
    f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x2.id });
    const book = bookOf(f.ws)!;
    const project = book.projects.get(f.project.id)!;
    expect(project.lines.map((line) => [labelOf(book, line), line.depth, line.items.length])).toEqual([['P-100', 0, 3], ['P-100 / 0332417131', 1, 1]]);
    expect(book.typed).toBe(true);
  });

  it('R-PLN-04 C-PLN-04 C-PLN-12 a cancelled activity, or one of an inactive type, is not dated: what follows goes through it', async () => {
    const f = await trackerFixture();
    const { list, selected } = steps(f, { status: 'CANCELLED' });
    expect(rowsOf(f, selected)).toEqual([['Export Review Form', '2027-02-16']]);
    edit(f, 'activity', list.id, { status: 'OPEN' });
    edit(f, 'activityType', 'INIT_PN_LIST', { isActive: false });
    expect(rowsOf(f, selected)).toEqual([['Export Review Form', '2027-02-16']]);
    edit(f, 'activityType', 'INIT_PN_LIST', { isActive: true });
    expect(rowsOf(f, selected)).toEqual([['Part Number List', '2027-02-16'], ['Export Review Form', '2027-03-03']]);
  });

  it('R-PLN-02 C-PLN-08 the predecessors an activity names of its own replace those of its type', async () => {
    const f = await trackerFixture();
    const { erf, selected } = steps(f);
    edit(f, 'activity', erf.id, { predecessors: ['INIT_SSRB'] });
    expect(rowsOf(f, selected)).toEqual([['Part Number List', '2027-02-16'], ['Export Review Form', '2027-02-16']]);
  });

  it('C-PLN-06 C-PLN-07 C-PLN-10 the lead time of an activity, else the default of its type; never above the maximum', async () => {
    const f = await trackerFixture();
    const { list, erf, selected } = steps(f);
    edit(f, 'activity', erf.id, { leadTime: 7 });
    // R-SCH-87: a new activity COPIES the default of its type; emptied, its lead time follows the type again.
    edit(f, 'activity', list.id, { leadTime: null });
    edit(f, 'activityType', 'INIT_PN_LIST', { defaultLeadTime: 5 });
    expect(rowsOf(f, selected)).toEqual([['Part Number List', '2027-02-06'], ['Export Review Form', '2027-02-13']]);
    expect(f.ws.store.tryTx({ label: 'edit' }, (w) => w.update('activity', erf.id, { leadTime: 40000 })).ok).toBe(false);
    expect(bookOf(f.ws)!.ctx.options.maxLeadTime).toBe(36500);
  });

  it('C-PLN-01 C-PLN-02 C-PLN-03 the links are those of the catalogue; without any, the order of the types, a parallel one beside the previous', async () => {
    const f = await trackerFixture();
    const { selected } = steps(f);
    edit(f, 'activityType', 'INIT_ERF', { predecessors: ['INIT_SSRB'] });
    expect(rowsOf(f, selected)).toEqual([['Part Number List', '2027-02-16'], ['Export Review Form', '2027-02-16']]);
    f.ws.store.tx({ label: 'edit' }, (w) => { for (const type of f.ws.store.table('activityType').all()) w.update('activityType', type.id, { predecessors: [] }); });
    expect(rowsOf(f, selected)).toEqual([['Part Number List', '2027-02-16'], ['Export Review Form', '2027-03-03']]);
    edit(f, 'activityType', 'INIT_ERF', { parallelWithPrevious: true });
    expect(rowsOf(f, selected)).toEqual([['Part Number List', '2027-02-16'], ['Export Review Form', '2027-02-16']]);
  });

  it('C-PLN-09 R-PLN-18 without a dated activity, the bounds of the project give the first and the last date', async () => {
    const f = await trackerFixture();
    const { ssrb } = steps(f);
    edit(f, 'activity', ssrb.id, { forecastedCompletionDate: null });
    edit(f, 'project', f.project.id, { startDate: '2027-03-01', endDate: '2027-09-30' });
    const first = previewPlan(f.ws, { scope: 'line', mode: 'first', projectId: f.project.id });
    expect(first.ok && first.value.anchor).toBe('Forward from the Project Start Date of P-100: 2027-03-01.');
    expect(rowsOf(f, { scope: 'line', mode: 'first', projectId: f.project.id })).toEqual([['SSRB Sourcing Strategy', '2027-03-31'], ['Part Number List', '2027-04-15'], ['Export Review Form', '2027-04-30']]);
    const last = previewPlan(f.ws, { scope: 'line', mode: 'last', projectId: f.project.id });
    expect(last.ok && last.value.anchor).toBe('To the Project End Date of P-100: 2027-09-30.');
    expect(rowsOf(f, { scope: 'line', mode: 'last', projectId: f.project.id })).toEqual([['SSRB Sourcing Strategy', '2027-08-31'], ['Part Number List', '2027-09-15'], ['Export Review Form', '2027-09-30']]);
  });

  it('R-PLN-23 F-PLN-09 never recalculates by itself: a date, a lead time or a status changed moves nothing else, until a calculation is asked for', async () => {
    const f = await trackerFixture();
    const { ssrb, list, erf, selected } = steps(f);
    expect(runPlan(f.ws, selected)).toMatchObject({ ok: true, value: { written: 2 } });
    edit(f, 'activity', ssrb.id, { forecastedCompletionDate: '2027-03-01' });
    edit(f, 'activity', list.id, { leadTime: 40 });
    // R-SCH-87: the lead time copied at creation is emptied, so that this activity reads the default of its type.
    edit(f, 'activity', erf.id, { leadTime: null });
    edit(f, 'activityType', 'INIT_ERF', { defaultLeadTime: 1 });
    expect([f.get('activity', list.id).forecastedCompletionDate, f.get('activity', erf.id).forecastedCompletionDate]).toEqual(['2027-02-16', '2027-03-03']);
    expect(runPlan(f.ws, selected)).toMatchObject({ ok: true, value: { written: 2 } });
    expect([f.get('activity', list.id).forecastedCompletionDate, f.get('activity', erf.id).forecastedCompletionDate]).toEqual(['2027-04-10', '2027-04-11']);
  });

  it('C-PLN-16 C-PLN-17 names five types at most in a loop of levels, and says what kind of thing a calculation leaves out', async () => {
    expect(movingText([true, true, false, true, true, true, true], ['A', 'B', 'C', 'D', 'E', 'F', 'G'])).toBe('A, B, D, E, F, ...');
    expect(movingText([true, false, true], ['A', 'B', 'C'])).toBe('A, C');
    const f = await trackerFixture();
    f.activity({ type: 'INIT_SSRB' });
    const all = previewPlan(f.ws, { scope: 'all', mode: 'last' });
    expect(all).toMatchObject({ ok: true, value: { rows: [], skips: [{ label: 'P-100', kind: 'noDate', text: 'no open dated activity and no Project End Date.' }] } });
  });

  it('C-PLN-19 words the states of a version and of a compared row', () => {
    const en = PLANNING_TEXTS.en;
    expect(['BL_INTACT', 'BL_ALTERED', 'BL_ADDED', 'BL_REMOVED', 'BL_CURRENT', 'BL_ALL_OPEN'].map((code) => en[`plan.${code}`]))
      .toEqual(['Intact', 'Altered', 'Added', 'Removed', 'Current dates', '(All open projects)']);
    expect(en['planning.preview.none']).toBe('(none)');
  });
});
