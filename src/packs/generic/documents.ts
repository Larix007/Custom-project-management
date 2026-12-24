// The documents of the default pack: any file or link attached to a project,
// filed under `<project code>\<category>`; the project archive that carries a
// closed project — its records, their comments and their files — to a file
// and back. Data only: the engine reads these options, nothing names them.
import type { ArchiveFeature } from '../../domain/archive/options';
import type { DocumentFeature } from '../../domain/documents/options';
import type { EntityDef, ListDef, SettingDef, ViewDef } from '../../domain/model/schema';

export const DOCUMENT: EntityDef = {
  key: 'document', label: 'Document', labelPlural: 'Documents', class: 'work', removal: 'soft', undo: true,
  idSpec: { kind: 'sequence', prefix: 'D', pad: 4 }, titleField: 'name',
  parent: { entity: 'project', field: 'project' },
  options: { itemName: 'document' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'name', label: 'Nom', kind: 'text', required: true },
    { key: 'category', label: 'Catégorie', kind: 'list', list: 'DOCUMENT_CATEGORY', default: 'GENERAL', required: true },
    { key: 'reference', label: 'Référence', kind: 'code', help: 'Le numéro du document dans son système d’origine.' },
    { key: 'status', label: 'Statut', kind: 'list', list: 'DOCUMENT_STATUS', default: 'DRAFT' },
    { key: 'approvedOn', label: 'Approuvé le', kind: 'date' },
    {
      key: 'file', label: 'Fichier ou lien', kind: 'text', readOnly: true,
      help: 'Rempli par « Joindre… » ou « Lier… » dans l’onglet Fichier du document.',
    },
    { key: 'notes', label: 'Notes', kind: 'longtext' },
  ],
};

export const DOCUMENT_LISTS: ListDef[] = [
  {
    id: 'DOCUMENT_CATEGORY', label: 'Catégories de document',
    values: [
      { value: 'GENERAL', label: 'Général', roles: ['default'] },
      { value: 'CONTRACT', label: 'Contrat' },
      { value: 'SPECIFICATION', label: 'Spécification' },
      { value: 'REPORT', label: 'Compte rendu' },
    ],
  },
  {
    id: 'DOCUMENT_STATUS', label: 'Statuts de document',
    values: [
      { value: 'DRAFT', label: 'Brouillon', roles: ['open', 'default'], color: '#636A76' },
      { value: 'SUBMITTED', label: 'Soumis', roles: ['open'], color: '#4338CA' },
      { value: 'APPROVED', label: 'Approuvé', roles: ['closed', 'done'], color: '#17794A' },
      { value: 'REJECTED', label: 'Refusé', roles: ['closed'], color: '#9A2B2B' },
    ],
  },
];

export const DOCUMENTS_FEATURE: DocumentFeature = {
  holders: [{
    entity: 'document', noun: 'document', pathField: 'file',
    parents: [{ field: 'project', entity: 'project', container: ['code'] }],
    folder: { field: 'category' },
  }],
  maxSizeSetting: 'documents.maxFileMb',
  blockedSetting: 'documents.blockedExtensions',
};

export const DOCUMENT_SETTINGS: SettingDef[] = [
  {
    key: 'documents.maxFileMb', label: 'Plus gros fichier joint (Mo)', kind: 'integer', scope: 'workspace', default: 25, min: 1, max: 500,
    group: 'Documents', help: 'Un fichier plus gros est refusé quand on le joint à un document.',
  },
  {
    key: 'documents.blockedExtensions', label: 'Extensions refusées', kind: 'text', scope: 'workspace', group: 'Documents',
    help: 'Séparées par des virgules ; vide : la liste livrée des programmes (exe, bat, js…).',
  },
];

export const DOCUMENT_VIEWS: ViewDef[] = [
  { id: 'documents', label: 'Documents', kind: 'documents', scope: 'project', entity: 'document', order: 8 },
];

/** A project that is finished or abandoned (the role `archivable` of its status), or deleted, can be archived. */
export const ARCHIVE_FEATURE: ArchiveFeature = {
  numberField: 'code', nameField: 'name', statusField: 'status', statusRole: 'archivable',
};
