// The context menu and the action bar of a pivot view, declared (Tracker
// Bmx_Menu, Bud_Ribbon; F-BUD-46, R-BUD-94, R-BUD-95, C-BUD-52, C-BUD-53):
// the same list of actions feeds both; an action that cannot run stays in
// the list, greyed, with the reason — never hidden. Pure: the facts of the
// cell are given, the interface words the labels and the reasons.
import type { ColumnKind } from './columns';
import type { ScenarioNature } from './options';
import type { LockCode, PivotRole } from './pivot-cells';

export type PivotAction =
  /** The entry form on the cell (Edit Month…, F-BUD-14). */
  | 'editEntry'
  /** A new entry (Add Entry). */
  | 'addEntry'
  /** Every direct entry of the line (Delete Line…, F-BUD-16). */
  | 'deleteLine'
  /** The work item of the line (Open Activity…, F-BUD-25). */
  | 'openItem'
  /** What the cell adds up (Activities of this cell…, R-BUD-46). */
  | 'listCell'
  /** The journal of the corrections of the month (F-BUD-21). */
  | 'corrections'
  /** The record of the line and of the project (Edit PN Level…, Edit Project…, F-BUD-47). */
  | 'openLine' | 'openProject'
  /** Every entry of the project, read-only (Budget Entries…, F-BUD-44). */
  | 'entries'
  | 'filters' | 'expandAll' | 'collapseAll';

export type MenuReason = LockCode | 'noCell' | 'noItem' | 'noLine' | 'noEntryLine' | 'notTyped' | 'noMonth' | 'nothingFolded' | 'allFolded';

export interface MenuRow {
  action: PivotAction;
  enabled: boolean;
  reason?: MenuReason;
  /** A separator comes before this row. */
  group?: boolean;
}

export interface MenuFacts {
  /** No cell under the pointer (the action bar with nothing selected). */
  cell: boolean;
  role: PivotRole | null;
  nature: ScenarioNature | null;
  column: ColumnKind | 'label' | null;
  readOnly: boolean;
  converted: boolean;
  filtered: boolean;
  /** The work items the row holds. */
  items: number;
  /** The row sits under a line (a record of the level the tree shows). */
  hasLine: boolean;
  /** The row holds direct entries of a typed scenario. */
  directEntries: number;
  /** The view has a journal of corrections. */
  journal: boolean;
  folded: number;
  foldable: number;
}

const row = (action: PivotAction, reason?: MenuReason, group = false): MenuRow => ({ action, enabled: reason === undefined, ...(reason ? { reason } : {}), ...(group ? { group } : {}) });

/** The first reason a writing action cannot run: read-only, then the conversion lock (R-BUD-74: the writing entries are greyed). */
const writeLock = (facts: MenuFacts): MenuReason | undefined => (facts.readOnly ? 'readOnly' : facts.converted ? 'converted' : undefined);

/**
 * F-BUD-46, R-BUD-94: the rows of the menu of a cell, in order: the gestures
 * of the cell, what opens from it, the view. Every row is there whatever the
 * cell; `reason` says why a row is greyed.
 */
export function menuRows(facts: MenuFacts): MenuRow[] {
  const typed = facts.nature === 'actual' || facts.nature === 'plain';
  const lock = writeLock(facts);
  const onCell: MenuReason | undefined = !facts.cell || facts.role === null ? 'noCell' : undefined;
  const edit: MenuReason | undefined = onCell ?? lock
    ?? (facts.role === 'structure' ? 'structure' : facts.role !== 'direct' ? 'consolidation' : !typed ? 'notTyped' : facts.column !== 'month' ? 'noMonth' : undefined);
  const deleteLine: MenuReason | undefined = onCell ?? lock ?? (facts.role !== 'direct' || !typed || facts.directEntries === 0 ? 'noEntryLine' : undefined);
  const list: MenuReason | undefined = onCell ?? (facts.role === 'structure' || facts.column === 'label' || facts.column === null ? 'noCell' : undefined);
  const journal: MenuReason | undefined = onCell ?? (facts.nature !== 'actual' || facts.role !== 'direct' ? 'notTyped' : facts.column !== 'month' ? 'noMonth' : undefined);
  const rows: MenuRow[] = [
    row('editEntry', edit),
    // R-BUD-73: under a filter by work item an amount of the typed scenario can still be added on a line shown.
    row('addEntry', lock),
    row('deleteLine', deleteLine),
    row('openItem', onCell ?? (facts.items === 0 ? 'noItem' : undefined), true),
    row('listCell', list),
  ];
  if (facts.journal) rows.push(row('corrections', journal));
  rows.push(
    row('openLine', onCell ?? (facts.hasLine ? undefined : 'noLine'), true),
    row('openProject'),
    row('entries'),
    row('filters', undefined, true),
    row('expandAll', facts.folded === 0 ? 'nothingFolded' : undefined),
    row('collapseAll', facts.foldable === 0 || facts.folded >= facts.foldable ? 'allFolded' : undefined),
  );
  return rows;
}

/** C-BUD-52: the actions of the bar above the grid, in order (a subset of the menu: what is done often). */
export const BAR_ACTIONS: readonly PivotAction[] = ['addEntry', 'editEntry', 'deleteLine', 'listCell'];

export const barRows = (facts: MenuFacts): MenuRow[] => menuRows(facts).filter((item) => BAR_ACTIONS.includes(item.action)).sort((a, b) => BAR_ACTIONS.indexOf(a.action) - BAR_ACTIONS.indexOf(b.action));
