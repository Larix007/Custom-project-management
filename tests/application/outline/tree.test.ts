// The breakdown of a project: tiers, WBS codes, roll-ups - on the generic pack (recursive tasks,
// phases) and on the Tracker (PN Levels, stages, activities, a flat checklist of tasks).
import { describe, expect, it } from 'vitest';
import { outlineModel, outlineOptions } from '../../../src/application/outline/context';
import { updateOutlineOptions } from '../../../src/application/outline/settings';
import { visibleNodes } from '../../../src/domain/outline/tree';
import { trackerFixture } from '../work/support';
import { outlineFixture } from './support';

describe('the breakdown of a project', () => {
  it('numbers recursive tasks 1, 1.1, 1.1.1 in their manual order', async () => {
    const f = await outlineFixture();
    const a = f.task('Études');
    const b = f.task('Plans', { parent: a });
    f.task('Plan de masse', { parent: b });
    f.task('Permis', { parent: a });
    f.task('Travaux');
    expect(f.rows()).toEqual(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux']);
    expect(f.node('Plan de masse')).toMatchObject({ depth: 2, kind: 'item' });
  });

  it('derives its options from the pack: the phases of the project group the tasks, the tasks without phase come after them', async () => {
    const f = await outlineFixture();
    expect(outlineOptions(f.ws)).toMatchObject({
      lines: false, group: { via: 'field', field: 'phase', entity: 'phase', showEmpty: true },
      fields: { sort: 'sort', progress: 'progress', effort: 'estimate', assignee: 'assignee' },
      rollUp: { dates: true, effort: true, progress: 'effort', parents: 'computed' },
    });
    const design = f.phase('Conception', 20);
    const scope = f.phase('Cadrage', 10);
    f.task('Maquette', { phase: design });
    f.task('Divers');
    f.task('Objectifs', { phase: scope });
    expect(f.rows()).toEqual(['1 Cadrage', '1.1 Objectifs', '2 Conception', '2.1 Maquette', '3 Divers']);
    expect(f.node('Cadrage').kind).toBe('group');
  });

  it('numbers the rows shown: when the phases are hidden (or take no number) the first task is 1, never 3', async () => {
    const f = await outlineFixture();
    const design = f.phase('Conception', 20);
    const scope = f.phase('Cadrage', 10);
    const mock = f.task('Maquette', { phase: design });
    f.task('Plan', { parent: mock });
    f.task('Divers');
    f.task('Objectifs', { phase: scope });
    // The Tasks grid without its phases asks for the codes without the tiers.
    const flat = outlineModel(f.ws, f.project.id, undefined, { tiers: false })!;
    expect(flat.outline.nodes.filter((node) => node.kind === 'item').map((node) => `${node.code} ${node.title}`)).toEqual(['1 Objectifs', '2 Maquette', '2.1 Plan', '3 Divers']);
    expect(flat.outline.nodes.filter((node) => node.kind === 'group').map((node) => node.code)).toEqual(['', '']);
    // The same as an option of the breakdown, editable in the application: one gesture, undone as one.
    expect(updateOutlineOptions(f.ws, { numberTiers: false }).ok).toBe(true);
    expect(f.rows()).toEqual([' Cadrage', '1 Objectifs', ' Conception', '2 Maquette', '2.1 Plan', '3 Divers']);
    f.ws.store.undo();
    expect(f.rows()).toEqual(['1 Cadrage', '1.1 Objectifs', '2 Conception', '2.1 Maquette', '2.1.1 Plan', '3 Divers']);
  });

  it('folds: the rows under a collapsed row are left out', async () => {
    const f = await outlineFixture();
    const a = f.task('A');
    f.task('A1', { parent: a });
    f.task('B');
    const { outline } = f.model();
    expect(visibleNodes(outline, new Set([f.node('A').key])).map((node) => node.title)).toEqual(['A', 'B']);
  });

  it('rolls dates, effort and progress up to the parents; a cancelled task counts for nothing', async () => {
    const f = await outlineFixture();
    const a = f.task('Lot', { start: '2027-06-01', due: '2027-06-02', estimate: 99 });
    f.task('Un', { parent: a, start: '2027-02-01', due: '2027-02-10', estimate: 3, progress: 100 });
    f.task('Deux', { parent: a, start: '2027-01-20', due: '2027-03-05', estimate: 1, progress: 0 });
    f.task('Abandon', { parent: a, due: '2028-01-01', estimate: 10, status: 'CANCELLED' });
    const roll = f.model().rollUps.get(f.node('Lot').key)!;
    // Weighted by effort: (3 x 100 + 1 x 0) / 4.
    expect(roll).toMatchObject({ start: '2027-01-20', end: '2027-03-05', effort: 4, progress: 75, leaves: 2, computed: { dates: true, effort: true, progress: true } });
    expect(f.model().rollUps.get(f.model().outline.root.key)).toMatchObject({ start: '2027-01-20', end: '2027-03-05', effort: 4, progress: 75 });
  });

  it('counts each leaf for one when an estimate is missing, reads a done task as 100 %, and counts the late ones', async () => {
    const f = await outlineFixture();
    const a = f.task('Lot');
    f.task('Fait', { parent: a, status: 'DONE', estimate: 5 });
    f.task('En retard', { parent: a, due: '2027-01-10' });
    f.task('À venir', { parent: a, due: '2027-02-10', progress: 50 });
    // Today is 2027-01-15.
    expect(f.model().rollUps.get(f.node('Lot').key)).toMatchObject({ progress: 50, leaves: 3, done: 1, late: 1 });
  });

  it('leaves a parent its own values while its breakdown says nothing, and when the workspace turns the roll-up off', async () => {
    const f = await outlineFixture();
    const a = f.task('Lot', { due: '2027-06-02', estimate: 8 });
    f.task('Sans date', { parent: a });
    expect(f.model().rollUps.get(f.node('Lot').key)).toMatchObject({ end: '2027-06-02', effort: 8, computed: { dates: false, effort: false } });
    f.ws.store.tx({ label: 'edit' }, (w) => w.update('workItem', f.id('Sans date'), { due: '2027-03-01', estimate: 2 }));
    expect(f.model().rollUps.get(f.node('Lot').key)).toMatchObject({ end: '2027-03-01', effort: 2, computed: { dates: true, effort: true } });
    const before = f.ws.store.undoStack().length;
    expect(updateOutlineOptions(f.ws, { rollUp: { parents: 'own' } }).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.model().rollUps.get(f.node('Lot').key)).toMatchObject({ end: '2027-06-02', effort: 8, computed: { dates: false, effort: false } });
    expect(f.ws.store.undo().ok).toBe(true);
    expect(outlineOptions(f.ws)!.rollUp.parents).toBe('computed');
  });

  it('the scheme of the codes is configuration edited in the application: one gesture, refused whole when unusable', async () => {
    const f = await outlineFixture();
    const a = f.task('A');
    f.task('A1', { parent: a });
    expect(updateOutlineOptions(f.ws, { wbs: { separator: '' } })).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_SCHEME_SEPARATOR' } });
    expect(updateOutlineOptions(f.ws, { wbs: { styles: ['upperAlpha', 'decimal'], separator: '-', prefix: '{project}:', pad: 2 } }).ok).toBe(true);
    expect(f.rows()).toEqual(['CH1:A A', 'CH1:A-01 A1']);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 A1']);
  });

  it('R-MAN-01 on the Tracker: project -> PN Level -> stage -> activity -> task, the stages in their order, the checklist flat', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    const activity = f.ws.store.tx({ label: 'New Activity' }, (w) => w.insert('activity', { project: f.project.id, transition: f.x1.id, type: type.id }).id);
    f.ws.store.tx({ label: 'New Task' }, (w) => w.insert('task', { activity, title: 'Order the gauge' }));
    f.activity({ type: f.projectTypes[0]!.id });
    const model = outlineModel(f.ws, f.project.id)!;
    expect(model.options).toMatchObject({ lines: true, group: { via: 'type', entity: 'stage', showEmpty: false }, rollUp: { parents: 'own' } });
    const kinds = model.outline.nodes.map((node) => node.kind);
    // The project's own steps first (under their stage), then one node per PN Level.
    expect(kinds.filter((kind) => kind === 'line')).toHaveLength(2);
    const line = model.outline.nodes.find((node) => node.kind === 'line' && node.id === f.x1.id)!;
    const stage = line.children[0]!;
    expect(stage.kind).toBe('group');
    expect(stage.id).toBe(type.stage);
    const item = stage.children.find((node) => node.id === activity)!;
    expect(item).toMatchObject({ kind: 'item', title: type.name });
    const tasks = item.children.filter((node) => node.title === 'Order the gauge');
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ kind: 'subItem', entity: 'task' });
    expect(tasks[0]!.code).toBe(`${item.code}.${item.children.indexOf(tasks[0]!) + 1}`);
  });
});
