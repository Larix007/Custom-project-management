// The import profiles the generic pack delivers: tasks and budget entries
// from a CSV, a workbook, a pasted table or JSON. Plain data: the user changes
// them, or adds his own, in the application (F-IMP-01, F-IMP-02).
import type { ImportsFeature } from '../../domain/imports/profile';

export const IMPORTS_FEATURE: ImportsFeature = {
  profiles: [
    {
      id: 'tasks',
      label: 'Importer des tâches',
      description: 'Une ligne par tâche. Une tâche existe déjà quand son projet a une tâche du même titre : ses cases vides sont alors complétées.',
      columns: [
        { key: 'project', label: 'Projet', headers: ['Project', 'Code projet', 'Project code'], required: true, read: 'code', requiredValue: 'Le code du projet est obligatoire.' },
        { key: 'title', label: 'Titre', headers: ['Title', 'Tâche', 'Task', 'Nom', 'Name'], required: true, read: 'text', requiredValue: 'Le titre est obligatoire.' },
        { key: 'status', label: 'Statut', headers: ['Status', 'État'] },
        { key: 'priority', label: 'Priorité', headers: ['Priority'] },
        { key: 'assignee', label: 'Responsable', headers: ['Assignee', 'Owner', 'Assigné à'] },
        { key: 'start', label: 'Début', headers: ['Start', 'Start date', 'Date de début'] },
        { key: 'due', label: 'Échéance', headers: ['Due', 'Due date', 'Fin', 'End'] },
        { key: 'estimate', label: 'Charge (j)', headers: ['Charge', 'Estimate', 'Effort'] },
        { key: 'cost', label: 'Coût prévu', headers: ['Coût', 'Cost', 'Planned cost'] },
        { key: 'notes', label: 'Notes', headers: ['Note', 'Commentaire', 'Comments'] },
      ],
      targets: [
        { key: 'project', entity: 'project', label: 'Projet', labelPlural: 'Projets', match: [{ field: 'code', column: 'project' }], fields: [], create: false, required: true, summary: 'Projets nommés : {unchanged}' },
        {
          key: 'task', entity: 'workItem', label: 'Tâche', labelPlural: 'Tâches',
          summary: 'Tâches créées : {created} -- existantes complétées : {completed}, inchangées : {unchanged}',
          match: [{ field: 'project', target: 'project' }, { field: 'title', column: 'title' }],
          fields: [
            { field: 'status', column: 'status', list: {} },
            { field: 'priority', column: 'priority', list: {} },
            { field: 'assignee', column: 'assignee', clearable: true },
            { field: 'start', column: 'start', clearable: true },
            { field: 'due', column: 'due', clearable: true },
            { field: 'estimate', column: 'estimate', clearable: true },
            { field: 'cost', column: 'cost', clearable: true },
            { field: 'notes', column: 'notes', clearable: true },
          ],
        },
      ],
      offered: ['create', 'fill', 'replace', 'clear'],
    },
    {
      id: 'budgetEntries',
      label: 'Importer des écritures de budget',
      description: 'Une ligne par montant d’un projet, d’un scénario, d’une catégorie et d’un mois. Une écriture qui existe déjà reçoit le montant du fichier quand « Remplacer » est coché.',
      columns: [
        { key: 'project', label: 'Projet', headers: ['Project', 'Code projet', 'Project code'], required: true, read: 'code', requiredValue: 'Le code du projet est obligatoire.' },
        { key: 'scenario', label: 'Scénario', headers: ['Scenario'], requiredValue: 'Le scénario est obligatoire.' },
        { key: 'category', label: 'Catégorie', headers: ['Category'] },
        { key: 'month', label: 'Mois', headers: ['Month', 'Période', 'Period'], required: true, requiredValue: 'Le mois est obligatoire.' },
        { key: 'amount', label: 'Montant', headers: ['Amount', 'Valeur', 'Value'], required: true },
        { key: 'comments', label: 'Commentaire', headers: ['Comment', 'Comments', 'Note'] },
      ],
      targets: [
        { key: 'project', entity: 'project', label: 'Projet', labelPlural: 'Projets', match: [{ field: 'code', column: 'project' }], fields: [], create: false, required: true, summary: 'Projets nommés : {unchanged}' },
        {
          key: 'entry', entity: 'budgetEntry', label: 'Écriture', labelPlural: 'Écritures',
          summary: 'Écritures créées : {created} -- existantes modifiées : {completed}, inchangées : {unchanged}',
          match: [{ field: 'project', target: 'project' }, { field: 'scenario', column: 'scenario' }, { field: 'category', column: 'category', optional: true }, { field: 'month', column: 'month' }],
          fields: [{ field: 'amount', column: 'amount' }, { field: 'comments', column: 'comments', clearable: true }],
          createNeeds: [{ column: 'amount', message: 'Le montant est obligatoire.' }],
        },
      ],
      choices: { create: true, fill: true, replace: true, clear: false },
      offered: ['create', 'fill', 'replace', 'clear'],
    },
  ],
};
