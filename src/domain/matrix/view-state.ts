// What a matrix keeps with a view besides the state of its grid: the mode,
// the sub-item columns, the hidden stages, the fixed columns chosen, the rows
// in scope and the notes (R-SMX-79..81, C-SMX-21). Serialisable: a saved view
// stores it as it is. Pure.
import { sameValue } from '../data/values';
import { clean, fillTemplate } from '../util/text';
import { layoutDropped, storedLayout } from './columns';
import { baseMode, modeByKey, modeFromText } from './modes';
import type { MatrixOptions, MatrixSheet } from './options';

export interface MatrixState {
  /** The key of the mode served. */
  mode: string;
  subItems: boolean;
  /** Ids of the stages whose type columns are hidden (R-SMX-10). */
  hiddenStages: string[];
  /** Codes of the fixed columns, in order; empty: the delivered layout (R-SMX-06). */
  layout: string[];
  /** The rows listed: every root record, or the lines of the project shown. */
  scope: 'all' | 'project';
  /** Free notes kept with the view (the web answer to the free zone of the sheet, R-SMX-93). */
  notes: string;
}

export const NOTES_MAX = 20000;

const fold = (text: unknown): string => clean(text).toLowerCase();

/** The ids of a stage list, each once whatever its case, blanks left out, in the order given. */
export function stageIds(list: readonly unknown[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const id = clean(raw);
    if (id !== '' && !out.some((other) => fold(other) === fold(id))) out.push(id);
  }
  return out;
}

export const hasStage = (list: readonly string[], id: string): boolean => list.some((other) => fold(other) === fold(id));
export const withStage = (list: readonly string[], id: string): string[] => stageIds([...list, id]);
export const withoutStage = (list: readonly string[], id: string): string[] => stageIds(list).filter((other) => fold(other) !== fold(id));

/** The same stages whatever their order and their case (R-SMX-80). */
export function sameStages(a: readonly string[], b: readonly string[]): boolean {
  const left = stageIds(a).map(fold).sort();
  const right = stageIds(b).map(fold).sort();
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

/** R-SMX-79: the hidden stages that still exist; the others are named. */
export function knownStages(list: readonly string[], known: readonly string[]): { kept: string[]; dropped: string[] } {
  const ids = stageIds(list);
  return { kept: ids.filter((id) => hasStage(known, id)), dropped: ids.filter((id) => !hasStage(known, id)) };
}

export function defaultState(options: MatrixOptions, sheet: MatrixSheet): MatrixState {
  return { mode: baseMode(options.modes).key, subItems: false, hiddenStages: [], layout: [], scope: sheet.scope ?? 'project', notes: '' };
}

export interface ReadState {
  state: MatrixState;
  /** What the stored view named and the workspace no longer has (R-SMX-79). */
  droppedColumns: string[];
  droppedStages: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/**
 * A stored state made safe for the workspace of today: an unknown mode is
 * the base mode, a mode that excludes the sub-item columns is never read
 * with them, columns and stages that no longer exist are dropped and named.
 */
export function readMatrixState(raw: unknown, options: MatrixOptions, sheet: MatrixSheet, stages: readonly string[], subItemsWord = ''): ReadState {
  const state = defaultState(options, sheet);
  if (!isObject(raw)) return { state, droppedColumns: [], droppedStages: [] };
  // A mode is stored by its key; a text ("Comments + Tasks", C-SMX-21) is read too.
  const known = options.modes.find((mode) => mode.key === raw.mode);
  const fromText = !known && typeof raw.mode === 'string' ? modeFromText(options.modes, raw.mode, subItemsWord) : undefined;
  const mode = known ?? fromText?.mode ?? baseMode(options.modes);
  const subItems = fromText ? fromText.subItems : raw.subItems === true;
  state.mode = subItems && mode.withoutSubItems ? baseMode(options.modes).key : mode.key;
  state.subItems = subItems;
  const hidden = knownStages(strings(raw.hiddenStages), stages);
  state.hiddenStages = hidden.kept;
  const layout = strings(raw.layout);
  state.layout = storedLayout(options, sheet, layout);
  if (raw.scope === 'all' || raw.scope === 'project') state.scope = raw.scope;
  if (typeof raw.notes === 'string') state.notes = raw.notes.slice(0, NOTES_MAX);
  return { state, droppedColumns: layoutDropped(options, sheet, layout), droppedStages: hidden.dropped };
}

/** What is stored: only what differs from the delivered state, so that an untouched matrix is the delivered view. */
export function writeMatrixState(state: MatrixState, options: MatrixOptions, sheet: MatrixSheet): Record<string, unknown> {
  const base = defaultState(options, sheet);
  const out: Record<string, unknown> = {};
  if (state.mode !== base.mode) out.mode = state.mode;
  if (state.subItems) out.subItems = true;
  if (state.hiddenStages.length > 0) out.hiddenStages = [...stageIds(state.hiddenStages)].sort((a, b) => a.localeCompare(b));
  if (state.layout.length > 0) out.layout = [...state.layout];
  if (state.scope !== base.scope) out.scope = state.scope;
  if (state.notes !== '') out.notes = state.notes;
  return out;
}

/** R-SMX-80: the same settings whatever the spelling of the mode and the order of the stages; the order of the columns counts. */
export function sameMatrixState(a: MatrixState, b: MatrixState, options: MatrixOptions): boolean {
  return modeByKey(options.modes, a.mode).key === modeByKey(options.modes, b.mode).key && a.subItems === b.subItems
    && sameStages(a.hiddenStages, b.hiddenStages) && sameValue(a.layout, b.layout) && a.scope === b.scope && a.notes === b.notes;
}

export interface InfoTexts {
  /** "View: {name}" */
  view: string;
  /** "(modified)" */
  modified: string;
  /** "Hidden stages: {stages}" */
  hidden: string;
  standard: string;
  /** "Showing:" — left out of the line when the sub-item columns are shown. */
  showing: string;
}

/** R-SMX-80: the information line: the view first, then the hidden stages, then the mode. */
export function infoText(texts: InfoTexts, modeLabel: string, viewName: string, modified: boolean, hiddenStageNames: readonly string[], subItems: boolean): string {
  const parts = [`${fillTemplate(texts.view, { name: clean(viewName) === '' ? texts.standard : clean(viewName) })}${modified ? ` ${texts.modified}` : ''}`];
  if (hiddenStageNames.length > 0) parts.push(fillTemplate(texts.hidden, { stages: hiddenStageNames.join(', ') }));
  const label = subItems && modeLabel.startsWith(texts.showing) ? modeLabel.slice(texts.showing.length).trim() : modeLabel;
  if (label !== '') parts.push(label);
  return parts.join(' - ');
}

export interface AppliedTexts {
  /** "View '{name}' applied." */
  applied: string;
  /** "Ignored, no longer in the workbook: {what}." */
  ignored: string;
  /** "column(s) {list}" and "stage(s) {list}" */
  columns: string;
  stages: string;
}

/** R-SMX-79: what applying a view says, naming what it ignored. */
export function appliedNote(texts: AppliedTexts, name: string, droppedColumns: readonly string[], droppedStages: readonly string[]): string {
  const what: string[] = [];
  if (droppedColumns.length > 0) what.push(fillTemplate(texts.columns, { list: droppedColumns.join(', ') }));
  if (droppedStages.length > 0) what.push(fillTemplate(texts.stages, { list: droppedStages.join(', ') }));
  const applied = fillTemplate(texts.applied, { name });
  return what.length === 0 ? applied : `${applied} ${fillTemplate(texts.ignored, { what: what.join('; ') })}`;
}

/** R-SMX-81: what hiding or showing a stage says. */
export function stageNote(template: string, name: string, sheet = ''): string {
  return fillTemplate(template, { stage: name, sheet });
}
