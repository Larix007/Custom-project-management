// A folder imported earlier, opened again WITHOUT its file: from its rows,
// the content of a file that gives them back (its columns, its parts and
// what each carries, its work rows, ONE general row at the project level,
// the amount tables), the mapping of each column, and the keys of the rows
// that cannot be rebuilt exactly: those are never added, replaced nor
// removed. Opened and imported without a change, the folder gives back its
// own rows. Port of the Tracker's Dom_EceStored and Imp_EceStored (R-IMP-53,
// R-IMP-54, F-IMP-13).
import { normalizeCode } from '../util/text';
import { columnCostCategory, columnKey, columnKind, isAmountCategory, parseNumber, type ColumnKind, type EstimateLayout } from './estimate';
import { columnLabel, emptyContent, type EstimateContent, type EstimateSetup } from './estimate-content';
import { entriesDiffer, entryCostCategory, entryKey, newEntry, type EstimateEntry } from './estimate-entries';
import { EstimateChoices, NO_ACTIVITY, type Mappings, type TypeCatalog } from './estimate-general';
import { EstimatePlan, type PlanWorld } from './estimate-plan';
import type { Say } from './report';

export type StoredRowKind = 'notRebuilt' | 'partHours' | 'generalHours' | 'genericHours' | 'partAmount' | 'generalAmount' | 'tableAmount';

export interface StoredLayout {
  columns: Array<{ category: string; type: string; kind: ColumnKind }>;
  parts: Array<{ number: string; values: Record<number, number> }>;
  general: Record<number, number>;
  works: Array<{ category: string; type: string; rate: number | null; hours: Record<number, number> }>;
  amounts: Array<{ cost: string; section: string; label: string; amounts: Record<number, number> }>;
  /** Column position -> the activity of its rows on parts / without part (most rows). */
  activities: Record<number, string>;
  projectActivities: Record<number, string>;
  kept: Set<string>;
}

const numberOf = (value: unknown): number | null => (value === null || value === undefined ? null : parseNumber(value));
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What a row of a folder is; 'notRebuilt' for a row the import never writes that way. */
export function storedRowKind(entry: EstimateEntry, layout: EstimateLayout): StoredRowKind {
  if (entry.category.trim() === '' || entry.type.trim() === '') return 'notRebuilt';
  const kind = columnKind(entry.category.trim(), layout);
  if (kind === 'attribute') return 'notRebuilt';
  const cost = entryCostCategory(entry, layout);
  const hasPart = entry.part.trim() !== '';
  const hasWork = entry.workType.trim() !== '';
  if (isAmountCategory(cost, layout)) {
    const amount = numberOf(entry.value);
    if (amount === null || amount === 0) return 'notRebuilt';
    if (hasWork) return hasPart ? 'notRebuilt' : 'tableAmount';
    if (kind === 'amount') return hasPart ? 'partAmount' : 'generalAmount';
    return 'notRebuilt';
  }
  if (same(cost, layout.costs.hours) && hasWork) {
    const hours = numberOf(entry.hours);
    if (hours === null || hours === 0) return 'notRebuilt';
    if (kind === 'hoursPerPart') return hasPart ? 'partHours' : 'generalHours';
    if (kind === 'genericHours' && !hasPart) return 'genericHours';
  }
  return 'notRebuilt';
}

class Tally<T> {
  private readonly votes = new Map<string, Map<string, { value: T; count: number }>>();
  vote(key: string, valueKey: string, value: T): void {
    if (!this.votes.has(key)) this.votes.set(key, new Map());
    const tally = this.votes.get(key)!;
    const entry = tally.get(valueKey);
    if (entry) entry.count += 1; else tally.set(valueKey, { value, count: 1 });
  }
  /** Key -> the value with the most votes, the first one met on a tie. */
  winners(): Map<string, T> {
    const result = new Map<string, T>();
    for (const [key, tally] of this.votes) {
      let best = 0;
      for (const entry of tally.values()) if (entry.count > best) { best = entry.count; result.set(key, entry.value); }
    }
    return result;
  }
}

const workKey = (entry: EstimateEntry): string => columnKey(entry.workCategory.trim(), entry.workType.trim());

/** The layout of a file that gives back the rows of one folder, in table order. */
export function buildStoredLayout(rows: readonly EstimateEntry[], layout: EstimateLayout): StoredLayout {
  const stored: StoredLayout = { columns: [], parts: [], general: {}, works: [], amounts: [], activities: {}, projectActivities: {}, kept: new Set() };
  const indexes = new Map<string, number>();
  const hoursVotes = new Tally<number>();
  const partVotes = new Tally<string>();
  const projectVotes = new Tally<string>();
  const positionOf = <T>(key: string, list: T[], create: () => T): number => {
    if (!indexes.has(key)) indexes.set(key, list.push(create()));
    return indexes.get(key)!;
  };
  for (const entry of rows) {
    const kind = storedRowKind(entry, layout);
    if (kind === 'notRebuilt') { stored.kept.add(entryKey(entry)); continue; }
    const category = entry.category.trim();
    const type = entry.type.trim();
    const position = positionOf(`C|${columnKey(category, type)}`, stored.columns, () => ({ category, type, kind: columnKind(category, layout) }));
    const partValues = (): Record<number, number> =>
      stored.parts[positionOf(`P|${normalizeCode(entry.part)}`, stored.parts, () => ({ number: entry.part.trim(), values: {} })) - 1]!.values;
    const amount = numberOf(entry.value) ?? 0;
    if (kind === 'partHours' || kind === 'generalHours' || kind === 'genericHours') {
      positionOf(`W|${workKey(entry)}`, stored.works, () => ({ category: entry.workCategory.trim(), type: entry.workType.trim(), rate: numberOf(entry.rate), hours: {} }));
      const hours = numberOf(entry.hours) ?? 0;
      hoursVotes.vote(`${position}|${workKey(entry)}`, String(hours), hours);
      if (kind === 'partHours') partValues()[position] = 1;
      else if (kind === 'generalHours') stored.general[position] = 1;
    } else if (kind === 'partAmount') {
      const cells = partValues();
      if (!(position in cells)) cells[position] = amount;
    } else if (kind === 'generalAmount') {
      if (!(position in stored.general)) stored.general[position] = amount;
    } else {
      const index = positionOf(`A|${workKey(entry)}`, stored.amounts, () => ({ cost: entryCostCategory(entry, layout), section: entry.workCategory.trim(), label: entry.workType.trim(), amounts: {} }));
      const cells = stored.amounts[index - 1]!.amounts;
      if (!(position in cells)) cells[position] = amount;
    }
    (entry.part.trim() !== '' ? partVotes : projectVotes).vote(String(position), entry.activity.trim().toUpperCase(), entry.activity.trim());
  }
  for (const [key, hours] of hoursVotes.winners()) {
    const cut = key.indexOf('|');
    stored.works[indexes.get(`W|${key.slice(cut + 1)}`)! - 1]!.hours[Number(key.slice(0, cut))] = hours;
  }
  for (const [key, name] of partVotes.winners()) stored.activities[Number(key)] = name;
  for (const [key, name] of projectVotes.winners()) stored.projectActivities[Number(key)] = name;
  markKept(stored, rows, layout);
  return stored;
}

/** The rows the layout gives (every column mapped, every part accepted, the general row at the project level), activity blank. Two rows of one key are both left out. */
export function expandStoredLayout(stored: StoredLayout, project: string, folder: string, collided: Set<string>, layout: EstimateLayout): EstimateEntry[] {
  const byKey = new Map<string, EstimateEntry>();
  const add = (entry: EstimateEntry): void => {
    const key = entryKey(entry);
    if (byKey.has(key)) collided.add(key); else byKey.set(key, entry);
  };
  const base = { project, sourceFile: folder, folder };
  stored.columns.forEach((column, at) => {
    const position = at + 1;
    const head = { ...base, category: column.category, type: column.type };
    const works = (part: string): void => {
      for (const work of stored.works) {
        const hours = work.hours[position] ?? 0;
        if (hours !== 0) add(newEntry({ ...head, part, workCategory: work.category, workType: work.type, hours, rate: work.rate, cost: layout.costs.hours }));
      }
    };
    if (column.kind === 'hoursPerPart') {
      for (const part of stored.parts) if ((part.values[position] ?? 0) !== 0) works(part.number);
      if ((stored.general[position] ?? 0) !== 0) works('');
    } else if (column.kind === 'genericHours') {
      if (stored.works.reduce((sum, work) => sum + (work.hours[position] ?? 0), 0) !== 0) works('');
    } else if (column.kind === 'amount') {
      const cost = columnCostCategory(column.category, layout);
      for (const part of stored.parts) if ((part.values[position] ?? 0) !== 0) add(newEntry({ ...head, part: part.number, value: part.values[position]!, cost }));
      if ((stored.general[position] ?? 0) !== 0) add(newEntry({ ...head, value: stored.general[position]!, cost }));
    }
    for (const row of stored.amounts) {
      const amount = row.amounts[position] ?? 0;
      if (amount !== 0) add(newEntry({ ...head, workCategory: row.section, workType: row.label, value: amount, cost: row.cost }));
    }
  });
  return [...byKey].filter(([key]) => !collided.has(key)).map(([, entry]) => entry);
}

/** The kept keys: a row the layout does not give exactly, a row it gives that the folder has not. */
function markKept(stored: StoredLayout, rows: readonly EstimateEntry[], layout: EstimateLayout): void {
  if (rows.length === 0) return;
  const collided = new Set<string>();
  const expected = new Map(expandStoredLayout(stored, rows[0]!.project, rows[0]!.folder, collided, layout).map((entry) => [entryKey(entry), entry]));
  for (const key of collided) stored.kept.add(key);
  const seen = new Set<string>();
  for (const entry of rows) {
    const key = entryKey(entry);
    seen.add(key);
    if (stored.kept.has(key)) continue;
    const given = expected.get(key);
    if (!given || rowDiffers(stored, entry, given, layout)) stored.kept.add(key);
  }
  for (const key of expected.keys()) if (!seen.has(key)) stored.kept.add(key);
}

/** True when a row of the folder is not what the layout gives: hours, rate, value, cost category, or another activity than most rows of its column on the same side. */
function rowDiffers(stored: StoredLayout, entry: EstimateEntry, given: EstimateEntry, layout: EstimateLayout): boolean {
  if (entriesDiffer(entry, { ...given, activity: entry.activity }, layout)) return true;
  const wanted = columnKey(entry.category.trim(), entry.type.trim());
  const position = stored.columns.findIndex((column) => columnKey(column.category, column.type) === wanted) + 1;
  const side = entry.part.trim() !== '' ? stored.activities : stored.projectActivities;
  return !(position in side) || !same(side[position]!, entry.activity);
}

export const isGeneratedName = (type: string, prefix: string): boolean => type.trim().toLowerCase().startsWith(prefix.toLowerCase());

/** The content of the layout: column n at file column n, the parts at rows 1..n, the general row after them, then the work rows and the amount rows. */
export function storedContent(stored: StoredLayout, folder: string, setup: EstimateSetup): EstimateContent {
  const content = emptyContent(folder, setup.say('EST_STORED_SHEET'));
  content.storedFolder = folder;
  content.columns = stored.columns.map((column, at) => ({ index: at + 1, category: column.category, type: column.type, kind: column.kind, generated: isGeneratedName(column.type, setup.generatedPrefix) }));
  let row = 0;
  content.partRows = stored.parts.map((part) => ({ label: part.number, row: ++row, values: { ...part.values } }));
  if (Object.keys(stored.general).length > 0) content.generalRows = [{ label: setup.say('EST_STORED_GENERAL'), row: ++row, values: { ...stored.general }, info: '' }];
  content.workRows = stored.works.map((work) => ({ category: work.category, type: work.type, rate: work.rate, row: ++row, hours: { ...work.hours } }));
  content.amountRows = stored.amounts.map((amount) => ({ cost: amount.cost, section: amount.section, label: amount.label, row: ++row, amounts: { ...amount.amounts } }));
  content.keptKeys = [...stored.kept];
  return content;
}

/** The id of the active type named `wanted`: a project step first when `projectStep`, else another type first; '' when none. */
function idNamed(catalog: TypeCatalog, wanted: string, projectStep: boolean): string {
  let fallback = '';
  for (const [id, name] of catalog.names) {
    if (!same(name, wanted)) continue;
    if (catalog.projectLevel.has(id) === projectStep) return id;
    if (fallback === '') fallback = id;
  }
  return fallback;
}

export type MappingSource = 'imported' | 'saved' | '';
export interface StoredProposals { mappings: Mappings; sources: Record<string, MappingSource>; unknown: string[] }

/**
 * The mapping of each column: the active type named like the activity of its rows on parts; a column without part
 * rows goes to its saved rule when that rule gives its rows back, else to the type named like their activity.
 */
export function storedProposals(content: EstimateContent, stored: StoredLayout, catalog: TypeCatalog, saved: Readonly<Record<string, string>>, say: Say): StoredProposals {
  const result: StoredProposals = { mappings: {}, sources: {}, unknown: [] };
  for (const column of content.columns) {
    const key = columnKey(column.category, column.type);
    const partActivity = stored.activities[column.index] ?? '';
    const projectActivity = stored.projectActivities[column.index] ?? '';
    let id = '';
    let source: MappingSource = '';
    if (partActivity !== '') {
      id = idNamed(catalog, partActivity, false);
      if (id !== '') source = 'imported';
    } else if (projectActivity !== '') {
      id = saved[key] ?? '';
      if (id !== '' && (!catalog.names.has(id) || (catalog.projectLevel.has(id) && !same(catalog.names.get(id)!, projectActivity)))) id = '';
      if (id !== '') source = 'saved';
      else {
        id = idNamed(catalog, projectActivity, true);
        if (id !== '') source = 'imported';
      }
    }
    result.mappings[key] = id;
    result.sources[key] = source;
    if (id === '') result.unknown.push(`${columnLabel(column.category, column.type)} (${partActivity || projectActivity || say('EST_NO_ACTIVITY_TYPE')})`);
    else if (projectActivity !== '' && !catalog.projectLevel.has(id)) {
      // The project step of the rows without part: the one named like their activity, else no activity when they carry the mapped type.
      const step = idNamed(catalog, projectActivity, true);
      const preset = step !== '' && catalog.projectLevel.has(step) ? catalog.names.get(step)! : same(projectActivity, catalog.names.get(id)!) ? NO_ACTIVITY : '';
      if (preset !== '') content.projectSteps[key] = preset;
    }
  }
  return result;
}

export interface RebuiltEstimate { content: EstimateContent; mappings: Mappings; sources: Record<string, MappingSource>; keptRows: number }
export type RebuildResult = { ok: true; estimate: RebuiltEstimate } | { ok: false; problem: string };

/**
 * R-IMP-53: the content of a folder of a project, its mappings and their sources. A dry run of the plan with the
 * preselected answers keeps whatever it would still add, replace or remove: a row is never removed because it
 * could not be rebuilt.
 */
export function rebuildEstimate(
  project: string, folder: string, rows: readonly EstimateEntry[], catalog: TypeCatalog, saved: Readonly<Record<string, string>>, world: PlanWorld, setup: EstimateSetup,
): RebuildResult {
  const { say } = setup;
  if (rows.length === 0) return { ok: false, problem: say('EST_STORED_NO_ROW', { folder: folder.trim(), project: project.trim() }) };
  const folderName = rows[0]!.folder;
  const stored = buildStoredLayout(rows, setup.layout);
  const content = storedContent(stored, folderName, setup);
  if (content.columns.length === 0) return { ok: false, problem: say('EST_STORED_NO_COLUMN', { folder: folderName.trim(), project: project.trim() }) };
  const { mappings, sources, unknown } = storedProposals(content, stored, catalog, saved, say);
  content.rebuiltMappings = { ...mappings };
  const choices = new EstimateChoices();
  for (const row of content.generalRows) choices.setRowLevel(row.row, true, '');
  for (const [key, step] of Object.entries(content.projectSteps)) choices.projectTypes.set(key, step);
  const plan = new EstimatePlan({ content, project, mappings, catalog, targetFolder: content.fileName, mode: 'reimport', choices, world, setup });
  const kept = new Set(content.keptKeys);
  for (const row of [...plan.rowsToAdd, ...plan.rowsToReplace, ...plan.rowsToRemove]) kept.add(entryKey(row));
  content.keptKeys = [...kept];
  content.windowNotes.push(say('EST_STORED_OPENED', { folder: folderName.trim(), project: project.trim(), count: rows.length }), say('EST_STORED_UNMAPPED'), say('EST_STORED_SCOPE'));
  const keptColumns: string[] = [];
  let keptRows = 0;
  for (const row of rows) {
    if (!kept.has(entryKey(row))) continue;
    keptRows += 1;
    const label = columnLabel(row.category.trim(), row.type.trim());
    if (!keptColumns.includes(label)) keptColumns.push(label);
  }
  if (keptRows > 0) content.warnings.push(keptWarning(keptRows, keptColumns, say));
  if (unknown.length > 0) content.warnings.push(say('EST_STORED_UNKNOWN_TYPES', { count: unknown.length, names: unknown.join('; ') }));
  return { ok: true, estimate: { content, mappings, sources, keptRows } };
}

/** The rows kept as they are, and the columns they are in. */
export const keptWarning = (rows: number, columns: readonly string[], say: Say): string =>
  (rows <= 0 ? '' : `${say('EST_STORED_KEPT', { count: rows })}${columns.length > 0 ? say('EST_STORED_KEPT_COLUMNS', { names: columns.join('; ') }) : ''}.`);

/** The folder opened again and imported without a row to write. */
export function unchangedText(folder: string, changed: readonly string[], catalogChanged: boolean, say: Say): string {
  const name = folder.trim();
  const text = changed.length > 0 ? say('EST_STORED_UNCHANGED_COLUMNS', { folder: name, names: changed.join('; ') })
    : say(catalogChanged ? 'EST_STORED_UNCHANGED_ROWS' : 'EST_STORED_UNCHANGED', { folder: name });
  return catalogChanged ? `${text} ${say('EST_STORED_CATALOG_KEPT')}` : text;
}
