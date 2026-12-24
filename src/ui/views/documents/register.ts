// The documents in the interface (F-IMP-14 to F-IMP-20): the "documents" kind
// of view on the shared grid, the tab "File" of the records that hold a
// document, the tab "Quote" of the lines that designate one, and the commands.
import type { Register } from '../../shell/plugins';
import { documentCommands } from './commands';
import { DocumentDialogs } from './DocumentDialogs';
import './documents.css';
import { DocumentsView } from './DocumentsView';
import { DesignationPanel, FilePanel, designates, fileCount, holdsFile } from './FilePanel';

export const register: Register = (plugins) => {
  plugins.views.register('documents', DocumentsView);
  plugins.recordPanels.register('documents.file', { title: 'documents.tab', component: FilePanel, applies: holdsFile, count: fileCount });
  plugins.recordPanels.register('documents.designation', { title: 'documents.tab.designation', component: DesignationPanel, applies: designates });
  plugins.overlays.register('documents.dialogs', DocumentDialogs);
  plugins.commands.register('documents', documentCommands);
};
