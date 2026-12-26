// The change of level of an activity type: oracles ported from tests/Tst_LevelConvert.bas and Tst_LevelChange.bas, and the use case on a Tracker workspace.
// Inventory: R-SCH-08, C-SCH-06 (the level of a type), C-SCH-45 (comments capped at 30000), C-SCH-53 (choices and notes), C-SCH-61 (restore refused off level).
import { beforeEach, describe, expect, it } from 'vitest';
import { changeTypeLevel, levelImpact } from '../../../src/application/work/level-change';
import { levelQuestionOf } from '../../../src/application/work/level-question';
import type { Rec } from '../../../src/domain/model/records';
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
    const note = convertedNote('the project activity', 'Change of level (V-298)');
    expect(note).toBe('Change of level (V-298): converted to the project activity.');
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
    // Ref_LevelStage.MergeHead, then Dom_LevelPast.TargetNote (R-SCH-57), then the comments of the old ones, each with its part.
    expect(merged!.comments).toBe('Change of level (V-298): created in place of 2 PN Level activity(ies): 2 deleted the same day.\n'
      + 'Change of level (V-299): takes the forecast from 2027-01 of the PN Level activities 0332417130, 0332417131; their past (actual 0.00, baseline 0.00) stays on them.\n0332417130: Waiting');
    expect(f.ws.store.table('task').all().map((task) => task.activity)).toEqual([merged!.id]);
    expect(String(f.get('activity', a1.id).comments)).toBe('Waiting | Change of level (V-298): converted to the project activity; its forecast cost 10.00 moved there.');
    expect(f.get('activity', a2.id)._deletedOn).toBeTruthy();
    // R-SCH-59: a deleted activity does not come back on a level its type no longer has (the words of Dom_LevelChange.RestoreLevelProblem).
    expect(f.ws.store.restore({ entity: 'activity', id: a2.id }).refusal?.message).toMatch(/cannot come back: its activity type is now a project step, and this activity is on PN Levels\. Set the level of the type back first/);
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
    const NOTE = 'Change of level (V-299): takes the forecast from 2027-01 of the project activity; its past (actual 0.00, baseline 0.00) stays on it.';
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
    expect(deleted.ok && deleted.value.log).toBe(`Activity type '${type.name}' stays a PN Level step: 1 activity(ies) left on the project row deleted (Setup > Restore Deleted... brings them back once the level is set back); by project: P-100: 1.`);
    expect(living()).toHaveLength(0);
  });
});

// The words of the question, of the report and of the log: the oracles of Tst_LevelConvert (TestQuestion, TestReport),
// read through the product - the labels of the pack - and not from a copy of the sentences.
describe('what a change of level says (R-SCH-53..56, Tst_LevelConvert)', () => {
  const setup = (type: Rec): Rec => { f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] })); return type; };

  it('R-SCH-53 the question of a merge: the head, a line per project, what Delete takes, who cites the type, what the answers do', () => {
    const type = setup(f.partTypes[0]!);
    const a1 = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-10', leadTime: 5, forecastedTotalCost: 100000 });
    f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-25', forecastedTotalCost: 20000 });
    f.ws.store.tx({ label: 'cite' }, (w) => {
      w.insert('task', { activity: a1.id, title: 'Call' });
      const template = w.insert('milestoneTemplate', { name: 'Cited' });
      w.insert('milestone', { template: template.id, name: 'Gate C', level: 'TRANSITION', closingType: type.id });
    });
    const impact = levelImpact(f.services, type.id, 'PROJECT');
    if (!impact.ok) throw new Error(impact.refusal.message);
    const { value } = impact;
    expect(value.question).toBe(`Change the level of '${type.name}' from PN Level to Project. 2 activity(ies) of this type are on PN Levels, in 1 project(s): there, they would belong nowhere.`);
    expect(value.projects.map((project) => project.plan)).toEqual(['P-100: 2 activity(ies) (0332417130, 0332417131), forecast cost 1,200.00 -> one project activity, taking forecast 1,200.00 from 2027-01.']);
    expect(value.facts).toEqual([
      'Delete takes their 1 task(s) along.',
      'Deleting them also takes their budget out of the totals, actual and baseline included. To keep it, choose Convert: the past stays on the old activities.',
      'The Milestone(s) Gate C (Cited) cite this type on its old level: they will read it Missing, or Completed where Convert keeps an old activity with its past; change them in Milestone Templates.',
    ]);
    expect(value.foot[0]).toMatch(/^Convert \(recommended\): project by project, its PN Level activities become ONE project activity: /);
    expect(value.foot.join(' ')).toContain('The baseline is not changed: take a baseline revision to bring the new activities in. A project marked NOT converted');
    // Leave is an answer only when the type keeps its level; the change is one gesture here, that Undo takes back.
    expect(value.foot.join(' ')).not.toContain('Leave them as they are');
    expect(value.foot.at(-1)).toContain('One Undo takes back the whole change');
  });

  it('R-SCH-55, R-CFG-26 the report of a merge: created from the parts named, what it takes, the totals checked, the fate of the old ones; no doubled period', () => {
    const type = setup(f.partTypes[0]!);
    const a1 = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-10', leadTime: 5, forecastedTotalCost: 100000 });
    f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-25', forecastedTotalCost: 20000, status: 'BLOCKED' });
    f.ws.store.tx({ label: 'task' }, (w) => w.insert('task', { activity: a1.id, title: 'Call' }));
    const done = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    if (!done.ok) throw new Error(done.refusal.message);
    const { head, lines, refused, log } = done.value;
    expect(head).toBe(`Activity type '${type.name}' is a Project step. 1 project(s) converted, 0 not converted. The baseline is not changed: take a baseline revision to bring the new activities in. Project by project:`);
    expect(refused).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^P-100: one project activity created from 2 PN Level activity\(ies\) \(0332417130, 0332417131\): Blocked, \d{4}-\d\d-\d\d to 2027-03-25; it takes their forecast 1,200\.00 from 2027-01; totals of the type in the project, the same before and after: forecast 1,200\.00, actual 0\.00, baseline 0\.00; 1 task\(s\) moved to it\. The PN Level activities: 2 deleted the same day\.$/i);
    expect(log).not.toContain('..');
  });

  it('R-SCH-56 the report of a split: copied on the open PN Levels, the part of each and the cent on the last one; the way back is said restored', () => {
    const type = setup(f.projectTypes[0]!);
    f.activity({ type: type.id, forecastedCompletionDate: '2027-04-10', forecastedTotalCost: 10001 });
    const impact = levelImpact(f.services, type.id, 'TRANSITION');
    expect(impact.ok && impact.value.projects[0]!.plan).toBe('P-100: the project activity, forecast cost 100.01 -> one activity on each of its 2 open PN Level(s), forecast 100.01 from 2027-01 in 2 equal part(s).');
    const split = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(split.ok && split.value.lines).toEqual(['P-100: the project activity copied on 2 open PN Level(s) (2 created); forecast 100.01 from 2027-01 shared out: 50.00 each, 50.01 on the last one; '
      + 'totals of the type in the project, the same before and after: forecast 100.01, actual 0.00, baseline 0.00. The project activity is deleted.']);
    const back = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(back.ok && back.value.lines[0]).toContain('P-100: the project activity deleted by an earlier change of level restored and completed from 2 PN Level activity(ies)');
  });

  it('R-SCH-55, R-SCH-56 the reports count the ECE rows that stay on the old activities (MergeReport, SplitReport)', () => {
    const ece = (values: Record<string, unknown>): void => void f.ws.store.tx({ label: 'ece' }, (w) => w.insert('eceEntry', {
      project: f.project.id, eceCategory: 'Engineering', eceType: 'Design', sourceFile: 'a.xlsx', dossier: 'a.xlsx', importedOn: '2027-01-02T00:00:00.000Z', ...values,
    }));
    const lower = setup(f.partTypes[0]!);
    const item = f.activity({ transition: f.x1.id, type: lower.id, forecastedCompletionDate: '2027-03-10' });
    ece({ activity: item.id, partNumber: '0332417130', workType: 'A' });
    ece({ activity: item.id, partNumber: '0332417130', workType: 'B' });
    const asked = levelImpact(f.services, lower.id, 'PROJECT');
    expect(asked.ok && asked.value.facts.join('\n')).toContain('With Delete, their 2 ECE row(s) stay in the workspace, hidden with them.');
    const merged = changeTypeLevel(f.services, { typeId: lower.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(merged.ok && merged.value.lines[0]).toContain('; 2 ECE row(s) stay on the PN Level activities (an ECE row belongs to the part of its folder). The PN Level activities: ');
    const upper = setup(f.projectTypes[0]!);
    ece({ activity: f.activity({ type: upper.id, forecastedCompletionDate: '2027-04-10' }).id });
    const split = changeTypeLevel(f.services, { typeId: upper.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(split.ok && split.value.lines[0]).toContain('; 1 ECE row(s) without a part stay on the project activity. The project activity ');
  });

  it('R-SCH-55, R-SCH-56 the refusals say what to fix, and when: a cancelled activity with a cost, costs that do not add up, one deleted by hand, no open PN Level', () => {
    const type = setup(f.partTypes[0]!);
    const a1 = f.activity({ transition: f.x1.id, type: type.id, forecastedTotalCost: 1000, currency: 'USD' });
    const a2 = f.activity({ transition: f.x2.id, type: type.id, forecastedTotalCost: 1000, currency: 'CAD' });
    const refusal = (level: string): string | undefined => { const impact = levelImpact(f.services, type.id, level); return impact.ok ? impact.value.projects[0]?.refusal : impact.refusal.message; };
    const again = ', then open the type again in Activity Types and Save: the conversion is offered again for what is left on the other level';
    expect(refusal('PROJECT')).toBe('their forecast costs cannot be added up: different currencies, expense categories or budget types, or a manual spread. Give them the same values, and Even, Start or End as Spread Mode, '
      + 'in their activity forms (Cancel this question first: once the type is saved, the Schedule no longer shows them), then Save the type again');
    f.ws.store.tx({ label: 'align' }, (w) => w.update('activity', a2.id, { currency: 'USD' }));
    // A project activity of the type already there, Cancelled with a cost of its own (data written outside the application).
    const tables = JSON.parse(JSON.stringify(f.ws.store.exportTables())) as Record<string, Rec[]>;
    const model = tables['activity']!.find((rec) => rec.id === a1.id)!;
    tables['activity']!.push({ ...model, id: 'holder', transition: null, status: 'CANCELLED', cancelledOn: '2027-01-01', forecastedTotalCost: 500 } as Rec);
    f.ws.store.load(tables, f.ws.store.metaEntries());
    expect(refusal('PROJECT')).toBe(`the project activity of this type already there is Cancelled and carries a forecast cost of its own. Set its cost to 0 or reopen it once the type is a Project step${again}`);
    const kept = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(kept.ok && kept.value.refused[0]).toMatch(/^P-100: NOT converted, the project activity .*\. Its 2 activity\(ies\) stay as they are on PN Levels: the Schedule does not show them now, their cost still counts in the forecast\.$/);
    f.ws.store.undo();
    f.ws.store.tx({ label: 'by hand' }, (w) => { w.softDelete('activity', ['holder']); });
    expect(refusal('PROJECT')).toBe(`a project activity of this type deleted by hand holds the place on the project row. Restore it (Setup > Restore Deleted...) once the type is a Project step${again}`);
  });

  it('R-CFG-23 the level is not changed under its activities without the question: the write of any screen is refused unless it was answered; a Milestone that cites the type asks a Yes or a No', () => {
    const type = setup(f.partTypes[0]!);
    const write = (level: string) => f.ws.store.tryTx({ label: 'Edit' }, (w) => { w.update('activityType', type.id, { level }); });
    const spoken = { ...f.services };
    expect(levelQuestionOf(spoken, 'activityType', { before: f.get('activityType', type.id), values: { level: 'PROJECT' } }, false)).toBeUndefined();
    const a1 = f.activity({ transition: f.x1.id, type: type.id });
    const refused = write('PROJECT');
    expect(!refused.ok && [refused.refusal.code, refused.refusal.field]).toEqual(['WORK_LEVEL_ASKS', 'level']);
    expect(f.get('activityType', type.id).level).toBe('TRANSITION');
    const typed = { before: f.get('activityType', type.id), values: { level: 'PROJECT' } };
    expect(levelQuestionOf(spoken, 'activityType', typed, false)).toMatchObject({ itemCount: 1, choices: ['convert', 'delete'] });
    expect(levelQuestionOf(spoken, 'activityType', { ...typed, values: { name: 'Other' } }, false)).toBeUndefined();
    f.ws.store.tx({ label: 'gone' }, (w) => {
      w.softDelete('activity', [a1.id]);
      const template = w.insert('milestoneTemplate', { name: 'Cited' });
      w.insert('milestone', { template: template.id, name: 'Gate C', level: 'TRANSITION', closingType: type.id });
    });
    // Dom_LevelChange.LevelChangeQuestion without activity: who cites the type, then Yes or No.
    const cited = levelQuestionOf(spoken, 'activityType', typed, false)!;
    expect([cited.itemCount, cited.question, cited.facts]).toEqual([0, `Change the level of '${type.name}' from PN Level to Project?\n\nNo activity of this type exists on PN Levels.`,
      ['The Milestone(s) Gate C (Cited) cite this type on PN Levels: they will read it Missing; change them in Milestone Templates.']]);
    expect(write('PROJECT').ok).toBe(true);
  });
});

describe('a change of level is whole or nothing (R-SCH-54)', () => {
  it('R-SCH-54 an activity a Milestone requires is converted with its type; when a rule refuses halfway, the level is put back and nothing enters the history', () => {
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => {
      w.update('activityType', type.id, { taskTemplate: null, predecessors: [] });
      const template = w.insert('milestoneTemplate', { name: 'Cited' });
      w.insert('milestone', { template: template.id, name: 'Gate C', level: 'TRANSITION', closingType: type.id });
      w.update('project', f.project.id, { milestoneTemplate: template.id });
    });
    const a1 = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-10' });
    expect(f.ws.store.softDelete('activity', [a1.id], { label: 'Delete' }).ok).toBe(false);

    let refusing = true;
    f.ws.store.addRule({ name: 'test.halfway', onSoftDelete: (ctx) => (refusing && ctx.entity === 'activity' ? { code: 'TEST', message: 'Not now.' } : undefined) });
    const entries = f.ws.store.exportHistory().undo.length;
    const refused = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(!refused.ok && refused.refusal.message).toBe('Not now.');
    expect(f.get('activityType', type.id).level).toBe('TRANSITION');
    expect(f.ws.store.table('activity').all().map((rec) => rec.id)).toEqual([a1.id]);
    expect(f.ws.store.exportHistory().undo.length).toBe(entries);

    refusing = false;
    const done = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(done.ok && [done.value.converted, done.value.created]).toEqual([1, 1]);
  });
});
