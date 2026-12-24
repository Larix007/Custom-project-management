// Mass Update (R-SMX-68..75): what a selection of cells designates, the plan
// of the writes for the fields ticked, and what is counted for the
// confirmation. Pure: the caller reads the records and words the texts.
import type { IsoDate } from '../util/dates';
import { clean, isBlank } from '../util/text';
import type { MassFamily, MassField } from './options';

export type MassCellKind = 'row' | 'fixed' | 'item' | 'subItem' | 'total';

/** One selected cell, as the view read it. */
export interface MassCell {
  rowId: string;
  kind: MassCellKind;
  /** What tells two cells of the same record apart from two records: the row, or the row and the column. */
  key: string;
  /** The record of the cell: the line for a row or a fixed cell, the item, the sub-item; "" when there is none. */
  id: string;
  hidden: boolean;
}

export type MassSelection =
  | { ok: true; family: MassFamily; records: MassCell[]; hiddenRows: number; empty: number }
  | { ok: false; code: 'NOTHING' | 'ALL_HIDDEN' | 'MIXED' | 'ROOT_ROWS' | 'NO_ID' | 'NO_SUB_ITEM'; hiddenRows: number; empty: number; kinds?: MassFamily[] };

const FAMILY: Record<MassCellKind, MassFamily | null> = { row: 'line', fixed: 'line', item: 'item', subItem: 'subItem', total: null };

/**
 * R-SMX-68, R-SMX-69: the family of a selection and its records, each once.
 * Hidden rows do not count; a whole row or a fixed cell is the line of the
 * row; an item cell without item is a record that may be created; an empty
 * sub-item cell is ignored and counted; the total column is ignored.
 */
export function resolveSelection(cells: readonly MassCell[], rootSheet: boolean): MassSelection {
  const hiddenRows = new Set<string>();
  const families = new Set<MassFamily>();
  const seen = new Set<string>();
  const records: MassCell[] = [];
  const emptyKeys = new Set<string>();
  let missingId = false;
  for (const cell of cells) {
    const family = FAMILY[cell.kind];
    if (!family) continue;
    if (cell.hidden) {
      hiddenRows.add(cell.rowId);
      continue;
    }
    families.add(family);
    const key = `${family}|${cell.key.toLowerCase()}`;
    if (family === 'line' && cell.id === '') missingId = true;
    if (cell.id === '' && family !== 'line') emptyKeys.add(key);
    if (seen.has(key) || (family === 'subItem' && cell.id === '')) continue;
    seen.add(key);
    records.push(cell);
  }
  const base = { hiddenRows: hiddenRows.size, empty: emptyKeys.size };
  if (families.size === 0) return { ok: false, code: hiddenRows.size > 0 ? 'ALL_HIDDEN' : 'NOTHING', ...base };
  if (families.size > 1) return { ok: false, code: 'MIXED', kinds: Array.from(families), ...base };
  const family = Array.from(families)[0]!;
  if (family === 'line' && rootSheet) return { ok: false, code: 'ROOT_ROWS', ...base };
  if (family === 'line' && missingId) return { ok: false, code: 'NO_ID', ...base };
  if (family === 'subItem' && records.length === 0) return { ok: false, code: 'NO_SUB_ITEM', ...base };
  return { ok: true, family, records, ...base };
}

export const APPEND_RULE = '__________';

/** R-SMX-72: the new text, the date of the day, then - under a rule - the comment already there. */
export function appendText(text: string, old: unknown, today: IsoDate): string {
  const head = `${clean(text)}\n${today}`;
  return isBlank(old) ? head : `${head}\n${APPEND_RULE}\n${String(old)}`;
}

/** R-SMX-73: two blanks, two numbers of the same whole value, two dates of the same day, two texts alike but for edge blanks. */
export function sameMassValue(a: unknown, b: unknown): boolean {
  if (isBlank(a) && isBlank(b)) return true;
  if (isBlank(a) || isBlank(b)) return false;
  if (typeof a === 'number' && typeof b === 'number') return Math.floor(a) === Math.floor(b);
  return clean(a) === clean(b);
}

/** A field ticked, with the value already checked. */
export interface MassEntry {
  field: MassField;
  value: unknown;
  append: boolean;
}

/** A record of the selection, as the workspace holds it now. */
export interface MassRecord {
  label: string;
  exists: boolean;
  /** The value held for each ticked field, in the order of the entries. */
  held: unknown[];
  closed: boolean;
  /** Open sub-items a closing would close with it (for a record to create: the checklist of its type). */
  openSubItems: number;
  /** Why the record cannot be created; "" when it can. */
  createProblem: string;
  parentClosed?: boolean;
  parentId?: string;
}

export interface MassStep {
  record: number;
  create: boolean;
  writes: boolean[];
  values: unknown[];
}

export interface MassCounts {
  records: number;
  fields: number;
  writes: number;
  unchanged: number;
  created: number;
  refused: number;
  skipped: number;
  closed: number;
  subItemsClosed: number;
  reopened: number;
  parentsReopened: number;
  tooLong: number;
}

export interface MassRefusal {
  label: string;
  code: 'NOT_CREATED' | 'TOO_LONG';
  reason: string;
}

export interface MassPlan {
  steps: MassStep[];
  counts: MassCounts;
  refusals: MassRefusal[];
}

export interface PlanRules {
  isClosing(status: unknown): boolean;
  /** Longest text a comment may hold; none: no limit. */
  maxText?: number;
}

/** R-SMX-73, R-SMX-74: what would be written, record by record, and what it closes and reopens. */
export function buildPlan(
  family: MassFamily, entries: readonly MassEntry[], records: readonly MassRecord[], createMissing: boolean, today: IsoDate, rules: PlanRules,
): MassPlan {
  const counts: MassCounts = {
    records: 0, fields: entries.length, writes: 0, unchanged: 0, created: 0, refused: 0, skipped: 0, closed: 0, subItemsClosed: 0, reopened: 0,
    parentsReopened: 0, tooLong: 0,
  };
  const steps: MassStep[] = [];
  const refusals: MassRefusal[] = [];
  const parents = new Set<string>();
  // A line is neither closed nor reopened by its fields (Smx_MassPlan.CountClosing: activities and tasks only).
  const statusAt = family === 'line' ? -1 : entries.findIndex((entry) => entry.field.kind === 'status');
  const dateAt = family === 'line' ? -1 : entries.findIndex((entry) => entry.field.kind === 'date');
  const closing = statusAt >= 0 && rules.isClosing(entries[statusAt]!.value);

  records.forEach((record, index) => {
    if (!record.exists) {
      if (!createMissing) {
        counts.skipped += 1;
        return;
      }
      if (record.createProblem !== '') {
        counts.refused += 1;
        refusals.push({ label: record.label, code: 'NOT_CREATED', reason: record.createProblem });
        return;
      }
    }
    const values = entries.map((entry, at) => (entry.append ? appendText(String(entry.value ?? ''), record.exists ? record.held[at] : '', today) : entry.value));
    const long = entries.find((entry, at) => entry.field.kind === 'comment' && rules.maxText !== undefined && String(values[at] ?? '').length > rules.maxText);
    if (long) {
      counts.tooLong += 1;
      refusals.push({ label: record.label, code: 'TOO_LONG', reason: long.field.caption });
      return;
    }
    // A blank is not written on a record that is created; a value already held is left alone.
    const writes = values.map((value, at) => (record.exists ? !sameMassValue(record.held[at], value) : !isBlank(value)));
    const datedNow = dateAt >= 0 && writes[dateAt]! && !isBlank(values[dateAt]);
    // A closing status already held is written again after a new date, so that the date does not reopen the record.
    if (record.exists && closing && datedNow && !writes[statusAt]) writes[statusAt] = true;
    const written = writes.filter(Boolean).length;
    counts.unchanged += record.exists ? writes.length - written : 0;
    if (written === 0 && record.exists) return;
    counts.writes += written;
    counts.records += 1;
    if (!record.exists) counts.created += 1;
    steps.push({ record: index + 1, create: !record.exists, writes, values });

    const closes = closing && writes[statusAt]!;
    if (closes && !record.closed) {
      counts.closed += 1;
      counts.subItemsClosed += record.openSubItems;
    }
    if (record.closed && datedNow && !closing) counts.reopened += 1;
    // A sub-item that gets a date, or a status that does not close, reopens its closed parent (once per parent).
    const opens = family === 'subItem' && !closing && (datedNow || (statusAt >= 0 && writes[statusAt]!));
    if (opens && record.parentClosed && record.parentId) parents.add(record.parentId.toLowerCase());
  });
  counts.parentsReopened = parents.size;
  return { steps, counts, refusals };
}

/** One line of the details of the confirmation: a sentence (key) and the counts it words, each with the noun it counts. */
export interface MassDetail { key: string; counts: Record<string, { noun: string; count: number }> }

/**
 * R-SMX-74 (Smx_MassPlan.ConfirmDetails): what the plan closes and reopens, said by family - items closed
 * with their open sub-items, sub-items closed alone, the parents their sub-items reopen; never for a line.
 */
export function closingDetails(family: MassFamily, counts: MassCounts): MassDetail[] {
  const out: MassDetail[] = [];
  if (family === 'line') return out;
  if (counts.closed > 0) {
    out.push(family === 'item'
      ? { key: 'matrix.mass.closing.item', counts: { closed: { noun: 'item', count: counts.closed }, subItems: { noun: 'openSubItem', count: counts.subItemsClosed } } }
      : { key: 'matrix.mass.closing.subItem', counts: { closed: { noun: 'subItem', count: counts.closed } } });
  }
  if (counts.reopened > 0) out.push({ key: 'matrix.mass.reopened', counts: { closed: { noun: family === 'item' ? 'closedItem' : 'closedSubItem', count: counts.reopened } } });
  if (family === 'subItem' && counts.parentsReopened > 0) out.push({ key: 'matrix.mass.parents', counts: { count: { noun: '', count: counts.parentsReopened } } });
  return out;
}
