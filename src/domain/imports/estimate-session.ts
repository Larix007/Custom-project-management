// One structured import from its first screen to its last: the answers of
// every screen kept by key, replayed on the content as read each time a
// screen is shown, so that Back loses nothing and a change upstream is seen
// downstream. Pure: the workspace is read through a snapshot the application
// gives. Port of the Tracker's Imp_EceWizard and of the proposals of Imp_Ece
// (F-IMP-05..11, R-IMP-33, R-IMP-54).
import { importMode, sameFolder, suggestByName, type ImportMode } from './estimate';
import { keyOfColumn, labelOfColumn, type EstimateContent, type EstimateRow, type EstimateSetup } from './estimate-content';
import type { EstimateEntry } from './estimate-entries';
import {
  applyPartAnswers, applyProjectTypes, applyUnchecked, detectCollisions, EstimateChoices, mappedId, NO_ACTIVITY, noteInformation, partLine, partQuestions, prefixPart,
  PROJECT_LEVEL, projectStepNames, projectTypePresets, projectTypeQuestions, returnLivingParts, uncheckedColumns,
  type Mappings, type PartQuestions, type ProjectParts, type StepQuestion, type TypeCatalog,
} from './estimate-general';
import { InfoPlan, type InfoWorld } from './estimate-info';
import { EstimatePlan, type PlanWorld } from './estimate-plan';
import {
  backScreen, collisionNotice, dropPreselections, droppedStepsText, droppedText, folderOfChoice, importKind, importRefusal, invalidPartAnswers, invalidStepAnswers,
  keptOption, missingText, nextScreen, optionChecked, optionEnabled, type EstimateScreen, type ImportKind, type KeptOption, type OptionName,
} from './estimate-wizard';

export interface FolderInfo { folder: string; rows: number; cost: number; /** The latest Imported On of its rows ('' none) - R-CFG-45. */ imported?: string }

/** The workspace as an estimate reads it; every call reads what is true now (a type may be created between two screens). */
export interface EstimateWorkspace {
  catalog(): TypeCatalog;
  /** Column key -> the type id of the rule saved by the last import ('' = do not map). */
  savedMappings(): Record<string, string>;
  /** '' when the project may receive an estimate, else why not. */
  projectProblem(project: string): string;
  parts(project: string): ProjectParts;
  /** The folders of the project, in table order. */
  folders(project: string): FolderInfo[];
  /** The rows of a folder, the levels and the deleted activities of the project. */
  planWorld(project: string, folder: string): PlanWorld;
  infoWorld(project: string): InfoWorld;
}

export type Answers = Record<string, string>;
export type MappingState = 'saved' | 'suggested' | 'imported' | '';
export type Outcome = 'moved' | 'again' | 'done' | 'unchanged';

/** R-IMP-33: the mapping proposed for each column: the rule saved by the last import, else the closest name. */
export function buildProposals(content: EstimateContent, catalog: TypeCatalog, saved: Readonly<Record<string, string>>): { mappings: Mappings; sources: Record<string, MappingState> } {
  const mappings: Mappings = {};
  const sources: Record<string, MappingState> = {};
  const ids = [...catalog.names.keys()];
  const names = [...catalog.names.values()];
  for (const column of content.columns) {
    const key = keyOfColumn(column);
    mappings[key] = '';
    sources[key] = '';
    if (Object.prototype.hasOwnProperty.call(saved, key)) {
      // "Do not map" chosen last time is proposed again.
      if (saved[key] === '') sources[key] = 'saved';
      else if (catalog.names.has(saved[key]!)) { mappings[key] = saved[key]!; sources[key] = 'saved'; }
    }
    if (mappings[key] === '' && sources[key] === '' && names.length > 0) {
      const found = suggestByName(column.type, names);
      if (found !== undefined) { mappings[key] = ids[names.indexOf(found)]!; sources[key] = 'suggested'; }
    }
  }
  // A column emptied in the file keeps its saved rule: its rows of an earlier import may go with Remove.
  for (const column of content.emptyColumns) {
    const key = keyOfColumn(column);
    if (!(key in mappings) && column.kind !== 'attribute' && catalog.names.has(saved[key] ?? '')) mappings[key] = saved[key]!;
  }
  return { mappings, sources };
}

export interface SessionStart { project?: string; imposed?: boolean; mappings?: Mappings; sources?: Record<string, MappingState> }

export class EstimateSession {
  screen: EstimateScreen = 'source';
  project: string;
  readonly imposed: boolean;
  mappings: Mappings;
  sources: Record<string, MappingState>;
  notice = '';
  unchecked: Answers = {};
  uncheckedStates: Answers = {};
  parts: Answers = {};
  partStates: Answers = {};
  steps: Answers = {};
  stepStates: Answers = {};
  folderChoice = '';
  comparison: ImportMode = 'new';
  others: FolderInfo[] = [];
  boxes: Partial<Record<OptionName, KeptOption>> = {};
  /** The boxes as shown on the last screen. */
  checked: Record<OptionName, boolean> = { add: true, replace: false, remove: false };
  /** A type was created or edited from the import. */
  catalogChanged = false;
  choices = new EstimateChoices();
  plan?: EstimatePlan;
  info?: InfoPlan;
  kind: ImportKind = 'first';
  /** What the current screen asks, computed by `show`. */
  uncheckedAsked: ReturnType<typeof uncheckedColumns> = [];
  partsAsked: PartQuestions = { asked: [], found: [], available: new Map() };
  stepsAsked: StepQuestion[] = [];
  private folderProject: string | null = null;
  private merged = '';
  private readonly base: { part: EstimateRow[]; general: EstimateRow[]; quiet: EstimateRow[] };

  constructor(readonly content: EstimateContent, readonly workspace: EstimateWorkspace, readonly setup: EstimateSetup, start: SessionStart = {}) {
    this.project = (start.project ?? '').trim();
    this.imposed = start.imposed === true;
    const proposals = start.mappings ? { mappings: start.mappings, sources: start.sources ?? {} } : buildProposals(content, workspace.catalog(), workspace.savedMappings());
    this.mappings = { ...proposals.mappings };
    this.sources = { ...proposals.sources };
    this.base = { part: content.partRows, general: content.generalRows, quiet: content.quietRows };
    this.show();
  }

  private get say() { return this.setup.say; }
  get isEdit(): boolean { return this.imposed; }
  get askingFolder(): boolean { return this.comparison === 'ask' && this.others.length > 0; }
  get targetFolder(): string { return this.askingFolder ? folderOfChoice(this.folderChoice, this.content.fileName) : this.content.fileName; }
  get projectNames(): string[] { return projectStepNames(this.workspace.catalog()); }

  private restore(): void {
    this.content.partRows = this.base.part;
    this.content.generalRows = this.base.general;
    this.content.quietRows = this.base.quiet;
  }

  private hasUnchecked(): boolean {
    this.restore();
    return uncheckedColumns(this.content, this.mappings, this.workspace.catalog()).length > 0;
  }

  /** The content as read, then the answers of the screens before `screen` replayed. */
  private replay(screen: EstimateScreen): void {
    const { content, say } = this;
    const catalog = this.workspace.catalog();
    this.restore();
    this.choices = new EstimateChoices();
    if (screen === 'source' || screen === 'folder' || screen === 'columns' || screen === 'unchecked') return;
    applyUnchecked(content, this.choices, uncheckedColumns(content, this.mappings, catalog), this.unchecked, say);
    const parts = this.workspace.parts(this.project);
    // A general word that is a part of the project stays a part.
    returnLivingParts(content, parts.living);
    if (screen === 'parts') return;
    applyPartAnswers(content, this.mappings, catalog, this.choices, partQuestions(content, this.mappings, catalog, this.choices, parts).asked, this.parts, say);
    if (screen === 'steps') return;
    noteInformation(content, this.choices, say);
    applyProjectTypes(this.choices, projectTypeQuestions(content, this.mappings, catalog, this.choices), this.steps, projectStepNames(catalog), say);
  }

  private addNotice(text: string): void {
    if (text !== '') this.notice = this.notice === '' ? text : `${this.notice} ${text}`;
  }

  private preset(answers: Answers, states: Answers, key: string, answer: string, state: string): void {
    if (key in answers || answer === '') return;
    answers[key] = answer;
    states[key] = state;
  }

  /** Prepares the current screen: its questions, the preselections, the answers that no longer hold taken back. */
  show(): void {
    const { content, say } = this;
    this.replay(this.screen);
    const catalog = this.workspace.catalog();
    const stored = content.storedFolder !== '' ? PROJECT_LEVEL : '';
    if (this.screen === 'unchecked') {
      this.uncheckedAsked = uncheckedColumns(content, this.mappings, catalog);
      const keys = this.uncheckedAsked.map((column) => String(column.index));
      dropPreselections(keys, this.unchecked, this.uncheckedStates);
      for (const key of keys) this.preset(this.unchecked, this.uncheckedStates, key, stored, 'preset');
    } else if (this.screen === 'parts') {
      const questions = partQuestions(content, this.mappings, catalog, this.choices, this.workspace.parts(this.project));
      this.partsAsked = questions;
      const keys = questions.asked.map((question) => String(question.row.row));
      dropPreselections(keys, this.parts, this.partStates);
      const invalid = new Set(invalidPartAnswers(keys, this.parts, questions.available));
      const lines: string[] = [];
      for (const { row } of questions.asked) {
        const key = String(row.row);
        if (!invalid.has(key)) continue;
        lines.push(partLine(row.row, row.label, this.parts[key]!, say));
        this.parts[key] = '';
        this.partStates[key] = '';
      }
      this.addNotice(droppedText(lines, say));
      const taken = new Set(keys.map((key) => (this.parts[key] ?? '').trim()).filter((answer) => answer !== ''));
      for (const question of questions.asked) {
        const key = String(question.row.row);
        if (key in this.parts) continue;
        if (question.general) { this.preset(this.parts, this.partStates, key, stored, 'preset'); continue; }
        const suggested = prefixPart(question.row.label, [...questions.available.values()].filter((part) => !taken.has(part)));
        if (suggested !== '') taken.add(suggested);
        this.preset(this.parts, this.partStates, key, suggested, 'suggested');
      }
    } else if (this.screen === 'steps') {
      this.stepsAsked = projectTypeQuestions(content, this.mappings, catalog, this.choices);
      const names = projectStepNames(catalog);
      const folderRows = this.workspace.planWorld(this.project, this.targetFolder).folderRows;
      const presets = projectTypePresets(content, this.stepsAsked, carriedTypes(folderRows), names);
      const keys = this.stepsAsked.map((question) => question.key);
      dropPreselections(keys, this.steps, this.stepStates);
      const invalid = new Set(invalidStepAnswers(keys, this.steps, names));
      const lines: string[] = [];
      for (const question of this.stepsAsked) {
        const { key } = question;
        if (invalid.has(key)) {
          lines.push(`${question.label} -> ${this.steps[key]}`);
          this.steps[key] = '';
          this.stepStates[key] = '';
        } else if (this.steps[key] === NO_ACTIVITY && !noActivityOffered(names, question.typeName)) {
          delete this.steps[key];
          delete this.stepStates[key];
        }
        this.preset(this.steps, this.stepStates, key, presets[key] || (names.length === 0 ? NO_ACTIVITY : ''), 'preset');
      }
      this.addNotice(droppedStepsText(lines, say));
    } else if (this.screen === 'import') this.buildImport();
  }

  /** The plan from the content as the answers left it, and the boxes of its kind. */
  private buildImport(): void {
    const { content, setup } = this;
    this.replay('import');
    const catalog = this.workspace.catalog();
    const plan = new EstimatePlan({
      content, project: this.project, mappings: this.mappings, catalog, targetFolder: this.targetFolder, mode: this.comparison, choices: this.choices,
      world: this.workspace.planWorld(this.project, this.targetFolder), setup,
    });
    const info = new InfoPlan({
      content, attributes: setup.attributes, world: this.workspace.infoWorld(this.project), targetFolder: plan.targetFolder, isUpdate: plan.isUpdate(),
      isPartRefused: (part) => plan.isPartRefused(part), say: setup.say,
    });
    this.plan = plan;
    this.info = info;
    const counts = this.changeCounts();
    this.kind = importKind(plan.hasExistingRows(), counts.add, counts.replace, counts.remove, this.isEdit);
    for (const option of ['add', 'replace', 'remove'] as const) this.checked[option] = optionChecked(option, this.isEdit, counts[option], this.boxes[option] ?? 'none');
  }

  changeCounts(): Record<OptionName, number> {
    const { plan, info } = this;
    if (!plan || !info) return { add: 0, replace: 0, remove: 0 };
    return { add: plan.rowsToAdd.length + info.addCount(), replace: plan.rowsToReplace.length + info.replaceCount(), remove: plan.rowsToRemove.length + info.removeCount() };
  }

  /** The columns whose mapping differs from the one a reopened folder was rebuilt with. */
  changedColumns(): string[] {
    return this.content.columns.filter((column) => (this.content.rebuiltMappings[keyOfColumn(column)] ?? '') !== mappedId(column, this.mappings, this.workspace.catalog())).map(labelOfColumn);
  }

  setProject(project: string): void {
    const next = project.trim();
    if (this.imposed || next.toLowerCase() === this.project.toLowerCase()) return;
    // The answers belong to one content in one project.
    this.project = next;
    this.unchecked = {}; this.uncheckedStates = {}; this.parts = {}; this.partStates = {}; this.steps = {}; this.stepStates = {}; this.boxes = {};
  }

  /**
   * F-IMP-07 (Imp_EceSource.ClearMappingsTo): the columns mapped to a type are no longer mapped (the type was made
   * inactive from the import). Returns how many columns of the file it cleared.
   */
  clearMappingsTo(typeId: string): number {
    let cleared = 0;
    for (const column of this.content.columns) {
      const key = keyOfColumn(column);
      if (this.mappings[key] !== typeId) continue;
      cleared += 1;
    }
    for (const key of Object.keys(this.mappings)) {
      if (this.mappings[key] === typeId) { this.mappings[key] = ''; this.sources[key] = ''; }
    }
    return cleared;
  }

  setMapping(columnKey: string, typeId: string): void {
    this.mappings[columnKey] = typeId;
    this.sources[columnKey] = '';
  }

  setAnswer(screen: 'unchecked' | 'parts' | 'steps', key: string, answer: string): void {
    const [answers, states] = screen === 'unchecked' ? [this.unchecked, this.uncheckedStates] : screen === 'parts' ? [this.parts, this.partStates] : [this.steps, this.stepStates];
    if (answer === '') delete answers[key]; else answers[key] = answer;
    states[key] = '';
  }

  setBox(option: OptionName, checked: boolean): void { this.checked[option] = checked; }

  private keepBoxes(): void {
    const counts = this.changeCounts();
    for (const option of ['add', 'replace', 'remove'] as const) this.boxes[option] = keptOption(optionEnabled(counts[option]), this.checked[option]);
  }

  private move(to: EstimateScreen): Outcome {
    this.screen = to;
    this.show();
    return 'moved';
  }

  private again(notice: string): Outcome {
    this.notice = notice;
    this.show();
    return 'again';
  }

  back(): Outcome {
    if (this.screen === 'import' && this.kind === 'options') this.keepBoxes();
    this.notice = '';
    return this.move(backScreen(this.screen, this.askingFolder, this.hasUnchecked()));
  }

  /** Next: refused with a notice while the screen misses an answer; 'done' when the import may be written. */
  next(): Outcome {
    const { say } = this;
    this.notice = '';
    const go = (): Outcome => this.move(nextScreen(this.screen, this.askingFolder, this.hasUnchecked()));
    if (this.screen === 'source') {
      if (this.project === '') return this.again(say('EST_WIZ_NO_PROJECT'));
      const problem = this.workspace.projectProblem(this.project);
      if (problem !== '') return this.again(problem);
      if (this.folderProject === null || this.folderProject.toLowerCase() !== this.project.toLowerCase()) {
        const folders = this.workspace.folders(this.project);
        const own = folders.filter((folder) => sameFolder(folder.folder, this.content.fileName)).reduce((sum, folder) => sum + folder.rows, 0);
        this.others = folders.filter((folder) => !sameFolder(folder.folder, this.content.fileName));
        this.comparison = importMode(own, this.others.length);
        this.folderProject = this.project;
        this.folderChoice = '';
      }
      return go();
    }
    if (this.screen === 'folder') {
      const known = this.folderChoice === 'A' || this.others.some((folder) => this.folderChoice === `U:${folder.folder}`);
      return known ? go() : this.again(say('EST_WIZ_NO_FOLDER'));
    }
    if (this.screen === 'columns') {
      const catalog = this.workspace.catalog();
      if (!this.content.columns.some((column) => mappedId(column, this.mappings, catalog) !== '')) return this.again(say('EST_WIZ_MAP_ONE'));
      const collisions = detectCollisions(this.content, this.mappings, catalog, say);
      const note = collisions.length > 0 ? collisionNotice(collisions, say) : '';
      // The same columns on one type, Next again: they are merged.
      if (note !== this.merged) {
        this.merged = note;
        if (note !== '') return this.again(note);
      }
      return go();
    }
    if (this.screen === 'unchecked' || this.screen === 'parts' || this.screen === 'steps') {
      const [keys, answers] = this.screen === 'unchecked' ? [this.uncheckedAsked.map((column) => String(column.index)), this.unchecked]
        : this.screen === 'parts' ? [this.partsAsked.asked.map((question) => String(question.row.row)), this.parts] : [this.stepsAsked.map((question) => question.key), this.steps];
      const missing = keys.filter((key) => (answers[key] ?? '').trim() === '').length;
      return missing > 0 ? this.again(missingText(missing, say)) : go();
    }
    if (this.kind === 'unchanged') return 'unchanged';
    if (this.kind === 'options') {
      this.keepBoxes();
      const refusal = importRefusal(this.checked.add, this.checked.replace, this.checked.remove, say);
      if (refusal !== '') { this.notice = refusal; return 'again'; }
      this.info!.optionsShown = true;
    } else this.checked = { add: true, replace: false, remove: false };
    return 'done';
  }
}

/** Column key -> the activity types the rows without part of that column carry in a folder. */
export function carriedTypes(folderRows: readonly EstimateEntry[]): Map<string, string[]> {
  const carried = new Map<string, string[]>();
  for (const row of folderRows) {
    if (row.part.trim() !== '' || row.activity.trim() === '') continue;
    const key = keyOfColumn(row);
    carried.set(key, [...(carried.get(key) ?? []), row.activity.trim()]);
  }
  return carried;
}

/** "No activity" is not offered for a column whose type has a project step of the same name. */
export const noActivityOffered = (projectNames: readonly string[], typeName: string): boolean =>
  !projectNames.some((name) => name.trim().toLowerCase() === typeName.trim().toLowerCase());
