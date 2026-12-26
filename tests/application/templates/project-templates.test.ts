// Project templates of the generic pack: a project saved as a model and a
// project created from it, with its phases, nested tasks, gates and links.
import { describe, expect, it } from 'vitest';
import { contentOf, createFromTemplate, saveAsTemplate, templateCounts } from '../../../src/application/templates/project-templates';
import { projectTemplateOptions } from '../../../src/application/templates/project-templates';
import { captureProject, projectDates, recordValues } from '../../../src/domain/templates/project-template';
import { genericFixture, trackerFixture } from '../work/support';

async function seeded() {
  const f = await genericFixture();
  const made = f.ws.store.tx({ label: 'fixture' }, (w) => {
    w.update('project', f.project.id, { start: '2027-02-01', end: '2027-04-01', description: 'Rénovation' });
    const ana = w.insert('person', { name: 'Ana Diaz' });
    const p1 = w.insert('phase', { project: f.project.id, name: 'Cadrage', sort: 10, start: '2027-02-01', end: '2027-02-14' });
    const p2 = w.insert('phase', { project: f.project.id, name: 'Travaux', sort: 20, start: '2027-02-15', end: '2027-04-01' });
    const plan = w.insert('workItem', { project: f.project.id, phase: p1.id, title: 'Plans', start: '2027-02-03', due: '2027-02-10', assignee: ana.id });
    const sub = w.insert('workItem', { project: f.project.id, parent: plan.id, title: 'Relevé', due: '2027-02-05' });
    const build = w.insert('workItem', { project: f.project.id, phase: p2.id, title: 'Chantier', start: '2027-02-15', due: '2027-03-20', predecessors: [plan.id], status: 'IN_PROGRESS', progress: 40 });
    const gate = w.insert('gate', { project: f.project.id, name: 'Go travaux', phase: p1.id, date: '2027-02-14', status: 'APPROVED' });
    w.insert('gateCriterion', { gate: gate.id, label: 'Devis signé', met: true });
    return { p1, p2, plan, sub, build, gate };
  });
  return { f, made };
}

describe('project templates (generic pack)', () => {
  it('saves a project as a template: what is typed, dates as offsets, links as local keys; progress and decisions left out', async () => {
    const { f, made } = await seeded();
    const saved = saveAsTemplate(f.ws, f.project.id, ' Rénovation type ', 'Enregistrer comme modèle', 'Maison');
    expect(saved.ok && saved.value).toMatchObject({ name: 'Rénovation type', description: 'Maison' });
    if (!saved.ok) return;
    expect(templateCounts(f.ws, saved.value.id)).toEqual({ phase: 2, workItem: 3, gate: 1, gateCriterion: 1 });
    const content = contentOf(f.ws, saved.value.id)!;
    expect([content.duration, content.project]).toEqual([59, { description: 'Rénovation' }]);
    const items = content.parts.find((part) => part.entity === 'workItem')!.records;
    const build = items.find((record) => record.values.title === 'Chantier')!;
    expect(build.offsets).toEqual({ start: 14, due: 47 });
    expect(build.refs).toEqual({ phase: made.p2.id, predecessors: [made.plan.id] });
    expect(build.values.status).toBeUndefined();
    expect(build.values.progress).toBeUndefined();
    expect(items.find((record) => record.values.title === 'Plans')!.values.assignee).toBeUndefined();
    expect(saveAsTemplate(f.ws, f.project.id, ' ', 'x').ok).toBe(false);
    expect(saveAsTemplate(f.ws, 'nope', 'x', 'x').ok).toBe(false);
    f.ws.store.undo();
    // The two templates delivered with the pack stay (the workspace used to open without any).
    expect(f.ws.store.table('projectTemplate').all().map((rec) => rec.name)).toEqual(['Petit projet', 'Projet standard']);
  });

  it('creates a project from a template: phases, nested tasks, gates and criteria, dependencies, moved to the new start; one undo removes it all', async () => {
    const { f } = await seeded();
    const saved = saveAsTemplate(f.ws, f.project.id, 'Rénovation type', 'save');
    if (!saved.ok) throw new Error('saved');
    const before = { phase: f.ws.store.table('phase').count(), workItem: f.ws.store.table('workItem').count() };
    const created = createFromTemplate(f.ws, { templateId: saved.value.id, values: { name: 'Maison Dupont', code: 'DUP' }, start: '2027-06-01' }, 'Nouveau projet depuis un modèle');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const project = created.value.project;
    expect(created.value.counts).toEqual({ phase: 2, workItem: 3, gate: 1, gateCriterion: 1 });
    expect(project).toMatchObject({ name: 'Maison Dupont', code: 'DUP', description: 'Rénovation', start: '2027-06-01', end: '2027-07-30' });
    const of = (entity: string) => f.ws.store.table(entity).find('project', project.id);
    const phases = of('phase').sort((a, b) => Number(a.sort) - Number(b.sort));
    expect(phases.map((phase) => [phase.name, phase.start, phase.end, phase.status])).toEqual([['Cadrage', '2027-06-01', '2027-06-14', 'PLANNED'], ['Travaux', '2027-06-15', '2027-07-30', 'PLANNED']]);
    const items = of('workItem');
    const plan = items.find((item) => item.title === 'Plans')!;
    const sub = items.find((item) => item.title === 'Relevé')!;
    const build = items.find((item) => item.title === 'Chantier')!;
    expect([sub.parent, plan.phase, build.phase, build.predecessors]).toEqual([plan.id, phases[0]!.id, phases[1]!.id, [plan.id]]);
    expect([build.start, build.due, build.status, build.progress, plan.assignee ?? null]).toEqual(['2027-06-15', '2027-07-18', 'TODO', 0, null]);
    const gate = of('gate')[0]!;
    expect([gate.name, gate.phase, gate.date, gate.status]).toEqual(['Go travaux', phases[0]!.id, '2027-06-14', 'PLANNED']);
    expect(f.ws.store.table('gateCriterion').find('gate', gate.id).map((criterion) => [criterion.label, criterion.met ?? false])).toEqual([['Devis signé', false]]);
    f.ws.store.undo();
    expect([f.ws.store.table('phase').count(), f.ws.store.table('workItem').count(), f.ws.store.table('project').count()]).toEqual([before.phase, before.workItem, 1]);
  });

  it('refuses as a whole: a project that cannot be created leaves nothing behind; a pack without project templates says so', async () => {
    const { f } = await seeded();
    const saved = saveAsTemplate(f.ws, f.project.id, 'Rénovation type', 'save');
    if (!saved.ok) throw new Error('saved');
    const twin = createFromTemplate(f.ws, { templateId: saved.value.id, values: { name: 'Autre', code: 'CH1' }, start: null }, 'x');
    expect(twin.ok).toBe(false);
    expect(f.ws.store.table('project').count()).toBe(1);
    expect(f.ws.store.table('phase').count()).toBe(2);
    expect(createFromTemplate(f.ws, { templateId: 'nope', values: { name: 'x' }, start: null }, 'x').ok).toBe(false);
    const tracker = await trackerFixture();
    expect(projectTemplateOptions(tracker.ws)).toBeUndefined();
    expect(saveAsTemplate(tracker.ws, tracker.project.id, 'x', 'x').ok).toBe(false);
  });

  it('the pure rules: dates follow the new start, a project without start keeps its records undated', async () => {
    const { f } = await seeded();
    const options = projectTemplateOptions(f.ws)!;
    const project = f.ws.store.table('project').get(f.project.id)!;
    const content = captureProject(options, project, new Map([['phase', f.ws.store.table('phase').all()]]), () => ['name', 'sort', 'start', 'end', 'status', 'project']);
    const phase = content.parts[0]!.records[0]!;
    expect(phase).toMatchObject({ values: { name: 'Cadrage', sort: 10 }, offsets: { start: 0, end: 13 } });
    expect(recordValues(phase, '2028-01-01')).toEqual({ name: 'Cadrage', sort: 10, start: '2028-01-01', end: '2028-01-14' });
    expect(recordValues(phase, null)).toEqual({ name: 'Cadrage', sort: 10 });
    expect(projectDates(options, content, '2028-01-01')).toEqual({ start: '2028-01-01', end: '2028-02-29' });
    expect(projectDates(options, content, null)).toEqual({});
  });
});
