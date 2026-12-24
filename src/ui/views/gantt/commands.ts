// The commands of the Gantt chart (F-PLN-23, F-PLN-25, F-PLN-26, F-PLN-32):
// open it, its settings, its baseline, its scope, its zoom and its exports.
// They act on the chart on screen; without one they say so, except "open",
// which shows the first Gantt chart of the project.
import type { Command } from '../../../application/commands';
import { contextOf } from '../../../application/work/context';
import type { App } from '../../shell/app-model';
import { ganttHub, type ChartApi } from './state';

export function ganttCommands(app: App): Command[] {
  const { t } = app;
  const configured = (): boolean => contextOf(app.ws) !== undefined;
  const chartView = () => app.allProjectViews().find((view) => view.kind === 'gantt');
  /** `named`: the label says by itself that it is about the chart; the others are prefixed with its name in the palette. */
  const onChart = (id: string, label: string, act: (chart: ChartApi) => void, more: Partial<Command> = {}, named = false): Command => ({
    id, label: () => (named ? t(label) : `${t('gantt.title')} - ${t(label)}`), writes: false, group: 'gantt',
    enabled: () => (ganttHub.get() ? true : t('gantt.noChart')),
    run: () => { const chart = ganttHub.get(); if (chart) act(chart); },
    ...more,
  });
  return [
    {
      // F-PLN-23: opens the chart of the project shown.
      id: 'gantt.open', label: () => chartView()?.label ?? t('gantt.title'), writes: false, group: 'gantt',
      enabled: (c) => (configured() && chartView() && (c.project ?? app.currentProject()) ? true : t('gantt.noConfig')),
      run: (c) => {
        const view = chartView();
        const projectId = c.project ?? app.currentProject();
        if (view && projectId) app.navigate({ page: 'project', projectId, viewId: view.id });
      },
    },
    onChart('gantt.settings', 'gantt.settings.open', (chart) => chart.openSettings(), {}, true),
    onChart('gantt.options', 'gantt.options.open', (chart) => chart.openOptions(), { writes: true }, true),
    onChart('gantt.baseline', 'gantt.baseline.open', (chart) => chart.openBaseline(), {}, true),
    onChart('gantt.scope.project', 'gantt.menu.thisProject', (chart) => chart.scope(false)),
    onChart('gantt.scope.all', 'gantt.menu.allProjects', (chart) => chart.scope(true)),
    onChart('gantt.zoomIn', 'gantt.zoom.in', (chart) => chart.zoomBy(1.25)),
    onChart('gantt.zoomOut', 'gantt.zoom.out', (chart) => chart.zoomBy(0.8)),
    onChart('gantt.fit', 'gantt.zoom.fit', (chart) => chart.fit()),
    onChart('gantt.today', 'gantt.zoom.today', (chart) => chart.today()),
    onChart('gantt.export.svg', 'gantt.export.svg', (chart) => chart.exportAs('svg')),
    onChart('gantt.export.png', 'gantt.export.png', (chart) => chart.exportAs('png')),
    onChart('gantt.export.print', 'gantt.export.print', (chart) => chart.exportAs('print')),
  ];
}
