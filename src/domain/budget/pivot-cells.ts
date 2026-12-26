// What a cell of a pivot view takes (Tracker Bmx_Edit.HandleChange,
// HandleCell, HandlePaste, HandleDoubleClick; R-BUD-69, R-BUD-76..78): the
// rule that says whether an amount can be typed there — and, when it cannot,
// WHY, by a code the interface words (the pack keeps its exact messages) —,
// the analysis of the cells a gesture changes before anything is written,
// and where a double click on a cell leads. Pure: every fact is given.
import type { MonthKey } from '../util/dates';
import { isAmountChange, type TypedAmount } from './actuals';
import type { ColumnKind } from './columns';
import type { ScenarioNature } from './options';
import type { MonthState } from './periods';
import type { RowRole } from './tree';

/** The role of a row of the view: those of the tree, plus the block of totals (R-BUD-70). */
export type PivotRole = RowRole | 'grouped';

/** Why a cell takes no amount. */
export type LockCode =
  /** The workspace is read-only. */
  | 'readOnly'
  /** The amounts are shown converted to another currency (R-BUD-74). */
  | 'converted'
  /** The view is filtered by work item: only an amount of the typed scenario on a line shown is entered (R-BUD-73). */
  | 'filtered'
  /** A label of group: it holds no amount. */
  | 'structure'
  /** A row that adds up the rows below it, a total, a row of the block of totals. */
  | 'consolidation'
  /** The computed scenario: a row that adds up, a column of several months, the part without a date. */
  | 'computedRollup' | 'computedColumn' | 'computedNotDated'
  /** The snapshot scenario is typed on its open revision only. */
  | 'snapshot'
  /** "Before" / "After": what falls outside the months shown. */
  | 'outside'
  | 'notDated'
  /** A column of several months takes no amount of a scenario typed one month at a time (R-BUD-19). */
  | 'severalMonths'
  /** Another level already holds the amount of this slot (R-BUD-07, R-BUD-69). */
  | 'heldElsewhere'
  /** A line of the computed scenario that holds no work item: nothing to change there. */
  | 'computedNoItem'
  /** The line of an adjustment (a total typed): changed by its own gesture (R-BUD-47, R-BUD-53). */
  | 'adjustment';

export interface CellFacts {
  role: PivotRole;
  /** The nature of the scenario of the row; null on a label. */
  nature: ScenarioNature | null;
  column: ColumnKind;
  readOnly: boolean;
  converted: boolean;
  /** A filter by work item is on. */
  filtered: boolean;
  /** Another level holds the slot of this row and month. */
  heldElsewhere: boolean;
}

export type CellRule =
  /** An amount is typed here: written to the ledger. */
  | { mode: 'write' }
  /** A month of the computed scenario: typed, it edits its work item (R-BUD-43). */
  | { mode: 'computed' }
  | { mode: 'locked'; code: LockCode };

const locked = (code: LockCode): CellRule => ({ mode: 'locked', code });

/**
 * R-BUD-69, R-BUD-76: what a cell takes, in the order of the original: the
 * conversion lock, the filter lock, the rows that add up, the scenario that
 * is not typed, the columns that hold no month, the slot another level holds.
 * What depends on the amount typed (a month to come takes a deletion, a
 * closed month asks for a reason, a cell of several entries) is decided when
 * the gesture is analysed (analyseTyped).
 */
export function cellRule(facts: CellFacts): CellRule {
  if (facts.readOnly) return locked('readOnly');
  if (facts.role === 'structure') return locked('structure');
  if (facts.converted) return locked('converted');
  if (facts.role === 'grouped' || facts.role === 'total') return locked(facts.filtered ? 'filtered' : 'consolidation');
  if (facts.nature === 'computed') {
    if (facts.filtered) return locked('filtered');
    if (facts.role === 'rollup') return locked('computedRollup');
    if (facts.column === 'month') return { mode: 'computed' };
    return locked(facts.column === 'notDated' ? 'computedNotDated' : facts.column === 'before' || facts.column === 'after' ? 'outside' : 'computedColumn');
  }
  if (facts.filtered && (facts.nature !== 'actual' || facts.role !== 'direct')) return locked('filtered');
  if (facts.role === 'rollup') return locked('consolidation');
  if (facts.nature === 'snapshot') return locked('snapshot');
  if (facts.column === 'before' || facts.column === 'after') return locked('outside');
  if (facts.column === 'notDated') return locked('notDated');
  if (facts.column !== 'month') return locked('severalMonths');
  if (facts.heldElsewhere) return locked('heldElsewhere');
  return { mode: 'write' };
}

/** One cell of a typed scenario a gesture reaches, with what it holds and what arrives. */
export interface TypedCell {
  rowKey: string;
  month: MonthKey;
  /** The scenario is typed one month at a time (the actuals). */
  oneMonth: boolean;
  stored: TypedAmount;
  typed: TypedAmount;
  state: MonthState;
  /** How many entries the cell holds. */
  entries: number;
}

export type TypedAnalysis<C extends TypedCell> =
  /** The whole gesture is refused, nothing written. */
  | { kind: 'refused'; code: 'severalMonths' | 'future' | 'split'; cell?: C }
  | { kind: 'ready'; changed: C[]; /** The closed months the gesture changes: ONE reason for them all (R-BUD-25). */ closed: MonthKey[] };

/**
 * R-BUD-77 (Bmx_Edit.HandlePaste): the cells of a one-month scenario a gesture
 * REALLY changes, checked before anything is written: more than one month →
 * refused whole (R-BUD-19); a month to come takes nothing new (a deletion
 * passes, R-BUD-22); a cell that holds several entries is changed through the
 * form (R-BUD-17); the closed months ask for one reason. The cells of the
 * other typed scenarios are changed as they come.
 */
export function analyseTyped<C extends TypedCell>(cells: readonly C[]): TypedAnalysis<C> {
  const changed = cells.filter((cell) => isAmountChange(cell.stored, cell.typed));
  const oneMonth = changed.filter((cell) => cell.oneMonth);
  if (new Set(oneMonth.map((cell) => cell.month)).size > 1) return { kind: 'refused', code: 'severalMonths' };
  const future = oneMonth.find((cell) => cell.state === 'future' && cell.typed !== null);
  if (future) return { kind: 'refused', code: 'future', cell: future };
  const split = oneMonth.find((cell) => cell.entries > 1);
  if (split) return { kind: 'refused', code: 'split', cell: split };
  const closed = [...new Set(oneMonth.filter((cell) => cell.state === 'closed').map((cell) => cell.month))].sort();
  return { kind: 'ready', changed, closed };
}

/** A reason of the report of a gesture with the number of cells it concerns. */
export interface SkipGroup { code: string; count: number; reason: string }

/**
 * R-BUD-77 (Bmx_Text.PasteReport): the families the report counts the cells
 * left out by, in the order it says them: the total of the computed scenario, its rows, the snapshot,
 * a column of several months, a row or a slot that takes nothing, outside the
 * entry area, a line under open orders, the rules of the ledger.
 */
export const REPORT_ORDER: readonly string[] = ['total', 'computed', 'snapshot', 'severalMonths', 'locked', 'outside', 'underOrder', 'rules'];

const REPORT_FAMILY: Record<string, string> = {
  computed: 'computed', computedRollup: 'computed', computedColumn: 'computed', computedNotDated: 'computed', computedNoItem: 'computed',
  snapshot: 'snapshot', severalMonths: 'severalMonths',
  heldElsewhere: 'locked', structure: 'locked', consolidation: 'locked', adjustment: 'locked',
  outside: 'outside', notDated: 'outside',
};

/** The family of the report a code of lock falls in; a code of its own otherwise (read-only, converted, filtered…). */
export const reportFamily = (code: string): string => REPORT_FAMILY[code] ?? code;

/** R-BUD-77: the cells left out of a gesture, grouped by family in the order of the report (the others after, in the order met); the reason kept is the first met. */
export function skipGroups(skipped: readonly { code: string; reason: string }[]): SkipGroup[] {
  const groups = new Map<string, SkipGroup>();
  for (const { code, reason } of skipped) {
    const family = reportFamily(code);
    const group = groups.get(family);
    if (group) group.count += 1;
    else groups.set(family, { code: family, count: 1, reason });
  }
  const rank = (code: string): number => { const index = REPORT_ORDER.indexOf(code); return index < 0 ? REPORT_ORDER.length : index; };
  return [...groups.values()].map((group, index) => ({ group, index })).sort((a, b) => rank(a.group.code) - rank(b.group.code) || a.index - b.index).map(({ group }) => group);
}

export interface ReportWords {
  /** "{count} cell(s) updated." */
  updated: string;
  /** "Cells skipped:" */
  skipped: string;
  /** "- {count} {reason}" — the line of a reason; a pack words a code its own way through `line`. */
  line: string;
}

export const REPORT_WORDS: ReportWords = { updated: '{count} cell(s) updated.', skipped: 'Cells skipped:', line: '- {count}: {reason}' };

/**
 * R-BUD-77 (Bmx_Text.PasteReport): "N cell(s) updated." then, when cells were
 * left out, "Cells skipped:" and one line per reason with its count. `lineOf`
 * gives the pack's own line for a code ("- 2 in a yearly column: …").
 */
export function skipReport(written: number, groups: readonly SkipGroup[], words: ReportWords = REPORT_WORDS, lineOf?: (group: SkipGroup) => string | undefined): string {
  const lines = [words.updated.replace('{count}', String(written))];
  if (groups.length === 0) return lines[0]!;
  lines.push(words.skipped);
  for (const group of groups) lines.push(lineOf?.(group) ?? words.line.replace('{count}', String(group.count)).replace('{reason}', group.reason));
  return lines.join('\n');
}

/** Where a double click (or "open") on a cell leads. */
export type OpenAction =
  /** A message: the reason of the lock. */
  | { kind: 'message'; code: LockCode }
  /** The work item of the line (its form). */
  | { kind: 'item' }
  /** The list of what the cell adds up (R-BUD-46). */
  | { kind: 'list' }
  /** The entry form on the cell: the entry it holds, a choice among several, or a new one (F-BUD-14). */
  | { kind: 'entry' };

export interface OpenFacts extends CellFacts {
  /** The work items the line of a computed row holds. */
  items: number;
}

/**
 * R-BUD-78 (Bmx_Edit.HandleDoubleClick): in order: the block of totals says
 * its message; a cell of the computed scenario opens its work item, or the
 * list of what it adds up; the snapshot says how it is typed; the conversion
 * lock; a row that adds up; the columns outside the period; a column of
 * several months; a month of a line of the typed scenario opens the entry form.
 */
export function openAction(facts: OpenFacts): OpenAction {
  if (facts.role === 'structure') return { kind: 'message', code: 'structure' };
  if (facts.role === 'grouped') return { kind: 'message', code: 'consolidation' };
  if (facts.nature === 'computed') return facts.role === 'direct' && facts.items === 1 ? { kind: 'item' } : { kind: 'list' };
  if (facts.nature === 'snapshot') return { kind: 'message', code: 'snapshot' };
  if (facts.converted) return { kind: 'message', code: 'converted' };
  if (facts.role === 'total' || facts.role === 'rollup') return { kind: 'message', code: 'consolidation' };
  if (facts.column === 'before' || facts.column === 'after') return { kind: 'message', code: 'outside' };
  if (facts.column === 'notDated') return { kind: 'message', code: 'notDated' };
  if (facts.column !== 'month') return { kind: 'message', code: 'severalMonths' };
  if (facts.readOnly) return { kind: 'message', code: 'readOnly' };
  return { kind: 'entry' };
}
