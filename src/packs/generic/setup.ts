// The short onboarding of the generic pack and its reference lists: the same
// guide engine and the same referential screens as any pack, fed with a few
// steps (people, a first project, its phases, its tasks). Data only.
import type { GuideOptions } from '../../domain/guide/model';
import type { ReferentialOptions } from '../../domain/referentials/options';

const some = (metric: string) => ({ metric } as const);

export const GUIDE_FEATURE: GuideOptions = {
  title: 'Mise en route',
  stages: [
    { id: 'start', label: 'Départ' }, { id: 'people', label: 'Personnes' }, { id: 'project', label: 'Projet' },
    { id: 'phases', label: 'Phases' }, { id: 'tasks', label: 'Tâches' }, { id: 'ready', label: 'Prêt' },
  ],
  metrics: {
    people: { entity: 'person' }, projects: { entity: 'project' }, phases: { entity: 'phase' }, tasks: { entity: 'workItem' },
    undated: { entity: 'workItem', where: [{ field: 'due', op: 'empty' }] },
  },
  first: [{ to: 'project', when: some('people') }, { to: 'welcome' }],
  startQuestion: 'Commencer la mise en route ? Elle vous accompagne pas à pas pour votre premier projet.',
  steps: [
    {
      id: 'welcome', name: 'Bienvenue', stage: 'start', title: 'Préparons votre premier projet',
      text: 'Quelques étapes suffisent : les personnes, le projet, ses phases, ses tâches. Vous pouvez arrêter à tout moment : ce que vous créez reste, et le guide se rouvre depuis le tableau de bord.',
      next: [{ to: 'people' }], nextCaption: [{ text: 'Commencer >' }], closeCaption: 'Plus tard',
    },
    {
      id: 'people', name: 'Personnes', stage: 'people', title: 'Étape 1 — Les personnes', optional: true,
      text: 'Celles et ceux à qui un projet ou une tâche est confié. Facultatif : vous pourrez les ajouter plus tard dans les référentiels.',
      list: { entity: 'person', empty: 'Aucune personne : cliquez sur Ajouter, ou collez une liste.', noun: 'personne', nounPlural: 'personnes' },
      actions: [
        { id: 'add', label: 'Ajouter une personne…', command: 'record.add', writes: true },
        { id: 'paste', label: 'Coller une liste…', command: 'referentials.paste', writes: true },
      ],
      done: some('people'), next: [{ to: 'project' }], back: [{ to: 'welcome', when: { visited: 'welcome' } }],
    },
    {
      id: 'project', name: 'Projet', stage: 'project', title: 'Étape 2 — Le projet',
      text: 'Un nom et un code court suffisent pour commencer.', required: ['Nom', 'Code'],
      list: { entity: 'project', columns: ['code', 'name', 'status', 'owner'], empty: 'Aucun projet : cliquez sur Nouveau projet.', noun: 'projet', nounPlural: 'projets' },
      actions: [{ id: 'add', label: 'Nouveau projet…', command: 'record.add', writes: true }],
      done: some('projects'), next: [{ to: 'phases' }], back: [{ to: 'people' }],
    },
    {
      id: 'phases', name: 'Phases', stage: 'phases', title: 'Étape 3 — Les phases', optional: true,
      text: 'Les grandes étapes du projet, dans l’ordre. Facultatif : un projet peut vivre sans phases.',
      list: { entity: 'phase', columns: ['project', 'name', 'status'], empty: 'Aucune phase pour le moment.', noun: 'phase', nounPlural: 'phases' },
      actions: [{ id: 'add', label: 'Nouvelle phase…', command: 'record.add', writes: true }],
      done: some('phases'), next: [{ to: 'tasks' }], back: [{ to: 'project' }],
    },
    {
      id: 'tasks', name: 'Tâches', stage: 'tasks', title: 'Étape 4 — Les tâches',
      text: 'Ce qu’il y a à faire, avec une échéance si vous la connaissez.',
      list: { entity: 'workItem', columns: ['project', 'title', 'status', 'due'], empty: 'Aucune tâche pour le moment.', noun: 'tâche', nounPlural: 'tâches' },
      actions: [{ id: 'add', label: 'Nouvelle tâche…', command: 'record.add', writes: true }],
      done: some('tasks'), next: [{ to: 'ready' }], back: [{ to: 'phases' }],
    },
    {
      id: 'ready', name: 'Prêt', stage: 'ready', title: 'Votre espace est prêt',
      summary: [{ text: 'Votre espace contient {projects} projet(s), {phases} phase(s) et {tasks} tâche(s).' }],
      remainingHeading: 'Ce qui reste :',
      remaining: [
        { when: { metric: 'projects', op: 'eq', value: 0 }, text: 'Aucun projet : revenez à l’étape Projet.' },
        { when: some('undated'), text: '{undated} tâche(s) sans échéance : elles n’apparaissent pas dans le planning.' },
      ],
      actions: [{ id: 'open', label: 'Ouvrir les projets', command: 'nav.projects', closes: true }],
      back: [{ to: 'tasks' }], closeCaption: 'Fermer',
    },
  ],
};

export const REFERENTIALS_FEATURE: ReferentialOptions = {
  groups: [
    { id: 'people', label: 'Personnes', entities: ['person'] },
    { id: 'templates', label: 'Modèles', entities: ['phaseTemplate', 'projectTemplate'] },
  ],
  // A list of people pasted from a sheet: the name, then the function.
  paste: [{ entity: 'person', key: 'name', text: 'role', keyHeaders: ['nom', 'name', 'personne'], textHeaders: ['fonction', 'role', 'rôle'], labels: { key: 'Nom', text: 'Fonction', noun: 'personne' } }],
};
