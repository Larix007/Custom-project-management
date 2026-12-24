// The commands of the variance report (C-VAR-58: the buttons of the Variance
// tab of the original are commands of the palette here): open the report of
// the project shown, its filters, the journal of its events, its options.
import type { Command } from '../../../application/commands';
import { varianceContext } from '../../../application/variance/context';
import { eventOptions } from '../../../application/variance/events';
import { OPTIONS_COMMAND } from '../../../application/variance/options';
import type { App } from '../../shell/app-model';
import { reportView, servicesOf, trackOrigin, varianceUi } from './state';

export function varianceCommands(app: App): Command[] {
  trackOrigin(app);
  const ctx = (): ReturnType<typeof varianceContext> => varianceContext(servicesOf(app));
  const hidden = !ctx() || reportView(app) === undefined;
  const onProject = (): true | string => (app.currentProject() ? true : app.t('variance.command.noProject'));
  return [
    {
      // F-VAR-01: the report of the project shown.
      id: 'variance.open', label: () => app.t('variance.command.open', { title: app.allProjectViews().find((view) => view.id === reportView(app))?.label ?? app.t('variance.title') }),
      writes: false, group: 'variance', hidden, enabled: onProject,
      run: () => { const projectId = app.currentProject(); if (projectId) app.navigate({ page: 'project', projectId, viewId: reportView(app) }); },
    },
    {
      // F-VAR-03: the filters are preferences of the reader: they can be changed in a read-only workspace too.
      id: 'variance.filters', label: () => app.t('variance.menu.filters'), writes: false, group: 'variance', hidden, enabled: onProject,
      run: () => { const projectId = app.currentProject(); if (projectId) varianceUi.set({ filters: { projectId } }); },
    },
    {
      // F-VAR-13: the journal of the events of the project.
      id: 'variance.events', label: () => app.t('variance.toolbar.events'), writes: false, group: 'variance',
      hidden: hidden || !ctx() || !eventOptions(ctx()!), enabled: onProject,
      run: () => { const projectId = app.currentProject(); if (projectId) varianceUi.set({ events: { projectId } }); },
    },
    {
      // The options of the report (sections, columns, charts, source of the progress) are edited in the application: one gesture of the history.
      id: OPTIONS_COMMAND, label: () => app.t('variance.toolbar.options'), writes: true, group: 'variance', hidden,
      run: () => varianceUi.set({ options: true }),
    },
  ];
}
