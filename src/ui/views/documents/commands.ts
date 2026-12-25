// The commands of the documents: Restore Default Document Types (R-IMP-58,
// F-IMP-20) and the library of the files with its limits (F-IMP-18, C-IMP-36).
import type { Command } from '../../../application/commands';
import { documentOptions } from '../../../application/documents/context';
import { restoreDefaultTypes } from '../../../application/documents/quotes';
import type { App } from '../../shell/app-model';
import { documentDialogs, servicesOf } from './state';

export function documentCommands(app: App): Command[] {
  const services = servicesOf(app);
  const { t } = services.i18n;
  return [
    {
      id: 'documents.restoreTypes', label: () => t('documents.command.restoreTypes'), writes: true, group: 'documents',
      // Not offered where the pack delivers no type of document.
      available: () => (documentOptions(app.ws)?.types?.defaults.length ?? 0) > 0,
      run() {
        const done = restoreDefaultTypes(services);
        if (!done.ok) void app.notifier.inform(done.refusal.message, { level: 'warning', title: t('documents.command.restoreTypes') });
        else void app.notifier.inform(done.value.text, { title: t('documents.command.restoreTypes') });
      },
    },
    {
      id: 'documents.library', label: () => t('documents.command.library'), writes: false, group: 'documents',
      available: () => documentOptions(app.ws) !== undefined,
      run() { documentDialogs.set({ library: true }); },
    },
  ];
}
