// Entities of the generic pack: a project holds phases, work items (with
// recursive sub-tasks) and approval gates; a gate holds its criteria and its
// approvers. People and phase templates are reference lists.
import type { EntityDef } from '../../domain/model/schema';

const PLANNING = 'Planification';
const FOLLOW_UP = 'Suivi';

export const PROJECT: EntityDef = {
  key: 'project', label: 'Projet', labelPlural: 'Projets', class: 'work', removal: 'soft', undo: true,
  idSpec: { kind: 'sequence', prefix: 'P', pad: 3 }, businessKey: ['code'], titleField: 'name',
  options: { itemName: 'projet', icon: 'projects' },
  fields: [
    { key: 'name', label: 'Nom', kind: 'text', required: true },
    { key: 'code', label: 'Code', kind: 'code', required: true, help: 'Court et unique, par exemple ATLAS.' },
    { key: 'status', label: 'Statut', kind: 'list', list: 'PROJECT_STATUS', default: 'DRAFT' },
    { key: 'owner', label: 'Responsable', kind: 'ref', ref: 'person', onTargetRemoved: 'clear' },
    { key: 'start', label: 'Début', kind: 'date', group: PLANNING },
    { key: 'end', label: 'Fin visée', kind: 'date', group: PLANNING },
    { key: 'budget', label: 'Budget', kind: 'money', group: PLANNING, min: 0 },
    { key: 'description', label: 'Description', kind: 'longtext' },
  ],
};

export const PHASE: EntityDef = {
  key: 'phase', label: 'Phase', labelPlural: 'Phases', class: 'work', removal: 'soft', undo: true,
  idSpec: { kind: 'derived', parentField: 'project', pad: 2 }, titleField: 'name',
  parent: { entity: 'project', field: 'project' },
  uniques: [{ name: 'phase name', fields: ['project', 'name'], scope: 'live', message: 'Une phase « {value} » existe déjà dans ce projet.' }],
  options: { itemName: 'phase', sortField: 'sort' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'name', label: 'Nom', kind: 'text', required: true },
    { key: 'status', label: 'Statut', kind: 'list', list: 'PHASE_STATUS', default: 'PLANNED' },
    { key: 'start', label: 'Début', kind: 'date', group: PLANNING },
    { key: 'end', label: 'Fin', kind: 'date', group: PLANNING },
    { key: 'sort', label: 'Ordre', kind: 'integer', options: { hidden: true } },
    { key: 'notes', label: 'Notes', kind: 'longtext' },
  ],
};

export const WORK_ITEM: EntityDef = {
  key: 'workItem', label: 'Tâche', labelPlural: 'Tâches', class: 'work', removal: 'soft', undo: true,
  idSpec: { kind: 'sequence', prefix: 'T', pad: 4 }, titleField: 'title',
  // Deleting a project deletes its tasks; deleting a task deletes its sub-tasks (R-DAT-36).
  parent: [{ entity: 'project', field: 'project' }, { entity: 'workItem', field: 'parent' }],
  options: { itemName: 'tâche', sortField: 'sort', subItemLabel: 'Sous-tâche' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'title', label: 'Titre', kind: 'text', required: true },
    { key: 'parent', label: 'Tâche parente', kind: 'ref', ref: 'workItem' },
    { key: 'status', label: 'Statut', kind: 'list', list: 'WORK_STATUS', default: 'TODO' },
    { key: 'priority', label: 'Priorité', kind: 'list', list: 'PRIORITY', default: 'NORMAL' },
    { key: 'assignee', label: 'Responsable', kind: 'ref', ref: 'person', onTargetRemoved: 'clear' },
    { key: 'phase', label: 'Phase', kind: 'ref', ref: 'phase', onTargetRemoved: 'clear', group: PLANNING },
    { key: 'start', label: 'Début', kind: 'date', group: PLANNING },
    { key: 'due', label: 'Échéance', kind: 'date', group: PLANNING },
    { key: 'estimate', label: 'Charge (j)', kind: 'number', min: 0, group: PLANNING, help: 'Charge estimée, en jours.' },
    { key: 'progress', label: 'Avancement', kind: 'percent', min: 0, max: 100, default: 0, group: FOLLOW_UP },
    { key: 'sort', label: 'Ordre', kind: 'integer', options: { hidden: true } },
    { key: 'notes', label: 'Notes', kind: 'longtext', group: FOLLOW_UP },
  ],
};

export const GATE: EntityDef = {
  key: 'gate', label: 'Gate', labelPlural: 'Gates', class: 'work', removal: 'soft', undo: true,
  idSpec: { kind: 'sequence', prefix: 'G', pad: 3 }, titleField: 'name',
  parent: { entity: 'project', field: 'project' },
  options: { itemName: 'gate' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'name', label: 'Nom', kind: 'text', required: true },
    { key: 'status', label: 'Statut', kind: 'list', list: 'GATE_STATUS', default: 'PLANNED' },
    { key: 'phase', label: 'Phase', kind: 'ref', ref: 'phase', onTargetRemoved: 'clear' },
    { key: 'date', label: 'Date visée', kind: 'date' },
    { key: 'decidedOn', label: 'Décidé le', kind: 'date', group: 'Décision' },
    { key: 'decision', label: 'Décision', kind: 'longtext', group: 'Décision' },
  ],
};

export const GATE_CRITERION: EntityDef = {
  key: 'gateCriterion', label: 'Critère', labelPlural: 'Critères', class: 'work', removal: 'soft', undo: true,
  idSpec: { kind: 'derived', parentField: 'gate', pad: 2 }, titleField: 'label',
  parent: { entity: 'gate', field: 'gate' },
  options: { itemName: 'critère', sortField: 'sort' },
  fields: [
    { key: 'gate', label: 'Gate', kind: 'ref', ref: 'gate', required: true },
    { key: 'label', label: 'Critère', kind: 'text', required: true },
    { key: 'met', label: 'Atteint', kind: 'bool', default: false },
    { key: 'note', label: 'Commentaire', kind: 'text' },
    { key: 'sort', label: 'Ordre', kind: 'integer', options: { hidden: true } },
  ],
};

export const GATE_APPROVER: EntityDef = {
  key: 'gateApprover', label: 'Approbateur', labelPlural: 'Approbateurs', class: 'work', removal: 'soft', undo: true,
  titleField: 'role', parent: { entity: 'gate', field: 'gate' },
  uniques: [{ name: 'approver', fields: ['gate', 'person'], scope: 'live', message: 'Cette personne approuve déjà ce gate.' }],
  options: { itemName: 'approbateur' },
  fields: [
    { key: 'gate', label: 'Gate', kind: 'ref', ref: 'gate', required: true },
    { key: 'person', label: 'Personne', kind: 'ref', ref: 'person', required: true },
    { key: 'role', label: 'Rôle', kind: 'text' },
    { key: 'decision', label: 'Décision', kind: 'list', list: 'APPROVAL', default: 'PENDING' },
    { key: 'decidedOn', label: 'Le', kind: 'date' },
    { key: 'comment', label: 'Commentaire', kind: 'text' },
  ],
};

export const PERSON: EntityDef = {
  key: 'person', label: 'Personne', labelPlural: 'Personnes', class: 'reference', removal: 'deactivate', undo: true,
  idSpec: { kind: 'sequence', prefix: 'U', pad: 3 }, titleField: 'name',
  activeField: { field: 'active', active: true, inactive: false },
  options: { itemName: 'personne', sortField: 'sort', showUsed: true, area: 'settings' },
  fields: [
    { key: 'name', label: 'Nom', kind: 'text', required: true, unique: 'live' },
    { key: 'role', label: 'Fonction', kind: 'text' },
    { key: 'email', label: 'Courriel', kind: 'text' },
    { key: 'active', label: 'Active', kind: 'bool', default: true },
    { key: 'sort', label: 'Ordre', kind: 'integer', options: { hidden: true } },
  ],
};

export const PHASE_TEMPLATE: EntityDef = {
  key: 'phaseTemplate', label: 'Modèle de phase', labelPlural: 'Modèles de phase', class: 'reference',
  removal: 'deactivate', undo: true, titleField: 'name', businessKey: ['name'],
  activeField: { field: 'active', active: true, inactive: false },
  options: { itemName: 'modèle de phase', sortField: 'sort', area: 'templates' },
  fields: [
    { key: 'name', label: 'Nom', kind: 'text', required: true },
    { key: 'description', label: 'Description', kind: 'text' },
    { key: 'duration', label: 'Durée type (j)', kind: 'integer', min: 0 },
    { key: 'active', label: 'Actif', kind: 'bool', default: true },
    { key: 'sort', label: 'Ordre', kind: 'integer', options: { hidden: true } },
  ],
};

export const ENTITIES: EntityDef[] = [PROJECT, PHASE, WORK_ITEM, GATE, GATE_CRITERION, GATE_APPROVER, PERSON, PHASE_TEMPLATE];
