// The extension points of the application (architecture § 8 bis C): a view,
// a page, a command, a kind of field, a derived calculation, an import
// reader, a dashboard widget is plugged into its registry by the feature that
// brings it (its `register` function) or by the composition root. The pack
// chooses what is active: a view by its kind, a calculation or a reader by its
// name, a command by its id.
import type { ImportProfile } from '../../domain/model/pack';
import type { ChangeSet, Rec, Result } from '../../domain/model/records';
import type { Derivation } from '../../domain/model/rules';
import type { FieldKindRules } from '../../domain/records/entry';
import type { Command } from '../commands/registry';
import type { UpdateHandler } from '../config/updates';
import type { FormPart, ListPart } from './form-parts';
import { createRegistry, type Registry } from './registry';
import type { FeatureOptions } from '../../domain/config/option-schema';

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
  /** What the file says of the sheet beside its values (formulas, merged areas, hidden), when its reader knows it. */
  layout?: { formulas?: Record<string, string>; merges?: number[][]; centered?: string[]; hidden?: boolean };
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

/**
 * What a feature has to say before records are deleted (the entries of the
 * budget a work item carries, R-SCH-62): the sentences it returns are added to
 * the confirmation of the deletion; none when it has nothing to say.
 */
export type DeletionWarning<THost> = (host: THost, entity: string, ids: readonly string[]) => string[];

/**
 * The fields of a record a feature computes itself from other records (the amount of an order that
 * has lines, R-BUD-87): by field, why it takes no typing. The generated form and the generic list
 * show them locked with that reason, instead of taking an entry the store would replace.
 */
export type FieldLock<THost> = (host: THost, entity: string, record: Rec) => Record<string, string> | undefined;

/** What a gesture is about to write of one record: the record as stored (absent for a new one) and the values it changes. */
export interface PendingWrite {
  id?: string;
  before?: Rec;
  values: Readonly<Record<string, unknown>>;
}

/**
 * What a feature asks before a record is written (R-BUD-87: a closed order that counts again), whatever
 * the screen that writes it: the form, a cell typed in a list, a block pasted. Undefined when it asks
 * nothing; a No leaves that record as it was.
 */
export type WriteQuestion<THost> = (host: THost, entity: string, write: PendingWrite) => string | undefined;

/**
 * R-CFG-23: a write that needs more than a Yes (the level of a type its items depend on: convert, delete, leave).
 * The feature saves the record itself, with what the user answers: true once saved, false on Cancel (nothing is
 * written). `whole`: the save of the form of the record; else a cell typed or pasted. Undefined: the usual save.
 */
export type WriteTakeover<THost> = (host: THost, entity: string, write: PendingWrite, whole: boolean) => (() => Promise<boolean>) | undefined;

/** A question to ask before a gesture writes, and the record it is about (absent: a record being created). */
export interface WriteAsk {
  id?: string;
  question: string;
}

/**
 * A list a feature derives from its records for another screen to show (R-CFG-45: the files of an estimate,
 * project by project, on a step of the setup guide). A row is about one record; `part` names what of it the
 * row stands for (a file), empty on the line that says the record has none.
 */
export interface DerivedList {
  columns: readonly { id: string; title: string; kind?: 'text' | 'integer' | 'number' | 'date'; width?: number }[];
  rows: readonly DerivedRow[];
}
export interface DerivedRow {
  id: string;
  record: { entity: string; id: string };
  part: string;
  cells: readonly string[];
}
export type ListSource<THost> = (host: THost, args: Readonly<Record<string, unknown>>) => DerivedList | undefined;

/** What a feature says once a gesture is written (R-BUD-88): shown to the user after the save, nothing being changed. */
export interface SavedReport {
  text: string;
  title?: string;
  level?: 'info' | 'warning';
  /** An information said in passing (a note), never a message to close. */
  brief?: boolean;
}

/** Reads the change a gesture just wrote and returns what must be said of it; undone and redone gestures are not reported. */
export type SaveReport<THost> = (host: THost, change: ChangeSet) => SavedReport[];

/**
 * What a feature does once the records of a demonstration are loaded, in the same gesture (F-APP-04: the
 * draft of the baseline taken from the forecast). `records`: what the load created. Returns the lines it
 * adds to the report of the load.
 */
export type DemoStep<THost> = (host: THost, records: readonly { entity: string; id: string }[]) => string[];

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
  /** By feature: what it warns of before a deletion of records, whatever the screen the deletion is asked from. */
  deletionWarnings: Registry<DeletionWarning<P['host']>>;
  /** By feature: what it reports after a gesture was written, whatever the screen that wrote it. */
  saveReports: Registry<SaveReport<P['host']>>;
  /** By feature: the fields of a record it computes itself, locked wherever the record is edited. */
  fieldLocks: Registry<FieldLock<P['host']>>;
  /** By feature: what it asks before a record is written, whatever the screen that writes it (form, grid, paste). */
  writeQuestions: Registry<WriteQuestion<P['host']>>;
  /** By feature: the writes it saves itself once the user answered (form, grid, paste). */
  writeTakeovers: Registry<WriteTakeover<P['host']>>;
  /** Lists derived from the records of a feature, asked by name by another screen (the setup guide: `list.source`). */
  listSources: Registry<ListSource<P['host']>>;
  /** By name (`features.forms[entity].parts`): what a feature adds to the generated form of a record. */
  formParts: Registry<FormPart<P['host']>>;
  /** By name (a computed column of a list window): the texts a feature gives the rows of a list. */
  listParts: Registry<ListPart<P['host']>>;
  /** By name (the `steps` of the demonstration of a pack): what a feature does once the demonstration is loaded. */
  demoSteps: Registry<DemoStep<P['host']>>;
  /** By feature (a key of `ConfigPack.features`): what its options are, for the structured editor of the configuration. */
  optionSchemas: Registry<FeatureOptions>;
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
    deletionWarnings: createRegistry('deletion warning'),
    saveReports: createRegistry('save report'),
    fieldLocks: createRegistry('field lock'),
    writeQuestions: createRegistry('write question'),
    writeTakeovers: createRegistry('write takeover'),
    listSources: createRegistry('list source'),
    formParts: createRegistry('form part'),
    listParts: createRegistry('list part'),
    demoSteps: createRegistry('demonstration step'),
    optionSchemas: createRegistry('option schema'),
  };
}

/** Every sentence the features have to say before these records are deleted, in the order they were plugged in. */
export function deletionWarningsFor<THost>(plugins: { deletionWarnings: Registry<DeletionWarning<THost>> }, host: THost, entity: string, ids: readonly string[]): string[] {
  const lines: string[] = [];
  for (const warn of plugins.deletionWarnings.values()) {
    for (const line of warn(host, entity, ids)) if (line.trim().length > 0 && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

/** The fields of a record the features lock, with the reason of each (the first feature to lock a field says why). */
export function fieldLocksFor<THost>(plugins: { fieldLocks: Registry<FieldLock<THost>> }, host: THost, entity: string, record: Rec): Record<string, string> {
  const locks: Record<string, string> = {};
  for (const lock of plugins.fieldLocks.values()) {
    for (const [field, reason] of Object.entries(lock(host, entity, record) ?? {})) if (!(field in locks) && reason.trim().length > 0) locks[field] = reason;
  }
  return locks;
}

/** What the features report of a written gesture; a report that fails is left out, never the save. */
export function saveReportsFor<THost>(plugins: { saveReports: Registry<SaveReport<THost>> }, host: THost, change: ChangeSet): SavedReport[] {
  const reports: SavedReport[] = [];
  for (const report of plugins.saveReports.values()) {
    try {
      for (const one of report(host, change)) if (one.text.trim().length > 0) reports.push(one);
    } catch {
      // A report is a courtesy: the gesture is written whatever it says.
    }
  }
  return reports;
}

/** The reader of an import profile: the one it names, else the one of its format. */
export function importReaderFor(plugins: Pick<Plugins, 'importReaders'>, profile: ImportProfile): ImportReader | undefined {
  return (profile.handler ? plugins.importReaders.get(profile.handler) : undefined) ?? plugins.importReaders.get(profile.format);
}

/**
 * R-BUD-87: the questions the features ask before these records are written, in the order of the writes then
 * of the features; the same question about the same record is asked once.
 */
export function writeQuestionsFor<THost>(plugins: { writeQuestions: Registry<WriteQuestion<THost>> }, host: THost, entity: string, writes: readonly PendingWrite[]): WriteAsk[] {
  const asks: WriteAsk[] = [];
  for (const write of writes) {
    for (const ask of plugins.writeQuestions.values()) {
      const question = ask(host, entity, write)?.trim();
      if (question && !asks.some((asked) => asked.id === write.id && asked.question === question)) asks.push({ ...(write.id !== undefined ? { id: write.id } : {}), question });
    }
  }
  return asks;
}

/** The first feature that saves this write itself, if any. */
export function writeTakeoverFor<THost>(plugins: { writeTakeovers: Registry<WriteTakeover<THost>> }, host: THost, entity: string, write: PendingWrite, whole: boolean): (() => Promise<boolean>) | undefined {
  for (const takeover of plugins.writeTakeovers.values()) {
    const save = takeover(host, entity, write, whole);
    if (save) return save;
  }
  return undefined;
}
