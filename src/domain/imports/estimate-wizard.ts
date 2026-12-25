// The steps of a structured import, one window from the file to the report:
// 1 the source (and how the file is compared when the project already has
// rows of another one), 2 the mapping of its columns (and the columns with
// hours and no part), 3 the mapping of its parts, 4 the project steps, 5 the
// import with its boxes. Pure rules: which screen follows which, what each
// one says, which answers hold. Port of the Tracker's Dom_EceWizard
// (F-IMP-05..10, R-IMP-41, R-IMP-43..46, C-IMP-25).
import { normalizeCode } from '../util/text';
import { isPartAnswer, NO_ACTIVITY } from './estimate-general';
import type { Say } from './report';

export type EstimateScreen = 'source' | 'folder' | 'columns' | 'unchecked' | 'parts' | 'steps' | 'import' | 'done';
export const STAGES = ['source', 'columns', 'parts', 'steps', 'import'] as const;

/** The stage of the progress strip a screen belongs to (0..4). */
export function stageOf(screen: EstimateScreen): number {
  if (screen === 'source' || screen === 'folder') return 0;
  if (screen === 'columns' || screen === 'unchecked') return 1;
  return screen === 'parts' ? 2 : screen === 'steps' ? 3 : 4;
}

/** The screen after `screen`: the folder is asked only when the project has rows of another file, the unchecked columns only when there are some. */
export function nextScreen(screen: EstimateScreen, askFolder: boolean, hasUnchecked: boolean): EstimateScreen {
  switch (screen) {
    case 'source': return askFolder ? 'folder' : 'columns';
    case 'folder': return 'columns';
    case 'columns': return hasUnchecked ? 'unchecked' : 'parts';
    case 'unchecked': return 'parts';
    case 'parts': return 'steps';
    case 'steps': return 'import';
    default: return 'done';
  }
}

export function backScreen(screen: EstimateScreen, askFolder: boolean, hasUnchecked: boolean): EstimateScreen {
  switch (screen) {
    case 'columns': return askFolder ? 'folder' : 'source';
    case 'unchecked': return 'columns';
    case 'parts': return hasUnchecked ? 'unchecked' : 'columns';
    case 'steps': return 'parts';
    case 'import': return 'steps';
    default: return 'source';
  }
}

const CODE: Record<EstimateScreen, string> = { source: 'SOURCE', folder: 'FOLDER', columns: 'COLUMNS', unchecked: 'UNCHECKED', parts: 'PARTS', steps: 'STEPS', import: 'IMPORT', done: 'IMPORT' };
export const screenTitle = (screen: EstimateScreen, say: Say): string => say(`EST_WIZ_TITLE_${CODE[screen]}`);
export const nextCaption = (screen: EstimateScreen, say: Say): string => say(`EST_WIZ_NEXT_${CODE[screen]}`);
export const stageLabels = (say: Say): string[] => STAGES.map((stage) => say(`EST_WIZ_STAGE_${CODE[stage]}`));

/** What the first screen says of the file, and of the project when it is imposed (a folder opened again). */
export function sourceText(content: { fileName: string; sheetName: string }, columns: number, parts: number, general: number, imposedProject: string, say: Say): string {
  const head = say('EST_WIZ_SOURCE_FILE', { file: content.fileName, sheet: content.sheetName, columns, parts, general });
  return `${head}\n${imposedProject.trim() !== '' ? say('EST_WIZ_SOURCE_IMPOSED', { project: imposedProject.trim() }) : say('EST_WIZ_SOURCE_CHOOSE')}`;
}

/** The explanation of a screen; `hasRows`: something waits for an answer on it. */
export function screenText(screen: EstimateScreen, project: string, hasRows: boolean, say: Say): string {
  if (screen === 'columns' || screen === 'unchecked') return say(`EST_WIZ_TEXT_${CODE[screen]}`);
  if (screen === 'parts' || screen === 'steps') return say(`EST_WIZ_TEXT_${CODE[screen]}${hasRows ? '' : '_NONE'}`, { project: project.trim() });
  return '';
}

/** The key of the choice "update of this folder"; "A" is the additional estimate. */
export const ADDITIONAL_KEY = 'A';
export const updateKey = (folder: string): string => `U:${folder}`;
export const folderOfChoice = (choice: string, fileName: string): string => (choice.startsWith('U:') && choice.length > 2 ? choice.slice(2) : fileName);

export type ImportKind = 'first' | 'options' | 'nothing' | 'unchanged';

/** R-IMP-43: what the last screen is: the folder has no row; rows the file changes; rows and nothing to change; a folder opened again that changes nothing. */
export function importKind(hasExisting: boolean, additions: number, replacements: number, removals: number, isEdit: boolean): ImportKind {
  const total = additions + replacements + removals;
  if (isEdit && total === 0) return 'unchanged';
  if (!hasExisting) return 'first';
  return total === 0 ? 'nothing' : 'options';
}

export type OptionName = 'add' | 'replace' | 'remove';
export type KeptOption = 'none' | 'checked' | 'unchecked';
const OPTION_CODE: Record<OptionName, string> = { add: 'ADD', replace: 'REPLACE', remove: 'REMOVE' };

export const optionCaption = (option: OptionName, count: string, say: Say): string => say(`EST_WIZ_OPTION_${OPTION_CODE[option]}`, { count });
export const optionEnabled = (changes: number): boolean => changes > 0;

/** C-IMP-25: a box with nothing to do is greyed and unchecked; else what the user left, else Add checked, Replace only for a folder opened again, Remove never. */
export function optionChecked(option: OptionName, isEdit: boolean, changes: number, kept: KeptOption): boolean {
  if (!optionEnabled(changes)) return false;
  if (kept !== 'none') return kept === 'checked';
  return option === 'add' ? true : option === 'replace' ? isEdit : false;
}
export const keptOption = (wasEnabled: boolean, wasChecked: boolean): KeptOption => (!wasEnabled ? 'none' : wasChecked ? 'checked' : 'unchecked');

/** "Add, Replace" -- the boxes checked, as the report names them. */
export function describeOptions(add: boolean, replace: boolean, remove: boolean, say: Say): string {
  const names = [add ? say('EST_NAME_ADD') : '', replace ? say('EST_NAME_REPLACE') : '', remove ? say('EST_NAME_REMOVE') : ''].filter((name) => name !== '');
  return names.length === 0 ? say('EST_NONE') : names.join(', ');
}

/** R-IMP-44: importing with no box checked is refused. */
export const importRefusal = (add: boolean, replace: boolean, remove: boolean, say: Say): string => (add || replace || remove ? '' : say('EST_WIZ_CHECK_ONE'));
export const importText = (kind: ImportKind, project: string, say: Say): string => say(`EST_WIZ_IMPORT_${kind.toUpperCase()}`, { project: project.trim() });

/** R-IMP-33: the notice of several columns mapped to one type; Next again merges them. */
export const collisionNotice = (collisions: readonly string[], say: Say): string =>
  [say('EST_WIZ_COLLISION_HEAD'), ...collisions.map((line) => `- ${line}`), say('EST_WIZ_COLLISION_TAIL')].join('\n');

export interface SummaryInput {
  fileName: string; sheetName: string; project: string; mode: string; existingRows: number; fileRows: number; newRows: number; differentRows: number;
  unchangedRows: number; goneRows: number; untouchedRows: number; leftOut: string; infoLine: string; hasCaution: boolean; updateKept: string; undoable: boolean;
}

/** R-IMP-45: the summary of the last screen. */
export function importSummary(input: SummaryInput, say: Say): string {
  const lines = [
    say('EST_WIZ_SUM_FILE', { file: input.fileName, sheet: input.sheetName, project: input.project }),
    say('EST_WIZ_SUM_COMPARED', { mode: input.mode, rows: input.existingRows }),
    say('EST_WIZ_SUM_ROWS', { rows: input.fileRows, added: input.newRows, different: input.differentRows, unchanged: input.unchangedRows, gone: input.goneRows }),
    say('EST_WIZ_SUM_UNTOUCHED', { rows: input.untouchedRows }), input.leftOut,
  ];
  if (input.infoLine !== '') lines.push(input.infoLine);
  if (input.hasCaution) lines.push(say('EST_WIZ_SUM_CAUTION'));
  if (input.updateKept !== '') lines.push(input.updateKept);
  lines.push(say(input.undoable ? 'EST_SUM_UNDOABLE' : 'EST_SUM_NOT_UNDOABLE'));
  return lines.join('\n');
}

/** The list under the summary: the caution first, then one line per row Replace or Remove would change. */
export function changesText(caution: string, changes: string, say: Say): string {
  const text = caution !== '' ? `${say('EST_WIZ_CAUTION', { text: caution })}\n\n${changes}` : changes;
  return text === '' ? say('EST_WIZ_NO_CHANGE') : text;
}

export const missingText = (count: number, say: Say): string => say('EST_WIZ_MISSING', { count });
export const droppedText = (lines: readonly string[], say: Say): string => (lines.length === 0 ? '' : say('EST_WIZ_DROPPED_PARTS', { lines: lines.join('; ') }));
export const droppedStepsText = (lines: readonly string[], say: Say): string => (lines.length === 0 ? '' : say('EST_WIZ_DROPPED_STEPS', { lines: lines.join('; ') }));

/** The answers that were only preselected (their state says why) are dropped: the screen proposes them again from what is true now. */
export function dropPreselections(keys: readonly string[], answers: Record<string, string>, states: Record<string, string>): void {
  for (const key of keys) {
    if ((states[key] ?? '') === '') continue;
    delete states[key];
    delete answers[key];
  }
}

/** The step answers that name a project step no longer in the catalogue. */
export function invalidStepAnswers(keys: readonly string[], answers: Readonly<Record<string, string>>, projectNames: readonly string[]): string[] {
  const known = new Set(projectNames.map((name) => name.trim().toLowerCase()));
  return keys.filter((key) => {
    const answer = (answers[key] ?? '').trim();
    return answer !== '' && answer !== NO_ACTIVITY && !known.has(answer.toLowerCase());
  });
}

/** The part answers that no longer hold: a part given to two rows (the second loses), a part that is not free. */
export function invalidPartAnswers(askedKeys: readonly string[], answers: Readonly<Record<string, string>>, freeParts: ReadonlyMap<string, string>): string[] {
  const seen = new Set<string>();
  const invalid: string[] = [];
  for (const key of askedKeys) {
    const answer = answers[key] ?? '';
    if (!isPartAnswer(answer)) continue;
    const part = normalizeCode(answer);
    if (seen.has(part) || !freeParts.has(part)) invalid.push(key);
    else seen.add(part);
  }
  return invalid;
}
