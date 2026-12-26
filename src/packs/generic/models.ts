// The project templates delivered with the pack, so that "from a template"
// has something to start from in a new workspace: phases, tasks linked by
// their predecessors, gates and their criteria, dates counted in days from the
// start. Examples to use, change or delete. Data only.
import type { TemplateContent, TemplateRecord } from '../../domain/templates/project-template';

type Task = [title: string, first: number, last: number, after?: string];
interface PhaseModel {
  name: string;
  notes: string;
  tasks: Task[];
  gate?: { name: string; criteria: string[] };
}

/** The content of a template, from its phases: each task spans the days given, a task "after" another one waits for it. */
function content(phases: readonly PhaseModel[]): TemplateContent {
  const steps: TemplateRecord[] = [];
  const tasks: TemplateRecord[] = [];
  const gates: TemplateRecord[] = [];
  const criteria: TemplateRecord[] = [];
  const keys = new Map(phases.flatMap((phase) => phase.tasks.map(([title]) => title)).map((title, index) => [title, `t${index + 1}`]));
  let end = 0;
  phases.forEach((phase, index) => {
    const key = `p${index + 1}`;
    const last = Math.max(...phase.tasks.map((task) => task[2]));
    end = Math.max(end, last);
    steps.push({ key, values: { name: phase.name, notes: phase.notes, sort: (index + 1) * 10 }, offsets: { start: Math.min(...phase.tasks.map((task) => task[1])), end: last }, refs: {} });
    for (const [title, first, due, after] of phase.tasks) {
      tasks.push({ key: keys.get(title)!, values: { title, sort: (tasks.length + 1) * 10 }, offsets: { start: first, due }, refs: { phase: key, ...(after ? { predecessors: [keys.get(after)!] } : {}) } });
    }
    if (!phase.gate) return;
    gates.push({ key: `g${index + 1}`, values: { name: phase.gate.name }, offsets: { date: last }, refs: { phase: key } });
    for (const label of phase.gate.criteria) criteria.push({ key: `c${criteria.length + 1}`, values: { label }, offsets: {}, refs: { gate: `g${index + 1}` } });
  });
  return {
    version: 1, project: {}, duration: end,
    parts: [{ entity: 'phase', records: steps }, { entity: 'workItem', records: tasks }, { entity: 'gate', records: gates }, { entity: 'gateCriterion', records: criteria }],
  };
}

export const PROJECT_TEMPLATE_SEEDS = [
  {
    name: 'Petit projet', description: 'Trois phases et l’essentiel des tâches, sans gate.',
    content: content([
      { name: 'Préparation', notes: 'Objectif, contenu et dates', tasks: [['Décrire le résultat attendu', 0, 2], ['Fixer les dates et les responsables', 3, 4, 'Décrire le résultat attendu']] },
      { name: 'Réalisation', notes: 'Le travail et sa vérification', tasks: [['Réaliser', 7, 18, 'Fixer les dates et les responsables'], ['Vérifier et corriger', 21, 25, 'Réaliser']] },
      { name: 'Clôture', notes: 'Livraison et bilan', tasks: [['Livrer', 28, 29, 'Vérifier et corriger'], ['Faire le bilan', 30, 32, 'Livrer']] },
    ]),
  },
  {
    name: 'Projet standard', description: 'Quatre phases, chacune close par un gate et ses critères.',
    content: content([
      {
        name: 'Cadrage', notes: 'Objectifs, périmètre, parties prenantes',
        tasks: [['Définir les objectifs et le périmètre', 0, 4], ['Identifier les parties prenantes', 2, 4], ['Estimer le budget et le délai', 7, 11, 'Définir les objectifs et le périmètre']],
        gate: { name: 'Lancement', criteria: ['Objectifs et périmètre validés', 'Budget accordé'] },
      },
      {
        name: 'Conception', notes: 'Solution détaillée et plan',
        tasks: [['Recueillir les besoins détaillés', 14, 25, 'Estimer le budget et le délai'], ['Concevoir la solution', 28, 36, 'Recueillir les besoins détaillés'], ['Établir le plan de réalisation', 35, 39, 'Recueillir les besoins détaillés']],
        gate: { name: 'Solution validée', criteria: ['Conception approuvée', 'Plan et responsables confirmés'] },
      },
      {
        name: 'Réalisation', notes: 'Construction et essais',
        tasks: [['Construire la solution', 42, 74, 'Concevoir la solution'], ['Préparer les essais', 63, 74, 'Concevoir la solution'], ['Essayer et corriger', 77, 95, 'Construire la solution']],
        gate: { name: 'Prêt à livrer', criteria: ['Essais réussis', 'Aucun défaut bloquant'] },
      },
      {
        name: 'Clôture', notes: 'Recette, bilan, transfert',
        tasks: [['Faire la recette', 98, 102, 'Essayer et corriger'], ['Transférer à l’exploitation', 105, 107, 'Faire la recette'], ['Faire le bilan du projet', 105, 109, 'Faire la recette']],
        gate: { name: 'Projet clos', criteria: ['Recette signée', 'Bilan partagé'] },
      },
    ]),
  },
];
