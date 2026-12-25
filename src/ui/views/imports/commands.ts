// The commands of the imports: open the wizard (F-IMP-01), edit the profiles (F-IMP-02), and, for each
// structured import of the pack, import a file step by step (F-IMP-04) or open a folder again (F-IMP-13).
import type { Command } from '../../../application/commands';
import { estimateSpecs } from '../../../application/imports/estimate';
import { estimateSay } from '../../../application/imports/estimate-world';
import type { App } from '../../shell/app-model';
import { importUi, servicesOf } from './state';

export function importCommands(app: App): Command[] {
  return [
    { id: 'imports.open', label: () => app.t('imports.command.open'), writes: true, group: 'workspace', run: () => { importUi.set({ wizard: {} }); } },
    { id: 'imports.profiles', label: () => app.t('imports.command.profiles'), writes: true, group: 'workspace', run: () => { importUi.set({ profiles: true }); } },
    ...estimateSpecs(app.ws.config).flatMap((spec): Command[] => [
      { id: `imports.estimate.${spec.id}`, label: () => app.t('imports.estimate.command', { label: spec.label }), writes: true, group: 'workspace', run: () => { importUi.set({ estimate: { specId: spec.id } }); } },
      {
        id: `imports.estimate.${spec.id}.edit`, label: () => estimateSay(servicesOf(app), spec)('EST_WIZ_EDIT_COMMAND', { label: spec.label }), writes: true, group: 'workspace',
        run: () => { importUi.set({ estimate: { specId: spec.id, edit: true } }); },
      },
    ]),
  ];
}
