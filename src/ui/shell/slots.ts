// What the composition root plugs into the shell: pages, view kinds, the
// lifecycle strip, overlays and commands. The shell imports no view: a view
// folder can be removed without breaking it (architecture § 8 bis C).
import type { ComponentType } from 'preact';
import type { Command } from '../../core/commands';
import type { ViewDef } from '../../core/model/schema';
import type { App } from './app-model';
import type { Route } from './routing';

export interface ViewProps {
  view: ViewDef;
  projectId: string;
}

export interface Slots {
  /** The component that draws each kind of view ("grid", "gantt"…). */
  viewKinds: Map<string, ComponentType<ViewProps>>;
  pages: {
    projects?: ComponentType;
    templates?: ComponentType<{ route: Extract<Route, { page: 'templates' }> }>;
    settings?: ComponentType<{ route: Extract<Route, { page: 'settings' }> }>;
  };
  /** The strip shown under the header of a project (its lifecycle). */
  lifecycle?: ComponentType<{ projectId: string }>;
  /** Layers drawn above every page (the record drawer). */
  overlays: ComponentType[];
  /** Commands registered at start, besides those of the shell. */
  commands: ((app: App) => Command[])[];
}

export function createSlots(): Slots {
  return { viewKinds: new Map(), pages: {}, overlays: [], commands: [] };
}
