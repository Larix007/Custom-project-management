// Composition root (architecture § 8 bis C): the ONLY place where the
// adapters of the infrastructure, the packs and the features of the interface
// are assembled. Everything else receives what it needs and names no adapter.
//
// A feature is plugged in by one import and one line of FEATURES: removing a
// view folder takes removing those two lines, nothing else.
import { render } from 'preact';
import type { Environment } from './application/ports/environment';
import { browserMemory } from './infrastructure/browser/device-memory';
import { browserFiles } from './infrastructure/browser/files';
import { localWorkspaceStorage } from './infrastructure/storage/local-storage';
import { localRestorePoints } from './infrastructure/storage/restore-points';
import { snapshotCodec } from './infrastructure/storage/snapshot-codec';
import { createStore } from './infrastructure/store/store';
import { systemClock } from './infrastructure/system/clock';
import { systemUuid } from './infrastructure/system/uuid';
import { xlsxWriter } from './infrastructure/xlsx/writer';
import { demoRecords, GENERIC_PACK } from './packs/generic';
import { trackerPack } from './packs/tracker';
import './ui/kit/styles';
import { App } from './ui/shell/App';
import { demoCommand } from './ui/shell/demo';
import type { PackOption } from './ui/shell/pack-choice';
import { createShellPlugins, type Register } from './ui/shell/plugins';
import { register as registerShell } from './ui/shell/register';
import './ui/shell/shell.css';
import { register as registerAgenda } from './ui/views/agenda/register';
import { register as registerBudget } from './ui/views/budget/register';
import { register as registerBudgetAdjust } from './ui/views/budget-adjust/register';
import { register as registerBudgetVersions } from './ui/views/budget-versions/register';
import { register as registerCheckpoints } from './ui/views/checkpoints/register';
import { register as registerConfiguration } from './ui/views/configuration/register';
import { register as registerDashboard } from './ui/views/dashboard/register';
import { register as registerGantt } from './ui/views/gantt/register';
import { register as registerMatrix } from './ui/views/matrix/register';
import { register as registerComments } from './ui/views/comments/register';
import { register as registerOutline } from './ui/views/outline/register';
import { register as registerOverview } from './ui/views/overview/register';
import { register as registerPlanning } from './ui/views/planning/register';
import { register as registerPreferences } from './ui/views/preferences/register';
import { register as registerProjects } from './ui/views/projects/register';
import { register as registerRecords } from './ui/views/records/register';
import { register as registerSettings } from './ui/views/settings/register';
import { register as registerTemplates } from './ui/views/templates/register';
import { register as registerVariance } from './ui/views/variance/register';
import { register as registerWork } from './ui/views/work/register';

/** The adapters of the outside world: this application runs in a browser, on the storage of the device. */
const env: Environment = {
  clock: systemClock,
  newId: systemUuid,
  createStore,
  storage: localWorkspaceStorage(),
  restorePoints: localRestorePoints(),
  snapshots: snapshotCodec,
  files: browserFiles,
  sheets: xlsxWriter,
  memory: browserMemory,
};

/** The features of the interface, in the order their commands are offered. */
const FEATURES: Register[] = [
  registerShell,
  registerRecords,
  registerProjects,
  registerTemplates,
  registerSettings,
  registerDashboard,
  registerPreferences,
  registerConfiguration,
  registerWork,
  registerMatrix,
  registerPlanning,
  registerGantt,
  registerOutline,
  registerOverview,
  registerComments,
  registerCheckpoints,
  registerAgenda,
  registerBudget,
  registerBudgetAdjust,
  registerBudgetVersions,
  registerVariance,
];

const plugins = createShellPlugins();
for (const register of FEATURES) register(plugins);
// The demonstration is a set of records of the generic pack: offered in its workspaces only.
plugins.commands.register('demo', (app) => (app.ws.config.pack().id === GENERIC_PACK.id ? [demoCommand(app, demoRecords)] : []));

/** The packs a workspace can start from, as the first-run screen names them. */
const packs: PackOption[] = [
  {
    pack: GENERIC_PACK,
    title: { fr: 'Projet générique', en: 'Generic project' },
    text: {
      fr: 'Projets, phases, tâches et sous-tâches, gates d’approbation. Interface en français.',
      en: 'Projects, phases, tasks and sub-tasks, approval gates. Interface in French.',
    },
  },
  {
    pack: trackerPack,
    title: { fr: 'Tracker v2', en: 'Tracker v2' },
    text: {
      fr: 'La configuration du Tracker v2 : ses tables, ses listes et ses référentiels livrés. Interface en anglais.',
      en: 'The Tracker v2 configuration: its tables, its lists and its delivered reference data. Interface in English.',
    },
  },
];

const host = document.getElementById('app');
if (host) render(<App packs={packs} plugins={plugins} env={env} />, host);
