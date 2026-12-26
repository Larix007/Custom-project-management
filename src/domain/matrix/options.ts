// What a configuration pack says of its matrix views (`pack.features.matrix`,
// architecture § 4): the sheets (which level gives the rows), the catalogue of
// fixed columns any entity may own, their families, the modes a cell is read
// in, the colours of states and deadlines, the fields changed in bulk. The
// engine names no entity, no field, no status and no label: all of it is here
// and can be changed in the application. Tracker inventory 03 (R-SMX-01,
// R-SMX-06..08, R-SMX-26, R-SMX-35, R-SMX-37, C-SMX-01..03).

import type { MatrixSettingKeys } from './settings';

export const MATRIX_FEATURE = 'matrix';

/** A computed column: a derivation registered under `name`, with the parameters the pack gives it. */
export interface DerivedSpec {
  name: string;
  [param: string]: unknown;
}

/** A fixed column of the catalogue (C-SMX-01). */
export interface FixedColumn {
  /** Stable code: what a saved view and the layout store ("PN", "T.STAT"). */
  code: string;
  header: string;
  family: string;
  /** The entity that owns the value and its field: the cell is edited THERE (R-SMX-52). */
  entity?: string;
  field?: string;
  /**
   * The field of the first line of a sourcing role (R-SMX-51): read and written on that line. With `entity`
   * and `field`, the line's `role.field` is a reference and the value is the field of the record it points to;
   * `pick` then makes an entry choose another record for the role instead of changing that record (R-SMX-54).
   */
  role?: { role: string; field: string; pick?: boolean };
  derived?: DerivedSpec;
  /** False: shown, never typed here; the message says where (R-SMX-51). Default: the field decides. */
  editable?: boolean;
  /** Where a read-only value is edited: the key of a message of the pack. */
  editedIn?: string;
  /** R-SMX-52: a blank entry is refused, naming the values accepted (a closed list the forms never leave empty). */
  required?: boolean;
  /**
   * R-SMX-54: the text typed NAMES a record of `entity` by its `field` (a number: case, spaces and a lost
   * leading zero aside); it is stored in the spelling registered there, and refused when no record answers.
   */
  names?: { entity: string; field: string };
  width?: number;
}

/** A sheet: one matrix (R-SMX-01). */
export interface MatrixSheet {
  id: string;
  /** The level whose lines are the rows. */
  level: string;
  /** How each owning entity is reached from the row: a chain of reference fields ("" is the row itself). */
  owners: Record<string, string>;
  /** Families (or codes) of the catalogue this sheet offers, and the codes it never does (R-SMX-07). */
  families: string[];
  codes?: string[];
  except?: string[];
  /** Columns always shown, first, in catalogue order (R-SMX-06). */
  keys: string[];
  /** The columns of the delivered layout (R-SMX-08). */
  defaults: string[];
  /** Fields a row needs to be listed, and the fields that make it unique: the first wins (R-SMX-02). */
  requires?: string[];
  uniqueBy?: string[];
  /** The status field of the row's entity: a closed row without any line under it is left out (R-SMX-03). */
  statusField?: string;
  statusList?: string;
  /** "all": every root record by default; "project": the lines of the project shown. */
  scope?: 'all' | 'project';
  /** R-SMX-86: commands of `menu` the cells of this sheet never offer (Smx_MenuSpec: an entry of the project sheet only, or of the line sheet only). */
  menuExcept?: string[];
}

export interface MatrixFamily {
  key: string;
  /** The name of the band over its columns, and in the column chooser (R-SMX-37). */
  label: string;
  caption?: string;
  color?: string;
  rank?: number;
}

export type ModeKind = 'end' | 'deadline' | 'text' | 'lead' | 'amount';

/** A way of reading the cells (R-SMX-26): one is served at a time, sub-item columns may be added to it. */
export interface MatrixMode {
  key: string;
  label: string;
  /** How the information line names the mode when it says more than the button (R-SMX-26: "Next Deadline date"). */
  infoLabel?: string;
  kind: ModeKind;
  /** The item field shown by a "text" or "amount" mode, by the part it plays (`comments`) or by its key. */
  field?: string;
  /** Higher wins when several modes are asked for at once (R-SMX-26). */
  priority: number;
  /** Never served with the sub-item columns (R-SMX-26: Next Deadline). */
  withoutSubItems?: boolean;
  /** The deadline colours do not apply (R-SMX-35: Lead Time, Forecasted Cost). */
  noDeadlineColors?: boolean;
  /** Shows a total column at the end of the row (R-SMX-12). */
  total?: string;
  /** A line of information shown with the mode (C-SMX-53: what its colours mean). */
  legend?: string;
}

/** The colours of a state (R-SMX-35). */
export interface StateLook {
  background?: string;
  color?: string;
  italic?: boolean;
  bold?: boolean;
}

export type StateKey = 'done' | 'cancelled' | 'missing' | 'noText' | 'late' | 'soon' | 'default' | 'total' | 'converted' | 'locked';

export type MassFamily = 'line' | 'item' | 'subItem';
export type MassKind = 'list' | 'text' | 'date' | 'comment' | 'status' | 'lead';

/** A field the Mass Update dialog offers for a family (C-SMX-67). */
export interface MassField {
  code: string;
  caption: string;
  field: string;
  kind: MassKind;
  /** A list or a status cannot be emptied when required (R-SMX-71). */
  required?: boolean;
}

export interface MatrixOptions {
  sheets: MatrixSheet[];
  columns: FixedColumn[];
  families: MatrixFamily[];
  /** The colour of a header whose family or stage gives none (C-SMX-27). */
  defaultColor: string;
  modes: MatrixMode[];
  /** Days after today a deadline is "soon" in the matrix (C-SMX-44: 14). */
  soonDays: number;
  looks: Partial<Record<StateKey, StateLook>>;
  mass: Partial<Record<MassFamily, MassField[]>>;
  /** R-SMX-73: the longest text Mass Update leaves in a comment (the contract of an exported cell); none: no limit. */
  massMaxText?: number;
  /** Sub-item columns before the column of their type (R-SMX-11). */
  subItemsFirst: boolean;
  /**
   * R-SMX-09: which types have a column - 'met': those at least one item of the sheet has, whatever the project shown (the first
   * item of another type comes by the batch creation or by its form); 'all' (the default): every active type of the level too, so
   * that typing in an empty column creates its first item.
   */
  typeColumns: 'met' | 'all';
  /** R-SMX-57: pairs of dates of a record that stay in order (the first never after the second), checked at the end of a gesture. */
  orders: DateOrder[];
  /** R-SMX-86: ids of the commands of other features the menu of a cell offers ('-' separates groups): dependencies, plan from the selected date, baselines. */
  menu: string[];
  /** The settings a view starts from and the colours a user gave the families (C-DAT-03..11, C-DAT-20..26). */
  defaultsFrom?: MatrixSettingKeys;
  /** What the batch creation offers beyond the dates (R-SCH-126). */
  batch?: BatchOptions;
}

/**
 * R-SCH-126: an amount the new items of a batch may share - a field of the item - and where its currency is
 * read: a field of the root record of each line. Lines in several currencies cannot share one amount.
 */
export interface BatchOptions {
  amount?: { field: string; caption?: string; currencyField?: string };
}

export interface DateOrder {
  entity: string;
  start: string;
  end: string;
}

export const DEFAULT_LOOKS: Record<StateKey, StateLook> = {
  done: { background: '#C0E6F5', color: '#153D64' },
  cancelled: { background: '#D9D9D9', color: '#595959' },
  missing: { background: '#FAEABE', color: '#BE5014' },
  noText: { color: '#595959', italic: true },
  late: { background: '#FFCDCE', color: '#9E0000' },
  soon: { background: '#FFFFCC', color: '#706D00' },
  default: { color: '#595959', italic: true },
  total: { background: '#D9D9D9', bold: true },
  // C-SMX-52: an amount shown converted; an amount that is not typed here (closed item, manual spread).
  converted: { background: '#FFF2CC', italic: true },
  locked: { background: '#D9D9D9', color: '#595959', italic: true },
};

export const DEFAULT_MODES: MatrixMode[] = [{ key: 'dates', label: 'Dates', kind: 'end', priority: 0 }];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** The options as the engine reads them: what the pack (or the workspace) says, completed by the defaults. Undefined without a sheet. */
export function readMatrixOptions(raw: unknown): MatrixOptions | undefined {
  if (!isObject(raw)) return undefined;
  const sheets = list<MatrixSheet>(raw.sheets).filter((sheet) => isObject(sheet) && typeof sheet.id === 'string' && typeof sheet.level === 'string')
    .map((sheet) => ({ ...sheet, owners: sheet.owners ?? {}, families: sheet.families ?? [], keys: sheet.keys ?? [], defaults: sheet.defaults ?? [] }));
  if (sheets.length === 0) return undefined;
  const modes = list<MatrixMode>(raw.modes).filter((mode) => isObject(mode) && typeof mode.key === 'string');
  return {
    sheets,
    columns: list<FixedColumn>(raw.columns).filter((column) => isObject(column) && typeof column.code === 'string'),
    families: list<MatrixFamily>(raw.families),
    defaultColor: typeof raw.defaultColor === 'string' ? raw.defaultColor : '#305496',
    modes: modes.length > 0 ? modes : DEFAULT_MODES,
    soonDays: typeof raw.soonDays === 'number' && raw.soonDays >= 0 ? raw.soonDays : 14,
    looks: { ...DEFAULT_LOOKS, ...(isObject(raw.looks) ? (raw.looks as Partial<Record<StateKey, StateLook>>) : {}) },
    mass: isObject(raw.mass) ? (raw.mass as MatrixOptions['mass']) : {},
    ...(typeof raw.massMaxText === 'number' && raw.massMaxText > 0 ? { massMaxText: raw.massMaxText } : {}),
    subItemsFirst: raw.subItemsFirst !== false,
    typeColumns: raw.typeColumns === 'met' ? 'met' : 'all',
    orders: Array.isArray(raw.orders) ? (raw.orders as DateOrder[]) : [],
    menu: Array.isArray(raw.menu) ? raw.menu.filter((entry): entry is string => typeof entry === 'string' && entry !== '') : [],
    ...(isObject(raw.defaultsFrom) ? { defaultsFrom: raw.defaultsFrom as MatrixSettingKeys } : {}),
    ...(isObject(raw.batch) ? { batch: raw.batch as BatchOptions } : {}),
  };
}

/** R-SMX-86: the commands the cells of a sheet offer; a group left empty keeps no separator (the menu drops them). */
export const sheetMenu = (options: MatrixOptions, sheet: MatrixSheet): string[] => options.menu.filter((id) => !(sheet.menuExcept ?? []).includes(id));

export function sheetOf(options: MatrixOptions, id: unknown): MatrixSheet | undefined {
  return options.sheets.find((sheet) => sheet.id === id) ?? (id === undefined ? options.sheets[0] : undefined);
}

/** The words a cell shows instead of a value; the engine gives them through i18n, the pack words them (R-SMX-18, R-SMX-20). */
export interface MatrixWords {
  done: string;
  cancelled: string;
  missing: string;
  noText: string;
  noStage: string;
  allClosed: string;
  /** The head of a sub-item column ("Task"). */
  subItem: string;
  /** R-SMX-22: shown for a cost no rate converts ("no rate ({codes})"); R-SMX-24: the note under a total ("(no rate: {codes})"). */
  noRate?: string;
  noRateCount?: string;
}

export const PLAIN_WORDS: MatrixWords = {
  done: 'Completed', cancelled: 'Cancelled', missing: 'Missing', noText: '(no comment)', noStage: '(no stage)', allClosed: 'All steps closed', subItem: 'Task',
};
