// The change of level of an activity type: oracles ported from tests/Tst_LevelConvert.bas and Tst_LevelChange.bas, and the use case on a Tracker workspace.
// Inventory: R-SCH-08, C-SCH-06 (the level of a type), C-SCH-45 (comments capped at 30000), C-SCH-53 (choices and notes), C-SCH-61 (restore refused off level).
import { beforeEach, describe, expect, it } from 'vitest';
import { changeTypeLevel, levelImpact } from '../../../src/application/work/level-change';
import { statusContext } from '../../../src/domain/work/model';
import {
  amountsAddUp, convertedNote, deletedByConversion, equalParts, mergedComments, mergedDates, mergedStart, mergedStatus, mergedStep, reopenedNote,
} from '../../../src/domain/work/levelchange';
import type { StatusContext } from '../../../src/domain/work/status';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
let s: StatusContext;
beforeEach(async () => { f = await trackerFixture(); s = statusContext(f.ctx()); });
const J = (n: number): string => `2027-03-${String(n).padStart(2, '0')}`;

describe('merge of the items of a type (R-SCH-55)', () => {
  it('R-SCH-55 the merged status: blocked, else in progress, else open, else completed; cancelled only when all are', () => {
    const merged = (...statuses: string[]): string => mergedStatus(s, statuses);
    expect(merged('COMPLETED', 'OPEN', 'BLOCKED')).toBe('BLOCKED');
    expect(merged('COMPLETED', 'OPEN')).toBe('OPEN');
    expect(merged('COMPLETED', 'IN PROGRESS')).toBe('IN PROGRESS');
    expect(merged('OPEN', 'IN PROGRESS')).toBe('IN PROGRESS');
    expect(merged('IN PROGRESS', 'BLOCKED', 'OPEN')).toBe('BLOCKED');
    expect(merged('COMPLETED', 'Completed')).toBe('COMPLETED');
    expect(merged('COMPLETED', 'CANCELLED')).toBe('COMPLETED');
    expect(merged('CANCELLED', 'OPEN')).toBe('OPEN');
    expect(merged('CANCELLED', 'CANCELLED')).toBe('CANCELLED');
    expect(merged('COMPLETED', '')).toBe('OPEN');
    expect(merged()).toBe('OPEN');
  });

  it('R-SCH-55 the merged dates: earliest start and latest end of those not cancelled', () => {
    let plan = mergedDates(s, [
      { status: 'OPEN', start: J(10), end: J(25) }, { status: 'COMPLETED', start: J(5), end: J(20), completedOn: J(22) }, { status: 'CANCELLED', start: J(1), end: J(30), cancelledOn: J(2) },
    ]);
    expect([plan.status, plan.start, plan.end, plan.completedOn]).toEqual(['OPEN', J(5), J(25), null]);
    plan = mergedDates(s, [{ status: 'COMPLETED', start: J(10), end: J(25), completedOn: J(26) }, { status: 'COMPLETED', start: J(12), end: J(20), completedOn: J(28) }]);
    expect([plan.status, plan.completedOn, plan.start]).toEqual(['COMPLETED', J(28), J(10)]);
    plan = mergedDates(s, [{ status: 'CANCELLED', start: J(8), end: J(20), cancelledOn: J(3) }, { status: 'CANCELLED', start: J(6), end: J(25), cancelledOn: J(4) }]);
    expect([plan.status, plan.start, plan.cancelledOn]).toEqual(['CANCELLED', J(6), J(4)]);
    expect(mergedStart(s, [{ status: 'OPEN', end: J(20) }])).toBeNull();
  });

  it('R-SCH-55 the merged step: the latest forecast, a completed one without date read by its other date', () => {
    let step = mergedStep(s, [{ status: 'COMPLETED', end: J(10), completedOn: J(12) }, { status: 'OPEN', end: J(30) }, { status: 'IN PROGRESS', end: J(20) }]);
    expect([step.state, step.end, step.completedOn]).toEqual(['open', J(30), null]);
    step = mergedStep(s, [{ status: 'COMPLETED', end: J(10), completedOn: J(12) }, { status: 'Completed', end: J(25), completedOn: J(24) }, { status: 'CANCELLED', end: J(29) }]);
    expect([step.state, step.end, step.completedOn]).toEqual(['done', J(25), J(24)]);
    step = mergedStep(s, [{ status: 'COMPLETED', completedOn: J(28) }, { status: 'COMPLETED', end: J(27) }]);
    expect([step.end, step.completedOn]).toEqual([J(28), J(28)]);
    step = mergedStep(s, [{ status: 'OPEN' }, { status: 'CANCELLED', end: J(5) }]);
    expect([step.state, step.end]).toEqual(['open', null]);
    step = mergedStep(s, [{ status: 'CANCELLED', end: J(5), cancelledOn: J(3) }, { status: 'Cancelled', end: J(9), cancelledOn: J(2) }]);
    expect([step.state, step.end, step.cancelledOn]).toEqual(['cancelled', J(9), J(3)]);
    expect(mergedStep(s, [{ status: 'CANCELLED', end: J(5) }]).cancelledOn).toBeNull();
    expect(mergedStep(s, []).state).toBe('open');
  });

  it('R-SCH-55 the merged comments: one line per comment, the lines named, a duplicate once, capped', () => {
    const members = [
      { label: 'P1', comments: 'Waiting for the supplier' }, { label: 'P2', comments: '' }, { label: 'P3', comments: '  ' },
      { label: 'P4', comments: 'Drawing late' }, { label: 'P5', comments: 'waiting for the supplier' },
    ];
    expect(mergedComments('', members)).toBe('P1, P5: Waiting for the supplier\nP4: Drawing late');
    expect(mergedComments('Own note\nP4: Drawing late', members)).toBe('Own note\nP4: Drawing late\nP1, P5: Waiting for the supplier');
    expect(mergedComments('Own note', [])).toBe('Own note');
    const long = mergedComments('', [1, 2, 3, 4, 5].map((i) => ({ label: `P${i}`, comments: String.fromCharCode(64 + i).repeat(9000) })));
    expect(long.length).toBeLessThanOrEqual(30000);
    // The engine names no noun of a pack; the Tracker says its own sentence (Dom_LevelConvert.COMMENTS_OVERFLOW) through `levelChange.noteOverflow`.
    expect(long).toContain('(more comments: on the deleted items)');
    const tracker = mergedComments('', [1, 2, 3, 4, 5].map((i) => ({ label: `P${i}`, comments: String.fromCharCode(64 + i).repeat(9000) })), undefined, '(more comments: on the deleted activities)');
    expect(tracker.length).toBeLessThanOrEqual(30000);
    expect(tracker).toContain('(more comments: on the deleted activities)');
    expect(long).toContain(`P3: ${'C'.repeat(10)}`);
  });

  it('R-SCH-56, R-SCH-58 equal parts to the cent, and the notes of a conversion', () => {
    expect(equalParts(1000, 3)).toEqual([333, 333, 334]);
    expect(equalParts(0, 2)).toEqual([0, 0]);
    expect(equalParts(100, 0)).toEqual([]);
    expect(amountsAddUp([{ amount: 100, same: ['USD'] }, { amount: 0, same: ['CAD'] }, { amount: 50, same: ['usd'] }])).toBe(true);
    expect(amountsAddUp([{ amount: 100, same: ['USD'] }, { amount: 50, same: ['CAD'] }])).toBe(false);
    const note = convertedNote('the Project line', 'Change of level (V-298)');
    expect(note).toBe('Change of level (V-298): converted to the Project line.');
    expect(deletedByConversion(`Old | ${note}`, 'Change of level (V-298)')).toBe(true);
    expect(deletedByConversion(`${note} | touched since`, 'Change of level (V-298)')).toBe(false);
    expect(reopenedNote('2027-02-01', 'Ana', 'No budget', 'Change of level (V-298)')).toBe('Change of level (V-298): reopened; it was Cancelled on 2027-02-01 by Ana: No budget.');
  });
});

describe('changing the level of a type (F-SCH-41, R-SCH-52..56, R-SCH-58, R-SCH-59)', () => {
  const all = () => f.ws.store.table('activity').all();
  const living = () => all().filter((rec) => !rec._deletedOn);

  it('R-SCH-53, R-SCH-55 convert PN Levels to Project: one project activity, tasks moved, the old ones deleted with a note; one undo brings all back', () => {
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
    const a1 = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-10', leadTime: 5, comments: 'Waiting', forecastedTotalCost: 1000 });
    const a2 = f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-25', status: 'IN PROGRESS', forecastedTotalCost: 500 });
    f.ws.store.tx({ label: 'task' }, (w) => w.insert('task', { activity: a1.id, title: 'Call' }));
    const impact = levelImpact(f.services, type.id, 'PROJECT');
    expect(impact.ok && [impact.value.merge, impact.value.itemCount, impact.value.subItemCount, impact.value.choices, impact.value.projects[0]!.label]).toEqual([true, 2, 1, ['convert', 'delete'], 'P-100']);
    const entries = f.ws.store.exportHistory().undo.length;
    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created, result.value.refused]).toEqual([2, 1, []]);
    expect(f.ws.store.exportHistory().undo.length).toBe(entries + 1);
    expect(f.get('activityType', type.id).level).toBe('PROJECT');
    const [merged] = living();
    expect(living()).toHaveLength(1);
    expect([merged!.transition ?? null, merged!.status, merged!.forecastedCompletionDate, merged!.forecastedTotalCost]).toEqual([null, 'IN PROGRESS', '2027-03-25', 1500]);
    // R-SCH-57: the new activity says what it took and that the past stays on the old ones (Dom_LevelPast.TargetNote).
    expect(merged!.comments).toBe('0332417130: Waiting\nChange of level (V-299): takes the forecast from 2027-01 of the PN Level items 0332417130, 0332417131; their past (actual 0.00, baseline 0.00) stays on them.');
    expect(f.ws.store.table('task').all().map((task) => task.activity)).toEqual([merged!.id]);
    expect(String(f.get('activity', a1.id).comments)).toBe('Waiting | Change of level (V-298): converted to the Project line.');
    expect(f.get('activity', a2.id)._deletedOn).toBeTruthy();
    // R-SCH-59: a deleted activity does not come back on a level its type no longer has.
    expect(f.ws.store.restore({ entity: 'activity', id: a2.id }).refusal?.message).toMatch(/cannot come back: its type is now a Project step/);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.get('activityType', type.id).level).not.toBe('PROJECT');
    expect(living().map((rec) => rec.id).sort()).toEqual([a1.id, a2.id].sort());
    expect(f.get('activity', a1.id).comments).toBe('Waiting');
    expect(f.ws.store.table('task').all().map((task) => task.activity)).toEqual([a1.id]);
  });

  it('R-SCH-56 convert Project to PN Levels: copied on each open PN Level, the cost in equal parts, the tasks to the first', () => {
    const type = f.projectTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
    const source = f.activity({ type: type.id, forecastedCompletionDate: '2027-04-10', status: 'IN PROGRESS', comments: 'Note', forecastedTotalCost: 1001 });
    f.ws.store.tx({ label: 'task' }, (w) => w.insert('task', { activity: source.id, title: 'Call' }));
    const NOTE = 'Change of level (V-299): takes the forecast from 2027-01 of the Project item; its past (actual 0.00, baseline 0.00) stays on it.';
    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created]).toEqual([1, 2]);
    const copies = living();
    expect(copies.map((rec) => rec.transition)).toEqual([f.x1.id, f.x2.id]);
    expect(copies.map((rec) => [rec.status, rec.forecastedCompletionDate, rec.comments, rec.forecastedTotalCost])).toEqual([
      ['IN PROGRESS', '2027-04-10', `Note\n${NOTE}`, 500], ['IN PROGRESS', '2027-04-10', `Note\n${NOTE}`, 501],
    ]);
    expect(f.ws.store.table('task').all().map((task) => task.activity)).toEqual([copies[0]!.id]);
    // The reverse conversion restores the project activity the first one deleted (R-SCH-58).
    const back = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(back.ok && [back.value.converted, back.value.created]).toEqual([2, 0]);
    expect(living().map((rec) => rec.id)).toEqual([source.id]);
    // The cost went with the conversion and comes back with it: never counted twice (Ref_LevelWrite.TakeCostOff).
    expect(f.get('activity', source.id).forecastedTotalCost).toBe(1001);
  });

  it('R-SCH-54, R-SCH-56 delete removes the activities of the old level; a project without open PN Level is left as it is by a conversion', () => {
    const type = f.projectTypes[0]!;
    const source = f.activity({ type: type.id });
    f.ws.store.tx({ label: 'close' }, (w) => { w.update('transition', f.x1.id, { status: 'COMPLETED' }); w.update('transition', f.x2.id, { status: 'CANCELLED' }); });
    const impact = levelImpact(f.services, type.id, 'TRANSITION');
    expect(impact.ok && impact.value.projects[0]!.refusal).toMatch(/no open PN Level/);
    const kept = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(kept.ok && [kept.value.converted, kept.value.refused.length]).toEqual([0, 1]);
    expect(living().map((rec) => rec.id)).toEqual([source.id]);
    // The level did not change any more, but the activity still lives on the other level: Leave is offered (R-SCH-53).
    const again = levelImpact(f.services, type.id, 'TRANSITION');
    expect(again.ok && [again.value.levelChanges, again.value.needsQuestion, again.value.choices]).toEqual([false, true, ['convert', 'delete', 'leave']]);
    const deleted = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'delete' });
    expect(deleted.ok && deleted.value.log).toBe(`Type '${type.name}' moved from Project to PN Level: 1 item(s) on the Project lines deleted (Restore Deleted brings them back); by project: P-100: 1.`);
    expect(living()).toHaveLength(0);
  });
});
