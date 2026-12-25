// The rows of an estimate folder: what identifies one, when two differ, how
// a report names them, and the small rules of the estimate of an activity
// (what a folder adds up to, when a cost follows its estimate). Port of the
// ECE half of the Tracker's Dom_ImportDiff and of Dom_EceRules
// (R-IMP-32, R-IMP-37..47).
import { normalizeCode, normalizeKey } from '../util/text';
import { numberText } from '../util/numbers';
import { columnKey, countsInEstimate, isAmountCategory, rowCost, rowCostCategory, sameFolder, sameValue, type EstimateLayout, type ImportMode } from './estimate';
import { amountText } from './estimate-content';
import type { Say } from './report';

/** One row of an estimate folder, as the file gives it or as the workspace holds it. */
export interface EstimateEntry {
  project: string;
  part: string;
  category: string;
  type: string;
  /** The name of the activity type the column is mapped to. */
  activity: string;
  workCategory: string;
  workType: string;
  hours: number | null;
  rate: number | null;
  /** The amount of a row of amounts. */
  value: number | null;
  sourceFile: string;
  importedOn: string;
  /** The activity the row is linked to ('' none). */
  activityId: string;
  folder: string;
  scope: string;
  cost: string;
  /** The record of the workspace that holds the row ('' for a row of the file). */
  id: string;
}

export const newEntry = (values: Partial<EstimateEntry>): EstimateEntry => ({
  project: '', part: '', category: '', type: '', activity: '', workCategory: '', workType: '', hours: null, rate: null, value: null,
  sourceFile: '', importedOn: '', activityId: '', folder: '', scope: '', cost: '', id: '', ...values,
});

export const folderKey = (folder: string): string => normalizeCode(folder);
export const ownerKey = (project: string, part: string): string => `${normalizeCode(project)}|${normalizeCode(part)}`;
/** One activity per project, part and type. */
export const activityKey = (project: string, part: string, typeName: string): string => `${ownerKey(project, part)}|${normalizeKey(typeName)}`;
export const entryActivityKey = (entry: EstimateEntry): string => activityKey(entry.project, entry.part, entry.activity);

/** R-IMP-38: a row is its folder, its project, its part, its column and its work; the activity is not part of it. */
export const entryKey = (entry: EstimateEntry): string =>
  `${folderKey(entry.folder)}|${ownerKey(entry.project, entry.part)}|${columnKey(entry.category.trim(), entry.type.trim())}|${columnKey(entry.workCategory.trim(), entry.workType.trim())}`;

export const entryCostCategory = (entry: EstimateEntry, layout: EstimateLayout): string => rowCostCategory(entry.cost, entry.category, entry.workType, layout);
export const entryIsAmount = (entry: EstimateEntry, layout: EstimateLayout): boolean => isAmountCategory(entryCostCategory(entry, layout), layout);
export const entryIsWork = (entry: EstimateEntry, layout: EstimateLayout): boolean => entry.workType.trim() !== '' && !entryIsAmount(entry, layout);
export const entryCost = (entry: EstimateEntry, layout: EstimateLayout): number => rowCost(entryCostCategory(entry, layout), entry.hours, entry.rate, entry.value, layout);

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
/** A row written before the cost category existed takes the one of the file without being a difference. */
const costDiffers = (folderRow: EstimateEntry, fileRow: EstimateEntry): boolean => folderRow.cost.trim() !== '' && !sameName(folderRow.cost, fileRow.cost);

/** R-IMP-38: two rows of the same key differ by their hours, rate, value, activity or cost category. */
export function entriesDiffer(folderRow: EstimateEntry, fileRow: EstimateEntry, layout: EstimateLayout): boolean {
  return !sameValue(folderRow.hours, fileRow.hours, layout) || !sameValue(folderRow.rate, fileRow.rate, layout) || !sameValue(folderRow.value, fileRow.value, layout)
    || !sameName(folderRow.activity, fileRow.activity) || costDiffers(folderRow, fileRow);
}

const shown = (value: number | null): string => (value === null ? '' : numberText(value));

/** "P-100 | Engineering / Design | Labour / Senior"; a row without part is "(generic)". */
export function describeEntry(entry: EstimateEntry, say: Say): string {
  const head = `${entry.part.trim() || say('EST_GENERIC')} | ${entry.category.trim()} / ${entry.type.trim()}`;
  return entry.workType.trim() === '' ? head : `${head} | ${entry.workCategory.trim()} / ${entry.workType.trim()}`;
}

export function describeRemoval(entry: EstimateEntry, layout: EstimateLayout, say: Say): string {
  return entryIsWork(entry, layout)
    ? say('EST_REMOVAL_WORK', { row: describeEntry(entry, say), hours: shown(entry.hours), rate: shown(entry.rate) })
    : say('EST_REMOVAL_VALUE', { row: describeEntry(entry, say), value: shown(entry.value) });
}

export function describeReplacement(folderRow: EstimateEntry, fileRow: EstimateEntry, layout: EstimateLayout, say: Say): string {
  const differences: string[] = [];
  const add = (word: string, before: string, after: string): void => void differences.push(`${say(word)} ${before} -> ${after}`);
  if (!sameValue(folderRow.hours, fileRow.hours, layout)) add('EST_WORD_HOURS', shown(folderRow.hours), shown(fileRow.hours));
  if (!sameValue(folderRow.rate, fileRow.rate, layout)) add('EST_WORD_RATE', shown(folderRow.rate), shown(fileRow.rate));
  if (!sameValue(folderRow.value, fileRow.value, layout)) add('EST_WORD_VALUE', shown(folderRow.value), shown(fileRow.value));
  if (!sameName(folderRow.activity, fileRow.activity)) add('EST_WORD_ACTIVITY', folderRow.activity.trim(), fileRow.activity.trim());
  if (costDiffers(folderRow, fileRow)) add('EST_WORD_CATEGORY', folderRow.cost.trim(), fileRow.cost.trim());
  return `${describeEntry(fileRow, say)} | ${differences.join(' ; ')}`;
}

/** R-IMP-41: why a row cannot be written; '' when it can. */
export function entryProblem(entry: EstimateEntry, layout: EstimateLayout, say: Say): string {
  if (entry.project.trim() === '') return say('EST_PROBLEM_PROJECT');
  if (entry.category.trim() === '') return say('EST_PROBLEM_CATEGORY');
  if (entry.type.trim() === '') return say('EST_PROBLEM_TYPE');
  if (entry.folder.trim() === '') return say('EST_PROBLEM_FOLDER');
  if (entryIsWork(entry, layout)) return entry.hours === null ? say('EST_PROBLEM_HOURS') : '';
  if (entry.part.trim() === '' && entry.workType.trim() === '' && !isAmountCategory(entry.cost, layout)) return say('EST_PROBLEM_PART');
  return '';
}

/** "Design <- 2 ECE columns: A ; B". */
export const collisionText = (typeName: string, sources: readonly string[], say: Say): string =>
  say('EST_COLLISION', { type: typeName, count: sources.length, columns: sources.join(' ; ') });

// ───────────── The folders of a project (R-IMP-32) ─────────────

const folderName = (folder: string, say: Say): string => folder.trim() || say('EST_NO_FILE_NAME');
/** "<folder>: 12 row(s), estimated cost 1,234.00". */
export const folderLine = (folder: string, rows: number, cost: number, say: Say): string =>
  say('EST_FOLDER_LINE', { folder: folderName(folder, say), rows, cost: amountText(cost) });
export const updateChoice = (folder: string, say: Say): string => say('EST_UPDATE_CHOICE', { folder: folderName(folder, say) });

/** How the file is compared, one line of the report. */
export function modeText(mode: ImportMode, fileName: string, targetFolder: string, say: Say): string {
  if (mode === 'reimport') return say('EST_MODE_REIMPORT', { file: fileName.trim() });
  if (mode !== 'ask') return say('EST_MODE_NEW');
  return sameFolder(fileName, targetFolder) ? say('EST_MODE_ADDITIONAL') : say('EST_MODE_UPDATE', { folder: targetFolder.trim(), file: fileName.trim() });
}

// ───────────── The estimate of an activity (R-IMP-43, R-IMP-45, R-IMP-46) ─────────────

/** What the rows of an activity add up to outside the folder written. */
export interface ActivityTotal { cost: number; rows: number; folders: string }

/** "a; b": the folders an estimate comes from, each once. */
export function addFolderName(names: string, folder: string): string {
  const name = folder.trim();
  if (names === '') return name;
  return names.split('; ').some((known) => known.toLowerCase() === name.toLowerCase()) ? names : `${names}; ${name}`;
}

/** Adds a row of another folder to the total of its activity; a row that counts for no cost adds nothing. */
export function addTotalRow(totals: Map<string, ActivityTotal>, entry: EstimateEntry, layout: EstimateLayout): void {
  const cost = entryCostCategory(entry, layout);
  if (!countsInEstimate(cost, layout)) return;
  const key = entryActivityKey(entry);
  const total = totals.get(key) ?? { cost: 0, rows: 0, folders: '' };
  totals.set(key, { cost: total.cost + rowCost(cost, entry.hours, entry.rate, entry.value, layout), rows: total.rows + 1, folders: addFolderName(total.folders, entry.folder) });
}

export type EstimateAction = 'keep' | 'write' | 'clear';
/** R-IMP-43: an activity with rows takes their sum; one left without row loses an estimate that came from an import, keeps any other. */
export const estimateAction = (rows: number, costSource: string, importSource: string): EstimateAction =>
  (rows > 0 ? 'write' : costSource.trim().toLowerCase() === importSource.toLowerCase() ? 'clear' : 'keep');

type Cents = number | null;
/** Half away from zero, to the cent. */
export const centsOf = (amount: number | null): Cents => (amount === null ? null : Math.sign(amount) * Math.floor(Math.abs(amount) * 100 + 0.5 + 1e-9));
/** The cost an estimate starts with: the estimate, never below 0; 0 without estimate. */
export const startingCost = (estimate: Cents): number => (estimate === null ? 0 : Math.max(estimate, 0));
/** A cost follows its estimate while it was never changed by hand: no amount, or the amount its estimate gave. */
export const costFollows = (cost: Cents, previousEstimate: Cents): boolean => cost === null || cost === startingCost(previousEstimate);

export type CostAction = { kind: 'unchanged' | 'kept' } | { kind: 'follows'; cost: number };
/** R-IMP-45: a cost never changed by hand takes the new estimate; one changed by hand is kept, and told when the estimate changes to the cent. Amounts in cents. */
export function costAction(oldEstimate: Cents, newEstimate: Cents, cost: Cents): CostAction {
  if (costFollows(cost, oldEstimate)) {
    const next = startingCost(newEstimate);
    return cost === null || cost !== next ? { kind: 'follows', cost: next } : { kind: 'unchanged' };
  }
  const masked = (oldEstimate === null) !== (newEstimate === null) || (oldEstimate !== null && oldEstimate !== newEstimate);
  return { kind: masked ? 'kept' : 'unchanged' };
}

const centsText = (cents: Cents, currency: string, say: Say): string =>
  (cents === null ? say('EST_NONE') : `${amountText(cents / 100)}${currency.trim() === '' ? '' : ` ${currency.trim()}`}`);

/** "P/N 123 - Design: estimate 1,000.00 CAD -> 1,200.00 CAD, Forecasted Cost 900.00 CAD kept (gap -300.00 CAD)". */
export function overrideLine(typeName: string, part: string, oldEstimate: Cents, newEstimate: Cents, cost: Cents, currency: string, say: Say): string {
  const name = part.trim() === '' ? typeName.trim() : say('EST_OVERRIDE_PART', { part: part.trim(), type: typeName.trim() });
  const line = say('EST_OVERRIDE_LINE', { name, before: centsText(oldEstimate, currency, say), after: centsText(newEstimate, currency, say), cost: centsText(cost, currency, say) });
  return newEstimate === null ? line : `${line} ${say('EST_OVERRIDE_GAP', { gap: centsText((cost ?? 0) - newEstimate, currency, say) })}`;
}

export const OVERRIDES_SHOWN = 15;
/** The section of the report on the estimates that changed under a cost changed by hand. */
export function overrideSection(lines: readonly string[], say: Say): string {
  if (lines.length === 0) return '';
  const text = [say('EST_OVERRIDE_HEAD', { count: lines.length }), ...lines.slice(0, OVERRIDES_SHOWN).map((line) => `  - ${line}`)];
  if (lines.length > OVERRIDES_SHOWN) text.push(`  ${say('EST_OVERRIDE_MORE', { count: lines.length - OVERRIDES_SHOWN })}`);
  return text.join('\n');
}

/** A row must be linked again when it names no activity, or one that is not living any more. */
export const needsRelink = (activityId: string, living: ReadonlySet<string>): boolean => activityId.trim() === '' || !living.has(activityId.trim());

/** R-IMP-40: the activities that have both rows to add and rows to remove, as [type, part] pairs. */
export function addedAndRemoved(toAdd: readonly EstimateEntry[], toRemove: readonly EstimateEntry[], say: Say): Array<[string, string]> {
  const removed = new Set(toRemove.map(entryActivityKey));
  const seen = new Set<string>();
  const pairs: Array<[string, string]> = [];
  for (const entry of toAdd) {
    const key = entryActivityKey(entry);
    if (!removed.has(key) || seen.has(key)) continue;
    seen.add(key);
    pairs.push([entry.activity.trim(), entry.part.trim() || say('EST_GENERIC')]);
  }
  return pairs;
}

// ───────────── The rows without part (R-IMP-31, R-IMP-34) ─────────────

export const generalRowLabel = (label: string, say: Say): string => label.trim() || say('EST_NO_PART_NUMBER');
/** "Row 14, 'General': Substantiation / Test A -- cost 1,234.00". */
export const generalRowLine = (label: string, row: number, columns: string, cost: number, say: Say): string =>
  say('EST_GENERAL_ROW', { row, label: generalRowLabel(label, say), columns: columns.trim() || say('EST_NO_COLUMNS'), cost: amountText(cost) });

const nameIn = (names: readonly string[], wanted: string): string => (wanted.trim() === '' ? '' : names.find((name) => sameName(name, wanted))?.trim() ?? '');

/** The project steps offered for the rows without part of a column; "(no activity)" unless a project step has the name of its type. */
export function projectTypeChoices(projectNames: readonly string[], mappedName: string, noActivity: string): string[] {
  const names = projectNames.map((name) => name.trim()).filter((name) => name !== '');
  return nameIn(projectNames, mappedName) !== '' ? names : [...names, noActivity];
}

/** The project step preselected: one its rows without part carry in the folder, else the one named like its type. */
export function presetProjectType(carried: readonly string[], mappedName: string, projectNames: readonly string[]): string {
  for (const name of carried) {
    const found = nameIn(projectNames, name);
    if (found !== '') return found;
  }
  return nameIn(projectNames, mappedName);
}
