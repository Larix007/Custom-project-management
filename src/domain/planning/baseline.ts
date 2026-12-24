// Pure rules of the baselines of a schedule (port of Dom_ScheduleBaseline):
// numbering, required fields, the frozen lines, the fingerprint, the state
// of a version and the comparison of two sets of dates. A version freezes,
// for every item and sub-item of a project, its end date, its completion date
// (only once closed) and its status: a COPY, nothing points back to the items.
//
// Fingerprint (R-PLN-29): every field of the version but the fingerprint, the
// number of lines and the sum of the hashes of the lines, hashed again:
// "F1-" + 8 hexadecimal digits. The hash is FNV-1a 32 bits over the canonical
// text of a row (fields joined by the character 31; a number without locale;
// a date as its day serial; nothing as ""; the time of the version as whole
// seconds). The sum makes the result independent of the order of the lines.
import { msg, type PlanMessage } from './messages';

export const UNIT = '\u001f';

/** A text as it is stored: trimmed, line breaks as "\n", no leading apostrophe (R-PLN-25). */
export function storedText(value: unknown): string {
  let text = (value === null || value === undefined ? '' : String(value)).trim().replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  while (text.startsWith("'")) text = text.slice(1).trim();
  return text;
}

/** The canonical text of a value: a text as it is, a number without locale ("46000.5", ".5"), nothing as "". */
export function canonicalValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  const text = String(value);
  return text.startsWith('0.') ? text.slice(1) : text.startsWith('-0.') ? `-${text.slice(2)}` : text;
}

export const canonicalRow = (values: readonly unknown[]): string => values.map(canonicalValue).join(UNIT);

/** FNV-1a 32 bits of a text: each UTF-16 unit as its low byte, then its high byte when it is not 0 (R-PLN-29). */
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  const mix = (byte: number): void => { hash = Math.imul(hash ^ byte, 16777619) >>> 0; };
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    mix(unit & 0xff);
    if (unit > 0xff) mix(unit >>> 8);
  }
  return hash >>> 0;
}

/** 8 upper-case hexadecimal digits of a value in [0, 2^32). */
export const hex8 = (value: number): string => (value >>> 0).toString(16).toUpperCase().padStart(8, '0');

/**
 * R-PLN-29: the fingerprint of a version: its header fields in order (the time of the version already
 * as whole seconds, a text) and its lines (each in the order of its fields, in any order).
 */
export function fingerprint(header: readonly unknown[], lines: readonly (readonly unknown[])[], prefix = 'F1-'): string {
  let total = 0;
  for (const line of lines) total = (total + hashText(canonicalRow(line))) % 4294967296;
  return prefix + hex8(hashText(`${canonicalRow(header)}${UNIT}${lines.length}${UNIT}${hex8(total)}`));
}

/** R-PLN-29: intact when the stored fingerprint is the one computed now (case and blanks aside). */
export const isIntact = (stored: unknown, computed: string): boolean => storedText(stored).toUpperCase() === computed.toUpperCase();

/** A timestamp as whole seconds since the day 0 of the serials ("" when it is not a number). */
export const timestampText = (days: unknown): string => (typeof days === 'number' && Number.isFinite(days) ? String(Math.round(days * 86400)) : '');

/** R-PLN-26: the number of the next version of a project: one above the highest ever given. */
export function nextVersion(taken: readonly number[]): number {
  return taken.reduce((highest, value) => (value > highest ? value : highest), 0) + 1;
}

export interface RequiredRules {
  /** The fields that are required and how they are named, in the order they are listed. */
  required: { name?: string; reason?: string; approvedBy?: string };
  maxName: number;
  maxApprover: number;
  maxReason: number;
}

/** R-PLN-25: null when the version may be taken, else what is missing or too long. */
export function requiredProblem(name: unknown, reason: unknown, approvedBy: unknown, rules: RequiredRules): PlanMessage | null {
  const missing: string[] = [];
  if (rules.required.name !== undefined && storedText(name) === '') missing.push(rules.required.name);
  if (rules.required.reason !== undefined && storedText(reason) === '') missing.push(rules.required.reason);
  if (rules.required.approvedBy !== undefined && storedText(approvedBy) === '') missing.push(rules.required.approvedBy);
  if (missing.length > 0) return msg('BL_NEEDS', { missing: missing.join(', ') });
  if (storedText(name).length > rules.maxName) return msg('BL_NAME_LONG', { max: rules.maxName });
  if (storedText(approvedBy).length > rules.maxApprover) return msg('BL_APPROVER_LONG', { max: rules.maxApprover });
  if (storedText(reason).length > rules.maxReason) return msg('BL_REASON_LONG', { max: rules.maxReason });
  return null;
}

/** An item or a sub-item as a comparison reads it. */
export interface CompareItem {
  key: string;
  project: string;
  /** The line below the project it belongs to ("" for an item of the project itself). */
  line: string;
  label: string;
  /** Day serial; 0 = no date. */
  date: number;
  isSub: boolean;
  status: string;
}

/** R-PLN-31: the key of an item, the same on both sides. */
export function itemKey(itemId: string, subItemId = ''): string {
  const item = itemId.trim().toLowerCase();
  return subItemId.trim() === '' ? item : `${item}|${subItemId.trim().toLowerCase()}`;
}

/** R-PLN-31: what a row shows: the type, and the title of the sub-item after it. */
export const itemLabel = (type: string, subTitle: string, isSub: boolean): string => (isSub ? `${type} / ${subTitle}` : type);

export type Change = '' | 'added' | 'removed';
export interface CompareRow {
  key: string; project: string; line: string; label: string;
  dateA: number | null; dateB: number | null;
  /** B - A in days (positive = a slip); null when a side has no date. */
  gap: number | null;
  change: Change; isSub: boolean; statusA: string; statusB: string;
}

const dateOrNull = (serial: number): number | null => (serial > 0 ? serial : null);

function row(item: CompareItem, dateA: number | null, dateB: number | null, change: Change, statusA: string, statusB: string): CompareRow {
  return {
    key: item.key, project: item.project, line: item.line, label: item.label, dateA, dateB,
    gap: dateA !== null && dateB !== null ? Math.round(dateB - dateA) : null, change, isSub: item.isSub, statusA, statusB,
  };
}

/** R-PLN-32: by line (the items of the project itself first), date (B, else A; none last), label. */
function sortKey(value: CompareRow): string {
  const date = value.dateB ?? value.dateA;
  return `${value.line.toUpperCase()}\u0001${date === null ? '999999' : String(Math.trunc(date)).padStart(6, '0')}\u0001${value.label.toUpperCase()}`;
}

/** R-PLN-31, R-PLN-32: one row per item of either side: matched (the gap B - A), removed (A only) or added (B only). */
export function compareItems(itemsA: readonly CompareItem[], itemsB: readonly CompareItem[]): CompareRow[] {
  const index = (items: readonly CompareItem[]): Map<string, CompareItem> => {
    const out = new Map<string, CompareItem>();
    for (const item of items) if (!out.has(item.key)) out.set(item.key, item);
    return out;
  };
  const inA = index(itemsA);
  const inB = index(itemsB);
  const rows: CompareRow[] = [];
  for (const item of itemsA) {
    const other = inB.get(item.key);
    rows.push(other ? row(item, dateOrNull(item.date), dateOrNull(other.date), '', item.status, other.status) : row(item, dateOrNull(item.date), null, 'removed', item.status, ''));
  }
  for (const item of itemsB) if (!inA.has(item.key)) rows.push(row(item, null, dateOrNull(item.date), 'added', '', item.status));
  const keyed = rows.map((value) => ({ value, key: sortKey(value) }));
  keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return keyed.map((entry) => entry.value);
}

export interface CompareSummary {
  late: number; slip: number; slipLabel: string;
  /** The latest date of each side (0: none). */
  endA: number; endB: number;
  endGap: number | null; added: number; removed: number;
}

/** R-PLN-33: the summary, over the items only (the sub-items are their detail); added and removed count every row. */
export function summaryOf(rows: readonly CompareRow[]): CompareSummary {
  const out: CompareSummary = { late: 0, slip: 0, slipLabel: '', endA: 0, endB: 0, endGap: null, added: 0, removed: 0 };
  for (const value of rows) {
    if (value.change === 'added') out.added++;
    if (value.change === 'removed') out.removed++;
    if (value.isSub) continue;
    if (value.dateA !== null && value.dateA > out.endA) out.endA = value.dateA;
    if (value.dateB !== null && value.dateB > out.endB) out.endB = value.dateB;
    if (value.gap === null) continue;
    if (value.gap > 0) out.late++;
    if (value.gap > out.slip) { out.slip = value.gap; out.slipLabel = value.line === '' ? value.label : `${value.line} - ${value.label}`; }
  }
  if (out.endA > 0 && out.endB > 0) out.endGap = Math.round(out.endB - out.endA);
  return out;
}

/** "OPEN 5, COMPLETED 2": the statuses of the items of frozen lines (the sub-items aside), in the order first met. */
export function statusCounts(lines: readonly { isSub: boolean; status: string }[]): string {
  const counts = new Map<string, number>();
  for (const line of lines) {
    if (line.isSub) continue;
    const status = line.status.trim().toUpperCase() || '(no status)';
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return [...counts].map(([status, count]) => `${status} ${count}`).join(', ');
}

/** The projects left out of a baseline of every project, named: the first five, then "..." (no period after it). */
export function skippedNames(skipped: readonly string[]): string {
  if (skipped.length === 0) return '';
  const names = skipped.slice(0, 5).join(', ');
  return skipped.length > 5 ? `${names}, ...` : `${names}.`;
}
