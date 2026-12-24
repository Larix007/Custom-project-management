// The commands of the project archives: Archive Projects… (F-IMP-21) opens
// the choice of the projects that leave; Import Archive… (F-IMP-22) reads a
// file and shows what it would bring before anything is written.
import { archiveContext } from '../../../application/archive/context';
import { planImport, readArchiveFile } from '../../../application/archive/import';
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { archiveDialogs, servicesOf } from './state';

export function archiveCommands(app: App): Command[] {
  const services = servicesOf(app);
  const { t } = services.i18n;
  const offered = (key: string) => (): true | string => (archiveContext(services) ? true : t(key));
  return [
    {
      id: 'archive.archive', label: () => t('archive.command.archive'), writes: true, group: 'workspace', enabled: offered('archive.command.archive'),
      run() { archiveDialogs.set({ choose: true }); },
    },
    {
      id: 'archive.import', label: () => t('archive.command.import'), writes: true, group: 'workspace', enabled: offered('archive.command.import'),
      async run() {
        const gateway = app.env.documents;
        if (!gateway) return;
        const picked = await gateway.pickBytes('.json,.zip,application/json,application/zip');
        if (!picked) return;
        const source = readArchiveFile(services, gateway.bundles, picked);
        const plan = source.ok ? planImport(services, source.value) : source;
        if (!plan.ok) { void app.notifier.inform(plan.refusal.message, { level: 'warning', title: t('archive.import.title') }); return; }
        archiveDialogs.set({ preview: plan.value });
      },
    },
  ];
}
