// The budget feature of the interface: its commands (the spread of a work
// item, the entry form, the periods, the currencies, Check Orders, the copy of
// the computed scenario) and the dialogs they open. Purchase orders and
// project events are records of the pack: the generic record screens show
// them, with the rules application/budget installs on the store.
import type { Register } from '../../shell/plugins';
import { BudgetDialogs } from './BudgetDialogs';
import { budgetCommands } from './commands';

export const register: Register = (plugins) => {
  plugins.overlays.register('budget.dialogs', BudgetDialogs);
  plugins.commands.register('budget', budgetCommands);
};
