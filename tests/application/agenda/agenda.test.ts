// The agenda read from a workspace, on both packs: the same query serves the
// view and the dashboard widgets; follow-up dates and comments are written by
// their use cases, one history entry per gesture.
import { beforeEach, describe, expect, it } from 'vitest';
import { agendaWeeks, followUpWarnings, postponeFollowUp, readAgenda, saveComments } from '../../../src/application/agenda/agenda';
import { genericFixture, trackerFixture, type TrackerFixture } from '../work/support';

describe('the agenda of a Tracker workspace (F-PLN-51..55, R-PLN-64..76)', () => {
  let f: TrackerFixture;
  beforeEach(async () => { f = await trackerFixture(); });
  const ids = () => readAgenda(f.ws)!.lines.map((line) => line.id);

  it('R-PLN-64, R-PLN-67, C-PLN-57, C-PLN-58 shows the open activities late or within the weeks of the user, with their tasks; 4 weeks and 14 days by default', () => {
    const type = f.partTypes[0]!;
    const late = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-01-05', leadTime: 0 });
    const soon = f.activity({ type: type.id, transition: f.x2.id, forecastedCompletionDate: '2027-01-25', leadTime: 0 });
    const far = f.activity({ type: f.partTypes[1]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-09-01', leadTime: 0 });
    const task = f.ws.store.tx({ label: 't' }, (w) => w.insert('task', { activity: soon.id, title: 'Call supplier', forecastDate: '2027-01-20' }));
    const view = readAgenda(f.ws)!;
    expect([view.weeks, view.options.warningDays, view.today]).toEqual([4, 14, '2027-01-15']);
    expect(view.lines.map((line) => line.id)).toEqual([late.id, soon.id, task.id]);
    expect(view.lines.map((line) => line.band)).toEqual(['overdue', '2027-01-18', '2027-01-18']);
    expect(view.lines[0]!.label).toBe(`P-100 / 0332417130 / ${type.name}`);
    expect([view.result.overdue, view.result.groups]).toEqual([1, 2]);
    expect(ids()).not.toContain(far.id);
    // R-PLN-75, C-PLN-56, C-DAT-45: the number of weeks is a setting of the user (AgendaWeeks); an unreadable one falls back on the default.
    f.ws.settings.set('Tracker_AgendaWeeks', 26);
    expect(agendaWeeks(f.ws, view.options)).toBe(26);
    expect(readAgenda(f.ws, { weeks: 40 })!.lines.map((line) => line.id)).toContain(far.id);
    expect(readAgenda(f.ws, { projectId: 'nope' })!.lines).toEqual([]);
  });

  it('F-PLN-55, R-PLN-74, C-PLN-65 Postpone Follow-up writes the follow-up date only: the plan does not move; the warnings are asked first', () => {
    const activity = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-01-20', leadTime: 0 });
    const target = { kind: 'item' as const, id: activity.id };
    expect(followUpWarnings(f.ws, target, '2027-01-18')).toEqual({ ok: true, value: [] });
    expect(followUpWarnings(f.ws, target, '2027-01-10')).toMatchObject({ ok: true, value: [{ kind: 'past' }] });
    expect(followUpWarnings(f.ws, target, '2027-02-10')).toMatchObject({ ok: true, value: [{ kind: 'late', date: '2027-01-20' }] });
    expect(postponeFollowUp(f.ws, target, '2027-02-10', 'Postpone Follow-up').ok).toBe(true);
    const stored = f.get('activity', activity.id);
    expect([stored.postponedUntil, stored.forecastedCompletionDate]).toEqual(['2027-02-10', '2027-01-20']);
    // Ranked on its follow-up date: out of the 4 weeks, shown with 8.
    expect(readAgenda(f.ws)!.lines).toEqual([]);
    const line = readAgenda(f.ws, { weeks: 8 })!.lines[0]!;
    expect([line.next, line.due, line.flags.includes('postponedPastDue')]).toEqual(['2027-02-10', '2027-01-20', true]);
    expect(postponeFollowUp(f.ws, target, null, 'Postpone Follow-up').ok).toBe(true);
    expect(f.get('activity', activity.id).postponedUntil ?? null).toBeNull();
    // The two changes of the same date, moments apart, are one entry of the history: one undo takes both back.
    f.ws.store.undo();
    expect(f.get('activity', activity.id).postponedUntil ?? null).toBeNull();
    expect(f.get('activity', activity.id).forecastedCompletionDate).toBe('2027-01-20');
    expect(postponeFollowUp(f.ws, { kind: 'item', id: 'gone' }, '2027-02-10', 'x').ok).toBe(false);
  });

  it('F-PLN-53, R-PLN-76 comments typed in the agenda are written in one gesture; one changed elsewhere since is left and counted', () => {
    const activity = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-01-20', leadTime: 0 });
    const task = f.ws.store.tx({ label: 't' }, (w) => w.insert('task', { activity: activity.id, title: 'Call', forecastDate: '2027-01-18', comments: 'Old' }));
    const done = saveComments(f.ws, [
      { kind: 'item', id: activity.id, value: 'Waiting for the drawing', shown: '' },
      { kind: 'sub', id: task.id, value: 'Mine', shown: 'Something else' },
      { kind: 'sub', id: 'gone', value: 'x', shown: '' },
    ], 'Agenda comments');
    expect(done).toEqual({ ok: true, value: { written: 1, gone: 1, changed: 1 } });
    expect([f.get('activity', activity.id).comments, f.get('task', task.id).comments]).toEqual(['Waiting for the drawing', 'Old']);
    expect(readAgenda(f.ws)!.lines.map((line) => line.comments)).toEqual(['Waiting for the drawing', 'Old']);
  });

  it('"My items": the activities of the lines a person is assigned to', () => {
    const mine = f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-01-20', leadTime: 0 });
    f.activity({ type: f.partTypes[0]!.id, transition: f.x2.id, forecastedCompletionDate: '2027-01-21', leadTime: 0 });
    expect(readAgenda(f.ws, { mine: 'Ana' })!.lines).toEqual([]);
    const people = f.ctx().options.people;
    if (!people?.persons || !people.assignments) throw new Error('the pack declares its people');
    const { persons, assignments } = people;
    f.ws.store.tx({ label: 't' }, (w) => {
      const person = w.insert(persons.entity, { [persons.fields.firstName!]: 'Ana', [persons.fields.lastName!]: 'Diaz' });
      const role = w.table('role').all().find((rec) => rec.scope !== 'PROJECT')!;
      w.insert(assignments.entity, { project: f.project.id, transition: f.x1.id, [assignments.fields.person]: person.id, [assignments.fields.role]: role.id });
    });
    expect(readAgenda(f.ws, { mine: 'Ana Diaz' })!.lines.map((line) => line.id)).toEqual([mine.id]);
  });
});

describe('the agenda of the generic pack: the same engine on recursive tasks', () => {
  it('reads tasks and nested sub-tasks, the lead taken from the start date, "my items" from the assignee', async () => {
    const f = await genericFixture();
    const made = f.ws.store.tx({ label: 't' }, (w) => {
      const ana = w.insert('person', { name: 'Ana Diaz' });
      const task = w.insert('workItem', { project: f.project.id, title: 'Maquette', start: '2027-01-12', due: '2027-01-22', assignee: ana.id });
      const sub = w.insert('workItem', { project: f.project.id, parent: task.id, title: 'Wireframes', due: '2027-01-19' });
      const deep = w.insert('workItem', { project: f.project.id, parent: sub.id, title: 'Accueil', due: '2027-01-18' });
      const other = w.insert('workItem', { project: f.project.id, title: 'Recette', due: '2027-01-10' });
      const done = w.insert('workItem', { project: f.project.id, title: 'Fini', due: '2027-01-11', status: 'DONE' });
      return { ana, task, sub, deep, other, done };
    });
    const view = readAgenda(f.ws)!;
    expect(view.lines.map((line) => line.id)).toEqual([made.other.id, made.task.id, made.deep.id, made.sub.id]);
    expect(view.lines[1]!.startBy).toBe('2027-01-12');
    // Late: what was due before today, and what should have started before today.
    expect(view.result.overdue).toBe(2);
    expect(readAgenda(f.ws, { mine: made.ana.id })!.lines.map((line) => line.id)).toContain(made.task.id);
    expect(readAgenda(f.ws, { mine: made.ana.id })!.lines.map((line) => line.id)).not.toContain(made.other.id);
    expect(postponeFollowUp(f.ws, { kind: 'item', id: made.other.id }, '2027-01-20', 'Relancer').ok).toBe(true);
    expect(f.ws.store.table('workItem').get(made.other.id)).toMatchObject({ followUp: '2027-01-20', due: '2027-01-10' });
    expect(readAgenda(f.ws)!.lines[0]!.id).toBe(made.task.id);
    await f.ws.persistence?.stop();
  });
});
