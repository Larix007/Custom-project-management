// The setup assistant of the interface: its window, the two dialogs its steps
// offer, its progress in the shell and on the dashboard, and its commands.
import type { Register } from '../../shell/plugins';
import { guideCommands } from './commands';
import { GuideDialogs } from './GuideDialogs';
import { GuideChip, GuideWidget } from './GuideProgress';
import { GuideWindow } from './GuideWindow';
import './guide.css';
import { GUIDE_OPTION_SCHEMA } from '../../../domain/guide/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('guide', GUIDE_OPTION_SCHEMA);
  plugins.overlays.register('guide.window', GuideWindow);
  plugins.overlays.register('guide.dialogs', GuideDialogs);
  plugins.overlays.register('guide.chip', GuideChip);
  plugins.widgets.register('guide.progress', { title: 'guide.widget.title', component: GuideWidget, size: { columns: 4, rows: 2 }, scopes: ['home'] });
  plugins.commands.register('guide', guideCommands);
};
