// The extension points of the application (architecture § 8 bis C): a view,
// a page, a command, a kind of field, a derived calculation, an import
// reader, a dashboard widget is plugged into its registry by the feature that
// brings it (its `register` function) or by the composition root. The pack
// chooses what is active: a view by its kind, a calculation or a reader by its
// name, a command by its id.
import type { ImportProfile } from '../../domain/model/pack';
import type { Result } from '../../domain/model/records';
import type { Derivation } from '../../domain/model/rules';
import type { FieldKindRules } from '../../domain/records/entry';
import type { Command } from '../commands/registry';
import type { UpdateHandler } from '../config/updates';
import { createRegistry, type Registry } from './registry';

/**
 * What the presentation plugs in, as the host of the registries types it (the
 * Preact interface gives component types). Opaque to the application, which
 * never draws anything.
 */
export interface Presentation {
  /** What draws one kind of view. */
  view: unknown;
  /** What draws one page of the shell. */
  page: unknown;
  /** What is drawn above every page. */
  overlay: unknown;
  /** What is drawn under the header of a project. */
  projectStrip: unknown;
  /** What draws one dashboard widget. */
  widget: unknown;
  /** What draws one more tab of the drawer of a record. */
  recordPanel?: unknown;
  /** What a source of commands receives to build them (the running application). */
  host: unknown;
}

/** The commands a feature brings, built once the workspace is open. */
export type CommandSource<THost> = (host: THost) => Command[];

/** One table read from a source file: its name, its headers and its rows of cells. */
export interface SourceTable {
  name: string;
  headers: string[];
  rows: unknown[][];
}

/** A file handed to an import: its name and its content, as text or as bytes. */
export interface ImportSource {
  fileName: string;
  text?: string;
  bytes?: Uint8Array;
}

/** Reads a source file into tables, for the profiles that name it (ImportProfile.handler or format). */
export type ImportReader = (source: ImportSource, profile: ImportProfile) => Result<SourceTable[]>;

/** A dashboard widget: how it is named in the catalogue of widgets and what draws it. */
export interface WidgetPlugin<TWidget> {
  /** Text key of its title. */
  title: string;
  component: TWidget;
  /** Columns and rows it takes when first placed. */
  size?: { columns: number; rows: number };
  /** The dashboards that offer it; both when absent. */
  scopes?: readonly ('home' | 'project')[];
}

/** One more tab in the drawer of a record (its dependencies, its comments, its history), after the lists of what it contains. */
export interface RecordPanelPlugin<TPanel, THost> {
  /** Text key of the title of the tab. */
  title: string;
  component: TPanel;
  /** The entities whose records show the tab; every entity when absent. */
  applies?(host: THost, entity: string): boolean;
  /** What the tab counts for a record (comments written, links), shown beside its title. */
  count?(host: THost, entity: string, id: string): number | undefined;
}

export interface Plugins<P extends Presentation = Presentation> {
  /** By kind of view (ViewDef.kind): "grid", "gantt"… */
  views: Registry<P['view']>;
  /** By page of the shell: "projects", "templates", "settings"… */
  pages: Registry<P['page']>;
  overlays: Registry<P['overlay']>;
  projectStrips: Registry<P['projectStrip']>;
  /** By feature: its commands, registered into the command registry at each opening. */
  commands: Registry<CommandSource<P['host']>>;
  /** By kind of field (FieldDef.kind): reading and writing of its values. */
  fieldKinds: Registry<FieldKindRules>;
  /** By name (FieldDef.derived): the calculation of a derived field. */
  derivations: Registry<Derivation>;
  /** By name (ImportProfile.handler, else ImportProfile.format). */
  importReaders: Registry<ImportReader>;
  /** By name (PackUpdateOp `custom`): a procedure of a pack update. */
  updateHandlers: Registry<UpdateHandler>;
  /** By widget id. */
  widgets: Registry<WidgetPlugin<P['widget']>>;
  /** By panel id: the tabs features add to the drawer of a record, in the order they were plugged in. */
  recordPanels: Registry<RecordPanelPlugin<P['recordPanel'], P['host']>>;
}

export function createPlugins<P extends Presentation = Presentation>(): Plugins<P> {
  return {
    views: createRegistry('view kind'),
    pages: createRegistry('page'),
    overlays: createRegistry('overlay'),
    projectStrips: createRegistry('project strip'),
    commands: createRegistry('command source'),
    fieldKinds: createRegistry('field kind'),
    derivations: createRegistry('derived calculation'),
    importReaders: createRegistry('import reader'),
    updateHandlers: createRegistry('update handler'),
    widgets: createRegistry('widget'),
    recordPanels: createRegistry('record panel'),
  };
}

/** The reader of an import profile: the one it names, else the one of its format. */
export function importReaderFor(plugins: Pick<Plugins, 'importReaders'>, profile: ImportProfile): ImportReader | undefined {
  return (profile.handler ? plugins.importReaders.get(profile.handler) : undefined) ?? plugins.importReaders.get(profile.format);
}
