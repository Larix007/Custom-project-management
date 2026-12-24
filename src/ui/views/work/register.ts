// The work-management feature of the interface: what the generic record
// screens do not give by themselves (the forms of items, types, roles and
// assignments ARE generic record screens: the rules of the engine run on
// every write). It brings the guided dialogs and their commands.
import type { Register } from '../../shell/plugins';
import { workCommands } from './commands';
import { WorkDialogs } from './LevelChangeDialog';

export const register: Register = (plugins) => {
  plugins.overlays.register('work.dialogs', WorkDialogs);
  plugins.commands.register('work', workCommands);
};
