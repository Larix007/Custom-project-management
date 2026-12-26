// The Gantt chart of the interface: a kind of view any pack declares
// (`kind: 'gantt'`) and its commands. Removing this folder (and its line in
// main.tsx) removes the chart and nothing else.
import type { Register } from '../../shell/plugins';
import { ganttCommands } from './commands';
import { GanttView } from './GanttView';
import './gantt.css';
import { GANTT_OPTION_SCHEMA } from '../../../domain/gantt/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('gantt', GANTT_OPTION_SCHEMA);
  plugins.views.register('gantt', GanttView);
  plugins.commands.register('gantt', ganttCommands);
};
