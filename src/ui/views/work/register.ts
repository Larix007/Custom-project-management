// The work-management feature of the interface: what the generic record
// screens do not give by themselves (the forms of items, types, roles and
// assignments ARE generic record screens: the rules of the engine run on
// every write). It brings the guided dialogs and their commands.
import type { Register } from '../../shell/plugins';
import { workCommands } from './commands';
import { datesPart, sourcingListPart, sourcingPart, eventsPart, labelsListPart } from './form-parts';
import { WorkDialogs } from './LevelChangeDialog';
import { WORK_OPTION_SCHEMA } from '../../../domain/work/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('work', WORK_OPTION_SCHEMA);
  plugins.overlays.register('work.dialogs', WorkDialogs);
  plugins.commands.register('work', workCommands);
  // What the windows of the pack ask of this feature, by name (`features.forms`).
  plugins.formParts.register('work.dates', datesPart);
  plugins.formParts.register('work.sourcing', sourcingPart);
  plugins.formParts.register('work.events', eventsPart);
  plugins.listParts.register('work.labels', labelsListPart);
  plugins.listParts.register('work.sourcing', sourcingListPart);
};
