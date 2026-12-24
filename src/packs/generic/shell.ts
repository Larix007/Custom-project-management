// What the generic pack says of the shell: a small command surface (the
// equivalent of a menu bar: go to a view, open a list, look after the
// workspace), and the settings the shell reads — developer mode, the
// durations written to the activity log, the lines the log keeps and the
// automatic backups kept.
import type { SettingDef } from '../../domain/model/schema';
import type { ResetOptions } from '../../domain/maintenance/reset';
import type { CommandSurface, ShellFeature, SurfaceControl } from '../../domain/maintenance/surface';

/** The keys the shell reads when a pack names none (domain/maintenance/surface.ts, SHELL_SETTINGS). */
const DEVELOPER_KEY = 'shell.developerMode';
const PERF_KEY = 'shell.perfLog';

const c = (id: string, label: string, target: Omit<SurfaceControl, 'id' | 'label'>): SurfaceControl => ({ id, label, ...target });

const SURFACE: CommandSurface = {
  tabs: [
    {
      id: 'go', label: 'Aller à',
      groups: [
        {
          id: 'views', label: 'Vues du projet',
          controls: [
            c('goTasks', 'Tâches', { view: 'tasks', large: true }), c('goGantt', 'Gantt', { view: 'gantt', large: true }),
            c('goAgenda', 'Agenda', { view: 'agenda' }), c('goBudget', 'Budget', { view: 'budget' }),
            c('goVariance', 'Écarts de budget', { view: 'budgetVariance' }), c('goGates', 'Cycle de vie', { view: 'lifecycle' }),
          ],
        },
        {
          id: 'lists', label: 'Listes',
          controls: [
            c('listProjects', 'Projets', { list: 'project' }), c('listPeople', 'Personnes', { list: 'person' }),
            c('listPhaseTemplates', 'Modèles de phase', { list: 'phaseTemplate' }), c('refreshView', 'Rafraîchir', { command: 'maintenance.refreshView', dynamicLabel: 'Rafraîchir {view}' }),
          ],
        },
      ],
    },
    {
      id: 'workspace', label: 'Espace de travail',
      groups: [
        {
          id: 'file', label: 'Fichier',
          controls: [
            c('fileExport', 'Exporter', { command: 'workspace.export', large: true }), c('fileCopy', 'Enregistrer une copie', { command: 'workspace.saveCopy' }),
            c('fileImport', 'Importer', { command: 'workspace.import' }), c('fileNew', 'Nouvel espace', { command: 'workspace.new' }),
            '-',
            c('fileDemo', 'Charger la démonstration', { command: 'workspace.demo' }), c('fileDemoRemove', 'Retirer la démonstration', { command: 'workspace.demoRemove' }),
            c('fileReset', 'Réinitialiser les données…', { command: 'workspace.reset' }),
          ],
        },
        {
          id: 'care', label: 'Entretien',
          controls: [
            c('careVerify', 'Vérifier', { command: 'maintenance.verify', large: true }), c('careRebuild', 'Reconstruire', { command: 'maintenance.rebuild' }),
            c('careRefresh', 'Rafraîchir toutes les vues', { command: 'maintenance.refreshAll' }), c('careRestore', 'Restaurer un élément supprimé', { command: 'nav.restore' }),
            c('careLog', 'Journal d’activité', { command: 'maintenance.log' }), c('careTables', 'Tables de données', { command: 'maintenance.inspector' }),
            c('careDeveloper', 'Mode développeur', { command: 'maintenance.developer' }),
          ],
        },
        {
          id: 'help', label: 'Aide',
          controls: [
            c('helpKeys', 'Raccourcis clavier', { command: 'maintenance.keys' }), c('helpPrint', 'Imprimer', { command: 'shell.print' }),
            c('helpSettings', 'Réglages', { command: 'nav.settings' }), c('helpAbout', 'À propos', { command: 'maintenance.about', large: true }),
          ],
        },
      ],
    },
  ],
};

export const SHELL_SETTING_DEFS: SettingDef[] = [
  {
    key: DEVELOPER_KEY, label: 'Mode développeur', kind: 'bool', scope: 'user', default: false, group: 'Entretien',
    help: 'Montre les outils de développement : tables stockées, durées mesurées, diagnostic.',
  },
  {
    key: PERF_KEY, label: 'Journal des durées', kind: 'bool', scope: 'user', default: false, group: 'Entretien',
    help: 'Écrit au journal d’activité la durée des opérations mesurées.',
  },
];

/** Nothing beside the classes: the work tables are emptied, the people and the templates are reference lists. */
export const RESET_OPTIONS: ResetOptions = {};

export const SHELL_FEATURE: ShellFeature & { reset: ResetOptions } = {
  surface: SURFACE,
  files: { suffix: '', copySuffix: ' - copie', blank: 'jalons' },
  reset: RESET_OPTIONS,
};
