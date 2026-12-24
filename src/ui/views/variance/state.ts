// What the variance report shows above the page (its filters, the journal of
// the events) and where its reader came from: a tiny observable, set by the
// view and the commands, read by the overlay.
import type { VarianceContext, VarianceServices } from '../../../application/variance/context';
import type { MonthKey } from '../../../domain/util/dates';
import type { App } from '../../shell/app-model';

export interface VarianceUiState {
  /** F-VAR-03: the window of the filters of the report of this project. */
  filters?: { projectId: string };
  /** F-VAR-12, F-VAR-13: the journal of the events of this project, whole or for one month. */
  events?: { projectId: string; month?: MonthKey };
  /** The options of the report, edited in the application. */
  options?: true;
}

let state: VarianceUiState = {};
const listeners = new Set<() => void>();

export const varianceUi = {
  get: (): VarianceUiState => state,
  set(next: VarianceUiState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): VarianceServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}

export const warn = (app: App, refusal: { code: string; message: string; params?: Record<string, unknown> }): void => app.notifier.note(app.say(refusal), { level: 'warning' });

/** The first report of the views of a project, if the pack has one. */
export const reportView = (app: App): string | undefined => app.allProjectViews().find((view) => view.kind === 'report')?.id;

// F-VAR-15: the view of each project its reader was on before the report.
const origins = new Map<string, string>();
const tracked = new WeakSet<App>();

/** Remembers, as the reader moves, the last view of each project that is not a report. */
export function trackOrigin(app: App): void {
  if (tracked.has(app)) return;
  tracked.add(app);
  const note = (): void => {
    const route = app.ui.get().route;
    if (route.page !== 'project') return;
    const id = route.viewId ?? app.projectViews()[0]?.id;
    const view = app.allProjectViews().find((candidate) => candidate.id === id);
    if (view && view.kind !== 'report') origins.set(route.projectId, view.id);
  };
  note();
  app.ui.subscribe(note);
}

/** The view "Back" returns to: where the reader came from, else the one the pack names. */
export function originOf(app: App, projectId: string, fallback: string | undefined): { id: string; label: string } | undefined {
  const views = app.allProjectViews();
  const view = views.find((candidate) => candidate.id === origins.get(projectId)) ?? views.find((candidate) => candidate.id === fallback && candidate.kind !== 'report');
  return view ? { id: view.id, label: view.label } : undefined;
}

/** How the dimension of the variance chart is named: the label of its field in the ledger. */
export function chartDimensionLabel(app: App, ctx: VarianceContext): string {
  const { ledger } = ctx.budget.options;
  const dimension = ledger.dimensions.find((candidate) => candidate.key === (ctx.options.chartDimension ?? ctx.options.levelDimension));
  if (!dimension) return '';
  return app.ws.store.entityDef(ledger.entity)?.fields.find((field) => field.key === dimension.field)?.label ?? dimension.key;
}
