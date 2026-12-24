// The first sections of the variance report (R-VAR-06, R-VAR-12..20, C-VAR-20..25, C-VAR-30, C-VAR-31):
// the table of the lines, the cost indicators, the commitments and the changes
// of the budget. Each builder turns measures already computed into rows; every
// word comes from the texts of the engine or of the pack through `Words`.
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import type { AlertLimits, MonthRow } from './alerts';
import { approvedChanges, availableBudget, changesWording, eacSpentShare, leftToCommit, spentShare, vacShare, type BudgetChanges, type IndicatorLevel } from './cost';
import type { EarnedValue } from './earned';
import type { SlotTotals } from './entries';
import { estimateToComplete, ITEM_LEVEL, LINE_LEVEL, varianceAtCompletion, type VarLine } from './lines';
import { measureDef, sectionColumns, type SectionId, type VarianceOptions } from './options';
import { openCommitments, type Commitments } from './orders';
import type { ReportCell, ReportColumn, ReportRow, ReportSection } from './report';

/** How the report names things: the texts, the amounts and the months as the reader sees them, the labels of the records. */
export interface Words {
  say(key: string, params?: Record<string, unknown>): string;
  money(cents: Cents): string;
  month(month: MonthKey): string;
  /** The name of a value of a level of the tree: a line, a work item, a value of a dimension. */
  value(level: string, value: string): string;
  /** The name of a value of the level dimension (indicators, earned value). */
  levelValue(value: string): string;
}

/** Everything the sections show, computed. */
export interface ReportData {
  title: string;
  project: { id: string; label: string };
  currency: string;
  /** The pack keeps versions of the baseline; false: the baseline is what the ledger holds. */
  hasVersions: boolean;
  /** The version of reference; 0: none. */
  version: number;
  showTotal: boolean;
  totals: SlotTotals;
  lines: VarLine[];
  indicators: IndicatorLevel[];
  /** R-VAR-05: the actuals of cancelled items, added to the estimate. */
  cancelledActuals: Cents;
  /** null: the orders cannot be read (or the pack has none). */
  /** The pack has purchase orders (their tables may still not read: `commitments` is then null). */
  hasOrders: boolean;
  commitments: Commitments | null;
  changes: BudgetChanges;
  earned: EarnedValue | null;
  /** The progress is entered on the items (a pack option), not estimated from time. */
  enteredProgress: boolean;
  months: MonthRow[];
  undated: SlotTotals | null;
  limits: AlertLimits;
  /** The current month: later months are not judged. */
  currentMonth: MonthKey;
  events: ReadonlyMap<MonthKey, { count: number; note: string }>;
  /** R-VAR-47: the items left out for want of a rate, already worded; '' when none. */
  noRate: string;
}

export const hasBaseline = (data: Pick<ReportData, 'hasVersions' | 'version'>): boolean => !data.hasVersions || data.version !== 0;

export function columnsOf(options: VarianceOptions, section: SectionId, words: Words): ReportColumn[] {
  return sectionColumns(options, section).map((id) => ({ id, title: words.say(`variance.col.${section}.${id}`), ...measureDef(options, section, id) }));
}

export function sectionOf(options: VarianceOptions, id: SectionId, words: Words, rows: ReportRow[], notes: string[]): ReportSection {
  return { id, title: words.say(`variance.section.${id}`), labelTitle: words.say(`variance.col.${id}.label`), columns: columnsOf(options, id, words), rows, notes };
}

const amounts = (totals: SlotTotals): Record<string, ReportCell> => ({
  bac: { value: totals.baseline }, eac: { value: totals.forecast }, ac: { value: totals.actual },
  vac: { value: varianceAtCompletion(totals.baseline, totals.forecast) }, etc: { value: estimateToComplete(totals.forecast, totals.actual) },
});

function lineLabel(line: VarLine, words: Words, options: VarianceOptions): string {
  const value = line.path[line.path.length - 1] ?? '';
  if (line.kind === 'own') return words.say('variance.row.own');
  if (line.kind === 'rest') return words.say('variance.row.rest');
  if (line.kind === 'adjustment') {
    const by = options.tree.adjustment?.by;
    return by && value !== '' ? words.say('variance.row.adjustment', { name: words.value(by, value) }) : words.say('variance.row.adjustments');
  }
  if (line.level === LINE_LEVEL && value === '') return words.say('variance.row.noLine');
  return words.value(line.level, value);
}

/** R-VAR-06, R-VAR-12, R-VAR-13, C-VAR-20..23: the table of the lines: the optional total of the project first, then the tree. */
export function linesSection(data: ReportData, options: VarianceOptions, words: Words): ReportSection {
  const rows: ReportRow[] = [];
  if (data.showTotal) {
    rows.push({ key: '#total', kind: 'total', label: words.say('variance.row.total'), depth: 0, bold: true, cells: amounts(data.totals), targets: [{ kind: 'project', id: data.project.id }] });
  }
  for (const line of data.lines) {
    const value = line.path[line.path.length - 1] ?? '';
    const target = line.kind === 'own' || line.kind === 'rest' || line.kind === 'adjustment' || value === '' ? undefined
      : line.level === LINE_LEVEL ? { kind: 'line', id: value } : line.level === ITEM_LEVEL ? { kind: 'item', id: value } : undefined;
    rows.push({
      key: line.key, kind: line.kind, label: lineLabel(line, words, options), depth: line.depth,
      bold: line.kind === 'group' || line.kind === 'adjustment', italic: line.kind === 'own' || line.kind === 'rest', cells: amounts(line),
      targets: target ? [target] : undefined,
    });
  }
  return sectionOf(options, 'lines', words, rows, []);
}

const levelLabel = (key: string, words: Words): string => (key === '' ? words.say('variance.row.project') : words.levelValue(key));

/** R-VAR-14, R-VAR-15, C-VAR-24, C-VAR-25: the cost indicators by level, and the notes that explain the signs and the estimate. */
export function indicatorsSection(data: ReportData, options: VarianceOptions, words: Words): ReportSection {
  const rows = data.indicators.map((level): ReportRow => ({
    key: `level:${level.key}`, kind: 'level', label: levelLabel(level.key, words), depth: 0, bold: level.key === '',
    cells: { spent: { value: spentShare(level) }, eacSpent: { value: eacSpentShare(level) }, vacPct: { value: vacShare(level) } },
  }));
  const notes = [words.say('variance.note.sign'), words.say('variance.note.eac', { amount: words.money(data.cancelledActuals) })];
  if (!hasBaseline(data)) notes.push(words.say('variance.note.noBaseline'));
  return sectionOf(options, 'indicators', words, rows, notes);
}

/** R-VAR-17: the open orders left out, the first ones named, the others counted. */
export function excludedText(names: readonly string[], max: number, words: Words): string {
  const shown = names.slice(0, max).join(', ');
  return names.length > max ? `${shown}${words.say('variance.note.more', { count: names.length - max })}` : shown;
}

function changesText(changes: BudgetChanges, words: Words): string {
  const wording = changesWording(changes);
  if (wording === 'none') return words.say('variance.how.changes.none');
  return words.say(`variance.how.changes.${wording}`, { version: changes.referenceVersion, revisions: words.say('variance.revisions', { count: changes.revisions }) });
}

/** R-VAR-17..20, C-VAR-30, C-VAR-31: the open commitments, what is left of the budget, and how the budget changed. */
export function commitmentsSection(data: ReportData, options: VarianceOptions, words: Words): ReportSection | null {
  const readable = data.commitments !== null;
  const hasBac = hasBaseline(data);
  const open = openCommitments(data.commitments?.rows ?? [], words.say('variance.order.unnamed'));
  const row = (id: string, amount: Cents | null, how: string): ReportRow => ({
    key: id, kind: 'measure', label: words.say(`variance.row.${id}`), depth: 0,
    cells: { amount: { value: amount, ...measureDef(options, 'commitments', id) }, how: { value: how } },
  });
  const all: Record<string, () => ReportRow> = {
    open: () => row('open', readable ? open.total : null, readable ? words.say('variance.how.open', { currency: data.currency }) : words.say('variance.how.noOrders')),
    available: () => row('available', readable && hasBac ? availableBudget(data.totals.baseline, data.totals.actual, open.total) : null,
      words.say(readable && !hasBac ? 'variance.how.availableNoBaseline' : 'variance.how.available')),
    leftToCommit: () => row('leftToCommit', readable ? leftToCommit(data.totals.forecast, data.totals.actual, open.total) : null, words.say('variance.how.leftToCommit')),
    original: () => row('original', data.changes.originalBudget,
      data.changes.originalVersion > 0 ? words.say('variance.how.original', { version: data.changes.originalVersion }) : words.say('variance.how.noOriginal')),
    changes: () => row('changes', approvedChanges(data.changes, data.totals.baseline), changesText(data.changes, words)),
  };
  // A pack without orders has no commitment to show; one that keeps no version of its baseline has no budget change.
  const shown = options.commitmentRows.filter((id) => (id === 'original' || id === 'changes' ? data.hasVersions : data.hasOrders));
  if (shown.length === 0) return null;
  const rows = shown.map((id) => all[id]!());
  const notes = open.excluded.length > 0
    ? [words.say('variance.note.excluded', { currency: data.currency, list: excludedText(open.excluded, options.caps.excludedOrders, words) })] : [];
  return sectionOf(options, 'commitments', words, rows, notes);
}
