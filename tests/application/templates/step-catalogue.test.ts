// From a template, in a new generic workspace: the models delivered create a whole project, the phase templates
// are added to a project one after the other (finding: "À partir d'un modèle" had nothing to start from).
import { describe, expect, it } from 'vitest';
import { createFromTemplate, templateCounts } from '../../../src/application/templates/project-templates';
import { addSteps, stepChoices, stepsStart } from '../../../src/application/templates/step-catalogue';
import { typedTitle } from '../../../src/domain/records';
import { genericBudget } from '../budget/support';

const START = '2027-02-01';

describe('templates of the generic pack in a new workspace (F-CFG-20, § 8 bis C)', () => {
  it('the project templates delivered create a project with its phases, linked tasks, gates and criteria, in one gesture', async () => {
    const { ws } = await genericBudget();
    const models = ws.store.table('projectTemplate').all();
    expect(models.map((model) => model.name)).toEqual(['Petit projet', 'Projet standard']);
    const standard = models[1]!;
    expect(templateCounts(ws, standard.id)).toEqual({ phase: 4, workItem: 12, gate: 4, gateCriterion: 8 });
    const depth = ws.store.undoStack().length;
    const made = createFromTemplate(ws, { templateId: standard.id, values: { name: 'Portail', code: 'PORT' }, start: START }, 'Créer');
    if (!made.ok) throw new Error(made.refusal.message);
    expect(made.value.project).toMatchObject({ start: START, end: '2027-05-21' });
    const tasks = ws.store.table('workItem').all();
    // Every task sits in a phase, inside its dates, and waits for tasks that end before it starts, on working days.
    for (const task of tasks) {
      const phase = ws.store.table('phase').get(task.phase as string)!;
      expect(task.start! >= phase.start! && task.due! <= phase.end!, String(task.title)).toBe(true);
      for (const day of [task.start, task.due]) expect([1, 2, 3, 4, 5], `${String(task.title)} ${String(day)}`).toContain(new Date(`${String(day)}T00:00:00Z`).getUTCDay());
      for (const id of (task.predecessors as string[] | undefined) ?? []) expect(ws.store.table('workItem').get(id)!.due! < task.start!, String(task.title)).toBe(true);
    }
    expect(ws.store.undoStack()).toHaveLength(depth + 1);
    ws.store.undo();
    expect(ws.store.table('workItem').all()).toEqual([]);
  });

  it('phase templates are added to a project in their order, each as long as its duration in working days, never twice', async () => {
    const { ws } = await genericBudget();
    const project = ws.store.tx({ label: 'fixture' }, (w) => w.insert('project', { name: 'Portail', code: 'PORT', start: START }).id);
    const steps = stepChoices(ws, project);
    expect(steps.map((step) => [step.name, step.duration, step.taken])).toEqual([['Cadrage', 10, false], ['Conception', 20, false], ['Réalisation', 40, false], ['Clôture', 10, false]]);
    expect(stepsStart(ws, project, '2026-12-10')).toBe(START);
    const first = addSteps(ws, { projectId: project, stepIds: [steps[1]!.id, steps[0]!.id], start: START }, 'Ajouter');
    expect(first.ok && first.value.map((rec) => [rec.name, rec.start, rec.end])).toEqual([['Cadrage', '2027-02-01', '2027-02-12'], ['Conception', '2027-02-15', '2027-03-12']]);
    expect(stepChoices(ws, project).map((step) => step.taken)).toEqual([true, true, false, false]);
    // The next ones follow the last phase; a Saturday moves to the Monday.
    expect(stepsStart(ws, project, '2026-12-10')).toBe('2027-03-13');
    const next = addSteps(ws, { projectId: project, stepIds: steps.map((step) => step.id), start: '2027-03-13' }, 'Ajouter');
    expect(next.ok && next.value.map((rec) => [rec.name, rec.start])).toEqual([['Réalisation', '2027-03-15'], ['Clôture', '2027-05-10']]);
    expect(ws.store.table('phase').all().map((rec) => rec.sort)).toEqual([10, 20, 30, 40]);
    expect(addSteps(ws, { projectId: project, stepIds: steps.map((step) => step.id), start: null }, 'Ajouter')).toMatchObject({ ok: false, refusal: { code: 'TEMPLATES_NO_STEP' } });
    ws.store.undo();
    expect(ws.store.table('phase').all()).toHaveLength(2);
  });

  it('a project template is made by keeping a project, never by typing a name', async () => {
    const { ws } = await genericBudget();
    expect(typedTitle(ws.store.entityDef('projectTemplate')!)).toBeUndefined();
  });
});
