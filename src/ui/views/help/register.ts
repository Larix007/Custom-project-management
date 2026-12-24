// The integrated help: the guide the pack delivers as data (`features.help`),
// read in a searchable panel (F1), opened on the topic of the view shown by
// the "?" of the shell, and rewritten or completed in place. Removing this
// folder leaves the shell whole: the "?" buttons are not drawn and F1 goes
// back to the browser.
import type { Register } from '../../shell/plugins';
import { helpCommands } from './commands';
import { HelpPanel } from './HelpPanel';
import './help.css';

export const register: Register = (plugins) => {
  plugins.commands.register('help', helpCommands);
  plugins.overlays.register('help', HelpPanel);
};
