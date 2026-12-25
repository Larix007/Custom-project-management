// The versions of the budget baseline in the interface (F-PLN-18..22,
// F-BUD-32..34): their manager, a version on the grid, the comparison, and
// the lines of the open draft in the Budget grid.
import { DEMO_DRAFT_STEP, demoDrafts } from '../../../application/budget-versions/demo';
import type { Register } from '../../shell/plugins';
import { servicesOf } from './state';
import { versionCommands } from './commands';
import './versions.css';
import { VersionsDialogs } from './VersionsDialogs';

export const register: Register = (plugins) => {
  plugins.overlays.register('budget-versions.dialogs', VersionsDialogs);
  plugins.commands.register('budget-versions', versionCommands);
  // F-APP-04: a demonstration that asks for it gets the draft of the baseline of its projects.
  plugins.demoSteps.register(DEMO_DRAFT_STEP, (app, records) => demoDrafts(servicesOf(app), records));
};
