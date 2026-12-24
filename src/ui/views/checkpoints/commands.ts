// The commands of the checkpoints: open the editor of the checkpoint
// templates (F-CFG-17), when the pack has derived checkpoints.
import type { Command } from '../../../application/commands';
import { checkpointOptions } from '../../../application/checkpoints/context';
import type { App } from '../../shell/app-model';
import { checkpointUi } from './state';

export function checkpointCommands(app: App): Command[] {
  return [{
    id: 'checkpoints.templates', label: () => app.t('checkpoints.templates'), writes: true, group: 'checkpoints', hidden: !checkpointOptions(app.ws).derived,
    run: () => { checkpointUi.set({ templates: true }); },
  }];
}
