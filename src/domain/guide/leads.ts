// The lead times of a project by type of item, and the anchor a start date is
// proposed on (port of Dom_GuideDates.GroupLeadTimes, LeadCell, StartAnchor,
// ProposedAnchor, StartCell, ActivitiesCell — R-CFG-43, C-CFG-45, C-CFG-46).

/** One open item of the project, as the page reads it. */
export interface LeadEntry {
  code: string;
  name: string;
  /** Its effective lead time in days; -1 when none can be read. */
  lead: number;
  /** The names of its predecessors. */
  after: string;
  /** True for an item of the root level (a project step). */
  root: boolean;
  /** Its forecast end date (ISO), empty when none. */
  date: string;
}

/** One row of the page: a type with the lead times of its open items. */
export interface LeadRow {
  code: string;
  name: string;
  cell: string;
  after: string;
  /** The one lead time of the type; -1 when mixed or none. */
  common: number;
  count: number;
  root: boolean;
  /** How many of the items are dated, and the date of the first one dated. */
  dated: number;
  date: string;
  min: number;
  max: number;
  none: boolean;
  /** How many of its items are not of the root level. */
  lines: number;
}

export interface LeadWords { none: string; mixed: string }
export const LEAD_WORDS: LeadWords = { none: '(none)', mixed: 'mixed' };

/** "90", "mixed (60-90)", "mixed (90, none)" or "(none)". */
export function leadCell(min: number, max: number, hasNone: boolean, words: LeadWords = LEAD_WORDS): string {
  if (min < 0) return words.none;
  if (min === max && !hasNone) return String(min);
  if (min === max) return `${words.mixed} (${min}, ${words.none.replace(/[()]/g, '')})`;
  return `${words.mixed} (${min}-${max})`;
}

/** One row per type, in the order of the items, the code compared without case. */
export function groupLeadTimes(entries: readonly LeadEntry[], words: LeadWords = LEAD_WORDS): LeadRow[] {
  const rows: LeadRow[] = [];
  const positions = new Map<string, number>();
  for (const entry of entries) {
    const code = entry.code.trim();
    const key = code.toUpperCase();
    if (!positions.has(key)) {
      positions.set(key, rows.length);
      rows.push({ code, name: entry.name.trim(), cell: '', after: entry.after.trim(), common: -1, count: 0, root: entry.root, dated: 0, date: '', min: -1, max: -1, none: false, lines: 0 });
    }
    const row = rows[positions.get(key)!]!;
    row.count += 1;
    if (entry.root) row.root = true;
    else row.lines += 1;
    if (entry.date !== '') {
      row.dated += 1;
      if (row.date === '') row.date = entry.date;
    }
    if (entry.lead < 0) row.none = true;
    else {
      if (row.min < 0 || entry.lead < row.min) row.min = entry.lead;
      if (entry.lead > row.max) row.max = entry.lead;
    }
    if (row.after === '') row.after = entry.after.trim();
    row.cell = leadCell(row.min, row.max, row.none, words);
    row.common = row.none || row.min !== row.max ? -1 : row.min;
  }
  return rows;
}

/** The lead time every row shares; -1 when they differ or one has none. */
export function commonLead(rows: readonly LeadRow[]): number {
  let common = -1;
  for (const [index, row] of rows.entries()) {
    if (row.common < 0 || (index > 0 && row.common !== common)) return -1;
    common = row.common;
  }
  return common;
}

/** The type that starts the project: the preferred root step when the project has it, else its first root step. */
export function startAnchor(rows: readonly LeadRow[], preferred = ''): string {
  const wanted = preferred.trim().toUpperCase();
  const roots = rows.filter((row) => row.root);
  return (roots.find((row) => wanted !== '' && row.code.toUpperCase() === wanted) ?? roots[0])?.code ?? '';
}

/** The anchor proposed for a start date: the start anchor, else the first type with an undated item, else the first type. */
export function proposedAnchor(rows: readonly LeadRow[], preferred = ''): string {
  if (rows.length === 0) return '';
  return startAnchor(rows, preferred) || (rows.find((row) => row.dated < row.count) ?? rows[0]!).code;
}

/** "Gate A Completion: 2027-03-01" or "not set". */
export function startCell(rows: readonly LeadRow[], preferred = '', notSet = 'not set'): string {
  const anchor = startAnchor(rows, preferred);
  const row = rows.find((candidate) => candidate.code === anchor);
  return row && row.date !== '' ? `${row.name}: ${row.date}` : notSet;
}

export interface ActivityWords { none: string; noneDated: string; allDated: string; dated: string }
export const ACTIVITY_WORDS: ActivityWords = { none: 'none', noneDated: 'none dated', allDated: 'all dated', dated: 'dated' };

/** "none", "12, none dated", "12, 5 dated", "12, all dated". */
export function activitiesCell(count: number, dated: number, words: ActivityWords = ACTIVITY_WORDS): string {
  if (count <= 0) return words.none;
  if (dated <= 0) return `${count}, ${words.noneDated}`;
  return dated >= count ? `${count}, ${words.allDated}` : `${count}, ${dated} ${words.dated}`;
}

/** A typed lead time: a whole number of days, 0 or more; blank = back to the default (null). `undefined` = refused. */
export function leadInput(typed: string): number | null | undefined {
  const text = typed.trim();
  if (text === '') return null;
  return /^\d{1,9}$/.test(text) ? Number(text) : undefined;
}

/** C-CFG-51 (Dom_GuideDates.LEAD_NAMES_MAX, V-202): the characters of names listed on the first line of the lead time of several types. */
export const LEAD_NAMES_MAX = 90;

/**
 * Dom_GuideDates.LeadTypesText: the names whole, as many as fit in `max` characters (one at least), joined by ", ";
 * `more` counts those left out ("MAM Approval, eCAR Approval" and 2 more).
 */
export function leadNames(names: readonly string[], max = LEAD_NAMES_MAX): { listed: string; more: number } {
  let listed = '';
  let shown = 0;
  for (const entry of names) {
    const name = entry.replace(/\s+/g, ' ').trim();
    if (shown > 0 && listed.length + 2 + name.length > max) break;
    listed = shown > 0 ? `${listed}, ${name}` : name;
    shown += 1;
  }
  return { listed, more: names.length - shown };
}
