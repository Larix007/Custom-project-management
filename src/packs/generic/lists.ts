// Value lists of the generic pack. A rule never tests a literal value: it
// tests the semantic role the value carries (architecture § 4, principle 2).
import type { ListDef } from '../../domain/model/schema';

export const LISTS: ListDef[] = [
  {
    id: 'PROJECT_STATUS', label: 'Statuts de projet',
    values: [
      { value: 'DRAFT', label: 'En préparation', roles: ['open', 'default'], color: '#636A76' },
      { value: 'ACTIVE', label: 'En cours', roles: ['open', 'reopen-target'], color: '#4338CA' },
      { value: 'ON_HOLD', label: 'En pause', roles: ['open', 'blocked'], color: '#B4530A' },
      { value: 'DONE', label: 'Terminé', roles: ['closed', 'done', 'archivable'], color: '#17794A' },
      { value: 'CANCELLED', label: 'Abandonné', roles: ['closed', 'cancelled', 'archivable'], color: '#9A2B2B' },
    ],
  },
  {
    id: 'PHASE_STATUS', label: 'Statuts de phase',
    values: [
      { value: 'PLANNED', label: 'Planifiée', roles: ['open', 'default'], color: '#636A76' },
      { value: 'ACTIVE', label: 'En cours', roles: ['open', 'reopen-target'], color: '#4338CA' },
      { value: 'DONE', label: 'Terminée', roles: ['closed', 'done'], color: '#17794A' },
    ],
  },
  {
    id: 'WORK_STATUS', label: 'Statuts de tâche',
    values: [
      { value: 'TODO', label: 'À faire', roles: ['open', 'default', 'reopen-target'], color: '#636A76' },
      { value: 'IN_PROGRESS', label: 'En cours', roles: ['open'], color: '#4338CA' },
      { value: 'BLOCKED', label: 'Bloquée', roles: ['open', 'blocked'], color: '#B4530A' },
      { value: 'DONE', label: 'Terminée', roles: ['closed', 'done'], color: '#17794A' },
      { value: 'CANCELLED', label: 'Annulée', roles: ['closed', 'cancelled'], color: '#9A2B2B', aliases: ['CANCELED'] },
    ],
  },
  {
    id: 'PRIORITY', label: 'Priorités',
    values: [
      { value: 'LOW', label: 'Basse', color: '#636A76' },
      { value: 'NORMAL', label: 'Normale', roles: ['default'], color: '#4338CA' },
      { value: 'HIGH', label: 'Haute', color: '#B4530A' },
    ],
  },
  {
    id: 'GATE_STATUS', label: 'Statuts de gate',
    // A decision writes the status that carries its role (approved, conditional, rejected, deferred): features.checkpoints.
    values: [
      { value: 'PLANNED', label: 'À venir', roles: ['open', 'default', 'reopen-target'], color: '#636A76' },
      { value: 'IN_REVIEW', label: 'En revue', roles: ['open'], color: '#4338CA' },
      { value: 'DEFERRED', label: 'Reporté', roles: ['open', 'deferred'], color: '#B4530A' },
      { value: 'APPROVED', label: 'Approuvé', roles: ['closed', 'done', 'approved'], color: '#17794A' },
      { value: 'CONDITIONAL', label: 'Approuvé sous conditions', roles: ['closed', 'done', 'conditional'], color: '#17794A' },
      { value: 'REJECTED', label: 'Refusé', roles: ['closed', 'cancelled', 'rejected'], color: '#9A2B2B' },
    ],
  },
  {
    id: 'GATE_DECISION', label: 'Décisions de gate',
    values: [
      { value: 'approve', label: 'Approuvé', roles: ['default'], color: '#17794A' },
      { value: 'conditions', label: 'Approuvé sous conditions', color: '#17794A' },
      { value: 'reject', label: 'Refusé', color: '#9A2B2B' },
      { value: 'defer', label: 'Reporté', color: '#B4530A' },
    ],
  },
  {
    id: 'APPROVAL', label: 'Décisions d’approbation',
    values: [
      { value: 'PENDING', label: 'En attente', roles: ['open', 'default'], color: '#636A76' },
      { value: 'APPROVED', label: 'Approuve', roles: ['closed', 'done'], color: '#17794A' },
      { value: 'REJECTED', label: 'Refuse', roles: ['closed', 'cancelled'], color: '#9A2B2B' },
    ],
  },
];
