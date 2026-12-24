// The planning feature of the interface: its commands (Update Line, Update
// All, the baselines of the schedule) and the dialogs they open. The grids and
// the Gantt call the same use cases (application/planning).
import type { Register } from '../../shell/plugins';
import { planningCommands } from './commands';
import { PlanningDialogs } from './PlanningDialogs';

export const register: Register = (plugins) => {
  plugins.overlays.register('planning.dialogs', PlanningDialogs);
  plugins.commands.register('planning', planningCommands);
};
