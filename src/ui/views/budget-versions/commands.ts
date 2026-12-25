// The versions of the baseline in the interface: the commands that open
// their manager and the comparison for the project shown, and the extension
// the Budget grid asks for the lines of the open draft — registered for the
// workspace, so that the grid names no feature.
import { registerCellExtension } from '../../../application/budget/extensions';
import { draftExtension } from '../../../application/budget-versions/cells';
import { versionContext } from '../../../application/budget-versions/context';
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { servicesOf, versionDialogs } from './state';

const extended = new WeakSet<object>();

export function versionCommands(app: App): Command[] {
  const services = servicesOf(app);
  if (!extended.has(app.ws.store)) {
    extended.add(app.ws.store);
    registerCellExtension(app.ws.store, draftExtension({ inform: (text) => void app.notifier.inform(text, { title: services.i18n.t('versions.manager.title') }) }));
  }
  // Not offered where the pack keeps no version of the budget; greyed with what to do first, never with its own name.
  const available = (): boolean => versionContext(services) !== undefined;
  const onProject = (c: { project?: string }): true | string => ((c.project ?? app.currentProject()) ? true : services.i18n.t('versions.command.needsProject'));
  return [
    {
      // F-PLN-18..21: the versions of the project, Start / Update / Apply / Discard, a version consulted.
      id: 'budget.versions', label: () => services.i18n.t('versions.command.manager'), writes: false, group: 'budget', available, enabled: onProject,
      run: (c) => { const projectId = c.project ?? app.currentProject(); if (projectId) versionDialogs.set({ manager: { projectId } }); },
    },
    {
      // F-PLN-22, F-BUD-34: two versions compared.
      id: 'budget.versions.compare', label: () => services.i18n.t('versions.command.compare'), writes: false, group: 'budget', available, enabled: onProject,
      run: (c) => { const projectId = c.project ?? app.currentProject(); if (projectId) versionDialogs.set({ compare: { projectId } }); },
    },
  ];
}
