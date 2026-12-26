// The breakdown of a project in the interface: the "tree" kind of view (the
// Tasks grid), the "wbs" kind of view (the diagram), the dependencies tab of
// the drawer of a work item, the dialogs of the options and of the mass
// change, and the commands that restructure the tree.
import type { Register } from '../../shell/plugins';
import { outlineCommands } from './commands';
import { DependenciesPanel, dependencyCount, hasDependencies } from './DependenciesPanel';
import { OutlineDialogs } from './Dialogs';
import './outline.css';
import { TasksView } from './TasksView';
import { WbsView } from './WbsView';
import { OUTLINE_OPTION_SCHEMA } from '../../../domain/outline/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('outline', OUTLINE_OPTION_SCHEMA);
  plugins.views.register('tree', TasksView);
  plugins.views.register('wbs', WbsView);
  plugins.overlays.register('outline.dialogs', OutlineDialogs);
  plugins.commands.register('outline', outlineCommands);
  plugins.recordPanels.register('dependencies', { title: 'outline.deps.tab', component: DependenciesPanel, applies: hasDependencies, count: dependencyCount });
};
