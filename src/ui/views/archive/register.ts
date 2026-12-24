// The project archives in the interface (F-IMP-21, F-IMP-22): the two
// commands and their windows.
import type { Register } from '../../shell/plugins';
import './archive.css';
import { ArchiveDialogs } from './ArchiveDialogs';
import { archiveCommands } from './commands';

export const register: Register = (plugins) => {
  plugins.overlays.register('archive.dialogs', ArchiveDialogs);
  plugins.commands.register('archive', archiveCommands);
};
