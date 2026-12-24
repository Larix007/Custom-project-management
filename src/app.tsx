// Composition root (architecture § 8 bis C): the only place where the pack,
// the pages, the view kinds and the commands are assembled into the shell.
import { render } from 'preact';
import { demoRecords, GENERIC_PACK } from './packs/generic';
import { trackerPack } from './packs/tracker';
import './ui/kit/styles';
import './ui/shell/shell.css';
import './ui/views/records/records.css';
import { App } from './ui/shell/App';
import { demoCommand } from './ui/shell/demo';
import type { PackOption } from './ui/shell/pack-choice';
import { LifecycleStrip } from './ui/shell/LifecycleStrip';
import { createSlots } from './ui/shell/slots';
import { ProjectsPage } from './ui/views/projects/ProjectsPage';
import { recordCommands } from './ui/views/records/commands';
import { RecordDrawer } from './ui/views/records/RecordDrawer';
import { RecordsView } from './ui/views/records/RecordsView';
import { SettingsPage } from './ui/views/settings/SettingsPage';
import { TemplatesPage } from './ui/views/templates/TemplatesPage';

const slots = createSlots();
slots.pages = { projects: ProjectsPage, templates: TemplatesPage, settings: SettingsPage };
slots.viewKinds.set('grid', RecordsView);
slots.lifecycle = LifecycleStrip;
slots.overlays.push(RecordDrawer);
// The demonstration is a set of records of the generic pack: offered in its workspaces only.
slots.commands.push(recordCommands, (app) => (app.ws.config.pack().id === GENERIC_PACK.id ? [demoCommand(app, demoRecords)] : []));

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
if (host) render(<App packs={packs} slots={slots} />, host);
