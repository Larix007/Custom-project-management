// R-IMP-24: a table exported by the application reads back through the import
// of the pack: the tree, the phases, the predecessors, the project named by
// its code, by its name, or by the place the import is run from.
import { beforeEach, describe, expect, it } from 'vitest';
import { commitImport, mappingToRemember, prepareImport, previewImport, type PreparedImport } from '../../../src/application/imports/engine';
import { importProfile } from '../../../src/application/imports/profiles';
import { registerTextReaders, readSource } from '../../../src/application/imports/readers';
import { createPlugins } from '../../../src/application/plugins/plugins';
import { genericFixture } from '../work/support';

type Fixture = Awaited<ReturnType<typeof genericFixture>>;
let f: Fixture;
const plugins = createPlugins();
registerTextReaders(plugins);

const prepare = (text: string, shared?: Record<string, string>, profile = 'tasks'): PreparedImport => {
  const read = readSource(plugins, { fileName: 'export.csv', text });
  if (!read.ok) throw new Error(read.refusal.message);
  return prepareImport(importProfile(f.ws.config, profile)!, read.value, 'export.csv', { shared })!;
};
const run = (prepared: PreparedImport, choices?: Parameters<typeof commitImport>[2]) => {
  const done = commitImport(f.ws, prepared, choices);
  if (!done.ok) throw new Error(done.refusal.message);
  return done.value;
};
const tasks = () => f.ws.store.table('workItem').all();
const task = (title: string) => tasks().find((rec) => rec.title === title)!;
const titles = (ids: unknown): unknown[] => (ids as string[]).map((id) => f.ws.store.table('workItem').get(id)?.title);

// The two exports of the same tasks: the Tasks tab of the project (no project column, the tree said by the WBS), and the list of records.
const TAB = [
  'WBS;Titre;Statut;Priorité;Responsable;Phase;Début;Échéance;Charge (j);Prédécesseurs;Avancement;Notes',
  '1;Études;En cours;Haute;;Cadrage;2027-02-01;2027-02-12;8;;25;',
  '1.1;Plans;Terminée;Haute;;Cadrage;2027-02-01;2027-02-05;5;;100;vu',
  '1.2;Revue;À faire;Normale;;Cadrage;2027-02-08;2027-02-12;3;1.1;0;',
  '2;Travaux;À faire;Normale;;Chantier;2027-03-01;2027-03-12;10;1;0;',
  '2.1;Revue;À faire;Normale;;Chantier;2027-03-08;2027-03-12;2;1.2, 1.1;0;',
].join('\n');
const LIST = [
  'Projet;Titre;Tâche parente;Statut;Phase;Début;Prédécesseurs',
  'Chantier;Pose;Gros œuvre;À faire;Lot 1;2027-04-05;Plans',
  'Chantier;Plans;;À faire;Lot 1;2027-04-01;',
  'Chantier;Gros œuvre;;À faire;Lot 1;;',
].join('\n');

beforeEach(async () => { f = await genericFixture(); });

describe('R-IMP-24 the table of a project, exported and imported', () => {
  it('asks for the project when the file has no such column, and takes the one given for every line', () => {
    expect(prepare(TAB).missing.map((column) => column.key)).toEqual(['project']);
    const prepared = prepare(TAB, { project: 'CH1' });
    expect(prepared.missing).toEqual([]);
    expect(previewImport(f.ws, prepared).lines.map((line) => line.status)).toEqual(['create', 'create', 'create', 'create', 'create']);
  });

  it('F-IMP-02 a column one file did not carry is looked for again in the next; the "none" chosen over a header is kept', () => {
    const first = mappingToRemember(prepare(TAB, { project: 'CH1' }));
    expect([first.title, 'project' in first]).toEqual(['Titre', false]);
    const read = readSource(plugins, { fileName: 'list.csv', text: LIST });
    if (!read.ok) throw new Error(read.refusal.message);
    const tasksProfile = importProfile(f.ws.config, 'tasks')!;
    expect(prepareImport(tasksProfile, read.value, 'list.csv', { remembered: first })!.missing).toEqual([]);
    const without = prepareImport(tasksProfile, read.value, 'list.csv', { mapping: { ...prepare(LIST).mapping, phase: '' } })!;
    expect(mappingToRemember(without).phase).toBe('');
  });

  it('the project column of the file wins over the one given', () => {
    const prepared = prepare('Projet;Titre\nAUTRE;Plans', { project: 'CH1' });
    expect(prepared.rows[0]!.cells.project).toBe('AUTRE');
  });

  it('writes the tree, the phases and the predecessors in one undoable gesture', () => {
    const outcome = run(prepare(TAB, { project: 'CH1' }));
    expect(outcome.report).not.toMatch(/Warnings|Errors \(/);
    expect(outcome.refused).toBe(0);
    expect(tasks().map((rec) => rec.title)).toEqual(['Études', 'Plans', 'Revue', 'Travaux', 'Revue']);
    const [studies, plans, review, works, second] = tasks();
    expect([plans!.parent, review!.parent, second!.parent, studies!.parent ?? null]).toEqual([studies!.id, studies!.id, works!.id, null]);
    expect(titles(review!.predecessors)).toEqual(['Plans']);
    expect(titles(works!.predecessors)).toEqual(['Études']);
    expect(second!.predecessors).toEqual([review!.id, plans!.id]);
    expect(f.ws.store.table('phase').all().map((rec) => rec.name)).toEqual(['Cadrage', 'Chantier']);
    // The dates and the load a parent shows are those of its sub-tasks: they are not written on it.
    expect([studies!.start ?? null, studies!.estimate ?? null]).toEqual([null, null]);
    expect(plans).toMatchObject({ start: '2027-02-01', estimate: 5, progress: 100, notes: 'vu' });
    f.ws.store.undo();
    expect([tasks().length, f.ws.store.table('phase').count()]).toEqual([0, 0]);
  });

  it('read again over the same tasks it changes nothing, two tasks of one title included', () => {
    run(prepare(TAB, { project: 'CH1' }));
    const plan = previewImport(f.ws, prepare(TAB, { project: 'CH1' }));
    expect(plan.creations).toEqual([]);
    expect(plan.changes.map((change) => [change.label, change.field, change.before, change.after])).toEqual([]);
    expect(plan.lines.every((line) => line.status === 'same')).toBe(true);
  });

  it('a filtered table, whose parent lines are missing, moves nothing', () => {
    run(prepare(TAB, { project: 'CH1' }));
    const plan = previewImport(f.ws, prepare('WBS;Titre;Phase\n1.1;Plans;Cadrage', { project: 'CH1' }), { create: true, fill: true, replace: true, clear: true });
    expect(plan.changes).toEqual([]);
  });

  it('the lines that only name a phase are no tasks', () => {
    run(prepare('WBS;Titre;Phase\n1;Cadrage;\n1.1;Plans;Cadrage\n1.1.1;Relevé;Cadrage', { project: 'CH1' }));
    expect(tasks().map((rec) => rec.title)).toEqual(['Plans', 'Relevé']);
    expect(task('Relevé').parent).toBe(task('Plans').id);
    expect(task('Plans').parent ?? null).toBeNull();
  });
});

describe('R-IMP-24 the list of records, exported and imported', () => {
  it('names the project by its name, the parent and the predecessors by their title, in any order of the lines', () => {
    const outcome = run(prepare(LIST));
    expect(outcome.refused).toBe(0);
    expect(task('Pose').parent).toBe(task('Gros œuvre').id);
    expect(titles(task('Pose').predecessors)).toEqual(['Plans']);
    expect(task('Pose').project).toBe(f.project.id);
    expect(previewImport(f.ws, prepare(LIST)).lines.every((line) => line.status === 'same')).toBe(true);
  });

  it('a name two projects share is refused, with what to write instead', () => {
    f.ws.store.tx({ label: 'twin' }, (w) => w.insert('project', { code: 'CH2', name: 'Chantier' }));
    const plan = previewImport(f.ws, prepare(LIST));
    expect(plan.lines.every((line) => line.status === 'refused')).toBe(true);
    expect(plan.lines[0]!.notes.join(' ')).toContain('2');
  });

  it('a name nothing carries, a loop: said, the task itself is written', () => {
    const outcome = run(prepare('Projet;Titre;Tâche parente;Prédécesseurs\nCH1;A;B;Fantôme\nCH1;B;A;'));
    expect(tasks()).toHaveLength(2);
    expect(outcome.report).toContain('Fantôme');
    expect(tasks().filter((rec) => (rec.parent ?? null) === null)).toHaveLength(1);
    const closing = run(prepare('Projet;Titre;Prédécesseurs\nCH1;C;D\nCH1;D;C'));
    expect(closing.created).toBe(2);
    expect([task('C'), task('D')].filter((rec) => ((rec.predecessors as string[] | null) ?? []).length > 0)).toHaveLength(1);
  });

  it('a task moved under another parent is changed when "Replace" is checked, and only then', () => {
    run(prepare(LIST));
    const moved = prepare('Projet;Titre;Tâche parente\nCH1;Pose;Plans');
    expect(run(moved).changed).toBe(0);
    expect(run(moved, { create: true, fill: true, replace: true, clear: false }).changed).toBe(1);
    expect(task('Pose').parent).toBe(task('Plans').id);
  });
});

describe('the links between tasks hold no loop, whatever writes them', () => {
  it('R-IMP-24 the store refuses a task that waits for itself, for its parent, or for one that waits for it', () => {
    run(prepare(LIST));
    const link = (title: string, other: string) => f.ws.store.tryTx({ label: 'edit' }, (w) => void w.update('workItem', task(title).id, { predecessors: [task(other).id] }));
    expect(link('Plans', 'Plans')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_SELF' } });
    expect(link('Pose', 'Gros œuvre')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_FAMILY' } });
    expect(link('Plans', 'Pose')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_LOOP' } });
    expect(link('Gros œuvre', 'Plans').ok).toBe(true);
  });
});

describe('R-IMP-24 budget entries, exported and imported', () => {
  const ENTRIES = 'Projet;Scénario;Catégorie;Tâche;Mois;Montant;Commentaire\nChantier;Réel;Achats;Plans;2027-02;1500,00;facture 1\nChantier;Réel;Achats;Plans;2027-02;250,00;facture 2';

  it('reads the project by its name, the task by its title, and keeps two entries of the same month apart', () => {
    run(prepare(LIST));
    const outcome = run(prepare(ENTRIES, undefined, 'budgetEntries'), { create: true, fill: true, replace: true, clear: false });
    expect(outcome.report).not.toMatch(/refus/);
    expect(f.ws.store.table('budgetEntry').all().map((rec) => [rec.task, rec.amount, rec.comments])).toEqual([[task('Plans').id, 150000, 'facture 1'], [task('Plans').id, 25000, 'facture 2']]);
    expect(previewImport(f.ws, prepare(ENTRIES, undefined, 'budgetEntries')).changes).toEqual([]);
  });
});
