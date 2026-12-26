// The documents in the interface (F-IMP-14 to F-IMP-20): the "documents" kind
// of view on the shared grid, the tab "File" of the records that hold a
// document, the tab "Quote" of the lines that designate one, and the commands.
import type { Register } from '../../shell/plugins';
import { documentCommands } from './commands';
import { DocumentDialogs } from './DocumentDialogs';
import './documents.css';
import { DocumentsView } from './DocumentsView';
import { servicesOf } from './state';
import { holderLabel, keptFilesWarning } from '../../../application/documents/holders';
import { DesignationPanel, FilePanel, designates, fileCount, holdsFile } from './FilePanel';

export const register: Register = (plugins) => {
  plugins.views.register('documents', DocumentsView);
  plugins.recordPanels.register('documents.file', { title: 'documents.tab', component: FilePanel, applies: holdsFile, count: fileCount });
  plugins.recordPanels.register('documents.designation', { title: 'documents.tab.designation', component: DesignationPanel, applies: designates });
  plugins.overlays.register('documents.dialogs', DocumentDialogs);
  plugins.commands.register('documents', documentCommands);
  // F-IMP-15: deleting a document or a quote never deletes its file; the question says where it stays, whatever the screen.
  plugins.deletionWarnings.register('documents', (app, entity, ids) => {
    const warning = keptFilesWarning(servicesOf(app), entity, ids);
    return warning === '' ? [] : [warning];
  });
  // The name of a document or of a quote in the sentences about it (`features.forms`: named).
  plugins.listParts.register('documents.labels', { text: (app, entity, row) => holderLabel(servicesOf(app), entity, row) });
};
