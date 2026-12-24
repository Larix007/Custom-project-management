// The maintenance of the workspace (Tracker Setup tab, Help group): verify,
// rebuild, refresh, the activity log, "About", the developer tools and the
// keyboard sheet. Removing this folder leaves the shell whole: the controls
// of the command surface that name these commands then say they are not
// available.
import type { Register } from '../../shell/plugins';
import { maintenanceCommands } from './commands';
import { MaintenancePanels } from './Panels';
import './maintenance.css';

export const register: Register = (plugins) => {
  plugins.commands.register('maintenance', maintenanceCommands);
  plugins.overlays.register('maintenance', MaintenancePanels);
};
