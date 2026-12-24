// The adjustments of totals in the interface (F-BUD-26..31): their windows,
// their list, and the cells of the Budget grid they own.
import type { Register } from '../../shell/plugins';
import './adjust.css';
import { AdjustDialogs } from './AdjustDialogs';
import { adjustCommands } from './commands';

export const register: Register = (plugins) => {
  plugins.overlays.register('budget-adjust.dialogs', AdjustDialogs);
  plugins.commands.register('budget-adjust', adjustCommands);
};
