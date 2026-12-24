// The overview of a project: key dates, progress step by step, next gate and
// recent history, on the default pack (phases, gates) and on the Tracker (stages).
import { describe, expect, it } from 'vitest';
import { addComment } from '../../../src/application/comments/comments';
import { overviewOptions, projectHistory, projectKeyDates, projectNextGate, projectProgress } from '../../../src/application/overview/overview';
import { readOverviewOptions } from '../../../src/domain/overview/options';
import { outlineFixture } from '../outline/support';
import { trackerFixture } from '../work/support';

describe('the overview of a project', () => {
  it('reads its options from the pack: the dates named, the phases as steps, the gates of the project', async () => {
    const f = await outlineFixture();
    expect(overviewOptions(f.ws)).toMatchObject({
      keyDates: [{ field: 'start' }, { field: 'end' }],
      steps: { via: 'field', field: 'phase', entity: 'phase' },
      gate: { entity: 'gate', project: 'project', date: 'date', status: 'status', statusList: 'GATE_STATUS', step: 'phase' },
    });
  });

  it('without options every date of the project is a key date, and a gate that names unknown fields is left out', () => {
    const entities = [{ key: 'project', label: 'P', labelPlural: 'P', class: 'work' as const, removal: 'soft' as const, undo: true, fields: [
      { key: 'name', label: 'Name', kind: 'text' as const }, { key: 'kickoff', label: 'Kick-off', kind: 'date' as const }, { key: 'golive', label: 'Go-live', kind: 'date' as const },
    ] }];
    const read = readOverviewOptions({ gate: { entity: 'gate', project: 'project', date: 'date', status: 'status' }, keyDates: 'x' }, undefined, entities, 'project');
    expect(read.keyDates.map((date) => date.field)).toEqual(['kickoff', 'golive']);
    expect(read.gate).toBeUndefined();
    expect(read.steps).toBeUndefined();
    expect(read.soonDays).toBe(7);
  });

  it('gives the dates of the project with the days left, then what its tasks say: first start, last deadline, next deadline', async () => {
    const f = await outlineFixture();
    f.ws.store.tx({ label: 'fixture' }, (w) => w.update('project', f.project.id, { start: '2026-12-01', end: '2027-03-31' }));
    f.task('Passée', { start: '2026-12-02', due: '2026-12-10' });
    f.task('Prochaine', { start: '2026-12-20', due: '2027-01-05' });
    f.task('Lointaine', { due: '2027-02-20' });
    f.task('Abandonnée', { due: '2027-06-30', status: 'CANCELLED' });
    const dates = Object.fromEntries(projectKeyDates(f.ws, f.project.id).map((line) => [line.key, line]));
    // The days are counted from the day of the clock of the workspace (15 January 2027).
    expect(dates.start).toMatchObject({ date: '2026-12-01', days: -45, computed: false, label: 'Début' });
    expect(dates.end).toMatchObject({ date: '2027-03-31', days: 75, computed: false });
    expect(dates.firstStart).toMatchObject({ date: '2026-12-02', computed: true });
    // A cancelled task does not push the end of the project.
    expect(dates.lastEnd).toMatchObject({ date: '2027-02-20', days: 36 });
    // The next deadline is the first one still to come among the open tasks.
    expect(dates.nextDeadline).toMatchObject({ date: '2027-02-20' });
    f.task('Bientôt', { due: '2027-01-18' });
    expect(projectKeyDates(f.ws, f.project.id).find((line) => line.key === 'nextDeadline')).toMatchObject({ date: '2027-01-18', days: 3 });
  });

  it('counts the progress phase by phase in their order, the cancelled tasks aside, the tasks without phase last', async () => {
    const f = await outlineFixture();
    const build = f.phase('Réalisation', 20);
    const scope = f.phase('Cadrage', 10);
    f.phase('Clôture', 30);
    f.task('Brief', { phase: scope, status: 'DONE' });
    f.task('Budget', { phase: scope, status: 'DONE' });
    f.task('Développement', { phase: build, status: 'IN_PROGRESS', due: '2020-01-01' });
    f.task('Tests', { phase: build });
    f.task('Option', { phase: build, status: 'CANCELLED' });
    f.task('Divers', { status: 'DONE' });
    const progress = projectProgress(f.ws, f.project.id);
    expect(progress.steps.map((step) => [step.title, step.done, step.total, step.percent, step.late])).toEqual([
      ['Cadrage', 2, 2, 100, 0], ['Réalisation', 0, 2, 0, 1], ['Clôture', 0, 0, null, 0], ['', 1, 1, 100, 0],
    ]);
    expect(progress).toMatchObject({ total: 5, done: 3, late: 1, percent: 60 });
    // A task broken down counts through its sub-tasks, which belong to the phase of their topmost parent.
    const tests = f.id('Tests');
    f.task('Tests unitaires', { parent: tests, status: 'DONE' });
    f.task('Tests de charge', { parent: tests });
    const broken = projectProgress(f.ws, f.project.id);
    expect(broken.steps.find((step) => step.title === 'Réalisation')).toMatchObject({ done: 1, total: 3, percent: 33 });
    expect(broken).toMatchObject({ total: 6, done: 4 });
  });

  it('names the next gate to decide: the earliest that is not decided, and how many are left', async () => {
    const f = await outlineFixture();
    expect(projectNextGate(f.ws, f.project.id)).toBeNull();
    const scope = f.phase('Cadrage', 10);
    const gate = (name: string, values: Record<string, unknown>): string => f.ws.store.tx({ label: 'fixture' }, (w) => w.insert('gate', { project: f.project.id, name, ...values }).id);
    gate('Go réalisation', { date: '2027-03-01' });
    const first = gate('Go cadrage', { date: '2027-01-15', phase: scope });
    gate('Sans date', {});
    expect(projectNextGate(f.ws, f.project.id)).toMatchObject({ id: first, title: 'Go cadrage', date: '2027-01-15', step: 'Cadrage', remaining: 3, total: 3 });
    // Once decided, a gate gives way to the next one.
    const closed = f.ws.lists.withRole('GATE_STATUS', 'closed')[0]!.value;
    f.ws.store.tx({ label: 'fixture' }, (w) => w.update('gate', first, { status: closed }));
    const next = projectNextGate(f.ws, f.project.id);
    expect(next === null || next.id !== first).toBe(true);
  });

  it('lists the last gestures that wrote a record of the project, its sub-records and its comments included, not those of another project', async () => {
    const f = await outlineFixture();
    const other = f.ws.store.tx({ label: 'Other project' }, (w) => w.insert('project', { name: 'Autre', code: 'AUT' }).id);
    f.ws.store.tx({ label: 'Task elsewhere' }, (w) => w.insert('workItem', { project: other, title: 'Ailleurs' }));
    const task = f.ws.store.tx({ label: 'New task here' }, (w) => w.insert('workItem', { project: f.project.id, title: 'Ici' }).id);
    f.ws.store.tx({ label: 'New sub-task here' }, (w) => w.insert('workItem', { project: f.project.id, parent: task, title: 'Dessous' }));
    addComment(f.ws, 'workItem', task, 'À revoir', 'Comment here');
    const labels = projectHistory(f.ws, f.project.id).map((line) => line.label);
    expect(labels.slice(0, 2)).toEqual(['New sub-task here', 'New task here']);
    expect(labels).not.toContain('Task elsewhere');
    expect(labels).not.toContain('Other project');
    expect(projectHistory(f.ws, other).map((line) => line.label)).toEqual(['Task elsewhere', 'Other project']);
    expect(projectHistory(f.ws, f.project.id, 1)).toHaveLength(1);
  });

  it('on the Tracker: the stages of the activity types are the steps, in their order; no gate records, so no next gate', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'New Activity' }, (w) => w.insert('activity', { project: f.project.id, transition: f.x1.id, type: type.id }));
    expect(overviewOptions(f.ws)).toMatchObject({ keyDates: [{ field: 'startDate', label: 'Project Start' }, { field: 'endDate', label: 'Project End' }], steps: { via: 'type', entity: 'stage' } });
    const progress = projectProgress(f.ws, f.project.id);
    expect(progress.total).toBeGreaterThan(0);
    const stage = f.ws.store.table('stage').get(String(type.stage))!;
    expect(progress.steps.some((step) => step.id === stage.id && step.total >= 1)).toBe(true);
    expect(projectNextGate(f.ws, f.project.id)).toBeNull();
    expect(projectKeyDates(f.ws, f.project.id).map((line) => line.key)).toEqual(expect.arrayContaining(['startDate', 'endDate', 'lastEnd', 'nextDeadline']));
  });
});
