// The Gantt chart of the default pack (`features.gantt`): the tasks of a
// project under its phases, sub-tasks under their task, the gates as marks on
// the row of the project. Data only: the same chart draws a pack with typed
// activities, parts and milestone templates.
import type { SettingDef, ViewDef } from '../../domain/model/schema';

export const GANTT_FEATURE = {
  defaultLevels: ['root', 'stages', 'item', 'subItems', 'markers'],
  defaultScale: 'week',
  // The choices of each user, kept between sessions.
  settings: { scope: 'ganttScope', scale: 'ganttScale', showClosed: 'ganttShowClosed', levels: 'ganttLevels', critical: 'ganttCritical' },
  // A gate is a dated mark on its project: done once decided, late past its date, soon within two weeks.
  markers: {
    soonDays: 14,
    gates: { entity: 'gate', fields: { project: 'project', name: 'name', date: 'date', status: 'status' }, statusList: 'GATE_STATUS', closedRoles: ['closed'] },
  },
  // The stage of a task is its phase; phases carry no colour: they take these in turn.
  itemStageField: 'phase',
  stages: { entity: 'phase', fields: { name: 'name', sort: 'sort' } },
  stagePalette: ['#4338ca', '#0f766e', '#b4530a', '#9333ea', '#0369a1', '#be185d', '#4d7c0f', '#7c2d12'],
  rootName: ['code', 'name'],
  columns: ['item', 'stage', 'status', 'start', 'end', 'float'],
  itemOrder: 'date',
  menu: ['planning.baseline.take', 'planning.baseline.list'],
};

const user = (key: string, label: string, kind: SettingDef['kind'], help: string, extra: Partial<SettingDef> = {}): SettingDef => ({ key, label, kind, scope: 'user', help, ...extra });

const choices = (...pairs: [string, string][]): { choices: { value: string; label: string }[] } => ({ choices: pairs.map(([value, label]) => ({ value, label })) });

// PREFERENCES-RAW-CODES-NOT-VALIDATED: what the chart reads as codes is picked among choices, never typed.
export const GANTT_SETTINGS: SettingDef[] = [
  user('ganttScope', 'Gantt : périmètre', 'text', 'Le code d’un projet, ou *ALL* pour tous les projets.'),
  user('ganttScale', 'Gantt : échelle de temps', 'text', 'La durée que couvre une colonne du diagramme.', {
    default: 'WEEKS', options: choices(['DAYS', 'Jours'], ['WEEKS', 'Semaines'], ['MONTHS', 'Mois'], ['QUARTERS', 'Trimestres'], ['YEARS', 'Années']),
  }),
  user('ganttShowClosed', 'Gantt : tâches closes', 'bool', 'Le diagramme dessine aussi les tâches terminées ou annulées.', { default: false }),
  user('ganttLevels', 'Gantt : lignes dessinées', 'text', 'Les lignes que le diagramme dessine ; sans le projet ni les tâches, celles par défaut sont dessinées.', {
    options: { ...choices(['ROOT', 'Projet'], ['STAGES', 'Phases'], ['ITEM', 'Tâches'], ['SUBITEMS', 'Sous-tâches'], ['MARKERS', 'Gates']), separator: '|' },
  }),
  user('ganttCritical', 'Gantt : chemin critique', 'text', 'Le chemin critique est mis en évidence, ou non.', {
    default: 'SHOWN', options: choices(['SHOWN', 'Affiché'], ['HIDDEN', 'Masqué']),
  }),
  user('ganttBaseline', 'Gantt : référence montrée', 'text', 'Une référence par projet : « code=référence », séparés par « ; ».'),
];

export const GANTT_VIEWS: ViewDef[] = [
  { id: 'gantt', label: 'Gantt', kind: 'gantt', scope: 'project', entity: 'workItem', order: 4 },
];
