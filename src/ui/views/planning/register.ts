// The planning feature of the interface: its commands (Update Line, Update
// All, the baselines of the schedule) and the dialogs they open. The grids and
// the Gantt call the same use cases (application/planning).
import type { Register } from '../../shell/plugins';
import { planningCommands } from './commands';
import { PlanningDialogs } from './PlanningDialogs';
import { PLANNING_OPTION_SCHEMA } from '../../../domain/planning/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('planning', PLANNING_OPTION_SCHEMA);
  plugins.overlays.register('planning.dialogs', PlanningDialogs);
  plugins.commands.register('planning', planningCommands);
};
