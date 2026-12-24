// The commands of the imports: open the wizard (F-IMP-01), edit the profiles (F-IMP-02).
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { importUi } from './state';

export function importCommands(app: App): Command[] {
  return [
    { id: 'imports.open', label: () => app.t('imports.command.open'), writes: true, group: 'workspace', run: () => { importUi.set({ wizard: {} }); } },
    { id: 'imports.profiles', label: () => app.t('imports.command.profiles'), writes: true, group: 'workspace', run: () => { importUi.set({ profiles: true }); } },
  ];
}
