// The one-off repairs a workbook of the former application may still need, replayed on its rows when it is taken
// over (R-IMP-94; Set_Repair.ReplayV1Migrations): a file that went through the last rebuild of the former
// application needs none of them - each is silent when it has nothing to do, and writes only blanks or what it
// can prove. Data of the pack: the engine names no table, no column and no value.
import { normalizeCode } from '../util/text';
import { parseNumber } from '../util/numbers';

/** Blank cells of a column receive a value (Set_Repair.FillBlanks); with `ifRecord`, only when that record exists. */
export interface FillRepair {
  kind: 'fill';
  id: string;
  entity: string;
  field: string;
  value: unknown;
  ifRecord?: { entity: string; id: string };
}

/**
 * A number the file copied from a referenced record lost its leading zero (a spreadsheet read it as a number): the
 * copy follows its record again here by itself; the natural keys that cite the row follow (v1 B-193). A key that
 * also names a healthy row of the same scope is left as it is (ambiguous).
 */
export interface LostZerosRepair {
  kind: 'lostZeros';
  id: string;
  /** The record that holds the number as typed. */
  target: { entity: string; field: string };
  /** The rows that copy it: the copy read from the file, the link that names the target, the copy that scopes the key. */
  holders: { entity: string; copy: string; link: string; scope: string; healthy?: boolean }[];
  /** The fields that keep a key `SCOPE|NUMBER[|...]`. */
  keys: { entity: string; field: string }[];
}

/**
 * Columns of a row that became lines of another table (v1 B-095): a row that says something on a side and has no
 * line yet gets the line of that side, in `currency.value`.
 */
export interface SideLinesRepair extends SideColumns {
  kind: 'sideLines';
  id: string;
}

/**
 * The same columns read back from the lines: every row with a line shows, on each side, its first line of the role
 * (an amount only when the line counts in `currency.value`); a row without any line keeps its cells.
 */
export interface SideColumnsRepair extends SideColumns {
  kind: 'sideColumns';
  id: string;
}

export interface SideColumns {
  entity: string;
  lines: { entity: string; parent: string; role: string; currency?: { field: string; value: string } };
  sides: {
    role: string;
    /** Line field -> column of the row. */
    fields: Record<string, string>;
    /** The line fields that are amounts in `currency.value`. */
    amounts?: string[];
    /** The link of the line found by its number when the row gives no id: line field, column of the row, field of the target. */
    byNumber?: { field: string; column: string; targetField: string };
  }[];
}

/** R-IMP-94 (Set_Catalog.SeedActivityTypes, SeedRoles): the delivered rows a table of the file lacks are added to it. */
export interface DeliverRepair {
  kind: 'deliver'; id: string; entity: string;
  /** V-247: a delivered row is left out when another row already bears its value of this field (case and spaces aside). */
  uniqueName?: string;
  /** Fields of a delivered row left blank when it is added (its links in the chain: `chain` writes them). */
  without?: string[];
}

/** B-203 (Set_Catalog.ChainPredecessors): once per file, every row with a blank `field` follows the row above it in `order`. */
export interface ChainRepair {
  kind: 'chain'; id: string; entity: string; field: string; order: string;
  /** The flag of a row that runs beside the row above it: it takes the same predecessors. */
  parallel?: string;
  /** The setting that says it was done: a file that holds it set is left alone; it is set once the chain is written. */
  flag?: string;
}

/** B-244 (Set_Catalog.SeparateTiedOrders): if two rows share their order, the table is renumbered step, 2 x step... in the order shown. */
export interface RenumberRepair { kind: 'renumber'; id: string; entity: string; field: string; step: number }

export type WorkbookRepair = FillRepair | LostZerosRepair | SideLinesRepair | SideColumnsRepair | DeliverRepair | ChainRepair | RenumberRepair;

/** Set_Rules.OrderPositions: the positions sorted by value, what is not a number last, ties kept in their order. */
export function orderPositions(orders: readonly unknown[]): number[] {
  const keys = orders.map((order) => parseNumber(order) ?? Number.POSITIVE_INFINITY);
  return keys.map((_key, index) => index).sort((a, b) => (keys[a]! === keys[b]! ? a - b : keys[a]! < keys[b]! ? -1 : 1));
}

/** Set_Rules.HasTiedOrders: two rows carry the same number. */
export function hasTiedOrders(orders: readonly unknown[]): boolean {
  const seen = new Set<number>();
  for (const order of orders) {
    const number = parseNumber(order);
    if (number === null) continue;
    if (seen.has(number)) return true;
    seen.add(number);
  }
  return false;
}

/**
 * Set_Rules.ChainedPredecessors: the codes in catalogue order; the first has no predecessor, a parallel one gets
 * those of the row above, any other follows every member of the group above it.
 */
export function chainedPredecessors(codes: readonly string[], parallels: readonly boolean[] = []): string[][] {
  const result: string[][] = [];
  let members: string[] = [];
  let predecessors: string[] = [];
  codes.forEach((raw, index) => {
    const code = raw.trim();
    if (index > 0 && parallels[index] === true) {
      result.push([...predecessors]);
      if (code.length > 0) members.push(code);
    } else {
      predecessors = members;
      result.push([...predecessors]);
      members = code.length > 0 ? [code] : [];
    }
  });
  return result;
}

const DIGITS = /^\d+$/;

/** Dom_Text.IsLostLeadingZero: `stored` is `full` without its leading zeros ("332417130" for "0332417130"). */
export function isLostLeadingZero(stored: string, full: string): boolean {
  const [was, now] = [stored.trim(), full.trim()];
  if (was.length === 0 || !now.startsWith('0') || !DIGITS.test(was)) return false;
  return was === now.replace(/^0+/, '');
}

export const KEY_SEPARATOR = '|';

/** Set_Rules.TransitionKey: both halves as codes (upper case, without spaces). */
export const scopedKey = (scope: unknown, number: unknown): string => `${normalizeCode(scope)}${KEY_SEPARATOR}${normalizeCode(number)}`;

/**
 * Set_Rules.RepointKeyPrefix: a key that cites a repaired row (the key itself, or a longer key that starts with
 * it) moved onto its new key; any other key comes back unchanged. `moved`: old key -> new one.
 */
export function repointKeyPrefix(stored: string, moved: ReadonlyMap<string, string>): string {
  if (moved.size === 0) return stored;
  const normalized = normalizeCode(stored);
  const segments = normalized.split(KEY_SEPARATOR);
  if (segments.length < 2) return stored;
  const prefix = `${segments[0]}${KEY_SEPARATOR}${segments[1]}`;
  const target = moved.get(prefix);
  return target === undefined ? stored : target + normalized.slice(prefix.length);
}
