// The questions an estimate asks before it is imported, and what their
// answers do to its content: the columns with hours and no part checked,
// the rows of the file to map to the parts of the project, the project step
// of the rows without part. Nothing is written: the choices live for one
// import. Port of the Tracker's Imp_EceGeneral (questions), Imp_EceParts and
// Imp_EceChoices (R-IMP-31, R-IMP-34, R-IMP-35, F-IMP-07..09).
import { normalizeCode } from '../util/text';
import { groupedNames, rowRanges } from './diff';
import { suggestByPrefix, workCost } from './estimate';
import {
  amountInTable, amountOf, amountText, columnHoursTotal, hasCellValue, hasHours, hoursOf, hoursText, isRequired, keyOfColumn, labelOfColumn, mergedByRow, valueOf,
  type EstimateColumn, type EstimateContent, type EstimateRow,
} from './estimate-content';
import { collisionText, generalRowLabel, generalRowLine, presetProjectType } from './estimate-entries';
import { asGeneralRow, cellCarried } from './estimate-rows';
import type { Say } from './report';

/** The answers that are no part and no type. */
export const PROJECT_LEVEL = '@project';
export const IGNORE = '@ignore';
export const NO_ACTIVITY = '@none';
export const isPartAnswer = (answer: string): boolean => answer.trim() !== '' && answer !== PROJECT_LEVEL && answer !== IGNORE;

/** The types an import may map to. */
export interface TypeCatalog {
  /** Active types, id -> name, in the order of the catalogue. */
  names: Map<string, string>;
  /** The ids of the types of the project level, active or not. */
  projectLevel: Set<string>;
}
/** Column key -> type id ('' = do not map). */
export type Mappings = Record<string, string>;

/** What the user chose about the rows without part, read by the plan. */
export class EstimateChoices {
  readonly rowLevels = new Map<number, boolean>();
  readonly projectTypes = new Map<string, string>();
  readonly keptLines: string[] = [];
  readonly ignoredLines: string[] = [];
  readonly notes: string[] = [];
  readonly mergedLines: string[] = [];
  readonly partLines: string[] = [];
  readonly ignoredParts = new Set<string>();

  isProjectLevel(row: number): boolean { return this.rowLevels.get(row) === true; }
  projectLevelRows(content: EstimateContent): EstimateRow[] { return content.generalRows.filter((row) => this.isProjectLevel(row.row)); }
  /** The type the rows without part of a column carry: the project step chosen, else the type the column is mapped to. */
  projectTypeFor(key: string, mappedName: string): string {
    const chosen = this.projectTypes.get(key);
    return chosen === undefined || chosen === NO_ACTIVITY ? mappedName : chosen;
  }
  setRowLevel(row: number, projectLevel: boolean, text: string): void {
    this.rowLevels.set(row, projectLevel);
    (projectLevel ? this.keptLines : this.ignoredLines).push(text);
  }
  /** The lines of the report about the rows without part and the parts mapped by hand. */
  reportLines(say: Say): string[] {
    return [
      ...this.keptLines.map((line) => say('EST_REPORT_PROJECT_LEVEL', { line })), ...this.ignoredLines.map((line) => say('EST_REPORT_IGNORED', { line })),
      ...this.mergedLines, ...this.partLines.map((line) => say('EST_REPORT_BY_HAND', { line })),
    ].map((line) => `  - ${line}`);
  }
}

/** The type a column maps to; '' when it is not mapped or its type is not active. */
export function mappedId(column: Pick<EstimateColumn, 'category' | 'type'>, mappings: Mappings, catalog: TypeCatalog): string {
  const id = mappings[keyOfColumn(column)] ?? '';
  return id !== '' && catalog.names.has(id) ? id : '';
}

/** R-IMP-33: two columns mapped to one type, one line per type. */
export function detectCollisions(content: EstimateContent, mappings: Mappings, catalog: TypeCatalog, say: Say): string[] {
  const byType = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const column of content.columns) {
    const id = mappedId(column, mappings, catalog);
    if (id === '' || seen.has(`${id}\t${keyOfColumn(column)}`)) continue;
    seen.add(`${id}\t${keyOfColumn(column)}`);
    byType.set(id, [...(byType.get(id) ?? []), labelOfColumn(column)]);
  }
  return [...byType].filter(([, labels]) => labels.length > 1).map(([id, labels]) => collisionText(catalog.names.get(id) ?? '', labels, say));
}

// ───────────── 1. The columns with hours and no part checked (R-IMP-34) ─────────────

/** Each mapped column of hours per part that has hours in the work table and no part checked, in file order. */
export function uncheckedColumns(content: EstimateContent, mappings: Mappings, catalog: TypeCatalog): EstimateColumn[] {
  const checked = (column: number): boolean => [...content.partRows, ...content.generalRows].some((row) => isRequired(row, column));
  return content.columns.filter((column) => column.kind === 'hoursPerPart' && mappedId(column, mappings, catalog) !== '' && hasHours(content, column.index) && !checked(column.index));
}

/** "Engineering / Test A (120 hours, no part checked)". */
export const uncheckedLine = (content: EstimateContent, column: EstimateColumn, say: Say): string =>
  say('EST_UNCHECKED_LINE', { column: labelOfColumn(column), hours: hoursText(columnHoursTotal(content, column.index)) });

/** Applies the answers (file column -> project level or ignore): the project level adds a general row checked in that column only, at row minus its column. */
export function applyUnchecked(content: EstimateContent, choices: EstimateChoices, asked: readonly EstimateColumn[], answers: Readonly<Record<string, string>>, say: Say): void {
  for (const column of asked) {
    const answer = (answers[String(column.index)] ?? '').trim();
    if (answer !== '') choices.setRowLevel(-column.index, answer === PROJECT_LEVEL, uncheckedLine(content, column, say));
  }
  const added: EstimateRow[] = [];
  for (let i = asked.length - 1; i >= 0; i--) {
    const column = asked[i]!;
    if (choices.isProjectLevel(-column.index)) added.push({ label: '', row: -column.index, values: { [column.index]: 1 }, info: '' });
  }
  if (added.length > 0) content.generalRows = mergedByRow(added, content.generalRows);
}

// ───────────── 2. The parts (R-IMP-35) ─────────────

/** The parts of the project as the plan and the questions see them. */
export interface ProjectParts {
  /** Every part that has a level in the project, living or deleted (normalized). */
  known: Set<string>;
  /** The parts whose level is living, whatever its status (normalized). */
  living: Set<string>;
  /** The parts whose level is living and active, normalized -> as written, in table order. */
  available: Map<string, string>;
}

/** A row whose label is a general word but the number of a living part of the project is that part: it goes back to the part rows. */
export function returnLivingParts(content: EstimateContent, living: ReadonlySet<string>): void {
  if (living.size === 0) return;
  const returned: EstimateRow[][] = [];
  const keep = (rows: readonly EstimateRow[]): EstimateRow[] => {
    const back: EstimateRow[] = [];
    const kept = rows.filter((row) => {
      const isPart = row.label.trim() !== '' && living.has(normalizeCode(row.label));
      if (isPart) back.push({ label: row.label.trim(), row: row.row, values: row.values });
      return !isPart;
    });
    returned.push(back);
    return kept;
  };
  content.generalRows = keep(content.generalRows);
  content.quietRows = keep(content.quietRows);
  if (returned[0]!.length + returned[1]!.length > 0) content.partRows = mergedByRow(content.partRows, mergedByRow(returned[0]!, returned[1]!));
}

/** True when a part row carries something the import writes for a part, in a mapped column, or an attribute value. */
function partCarriesData(content: EstimateContent, row: EstimateRow, mappings: Mappings, catalog: TypeCatalog): boolean {
  const carried = content.columns.some((column) => {
    if (mappedId(column, mappings, catalog) === '') return false;
    if (column.kind === 'hoursPerPart') return isRequired(row, column.index) && hasHours(content, column.index);
    if (column.kind === 'amount') return amountOf(row, column.index) !== 0;
    return column.kind === 'attribute' && hasCellValue(valueOf(row, column.index));
  });
  return carried || content.infoColumns.some((column) => hasCellValue(valueOf(row, column.index)));
}

export interface PartQuestion { row: EstimateRow; general: boolean }
export interface PartQuestions { asked: PartQuestion[]; found: Array<{ row: EstimateRow; part: string }>; available: Map<string, string> }

/** The rows to map, in file order: the part rows not found in the project that carry data (none when no part is left free), the general rows not answered. */
export function partQuestions(content: EstimateContent, mappings: Mappings, catalog: TypeCatalog, choices: EstimateChoices, parts: ProjectParts): PartQuestions {
  const available = new Map(parts.available);
  const found: PartQuestions['found'] = [];
  const foundNames = new Map<string, string>();
  let partRows: EstimateRow[] = [];
  for (const row of content.partRows) {
    if (!partCarriesData(content, row, mappings, catalog)) continue;
    const key = normalizeCode(row.label);
    if (!parts.known.has(key)) partRows.push(row);
    else if (available.has(key)) {
      foundNames.set(key, available.get(key)!);
      found.push({ row, part: available.get(key)! });
      available.delete(key);
    } else if (foundNames.has(key)) found.push({ row, part: foundNames.get(key)! });
  }
  if (available.size === 0) partRows = [];
  const generalRows = content.generalRows.filter((row) => !choices.rowLevels.has(row.row));
  const general = new Set(generalRows.map((row) => row.row));
  return { asked: mergedByRow(partRows, generalRows).map((row) => ({ row, general: general.has(row.row) })), found, available };
}

/** The columns a row carries ("Substantiation / Test A, MATERIAL / Cost (not mapped)") and the cost of its mapped ones. */
function carriedColumns(content: EstimateContent, row: EstimateRow, mappings: Mappings, catalog: TypeCatalog, say: Say): { names: string; cost: number } {
  const names: string[] = [];
  let cost = 0;
  for (const column of content.columns) {
    if (!cellCarried(row.values, column.index, column.kind)) continue;
    if (mappedId(column, mappings, catalog) === '') { names.push(say('EST_NOT_MAPPED', { column: labelOfColumn(column) })); continue; }
    names.push(labelOfColumn(column));
    if (column.kind === 'hoursPerPart' && isRequired(row, column.index)) cost += content.workRows.reduce((sum, work) => sum + workCost(hoursOf(work, column.index), work.rate), 0);
    else if (column.kind === 'amount') cost += amountOf(row, column.index);
  }
  return { names: names.join(', '), cost };
}

function generalRowColumns(content: EstimateContent, row: EstimateRow, mappings: Mappings, catalog: TypeCatalog, say: Say): { names: string; cost: number } {
  const carried = carriedColumns(content, row, mappings, catalog, say);
  const info = (row.info ?? '') === '' ? '' : say('EST_INFO_NOT_IMPORTED', { names: row.info });
  return { names: [carried.names, info].filter((part) => part !== '').join(', '), cost: carried.cost };
}

/** "Row 14, 'General': Substantiation / Test A, QTY new HW (information, not imported) -- cost 1,234.00". */
export function describeRow(content: EstimateContent, row: EstimateRow, mappings: Mappings, catalog: TypeCatalog, say: Say): string {
  const { names, cost } = generalRowColumns(content, row, mappings, catalog, say);
  return generalRowLine(row.label, row.row, names, cost, say);
}

/** The same, the cost first: the detail of a row of the part mapping. */
export function rowDetail(content: EstimateContent, row: EstimateRow, mappings: Mappings, catalog: TypeCatalog, say: Say): string {
  const { names, cost } = generalRowColumns(content, row, mappings, catalog, say);
  return say('EST_ROW_DETAIL', { row: row.row, label: generalRowLabel(row.label, say), cost: amountText(cost), columns: names.trim() || say('EST_NO_COLUMNS') });
}

/** "1,234.00 -- Substantiation / Test A": what a row carries, in the list of the part mapping. */
export function carriedText(content: EstimateContent, row: EstimateRow, mappings: Mappings, catalog: TypeCatalog, say: Say): string {
  const { names, cost } = carriedColumns(content, row, mappings, catalog, say);
  return names.trim() === '' ? say('EST_NOTHING_MAPPED') : `${amountText(cost)} -- ${names.trim()}`;
}

/** "Row 14 'ABC123-REV' -> part ABC123". */
export const partLine = (row: number, label: string, part: string, say: Say): string => say('EST_PART_LINE', { row, label: generalRowLabel(label, say), part: part.trim() });

/** The part preselected for a row: the free part whose number starts its label. */
export const prefixPart = (label: string, free: readonly string[]): string => suggestByPrefix(label, free);

/** Applies the answers (file row -> a part, project level or ignore), in file order. A row without an answer stays as it is. */
export function applyPartAnswers(
  content: EstimateContent, mappings: Mappings, catalog: TypeCatalog, choices: EstimateChoices, asked: readonly PartQuestion[], answers: Readonly<Record<string, string>>, say: Say,
): void {
  const mapped = new Map<number, string>();
  const asGeneral = new Map<number, EstimateRow>();
  for (const question of asked) {
    const { row } = question;
    const answer = (answers[String(row.row)] ?? '').trim();
    if (isPartAnswer(answer)) {
      mapped.set(row.row, answer);
      choices.partLines.push(partLine(row.row, row.label, answer, say));
    } else if (answer !== '') {
      const general = question.general ? row : asGeneralRow(content, row);
      // A part ignored: its rows of an earlier import stay as they are.
      if (!question.general && answer !== PROJECT_LEVEL) choices.ignoredParts.add(normalizeCode(row.label));
      asGeneral.set(row.row, general);
      choices.setRowLevel(general.row, answer === PROJECT_LEVEL, describeRow(content, general, mappings, catalog, say));
    }
  }
  const partsA: EstimateRow[] = [];
  const generalA: EstimateRow[] = [];
  for (const row of content.partRows) {
    if (mapped.has(row.row)) partsA.push({ label: mapped.get(row.row)!, row: row.row, values: row.values });
    else if (asGeneral.has(row.row)) generalA.push(asGeneral.get(row.row)!);
    else partsA.push(row);
  }
  const partsB: EstimateRow[] = [];
  const generalB: EstimateRow[] = [];
  for (const row of content.generalRows) {
    if (mapped.has(row.row)) partsB.push({ label: mapped.get(row.row)!, row: row.row, values: row.values });
    else generalB.push(row);
  }
  content.partRows = mergedByRow(partsA, partsB);
  content.generalRows = mergedByRow(generalB, generalA);
}

/** The warnings about the attribute values of the rows without part, which give no row. */
export function noteInformation(content: EstimateContent, choices: EstimateChoices, say: Say): void {
  const pairs: Array<[string, string]> = content.generalRows
    .filter((row) => choices.isProjectLevel(row.row) && (row.info ?? '') !== '').map((row) => [say('EST_ROW_NUMBER', { row: row.row }), row.info!]);
  if (pairs.length > 0) choices.notes.push(say('EST_GENERAL_INFO', { count: pairs.length, names: groupedNames(pairs) }));
  const quiet = content.quietRows.filter((row) => (row.info ?? '') !== '').map((row) => row.row);
  if (quiet.length > 0) choices.notes.push(say('EST_QUIET_INFO', { rows: rowRanges(quiet) }));
}

// ───────────── 3. The project steps (R-IMP-34, F-IMP-09) ─────────────

export interface StepQuestion { key: string; label: string; typeName: string; column: EstimateColumn }

/** True when the column will have rows without part: generic hours, a general row put at the project level, an amount of the tables. */
function hasProjectRows(content: EstimateContent, column: EstimateColumn, choices: EstimateChoices): boolean {
  const { index, kind } = column;
  if (kind === 'attribute') return false;
  const levelRows = choices.projectLevelRows(content);
  if (kind === 'genericHours' && columnHoursTotal(content, index) !== 0) return true;
  if (kind === 'hoursPerPart' && hasHours(content, index) && levelRows.some((row) => isRequired(row, index))) return true;
  if (kind === 'amount' && levelRows.some((row) => amountOf(row, index) !== 0)) return true;
  return content.amountRows.some((row) => amountInTable(row, index) !== 0);
}

/** The mapped columns that will have rows without part while their type is a step of the part level, one per column key, in file order. */
export function projectTypeQuestions(content: EstimateContent, mappings: Mappings, catalog: TypeCatalog, choices: EstimateChoices): StepQuestion[] {
  const seen = new Set<string>();
  const asked: StepQuestion[] = [];
  for (const column of content.columns) {
    const id = mappedId(column, mappings, catalog);
    const key = keyOfColumn(column);
    if (id === '' || catalog.projectLevel.has(id) || seen.has(key) || !hasProjectRows(content, column, choices)) continue;
    seen.add(key);
    asked.push({ key, label: labelOfColumn(column), typeName: catalog.names.get(id) ?? '', column });
  }
  return asked;
}

/** The names of the active project steps, in the order of the catalogue. */
export const projectStepNames = (catalog: TypeCatalog): string[] => [...catalog.names].filter(([id]) => catalog.projectLevel.has(id)).map(([, name]) => name);

/** The project step preselected for each column asked: the one a reopened folder has, else the one its rows carry in the folder compared with, else the one named like its type. */
export function projectTypePresets(content: EstimateContent, asked: readonly StepQuestion[], carried: ReadonlyMap<string, string[]>, projectNames: readonly string[]): Record<string, string> {
  const presets: Record<string, string> = {};
  for (const question of asked) {
    presets[question.key] = Object.prototype.hasOwnProperty.call(content.projectSteps, question.key)
      ? content.projectSteps[question.key]! : presetProjectType(carried.get(question.key) ?? [], question.typeName, projectNames);
  }
  return presets;
}

/** Applies the answers (column key -> a project step or no activity). */
export function applyProjectTypes(choices: EstimateChoices, asked: readonly StepQuestion[], answers: Readonly<Record<string, string>>, projectNames: readonly string[], say: Say): void {
  let answered = 0;
  for (const question of asked) {
    const answer = (answers[question.key] ?? '').trim();
    if (answer === '') continue;
    choices.projectTypes.set(question.key, answer);
    answered += 1;
  }
  if (projectNames.length === 0 && answered > 0) choices.notes.push(say('EST_NO_PROJECT_STEP', { count: answered }));
}

/** True when some part row of the file carries the column: a check or an amount. */
export const hasPartRows = (content: EstimateContent, column: EstimateColumn): boolean =>
  content.partRows.some((row) => (column.kind === 'hoursPerPart' ? isRequired(row, column.index) : column.kind === 'amount' && amountOf(row, column.index) !== 0));
