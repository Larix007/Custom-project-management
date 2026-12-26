// Project events and the Delete key over state cells, on a Tracker workspace (R-SCH-74..77, R-SCH-92, R-SCH-105).
import { beforeEach, describe, expect, it } from 'vitest';
import { RefusalError } from '../../../src/domain/model/records';
import { readDraft } from '../../../src/domain/records/validate';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { applyClear, planClear } from '../../../src/application/work/clear';
import { eventCount, eventLine, projectEvents } from '../../../src/application/work/events';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
beforeEach(async () => { f = await trackerFixture(); });
const tx = <T>(run: (w: Parameters<Parameters<TrackerFixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);
const refusal = (run: () => unknown): string => {
  try { run(); } catch (error) { if (error instanceof RefusalError) return error.refusal.code; throw error; }
  return '';
};

describe('project events (R-SCH-74..77)', () => {
  it('R-SCH-74 an event needs a date and a description of at most 4000 characters', () => {
    expect(refusal(() => tx((w) => w.insert('projectEvent', { project: f.project.id, eventDate: '2027-02-10', description: '  ' })))).toBe('WORK_EVENT_REQUIRED');
    expect(refusal(() => tx((w) => w.insert('projectEvent', { project: f.project.id, eventDate: '2027-02-10', description: 'x'.repeat(4001) })))).toBe('WORK_EVENT_TOO_LONG');
    const event = tx((w) => w.insert('projectEvent', { project: f.project.id, eventDate: '2027-02-10', budgetMonth: '2027-02', description: 'Tooling late' }));
    expect(f.get('projectEvent', event.id).budgetMonth).toBe('2027-02');
  });

  it('R-SCH-74 EventProblem of Tst_ProjectEvent: the sentences of the Tracker whatever the way in, the reserved category refused, the description kept clean', () => {
    const said = (values: Record<string, unknown>): string => {
      const saved = f.ws.store.tryTx({ label: 'test' }, (w) => w.insert('projectEvent', { project: f.project.id, eventDate: '2026-11-04', description: 'Supplier delay', ...values }));
      return saved.ok ? '' : refusalText(createI18n({ locale: 'en', labels: f.ws.config.pack().labels }), saved.refusal);
    };
    expect(said({ budgetMonth: '2026-11', expenseCategory: 'tooling' })).toBe('');
    expect(said({ eventDate: null })).toBe('Enter the date of the event.');
    expect(said({ eventDate: 'not a date' })).toBe('The date of the event does not read: type it as yyyy-mm-dd or choose it in the calendar.');
    expect(said({ description: '  \r\n ' })).toBe('Describe the event.');
    expect(said({ description: 'a'.repeat(4000) })).toBe('');
    expect(said({ description: ` ${'a'.repeat(4000)}\r\n` })).toBe('');
    expect(said({ description: 'a'.repeat(4001) })).toBe('The description holds 4001 characters: 4000 at most.');
    expect(said({ budgetMonth: 'Month 13' })).toBe("The budget month 'Month 13' does not read: choose one in the list.");
    expect(said({ expenseCategory: 'FOOD' })).toBe("'FOOD' is not an expense category: choose one in the list.");
    expect(said({ expenseCategory: 'ADJUSTMENT' })).toBe("'ADJUSTMENT' is not an expense category: choose one in the list.");
    const def = f.ws.store.entityDef('projectEvent')!;
    const typed = readDraft(def, { eventDate: '', description: ' ' });
    expect(typed.problems.filter((problem) => problem.field !== 'project').map((problem) => refusalText(createI18n({ locale: 'en', labels: f.ws.config.pack().labels }), problem))).toEqual(['Enter the date of the event.', 'Describe the event.']);
    // NewRecord of Tst_ProjectEvent: line breaks alike, trimmed; the category in upper case.
    const event = tx((w) => w.insert('projectEvent', { project: f.project.id, eventDate: '2026-11-04', expenseCategory: ' tooling ', description: '  First line\r\nsecond line\rthird  ' }));
    expect(f.get('projectEvent', event.id)).toMatchObject({ description: 'First line\nsecond line\nthird', expenseCategory: 'TOOLING' });
    // A category a file brought stays editable around it.
    f.ws.store.tx({ label: 'file', asStored: true }, (w) => w.update('projectEvent', event.id, { expenseCategory: 'ADJUSTMENT' }));
    tx((w) => w.update('projectEvent', event.id, { description: 'Other' }));
    expect(f.get('projectEvent', event.id).expenseCategory).toBe('ADJUSTMENT');
  });

  it('R-SCH-75, R-SCH-77 lists the events of a project, the oldest first, with one-line texts', () => {
    tx((w) => {
      w.insert('projectEvent', { project: f.project.id, eventDate: '2027-03-01', budgetMonth: '2027-03', description: 'Second' });
      w.insert('projectEvent', { project: f.project.id, eventDate: '2027-02-01', budgetMonth: '2027-02', description: 'First\nline two' });
    });
    expect(projectEvents(f.services, f.project.id).map((event) => eventLine(event.description))).toEqual(['First / line two', 'Second']);
    expect(projectEvents(f.services, f.project.id, '2027-03').map((event) => event.description)).toEqual(['Second']);
    expect(eventLine('a'.repeat(200))).toHaveLength(160);
    expect(eventLine('a'.repeat(200)).endsWith('...')).toBe(true);
    expect([eventCount(0), eventCount(1), eventCount(3)]).toEqual(['', '1 event', '3 events']);
  });
});

describe('the Delete key over cells (R-SCH-92, R-SCH-105)', () => {
  it('R-SCH-92, R-SCH-105 a state cell aims at its record, a date cell is cleared; the tasks of a deleted activity go with it; one undo', () => {
    const [a, b] = f.partTypes;
    tx((w) => { w.update('activityType', a!.id, { taskTemplate: 'One|Two' }); w.update('activityType', b!.id, { taskTemplate: 'Solo' }); });
    const first = f.activity({ transition: f.x1.id, type: a!.id });
    const second = f.activity({ transition: f.x1.id, type: b!.id, forecastedCompletionDate: '2027-04-01' });
    const tasks = f.ws.store.table('task').all();
    const ofFirst = tasks.filter((task) => task.activity === first.id);
    const solo = tasks.find((task) => task.activity === second.id)!;
    const plan = planClear(f.services, [
      { entity: 'activity', id: first.id, showed: 'state' }, { entity: 'task', id: ofFirst[0]!.id, showed: 'state' }, { entity: 'task', id: solo.id, showed: 'state' },
      { entity: 'activity', id: second.id, showed: { field: 'forecastedCompletionDate' } }, { entity: 'activity', id: 'gone', showed: 'state' },
    ]);
    expect([plan.items.map((rec) => rec.id), plan.subItems.map((rec) => rec.id), plan.cleared.length]).toEqual([[first.id], [solo.id], 1]);
    expect(plan.question).toBe('Pressing Delete removes 1 activity and 1 task (Restore Deleted brings them back), and empties 1 cell. Continue?');
    const done = applyClear(f.services, plan);
    expect(done.ok && done.value).toEqual({ deleted: 2, cleared: 1, failures: [] });
    // R-SCH-92, R-SCH-105: marked, nothing erased; the tasks of the activity are marked with it.
    expect(f.get('activity', first.id)._deletedOn).toBeTruthy();
    expect(ofFirst.every((task) => f.get('task', task.id)._deletedOn)).toBe(true);
    expect(f.get('task', solo.id)._deletedOn).toBeTruthy();
    expect(f.get('activity', second.id).forecastedCompletionDate ?? null).toBeNull();
    f.ws.store.undo();
    expect(f.get('activity', first.id)._deletedOn).toBeFalsy();
    expect(f.get('activity', second.id).forecastedCompletionDate).toBe('2027-04-01');
    expect(planClear(f.services, [{ entity: 'activity', id: second.id, showed: { field: 'comments' } }]).question).toBe('');
    // R-SCH-92 several records: the plural is the one of the entity ("activities"), never a letter added to its name.
    const several = planClear(f.services, [{ entity: 'activity', id: first.id, showed: 'state' }, { entity: 'activity', id: second.id, showed: 'state' }]);
    expect(several.question).toBe('Pressing Delete removes 2 activities (Restore Deleted brings them back). Continue?');
  });
});
