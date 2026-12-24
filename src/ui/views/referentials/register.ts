// The referential screens of the interface: one page for every reference
// entity of the pack, and the dialogs of their own gestures.
import { pageOf, type Register } from '../../shell/plugins';
import { referentialCommands } from './commands';
import { ReferentialDialogs } from './Dialogs';
import './referentials.css';
import { ReferentialsPage } from './ReferentialsPage';

export const register: Register = (plugins) => {
  plugins.pages.register('referentials', pageOf('referentials', ReferentialsPage));
  plugins.overlays.register('referentials.dialogs', ReferentialDialogs);
  plugins.commands.register('referentials', referentialCommands);
};
