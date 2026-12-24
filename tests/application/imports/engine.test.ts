// The generic import engine on the generic pack: a CSV of tasks and one of
// budget entries, previewed line by line, written as one undoable gesture
// through the store, reported and exported (F-IMP-01, F-IMP-02, F-IMP-03).
import { beforeEach, describe, expect, it } from 'vitest';
import { commitImport, exportReport, prepareImport, previewImport, reportText } from '../../../src/application/imports/engine';
import { importProfile, importProfiles, isDeliveredProfile, rememberedMapping, rememberMapping, removeProfile, saveProfile } from '../../../src/application/imports/profiles';
import { readSource, registerTextReaders } from '../../../src/application/imports/readers';
import { createPlugins } from '../../../src/application/plugins/plugins';
import { IMPORT_TEXTS } from '../../../src/application/imports/texts';
import { fillTemplate } from '../../../src/domain/util/text';
import { choiceCounts, type ImportProfileSpec } from '../../../src/domain/imports';
import { memoryOfTest } from '../../support/workspace';
import { genericFixture } from '../work/support';

type Fixture = Awaited<ReturnType<typeof genericFixture>>;
let f: Fixture;
const plugins = createPlugins();
registerTextReaders(plugins);

const sheetsOf = (fileName: string, text: string) => {
  const read = readSource(plugins, { fileName, text });
  if (!read.ok) throw new Error(read.refusal.message);
  return read.value;
};
const tasks = (): ImportProfileSpec => importProfile(f.ws.config, 'tasks')!;
const all = (entity: string) => f.ws.store.table(entity).all();

beforeEach(async () => {
  f = await genericFixture();
  // The texts of the feature, as the interface merges them into its dictionary.
  const t = (key: string, params?: Record<string, unknown>): string => (IMPORT_TEXTS.fr[key] !== undefined ? fillTemplate(IMPORT_TEXTS.fr[key]!, params) : key);
  f.ws.i18n = { locale: 'fr', t, has: (key) => key in IMPORT_TEXTS.fr };
  f.ws.store.tx({ label: 'fixture' }, (w) => {
    w.insert('workItem', { project: f.project.id, title: 'Plan', status: 'TODO', notes: 'kept' });
  });
});

describe('generic import engine: tasks from a CSV', () => {
  const CSV = 'Projet;Titre;Statut;Échéance;Notes\nCH1;Plan;;2027-02-01;other\nch1;Build;En cours;2027-03-15;first\nCH1;Build;;;second\nXX9;Ghost;;;\nCH1;;;;\n';

  it('F-IMP-01 finds the headers, maps the columns by their synonyms and reads the rows', () => {
    const prepared = prepareImport(tasks(), sheetsOf('tasks.csv', CSV), 'tasks.csv')!;
    expect(prepared.headers?.row).toBe(1);
    expect(prepared.mapping).toMatchObject({ project: 'Projet', title: 'Titre', status: 'Statut', due: 'Échéance', notes: 'Notes', assignee: '' });
    expect(prepared.missing).toEqual([]);
    expect(prepared.rows.map((row) => row.row)).toEqual([2, 3, 4, 5, 6]);
  });

  it('F-IMP-02 previews every line with its outcome, the refusals by reason and the counters of the choices; nothing is written', () => {
    const prepared = prepareImport(tasks(), sheetsOf('tasks.csv', CSV), 'tasks.csv')!;
    const plan = previewImport(f.ws, prepared);
    expect(plan.lines.map((line) => [line.row, line.status])).toEqual([[2, 'update'], [3, 'create'], [4, 'same'], [5, 'refused'], [6, 'refused']]);
    expect(plan.lines[3]!.notes.join(' ')).toContain('XX9');
    expect(plan.lines[4]!.notes).toEqual(['Le titre est obligatoire.']);
    expect(choiceCounts(plan)).toEqual({ create: 1, fill: 1, replace: 1, clear: 0 });
    expect(plan.result.rowsRead).toBe(5);
    expect(plan.result.rowsEligible).toBe(3);
    expect(all('workItem')).toHaveLength(1);
  });

  it('F-IMP-03 writes one undoable gesture: creations and fills by default, a different value kept unless Replace is checked', () => {
    const prepared = prepareImport(tasks(), sheetsOf('tasks.csv', CSV), 'tasks.csv')!;
    const outcome = commitImport(f.ws, prepared);
    expect(outcome.ok && [outcome.value.created, outcome.value.changed, outcome.value.refused]).toEqual([1, 1, 0]);
    const plan = all('workItem').find((rec) => rec.title === 'Plan')!;
    expect([plan.due, plan.notes]).toEqual(['2027-02-01', 'kept']);
    const build = all('workItem').find((rec) => rec.title === 'Build')!;
    // R-IMP-10: the first row of the file wins; the list value is matched by its label (R-DAT-61).
    expect([build.status, build.due, build.notes, build.project]).toEqual(['IN_PROGRESS', '2027-03-15', 'first', f.project.id]);
    if (!outcome.ok) return;
    expect(outcome.value.report).toContain('Lignes lues : 5');
    expect(outcome.value.report).toContain('Tâches créées : 1 -- existantes complétées : 1, inchangées : 0');
    expect(outcome.value.report).toContain("a déjà Notes « kept ». La valeur du fichier « other » n’a pas été écrite.");
    expect(outcome.value.status).toContain('2 erreur(s)');
    // One history entry: one undo takes it all back.
    expect(f.ws.store.undo().ok).toBe(true);
    expect(all('workItem').map((rec) => [rec.title, rec.due ?? null])).toEqual([['Plan', null]]);
  });

  it('R-IMP-09 replaces and clears only when asked', () => {
    const prepared = prepareImport(tasks(), sheetsOf('t.csv', 'Projet,Titre,Notes,Échéance\nCH1,Plan,other,\n'), 't.csv')!;
    f.ws.store.tx({ label: 'due' }, (w) => void w.update('workItem', all('workItem')[0]!.id, { due: '2027-05-05' }));
    expect(choiceCounts(previewImport(f.ws, prepared))).toEqual({ create: 0, fill: 0, replace: 1, clear: 1 });
    commitImport(f.ws, prepared, { create: true, fill: true, replace: true, clear: true });
    expect([all('workItem')[0]!.notes, all('workItem')[0]!.due ?? null]).toEqual(['other', null]);
  });

  it('the store rules are those of a form: a record they refuse is left out with its reason, the others are written', () => {
    const prepared = prepareImport(tasks(), sheetsOf('t.csv', 'Projet,Titre,Charge\nCH1,Heavy,-4\nCH1,Light,2\n'), 't.csv')!;
    const outcome = commitImport(f.ws, prepared);
    expect(all('workItem').map((rec) => rec.title).sort()).toEqual(['Light', 'Plan']);
    expect(outcome.ok && outcome.value.plan.result.refusedCount + outcome.value.refused).toBeGreaterThan(0);
  });

  it('reads a pasted table and JSON as it reads a CSV (C-IMP-56)', () => {
    const pasted = prepareImport(tasks(), sheetsOf('paste.tsv', 'Project\tTitle\nCH1\tFrom paste\n'), 'paste')!;
    expect(commitImport(f.ws, pasted).ok).toBe(true);
    const json = prepareImport(tasks(), sheetsOf('rows.json', JSON.stringify([{ Projet: 'CH1', Titre: 'From json', Statut: 'DONE' }])), 'rows.json')!;
    expect(commitImport(f.ws, json).ok).toBe(true);
    expect(all('workItem').map((rec) => rec.title).sort()).toEqual(['From json', 'From paste', 'Plan']);
  });

  it('exports the report as a text file', () => {
    const prepared = prepareImport(tasks(), sheetsOf('tasks.csv', CSV), 'tasks.csv')!;
    const outcome = commitImport(f.ws, prepared);
    if (!outcome.ok) throw new Error('refused');
    const saved: { fileName: string; text: string }[] = [];
    const name = exportReport({ saveText: (fileName, text) => void saved.push({ fileName, text }) }, f.ws, tasks(), outcome.value);
    expect(name).toBe('import-tasks-2027-01-15.txt');
    expect(saved[0]!.text).toBe(reportText(outcome.value));
    expect(saved[0]!.text.split('\n')[0]).toBe('Import terminé avec des rejets');
  });
});

describe('generic import engine: budget entries', () => {
  it('F-IMP-01 creates the entries, then updates the amount of the one that exists (project, scenario, category and month are its key)', () => {
    const profile = importProfile(f.ws.config, 'budgetEntries')!;
    const first = prepareImport(profile, sheetsOf('b.csv', 'Projet,Scénario,Catégorie,Mois,Montant\nCH1,ACTUAL,Achats,2027-01,1200.50\nCH1,ACTUAL,Achats,2027-02,300\n'), 'b.csv')!;
    expect(commitImport(f.ws, first).ok).toBe(true);
    expect(all('budgetEntry').map((rec) => [rec.month, rec.amount])).toEqual([['2027-01', 120050], ['2027-02', 30000]]);
    const again = prepareImport(profile, sheetsOf('b.csv', 'Projet,Scénario,Catégorie,Mois,Montant\nCH1,Actual,PURCHASES,2027-01,1500\n'), 'b.csv')!;
    const outcome = commitImport(f.ws, again);
    expect(outcome.ok && [outcome.value.created, outcome.value.changed]).toEqual([0, 1]);
    expect(all('budgetEntry').map((rec) => rec.amount)).toEqual([150000, 30000]);
  });
});

describe('import profiles: pack data the user edits', () => {
  it('F-IMP-02 lists the delivered profiles, keeps an edited or a new one in the overrides as one undoable gesture, and takes it back', () => {
    expect(importProfiles(f.ws.config).map((profile) => profile.id)).toEqual(['tasks', 'budgetEntries']);
    const mine: ImportProfileSpec = {
      id: 'people', label: 'Personnes', columns: [{ key: 'name', label: 'Nom', required: true }, { key: 'email', label: 'Courriel' }],
      targets: [{ key: 'person', entity: 'person', label: 'Personne', match: [{ field: 'name', column: 'name' }], fields: [{ field: 'email', column: 'email' }] }],
    };
    expect(saveProfile(f.ws, mine).ok).toBe(true);
    expect(importProfiles(f.ws.config).map((profile) => profile.id)).toEqual(['tasks', 'budgetEntries', 'people']);
    expect(isDeliveredProfile(f.ws.config, 'people')).toBe(false);
    const prepared = prepareImport(importProfile(f.ws.config, 'people')!, sheetsOf('p.csv', 'Nom,Courriel\nAna Diaz,ana@example.org\n'), 'p.csv')!;
    expect(commitImport(f.ws, prepared).ok).toBe(true);
    expect(all('person').map((rec) => [rec.name, rec.email])).toEqual([['Ana Diaz', 'ana@example.org']]);
    // A delivered profile changed by the user, then back to the delivered one.
    expect(saveProfile(f.ws, { ...tasks(), label: 'Mes tâches' }).ok).toBe(true);
    expect(tasks().label).toBe('Mes tâches');
    expect(removeProfile(f.ws, 'tasks').ok).toBe(true);
    expect(tasks().label).toBe('Importer des tâches');
    expect(removeProfile(f.ws, 'people').ok).toBe(true);
    expect(importProfile(f.ws.config, 'people')).toBeUndefined();
    f.ws.store.undo();
    expect(importProfile(f.ws.config, 'people')?.label).toBe('Personnes');
  });

  it('refuses a profile that names an unknown table, field or column', () => {
    const broken = { ...tasks(), id: 'x', targets: [{ key: 't', entity: 'nowhere', label: 'T', match: [{ field: 'a', column: 'title' }], fields: [] }] };
    const saved = saveProfile(f.ws, broken);
    expect(!saved.ok && saved.refusal.code).toBe('IMPORT_PROFILE_ENTITY');
  });

  it('R-IMP-51 remembers the mapping of a profile per user, and proposes it again when the file still has that header', () => {
    const memory = memoryOfTest();
    rememberMapping(memory, 'Ana', 'tasks', { title: 'Libellé', notes: '' });
    expect(rememberedMapping(memory, 'Ana', 'tasks')).toEqual({ title: 'Libellé', notes: '' });
    expect(rememberedMapping(memory, 'Bob', 'tasks')).toEqual({});
    const prepared = prepareImport(tasks(), sheetsOf('t.csv', 'Projet,Libellé,Titre,Notes\nCH1,Real title,Ignored,n\n'), 't.csv', { remembered: rememberedMapping(memory, 'Ana', 'tasks') })!;
    expect(prepared.mapping).toMatchObject({ project: 'Projet', title: 'Libellé', notes: '' });
    commitImport(f.ws, prepared);
    expect(all('workItem').map((rec) => rec.title).sort()).toEqual(['Plan', 'Real title']);
  });
});
