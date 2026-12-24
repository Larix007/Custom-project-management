// The versions of the budget baseline in the interface (F-PLN-18..22,
// F-BUD-32..34): their manager, a version on the grid, the comparison, and
// the lines of the open draft in the Budget grid.
import type { Register } from '../../shell/plugins';
import { versionCommands } from './commands';
import './versions.css';
import { VersionsDialogs } from './VersionsDialogs';

export const register: Register = (plugins) => {
  plugins.overlays.register('budget-versions.dialogs', VersionsDialogs);
  plugins.commands.register('budget-versions', versionCommands);
};
