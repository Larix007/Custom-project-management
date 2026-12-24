// The registries of plug-ins as the interface types them (architecture
// § 8 bis C): view kinds, pages, overlays, the strips of a project page and
// the sources of commands are Preact components and functions of the running
// application. The shell imports no view: each view folder registers what it
// brings (its `register` function), and can be removed without breaking it.
import { h, type ComponentType } from 'preact';
import { createPlugins, type Plugins } from '../../application/plugins/plugins';
import type { ViewDef } from '../../domain/model/schema';
import type { App } from './app-model';
import type { Route } from './routing';

export interface ViewProps {
  view: ViewDef;
  projectId: string;
}

export interface PageProps {
  route: Route;
}

export interface ProjectStripProps {
  projectId: string;
}

/** What a dashboard widget receives: the project it is shown for, if any. */
export interface WidgetProps {
  projectId?: string;
  /** What the widget keeps for itself in the layout (the text of a note, the screen a shortcut points to). */
  options?: Record<string, unknown>;
  /** Stores what the widget keeps; absent when nothing can be written. */
  setOptions?(options: Record<string, unknown>): void;
}

/** What a tab added to the drawer of a record receives: the record shown. */
export interface RecordPanelProps {
  entity: string;
  id: string;
}

export type ShellPlugins = Plugins<{
  view: ComponentType<ViewProps>;
  page: ComponentType<PageProps>;
  overlay: ComponentType;
  projectStrip: ComponentType<ProjectStripProps>;
  widget: ComponentType<WidgetProps>;
  recordPanel: ComponentType<RecordPanelProps>;
  host: App;
}>;

/** What a feature exports: it plugs its views, pages and commands into the registries. */
export type Register = (plugins: ShellPlugins) => void;

export function createShellPlugins(): ShellPlugins {
  return createPlugins();
}

/** A page component that takes the routes of its own page only, as the page registry holds it. */
export function pageOf<K extends Route['page']>(
  page: K, component: ComponentType<{ route: Extract<Route, { page: K }> }>,
): ComponentType<PageProps> {
  return function Page({ route }: PageProps) {
    return route.page === page ? h(component, { route: route as Extract<Route, { page: K }> }) : null;
  };
}
