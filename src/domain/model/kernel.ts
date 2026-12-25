// Entities the engine itself needs, whatever the pack: the values of the
// lists, the settings, the profiles of the users, their saved views and the
// comments written on any record. They are stored like any other table.
import type { EntityDef, SettingDef } from './schema';

export const LIST_VALUE_ENTITY = '_listValue';
export const SETTING_ENTITY = '_setting';
export const USER_ENTITY = '_user';
export const SAVED_VIEW_ENTITY = '_savedView';
export const COMMENT_ENTITY = '_comment';

/** Workspace metadata keys owned by the kernel. */
export const META = {
  schemaVersion: 'schemaVersion',
  minEngineSchema: 'minEngineSchema',
  pack: 'pack',
  overrides: 'overrides',
  packUpdateDone: 'packUpdateDone',
  seeded: 'seeded',
  createdOn: 'createdOn',
  createdBy: 'createdBy',
  newerNoticeShown: 'newerNoticeShown',
} as const;

/** One value of a value list (R-DAT-98): never removed, only deactivated. */
export const LIST_VALUE_DEF: EntityDef = {
  key: LIST_VALUE_ENTITY,
  label: 'List value',
  labelPlural: 'List values',
  class: 'reference',
  removal: 'deactivate',
  activeField: { field: 'active', active: true, inactive: false },
  undo: true,
  businessKey: ['list', 'value'],
  uniques: [{ name: 'list+value', fields: ['list', 'value'], scope: 'all' }],
  fields: [
    { key: 'list', label: 'List', kind: 'code', required: true, normalize: 'code' },
    { key: 'value', label: 'Value', kind: 'text', required: true, normalize: 'listKey' },
    { key: 'label', label: 'Label', kind: 'text' },
    { key: 'active', label: 'Active', kind: 'bool', default: true },
    { key: 'sort', label: 'Sort order', kind: 'integer' },
    { key: 'roles', label: 'Roles', kind: 'json' },
    { key: 'color', label: 'Colour', kind: 'color' },
    { key: 'aliases', label: 'Former spellings', kind: 'json' },
    { key: 'note', label: 'Note', kind: 'text' },
  ],
};

/** One stored setting (R-DAT-32); a change of setting is a gesture of the history like any other (§ 8 bis A). */
export const SETTING_DEF: EntityDef = {
  key: SETTING_ENTITY,
  label: 'Setting',
  labelPlural: 'Settings',
  class: 'system',
  removal: 'hard',
  undo: true,
  idSpec: { kind: 'code' },
  fields: [
    { key: 'key', label: 'Key', kind: 'text', required: true, normalize: 'none' },
    { key: 'scope', label: 'Scope', kind: 'text', required: true, normalize: 'none' },
    { key: 'user', label: 'User', kind: 'user' },
    { key: 'value', label: 'Value', kind: 'json' },
  ],
};

/**
 * The profile of one user of the workspace (architecture § 8 bis D): what is
 * personal (preferences, saved views, dashboard) is stored under its id.
 */
export const USER_DEF: EntityDef = {
  key: USER_ENTITY,
  label: 'User profile',
  labelPlural: 'User profiles',
  class: 'system',
  removal: 'hard',
  undo: true,
  titleField: 'name',
  fields: [
    { key: 'name', label: 'Name', kind: 'text', required: true, unique: 'live' },
    { key: 'initials', label: 'Initials', kind: 'text' },
    { key: 'color', label: 'Colour', kind: 'color' },
  ],
};

/**
 * A display state saved under a name for one screen (C-SMX-16, without the
 * limits of a sheet): personal to its owner or shared with the team. The
 * state is opaque here: the screen it belongs to reads it.
 */
export const SAVED_VIEW_DEF: EntityDef = {
  key: SAVED_VIEW_ENTITY,
  label: 'Saved view',
  labelPlural: 'Saved views',
  class: 'system',
  removal: 'hard',
  undo: true,
  titleField: 'name',
  fields: [
    { key: 'owner', label: 'Owner', kind: 'text', required: true, normalize: 'none' },
    { key: 'scope', label: 'Scope', kind: 'text', required: true, normalize: 'none' },
    { key: 'target', label: 'Screen', kind: 'text', required: true, normalize: 'none' },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    { key: 'state', label: 'State', kind: 'json' },
    { key: 'workspaceDefault', label: 'Default of the workspace', kind: 'bool', default: false },
  ],
};

/**
 * A comment written on a record of any kind: the record is named by the key
 * of its entity and its id, so that no pack has to declare anything. Written
 * like any record: each comment added, changed or removed is one gesture of
 * the history.
 */
export const COMMENT_DEF: EntityDef = {
  key: COMMENT_ENTITY,
  label: 'Comment',
  labelPlural: 'Comments',
  class: 'system',
  removal: 'hard',
  undo: true,
  titleField: 'text',
  fields: [
    { key: 'entity', label: 'Kind of record', kind: 'text', required: true, normalize: 'none' },
    { key: 'record', label: 'Record', kind: 'text', required: true, normalize: 'none' },
    { key: 'text', label: 'Text', kind: 'longtext', required: true },
    { key: 'author', label: 'Author', kind: 'text', normalize: 'none' },
  ],
};

export const KERNEL_ENTITIES: readonly EntityDef[] = [LIST_VALUE_DEF, SETTING_DEF, USER_DEF, SAVED_VIEW_DEF, COMMENT_DEF];

/** The settings of the history (architecture § 8 bis A), offered whatever the pack. */
export const HISTORY_SETTINGS = {
  /** Number of gestures kept; empty keeps them all. */
  limit: 'history.limit',
  /** Size of the history, in record changes kept; beyond it the oldest gestures are folded into the checkpoint. 0 keeps them all. */
  maxChanges: 'history.maxChanges',
  /** Delay within which two edits of the same cell become one entry; 0 keeps them apart. */
  coalesceSeconds: 'history.coalesceSeconds',
  /** Number of restore points of the workspace kept on the device. */
  restorePoints: 'history.restorePoints',
} as const;

export const DEFAULT_COALESCE_SECONDS = 2;
/**
 * Default size of the history: the record changes its gestures hold (a change keeps the record as it
 * was and as it became). Beyond it the history would make the saved workspace grow without end.
 */
export const DEFAULT_HISTORY_CHANGES = 20000;
export const DEFAULT_RESTORE_POINTS = 10;

const HISTORY_TEXTS = {
  en: {
    group: 'History',
    limit: ['Gestures kept in the history', 'Empty: no limit on their number. Beyond this number the oldest are folded into a checkpoint and can no longer be undone one by one.'],
    size: ['Size of the history (record changes)', 'The history keeps, for each gesture, every record it changed. Beyond this size the oldest gestures are folded into a checkpoint: the data stays, they can no longer be undone one by one; the most recent gesture always can. 0: no limit (the saved workspace then grows with every gesture).'],
    coalesce: ['Merge rapid edits of a cell (seconds)', 'Edits of the same cell made within this delay become one entry of the history. 0: one entry per edit.'],
    points: ['Restore points kept', 'A restore point is taken before a file is imported or another workspace is started. The oldest beyond this number are removed.'],
  },
  fr: {
    group: 'Historique',
    limit: ['Gestes gardés dans l’historique', 'Vide : pas de limite à leur nombre. Au-delà de ce nombre, les plus anciens sont compactés en un point de contrôle et ne s’annulent plus un par un.'],
    size: ['Taille de l’historique (modifications d’enregistrements)', 'L’historique garde, pour chaque geste, chaque enregistrement qu’il a modifié. Au-delà de cette taille, les gestes les plus anciens sont compactés en un point de contrôle : les données restent, ils ne s’annulent plus un par un ; le geste le plus récent s’annule toujours. 0 : pas de limite (l’espace enregistré grossit alors à chaque geste).'],
    coalesce: ['Regrouper les modifications rapides d’une cellule (secondes)', 'Les modifications de la même cellule faites dans ce délai forment une seule entrée de l’historique. 0 : une entrée par modification.'],
    points: ['Points de restauration gardés', 'Un point de restauration est pris avant d’importer un fichier ou de démarrer un autre espace. Les plus anciens au-delà de ce nombre sont retirés.'],
  },
} as const;

/** The settings every workspace has, worded in the language of the pack. */
export function kernelSettings(locale: 'fr' | 'en'): SettingDef[] {
  const texts = HISTORY_TEXTS[locale];
  return [
    { key: HISTORY_SETTINGS.limit, label: texts.limit[0], help: texts.limit[1], kind: 'integer', scope: 'workspace', group: texts.group, min: 1 },
    {
      key: HISTORY_SETTINGS.maxChanges, label: texts.size[0], help: texts.size[1], kind: 'integer', scope: 'workspace',
      group: texts.group, min: 0, default: DEFAULT_HISTORY_CHANGES,
    },
    {
      key: HISTORY_SETTINGS.coalesceSeconds, label: texts.coalesce[0], help: texts.coalesce[1], kind: 'number', scope: 'workspace',
      group: texts.group, min: 0, default: DEFAULT_COALESCE_SECONDS,
    },
    {
      key: HISTORY_SETTINGS.restorePoints, label: texts.points[0], help: texts.points[1], kind: 'integer', scope: 'workspace',
      group: texts.group, min: 1, default: DEFAULT_RESTORE_POINTS,
    },
  ];
}
