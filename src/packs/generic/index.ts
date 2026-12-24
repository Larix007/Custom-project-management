// The default configuration pack (architecture § 3): projects, phases, tasks
// with recursive sub-tasks and approval gates. Data only: no code depends on
// these names, the shell and the generic screens read the definitions.
import type { ConfigPack } from '../../core/model/pack';
import { ENTITIES } from './entities';
import { LISTS } from './lists';

export { demoRecords, type DemoRecord } from './demo';

export const GENERIC_PACK: ConfigPack = {
  id: 'generic',
  version: 1,
  locale: 'fr',
  labels: {
    'app.name': 'Jalons',
    // French agrees the adjective with the noun: each entity says how its creation is named.
    'new.project': 'Nouveau projet', 'new.phase': 'Nouvelle phase', 'new.workItem': 'Nouvelle tâche', 'new.gate': 'Nouveau gate',
    'new.gateCriterion': 'Nouveau critère', 'new.gateApprover': 'Nouvel approbateur', 'new.person': 'Nouvelle personne',
    'new.phaseTemplate': 'Nouveau modèle de phase',
  },
  entities: ENTITIES,
  levels: [{ key: 'project', label: 'Projet', labelPlural: 'Projets', entity: 'project', workItemField: 'project' }],
  lists: LISTS,
  settings: [
    {
      key: 'organisation', label: 'Organisation', kind: 'text', scope: 'workspace',
      help: 'Nomme le fichier produit par « Exporter l’espace de travail ».',
    },
  ],
  seeds: {
    phaseTemplate: [
      { name: 'Cadrage', description: 'Objectifs, périmètre, parties prenantes', duration: 10, sort: 10 },
      { name: 'Conception', description: 'Solution détaillée et plan', duration: 20, sort: 20 },
      { name: 'Réalisation', description: 'Construction et essais', duration: 40, sort: 30 },
      { name: 'Clôture', description: 'Recette, bilan, transfert', duration: 10, sort: 40 },
    ],
  },
  views: [
    {
      id: 'tasks', label: 'Tâches', kind: 'grid', scope: 'project', entity: 'workItem', order: 1,
      columns: [
        { field: 'title', pinned: true, width: 320 }, { field: 'status' }, { field: 'priority', width: 110 }, { field: 'assignee' },
        { field: 'phase', family: 'Planification' }, { field: 'start', family: 'Planification' },
        { field: 'due', family: 'Planification' }, { field: 'estimate', family: 'Planification' },
        { field: 'progress', family: 'Suivi' }, { field: 'notes', family: 'Suivi' },
      ],
    },
    {
      id: 'phases', label: 'Phases', kind: 'grid', scope: 'project', entity: 'phase', order: 2,
      columns: [{ field: 'name', pinned: true, width: 260 }, { field: 'status' }, { field: 'start' }, { field: 'end' }, { field: 'notes' }],
    },
    {
      id: 'gates', label: 'Gates', kind: 'grid', scope: 'project', entity: 'gate', order: 3,
      columns: [
        { field: 'name', pinned: true, width: 260 }, { field: 'status' }, { field: 'phase' }, { field: 'date' },
        { field: 'decidedOn' }, { field: 'decision' },
      ],
    },
  ],
  importProfiles: [],
  updates: [],
  features: {
    core: { undoLimit: 'unlimited' },
    // The strip of a project shows its phases in order, the gates between them.
    lifecycle: { stepEntity: 'phase', gateEntity: 'gate' },
  },
};
