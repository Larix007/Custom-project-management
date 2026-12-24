// What the commands of the Gantt chart act upon: the chart on screen hands
// over what it can be asked to do (open its settings, export, zoom) and takes
// it back when it goes away. `servicesOf` gives the use cases the texts of
// the interface, so that a message is said in its language.
import type { GanttServices } from '../../../application/gantt/context';
import type { App } from '../../shell/app-model';

export interface ChartApi {
  openSettings(): void;
  openOptions(): void;
  openBaseline(): void;
  exportAs(format: 'svg' | 'png' | 'print'): void;
  zoomBy(factor: number): void;
  fit(): void;
  today(): void;
  scope(all: boolean): void;
}

let chart: ChartApi | null = null;

export const ganttHub = {
  get: (): ChartApi | null => chart,
  set(next: ChartApi | null): void { chart = next; },
  /** Leaves the hub empty when the chart that goes away is the one it holds. */
  release(api: ChartApi): void { if (chart === api) chart = null; },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): GanttServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}
