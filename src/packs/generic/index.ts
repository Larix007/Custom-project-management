// The default configuration pack (architecture § 3): projects, phases, tasks
// with recursive sub-tasks and approval gates. Data only: no code depends on
// these names, the shell and the generic screens read the definitions.
import type { ConfigPack } from '../../domain/model/pack';
import { BUDGET_FEATURE, BUDGET_LISTS, BUDGET_SETTINGS, BUDGET_VIEWS } from './budget';
import { ARCHIVE_FEATURE, DOCUMENT, DOCUMENTS_FEATURE, DOCUMENT_LISTS, DOCUMENT_SETTINGS, DOCUMENT_VIEWS } from './documents';
import { ENTITIES } from './entities';
import { GANTT_FEATURE, GANTT_SETTINGS, GANTT_VIEWS } from './gantt';
import { IMPORTS_FEATURE } from './imports';
import { LISTS } from './lists';
import { PROJECT_TEMPLATE_SEEDS } from './models';
import { OUTLINE_FEATURE, OUTLINE_VIEWS, OVERVIEW_FEATURE, PORTFOLIO_FEATURE, PROJECT_DASHBOARD, TASK_COLUMNS } from './outline';
import { PLANNING_FEATURE } from './planning';
import { SHELL_FEATURE, SHELL_SETTING_DEFS } from './shell';
import { HELP_FEATURE } from './help';
import { GENERIC_ENGLISH } from './english';
import { GUIDE_FEATURE, REFERENTIALS_FEATURE } from './setup';
import { VARIANCE_FEATURE, VARIANCE_SETTINGS, VARIANCE_VIEWS } from './variance';
import { AGENDA_FEATURE, CHECKPOINTS_FEATURE, PROJECT_TEMPLATES_FEATURE, WORKFLOW_VIEWS } from './workflow';

export { demoRecords, type DemoRecord } from './demo';

// The home dashboard starts with the progress of the onboarding, then the widgets of the kernel.
const HOME_DASHBOARD = { widgets: [{ type: 'guide.progress', columns: 4, rows: 2 }, { type: 'counts', columns: 4, rows: 2 }, { type: 'upcoming', columns: 4, rows: 2 }, { type: 'late', columns: 4, rows: 2 }, { type: 'mine', columns: 6, rows: 2 }, { type: 'recent', columns: 6, rows: 2 }] };

export const GENERIC_PACK: ConfigPack = {
  id: 'generic',
  version: 1,
  locale: 'fr',
  // § 8 bis D: the pack is written in French; a user who reads English gets these words.
  translations: { en: { texts: GENERIC_ENGLISH } },
  labels: {
    'app.name': 'Jalons',
    // French agrees the adjective with the noun: each entity says how its creation is named.
    'new.project': 'Nouveau projet', 'new.phase': 'Nouvelle phase', 'new.workItem': 'Nouvelle tâche', 'new.gate': 'Nouveau gate',
    'new.gateCriterion': 'Nouveau critère', 'new.gateApprover': 'Nouvel approbateur', 'new.person': 'Nouvelle personne',
    'new.budgetEntry': 'Nouvelle écriture de budget', 'new.phaseTemplate': 'Nouveau modèle de phase', 'new.projectTemplate': 'Nouveau modèle de projet',
  },
  entities: [...ENTITIES, DOCUMENT],
  levels: [{ key: 'project', label: 'Projet', labelPlural: 'Projets', entity: 'project', workItemField: 'project' }],
  lists: [...LISTS, ...BUDGET_LISTS, ...DOCUMENT_LISTS],
  settings: [
    ...DOCUMENT_SETTINGS,
    {
      key: 'organisation', label: 'Organisation', kind: 'text', scope: 'workspace',
      help: 'Nomme le fichier produit par « Exporter l’espace de travail ».',
    },
    {
      key: 'agendaWeeks', label: 'Semaines de l’agenda', kind: 'integer', scope: 'user', default: 4, min: 1, max: 26,
      help: 'Le nombre de semaines que l’agenda montre après le retard, de 1 à 26.',
    },
    ...GANTT_SETTINGS,
    ...BUDGET_SETTINGS,
    ...VARIANCE_SETTINGS,
    ...SHELL_SETTING_DEFS,
  ],
  seeds: {
    projectTemplate: PROJECT_TEMPLATE_SEEDS,
    phaseTemplate: [
      { name: 'Cadrage', description: 'Objectifs, périmètre, parties prenantes', duration: 10, sort: 10 },
      { name: 'Conception', description: 'Solution détaillée et plan', duration: 20, sort: 20 },
      { name: 'Réalisation', description: 'Construction et essais', duration: 40, sort: 30 },
      { name: 'Clôture', description: 'Recette, bilan, transfert', duration: 10, sort: 40 },
    ],
  },
  views: [
    // The tasks of a project as a tree on the shared grid: WBS codes, indent and outdent, roll-ups on the parents.
    { id: 'tasks', label: 'Tâches', kind: 'tree', scope: 'project', entity: 'workItem', order: 1, columns: TASK_COLUMNS },
    ...OUTLINE_VIEWS,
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
    ...WORKFLOW_VIEWS,
    // The tasks on a time axis, under their phases; the gates as marks on the project.
    ...GANTT_VIEWS,
    // The entries of the budget of a project: the actual amounts typed, month by month.
    ...BUDGET_VIEWS,
    // The plan against the forecast and the actuals, the earned value and the months: a report with its charts.
    ...VARIANCE_VIEWS,
    // The documents of a project: files kept in the workspace, links to pages and to folders.
    ...DOCUMENT_VIEWS,
    { id: 'portfolio', label: 'Portefeuille', kind: 'matrix', scope: 'project', entity: 'project', level: 'project', order: 9, options: { sheet: 'portfolio' } },
  ],
  importProfiles: [],
  updates: [],
  features: {
    // The documents attached to a project and the archive that carries a closed project to a file and back.
    documents: DOCUMENTS_FEATURE,
    archive: ARCHIVE_FEATURE,
    // The breakdown of a project (Tasks tree, WBS diagram), what its overview reads and how it is laid out when delivered.
    outline: OUTLINE_FEATURE,
    overview: OVERVIEW_FEATURE,
    dashboard: { project: PROJECT_DASHBOARD, home: HOME_DASHBOARD },
    portfolio: PORTFOLIO_FEATURE,
    // The portfolio: every project on a row, its columns typed in place (the same matrix engine as a pack with types and stages).
    matrix: {
      sheets: [{ id: 'portfolio', level: 'project', scope: 'all', owners: { project: '' }, families: ['PROJECT'], keys: ['CODE'], defaults: ['CODE', 'NAME', 'STATUS', 'OWNER', 'START', 'END'], statusField: 'status', statusList: 'PROJECT_STATUS' }],
      families: [{ key: 'PROJECT', label: 'Projet', color: '#305496' }],
      columns: [
        { code: 'CODE', header: 'Code', family: 'PROJECT', entity: 'project', field: 'code', editable: true },
        { code: 'NAME', header: 'Nom', family: 'PROJECT', entity: 'project', field: 'name', editable: true },
        { code: 'STATUS', header: 'Statut', family: 'PROJECT', entity: 'project', field: 'status', editable: true },
        { code: 'OWNER', header: 'Responsable', family: 'PROJECT', entity: 'project', field: 'owner', editable: true },
        { code: 'START', header: 'Début', family: 'PROJECT', entity: 'project', field: 'start', editable: true },
        { code: 'END', header: 'Fin', family: 'PROJECT', entity: 'project', field: 'end', editable: true },
        { code: 'BUDGET', header: 'Budget', family: 'PROJECT', entity: 'project', field: 'budget', editable: true },
        { code: 'DESC', header: 'Description', family: 'PROJECT', entity: 'project', field: 'description', editable: true },
      ],
    },
    // The strip of a project shows its phases in order, the gates between them.
    lifecycle: { stepEntity: 'phase', gateEntity: 'gate' },
    // The planning: durations in working days, tasks linked by their predecessors, baselines of the schedule.
    planning: PLANNING_FEATURE,
    gantt: GANTT_FEATURE,
    // The budget: a forecast computed from the planned cost of the tasks, actual amounts by month, periods that close.
    budget: BUDGET_FEATURE,
    variance: VARIANCE_FEATURE,
    // Approval gates between the phases, the agenda of the tasks, and projects kept as models.
    checkpoints: CHECKPOINTS_FEATURE,
    agenda: AGENDA_FEATURE,
    projectTemplates: PROJECT_TEMPLATES_FEATURE,
    // The files it imports: tasks and budget entries, as profiles the user changes or completes.
    imports: IMPORTS_FEATURE,
    // The command surface (menus) and what the maintenance of the workspace reads.
    shell: SHELL_FEATURE,
    // The short onboarding (the same guide engine as any pack) and how the reference lists are grouped.
    guide: GUIDE_FEATURE,
    referentials: REFERENTIALS_FEATURE,
    // The short user guide (F1, the "?" of each view): topics in French and in English.
    help: HELP_FEATURE,
    // The work items: tasks that nest in themselves without limit, dated by their due date; a task
    // done closes its sub-tasks, the last sub-task done closes its parent, one reopened reopens it.
    work: {
      item: {
        entity: 'workItem',
        fields: { title: 'title', status: 'status', end: 'due', start: 'start', parent: 'parent', completedOn: 'completedOn', comments: 'notes', followUp: 'followUp' },
      },
      subItems: { entity: 'workItem', fields: { parent: 'parent', title: 'title', status: 'status', end: 'due', completedOn: 'completedOn', followUp: 'followUp' }, maxDepth: null },
      statusList: 'WORK_STATUS',
      onePerTypePerLine: false,
      cascades: { closeSubItems: true, endDateReopens: false, subItemReopensParent: true, parentFollowsSubItems: true },
      soonDays: 7,
      // A person has a name, and an e-mail address that reads as one when it is given.
      people: { persons: { entity: 'person', fields: { lastName: 'name', email: 'email' } } },
    },
  },
};
