// The reading rules of an estimate laid out as a cross table (parts down,
// activity columns across, a work table and amount tables under it). Every
// label, word and tolerance comes from the layout a pack declares: nothing
// here knows a particular file. Port of the Tracker's Dom_EceRules
// (R-IMP-27..32, R-IMP-44, C-IMP-14..22).
import { normalizeCode } from '../util/text';
import { cellText, isEmptyCell, normalizeLabel, type SourceCell } from './cells';

export interface EstimateLayout {
  /** C-IMP-14: the labels that locate the tables; nothing sits at a fixed position. */
  markers: { parts: string; headerScanRows: number; topHeaders: string[]; partsEnd: string; workStart: string; comments: string[] };
  /** C-IMP-15: the categories that fix the kind of a column; any other category is hours per part. */
  amountCategories: Record<string, string>;
  attributeCategories: string[];
  genericCategories: string[];
  /** C-IMP-16: a formula that calls one of these is a compilation of the file, never read. */
  totalFunctions: string[];
  /** C-IMP-17: what ends the work table (a label that starts with a prefix, the word alone or followed by a space, an exact label). */
  workEnd: { prefixes: string[]; words: string[]; exact: string[] };
  /** C-IMP-17: the labels that open an amount table, with the cost category of its rows. */
  sections: Record<string, string>;
  /** C-IMP-18: the words of a row that names no part. */
  generalWords: string[];
  endPunctuation: string;
  /** C-IMP-19: the cost categories; `amounts` cost their value, `hours` costs hours x rate, the rest costs nothing. */
  costs: { hours: string; nothing: string; amounts: string[] };
  /** C-IMP-20: the totals of the file, by label. */
  fileTotals: Record<string, string>;
  /** C-IMP-21: a gap up to this amount between the file and what was imported is not reported. */
  totalTolerance: number;
  /** C-IMP-22: two numbers closer than this are the same. */
  sameTolerance: number;
}

export type ColumnKind = 'amount' | 'attribute' | 'genericHours' | 'hoursPerPart';
export type DataCell = { kind: 'empty' | 'text' | 'total' | 'error' } | { kind: 'number'; number: number };
export type ImportMode = 'new' | 'reimport' | 'ask';

const has = (labels: readonly string[], label: string): boolean => labels.some((known) => normalizeLabel(known) === label);
const pick = (labels: Readonly<Record<string, string>>, label: string): string => Object.entries(labels).find(([known]) => normalizeLabel(known) === label)?.[1] ?? '';
const sameText = (a: unknown, b: string): boolean => cellText(a as SourceCell).toLowerCase() === b.toLowerCase();

/** A number, or a number typed as text. */
export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(value.trim())) return null;
  return Number(value.trim());
}

/** R-IMP-27: the kind of a column follows its category, not its position. */
export function columnKind(category: string, layout: EstimateLayout): ColumnKind {
  const label = normalizeLabel(category);
  if (pick(layout.amountCategories, label) !== '') return 'amount';
  if (has(layout.attributeCategories, label)) return 'attribute';
  return has(layout.genericCategories, label) ? 'genericHours' : 'hoursPerPart';
}

/** R-IMP-27: a column is a category and a type, whatever their case and spaces. */
export const columnKey = (category: string, type: string): string => `${normalizeLabel(category)}|${normalizeLabel(type)}`;

/** R-IMP-44: the cost category of the rows of a column. */
export function columnCostCategory(category: string, layout: EstimateLayout): string {
  const amount = pick(layout.amountCategories, normalizeLabel(category));
  if (amount !== '') return amount;
  return columnKind(category, layout) === 'attribute' ? layout.costs.nothing : layout.costs.hours;
}

/** R-IMP-44: the cost category of a row; one written before the column existed is read from its work type and its column. */
export function rowCostCategory(own: unknown, category: unknown, workType: unknown, layout: EstimateLayout): string {
  const text = cellText(own as SourceCell);
  if (text !== '') return [layout.costs.hours, ...layout.costs.amounts, layout.costs.nothing].find((known) => known.toLowerCase() === text.toLowerCase()) ?? text;
  if (cellText(workType as SourceCell) !== '') return layout.costs.hours;
  const column = columnCostCategory(cellText(category as SourceCell), layout);
  return column === layout.costs.hours ? layout.costs.nothing : column;
}

export const isAmountCategory = (cost: unknown, layout: EstimateLayout): boolean => layout.costs.amounts.some((known) => sameText(cost, known));
export const countsInEstimate = (cost: unknown, layout: EstimateLayout): boolean => isAmountCategory(cost, layout) || sameText(cost, layout.costs.hours);

/** Hours x rate; 0 when one of them is not a number. */
export function workCost(hours: unknown, rate: unknown): number {
  const h = parseNumber(hours);
  const r = parseNumber(rate);
  return h === null || r === null ? 0 : h * r;
}

/** R-IMP-44: what a row costs: its hours x its rate, its amount, or nothing. */
export function rowCost(cost: unknown, hours: unknown, rate: unknown, amount: unknown, layout: EstimateLayout): number {
  if (isAmountCategory(cost, layout)) return parseNumber(amount) ?? 0;
  return sameText(cost, layout.costs.hours) ? workCost(hours, rate) : 0;
}

const withoutColons = (label: string): string => normalizeLabel(label).replace(/(\s*:)+$/, '').trim();

/** R-IMP-30: the cost category of the amount table a label opens; '' when it opens none. */
export const sectionCostCategory = (label: string, layout: EstimateLayout): string => pick(layout.sections, withoutColons(label));

/** R-IMP-29: the label that ends the rows of the work table. */
export function isWorkTableEnd(label: string, layout: EstimateLayout): boolean {
  const text = normalizeLabel(label);
  if (text === '') return false;
  const { prefixes, words, exact } = layout.workEnd;
  return prefixes.some((prefix) => text.startsWith(prefix)) || words.some((word) => text === word || text.startsWith(`${word} `)) || has(exact, text);
}

/** R-IMP-30: a label that may end an amount table: a total, an estimate, the next table. */
export function isAmountTableEnd(label: string, layout: EstimateLayout): boolean {
  const text = normalizeLabel(label);
  if (text === '') return false;
  const total = layout.workEnd.words.some((word) => ` ${text} `.includes(` ${word} `));
  return total || layout.workEnd.prefixes.some((prefix) => !prefix.endsWith(' ') && text.startsWith(prefix)) || sectionCostCategory(text, layout) !== '';
}

/** R-IMP-30: an "Estimate..." label that holds a typed amount is a row of the table, not its end. */
export function endsAmountTable(label: string, hasTypedAmount: boolean, layout: EstimateLayout): boolean {
  if (sectionCostCategory(label, layout) !== '') return true;
  if (!isAmountTableEnd(label, layout)) return false;
  const text = normalizeLabel(label);
  const estimate = layout.workEnd.prefixes.some((prefix) => !prefix.endsWith(' ') && text.startsWith(prefix));
  const total = layout.workEnd.words.some((word) => ` ${text} `.includes(` ${word} `));
  return estimate && !total ? !hasTypedAmount : true;
}

/** R-IMP-30, C-IMP-20: which total of the file a label names; '' for any other label. */
export const fileTotalKind = (label: string, layout: EstimateLayout): string => pick(layout.fileTotals, normalizeLabel(label));

/** R-IMP-47, C-IMP-21: a gap worth a warning between a total of the file and what was imported. */
export const totalsDiffer = (fileTotal: number, imported: number, layout: EstimateLayout): boolean => Math.abs(fileTotal - imported) > layout.totalTolerance;

/** R-IMP-38, C-IMP-22: two values of a row are the same: two numbers within the tolerance, else the same text. */
export function sameValue(first: unknown, second: unknown, layout: EstimateLayout): boolean {
  const a = parseNumber(first);
  const b = parseNumber(second);
  if (a !== null && b !== null) return Math.abs(a - b) < layout.sameTolerance;
  return cellText(first as SourceCell) === cellText(second as SourceCell);
}

/** R-IMP-28: a formula that totals other cells, whatever its case and spaces. */
export function isTotalFormula(formula: string, layout: EstimateLayout): boolean {
  const text = formula.trim().replace(/ /g, '').toUpperCase();
  return text.startsWith('=') && layout.totalFunctions.some((name) => text.includes(name.toUpperCase()));
}

/** R-IMP-28: what a data cell is read as: by its value, never from a total formula. */
export function classifyDataCell(raw: SourceCell, formula: string, layout: EstimateLayout): DataCell {
  if (isTotalFormula(formula, layout)) return { kind: 'total' };
  if (typeof raw === 'object' && raw !== null && 'error' in raw) return { kind: 'error' };
  if (isEmptyCell(raw)) return { kind: 'empty' };
  const number = typeof raw === 'object' && raw !== null && 'number' in raw ? raw.number : parseNumber(raw);
  return number === null ? { kind: 'text' } : { kind: 'number', number };
}

const wordCode = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** R-IMP-31: a row that names no part: nothing, a dash, or a general word (accents, final punctuation and a plural S aside). */
export function isGeneralLabel(label: string, layout: EstimateLayout): boolean {
  let text = normalizeLabel(label);
  while (text !== '' && layout.endPunctuation.includes(text[text.length - 1]!)) text = text.slice(0, -1).trim();
  if (text === '' || text === '-' || text === '--') return true;
  const code = wordCode(text.replace(/\./g, ''));
  const known = (word: string): boolean => word !== '' && layout.generalWords.includes(word);
  return known(code) || (code.length > 1 && code.endsWith('S') && known(code.slice(0, -1)));
}

/** R-IMP-32: a folder is the name of its file, whatever the case and the blanks. */
export const sameFolder = (first: string, second: string): boolean => normalizeCode(first) === normalizeCode(second);

/** R-IMP-32: a file whose folder has rows is compared with it; with other folders only, the user chooses; else a first import. */
export const importMode = (ownRows: number, otherFolders: number): ImportMode => (ownRows > 0 ? 'reimport' : otherFolders > 0 ? 'ask' : 'new');

/** A code starts a label when its characters open it, spaces of the label aside, and no letter nor digit follows. */
function startsLabel(label: string, code: string): boolean {
  let i = 0;
  let j = 0;
  while (i < label.length && j < code.length) {
    const char = label[i]!;
    if (char !== ' ') {
      if (char.toUpperCase() !== code[j]) return false;
      j += 1;
    }
    i += 1;
  }
  if (j < code.length) return false;
  return i >= label.length || !/[A-Za-z0-9]/.test(label[i]!);
}

/** R-IMP-35: the one known number that starts a label; the longest wins; none when two are as long. */
export function suggestByPrefix(label: string, numbers: readonly string[]): string {
  let best = '';
  let bestLength = 0;
  let bestCount = 0;
  for (const number of numbers) {
    const code = normalizeCode(number);
    if (code === '' || !startsLabel(label, code)) continue;
    if (code.length > bestLength) { bestLength = code.length; bestCount = 1; best = number; }
    else if (code.length === bestLength) bestCount += 1;
  }
  return bestCount === 1 ? best : '';
}

/** R-IMP-33: the name closest to a column: the same name first, else a name held in the other (three characters at least). */
export function suggestByName(name: string, names: readonly string[]): string | undefined {
  const wanted = normalizeLabel(name);
  if (wanted === '') return undefined;
  const same = names.find((known) => normalizeLabel(known) === wanted);
  if (same !== undefined) return same;
  return names.find((known) => {
    const other = normalizeLabel(known);
    return other.length >= 3 && wanted.length >= 3 && (other.includes(wanted) || wanted.includes(other));
  });
}
