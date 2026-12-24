// The menus of a matrix as data (R-SMX-85..90): which entries a header or a
// cell offers, which are greyed and why. The view turns the rows into the
// lines of a menu and runs the gesture each one names. Pure.

export type HeaderKind = 'fixed' | 'type' | 'sub' | 'total';

export type HeaderAction =
  | 'hideColumn' | 'chooseColumns' | 'addItem' | 'addSubItem' | 'changeStage' | 'changeColor' | 'hideStage' | 'showStage' | 'showAllStages';

export type MenuReason = 'readOnly' | 'selectRow' | 'rowHasItem' | 'rowLacksItem' | 'noStage';

export interface MenuRow<A extends string = string> {
  action: A;
  enabled: boolean;
  reason?: MenuReason;
  /** A line is drawn above the entry: a new group. */
  group?: boolean;
  /** What the entry is about (the stage a "show" brings back). */
  arg?: string;
}

export interface HeaderFacts {
  kind: HeaderKind;
  /** A key column of the sheet: never hidden. */
  isKey: boolean;
  /** The type of the column belongs to a stage. */
  hasStage: boolean;
  hiddenStages: readonly string[];
  /** The rows of the sheet are root records (a project): an item is added by its form, not for several lines at once. */
  rootSheet: boolean;
  /** R-SMX-89: the row the user was on, and whether it holds the item of the column. */
  rowKnown: boolean;
  rowHasItem: boolean;
  readOnly: boolean;
}

/** R-SMX-88: what greys an entry of a header menu; undefined when it can run. */
export function headerReason(action: HeaderAction, facts: HeaderFacts): MenuReason | undefined {
  const writes = action !== 'chooseColumns' && action !== 'hideColumn' && action !== 'hideStage' && action !== 'showStage' && action !== 'showAllStages';
  if (writes && facts.readOnly) return 'readOnly';
  switch (action) {
    case 'addSubItem': return facts.rowKnown && facts.rowHasItem ? undefined : 'rowLacksItem';
    // On a sheet of lines the items are added for several lines at once; on a sheet of roots, for the row the user was on.
    case 'addItem': return !facts.rootSheet ? undefined : !facts.rowKnown ? 'selectRow' : facts.rowHasItem ? 'rowHasItem' : undefined;
    case 'changeColor': return facts.kind === 'fixed' || facts.hasStage ? undefined : 'noStage';
    case 'hideStage': return facts.hasStage ? undefined : 'noStage';
    default: return undefined;
  }
}

/** R-SMX-88: the entries of the menu of a header, in order; the total column has none. */
export function headerMenuRows(facts: HeaderFacts): MenuRow<HeaderAction>[] {
  if (facts.kind === 'total') return [];
  const rows: MenuRow<HeaderAction>[] = [];
  const add = (action: HeaderAction, group = false, arg?: string): void => {
    const reason = headerReason(action, facts);
    rows.push({ action, enabled: reason === undefined, ...(reason ? { reason } : {}), ...(group ? { group } : {}), ...(arg !== undefined ? { arg } : {}) });
  };
  if (facts.kind === 'fixed' && !facts.isKey) add('hideColumn');
  add('chooseColumns');
  if (facts.kind !== 'fixed') {
    add('addItem', true);
    add('addSubItem');
    add('changeStage');
  }
  add('changeColor', true);
  if (facts.kind !== 'fixed') add('hideStage', true);
  facts.hiddenStages.forEach((stage, index) => add('showStage', facts.kind === 'fixed' && index === 0, stage));
  if (facts.hiddenStages.length > 0) add('showAllStages');
  return rows;
}

export type CellKind = 'fixed' | 'item' | 'sub' | 'total';

export type CellAction = 'openItem' | 'createItem' | 'closeItem' | 'openSubItem' | 'addSubItem' | 'openLine' | 'delete' | 'massUpdate';

export interface CellFacts {
  kind: CellKind;
  hasItem: boolean;
  hasSubItem: boolean;
  readOnly: boolean;
  /** The item of the cell is not closed yet: it can be closed from the menu (F-SCH-10). */
  itemOpen?: boolean;
}

/** R-SMX-85, R-SMX-86: the entries of the menu of a cell that the matrix itself brings; the quick ones are shown only when they can run. */
export function cellMenuRows(facts: CellFacts): MenuRow<CellAction>[] {
  const rows: MenuRow<CellAction>[] = [];
  const add = (action: CellAction, enabled: boolean, reason?: MenuReason, group = false): void => {
    rows.push({ action, enabled, ...(enabled || !reason ? {} : { reason }), ...(group ? { group } : {}) });
  };
  const write = !facts.readOnly;
  if (facts.kind === 'item') {
    if (facts.hasItem) add('openItem', true);
    else if (write) add('createItem', true);
    // F-SCH-10 (Sch_Activities.CloseActivity): offered on an open item only; a closed one has nothing to close.
    if (facts.hasItem && facts.itemOpen && write) add('closeItem', true);
  }
  if (facts.kind === 'sub') {
    if (facts.hasSubItem) add('openSubItem', true);
    else if (write && facts.hasItem) add('addSubItem', true);
    if (facts.hasItem) add('openItem', true);
  }
  add('openLine', true);
  if (facts.kind !== 'total') add('delete', write, 'readOnly', true);
  add('massUpdate', write, 'readOnly', facts.kind === 'total');
  return rows;
}

export type OpenAction = 'editSubItem' | 'addSubItem' | 'needsItem' | 'editItem' | 'newItem' | 'totalNote' | 'openLine' | 'readOnly';

/** R-SMX-90: what a double click (or the "open" key) does on a cell. */
export function openAction(facts: CellFacts): OpenAction {
  if (facts.kind === 'total') return 'totalNote';
  if (facts.kind === 'fixed') return 'openLine';
  if (facts.kind === 'sub') {
    if (facts.hasSubItem) return 'editSubItem';
    if (!facts.hasItem) return 'needsItem';
    return facts.readOnly ? 'readOnly' : 'addSubItem';
  }
  if (facts.hasItem) return 'editItem';
  return facts.readOnly ? 'readOnly' : 'newItem';
}
