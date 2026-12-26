// The agenda, "what do I start with?" (port of Dom_Agenda): the open items
// grouped with their open sub-items, ranked by the date of their next action,
// in an overdue block followed by one band per week. Pure: statuses are read
// through their roles before, dates are ISO days, every threshold is given.
import { addDays, toDayNumber, weekday, type IsoDate } from '../util/dates';
import { clean } from '../util/text';

export type Urgency = 'overdue' | 'near' | 'normal';
/** R-PLN-71: what a row says of itself, in this order. */
export type AgendaFlag = 'noLead' | 'noDate' | 'noSub' | 'postponed' | 'postponedPastDue';
/** The band of a row: the overdue block, or the Monday of its week. */
export type Band = 'overdue' | IsoDate;

export interface AgendaItem {
  id: string;
  label: string;
  closed: boolean;
  blocked: boolean;
  due: IsoDate | null;
  /** Its own lead time in days, and the one of its type (R-PLN-65). */
  lead?: unknown;
  defaultLead?: unknown;
  followUp: IsoDate | null;
  comments?: string;
}
export interface AgendaSub {
  id: string;
  parent: string;
  title: string;
  closed: boolean;
  blocked: boolean;
  due: IsoDate | null;
  followUp: IsoDate | null;
  comments?: string;
  /** Depth under its item (1 for a direct sub-item). */
  depth?: number;
}
export interface AgendaRow {
  kind: 'item' | 'sub';
  id: string;
  itemId: string;
  label: string;
  /** How deep the row is drawn under its item (0 for the item). */
  indent: number;
  blocked: boolean;
  due: IsoDate | null;
  startBy: IsoDate | null;
  next: IsoDate | null;
  urgency: Urgency | null;
  flags: AgendaFlag[];
  band: Band;
  /** R-PLN-73: a sub-item without a date is counted, not drawn. */
  drawn: boolean;
  comments: string;
}
export interface AgendaResult {
  rows: AgendaRow[];
  groups: number;
  unscheduled: number;
  overdue: number;
  blocked: number;
  undated: number;
  horizonDays: number;
  warningDays: number;
  asOf: IsoDate;
  hasSubItems: boolean;
}

const day = toDayNumber;
/** A lead time reads as a number of days, zero or more; anything else is none. */
function daysOf(value: unknown): number | null {
  if (value === null || value === undefined || clean(value) === '') return null;
  const days = Number(clean(value));
  return Number.isFinite(days) && days >= 0 ? days : null;
}

/** R-PLN-65: start before = due - lead time (its own, zero included, else the one of its type); the due date when nothing reads. */
export function startBefore(due: IsoDate, ownLead: unknown, defaultLead?: unknown): { date: IsoDate; hasLead: boolean } {
  const lead = daysOf(ownLead) ?? daysOf(defaultLead);
  return lead === null ? { date: due, hasLead: false } : { date: addDays(due, -Math.floor(lead)), hasLead: true };
}
export const earlierOf = (a: IsoDate, b: IsoDate): IsoDate => (a <= b ? a : b);
/** R-PLN-70: before today is overdue; up to `warningDays` ahead is near. */
export const urgencyOf = (date: IsoDate, asOf: IsoDate, warningDays: number): Urgency => (date < asOf ? 'overdue' : day(date) - day(asOf) <= warningDays ? 'near' : 'normal');
/** R-PLN-70: the colour of a date CELL (due date, next action), each on its own value: red before the day of the agenda, yellow from that day to `warningDays` after, nothing beyond; an empty cell is never coloured. */
export const cellUrgency = (date: IsoDate | null, asOf: IsoDate, warningDays: number): Urgency | null => (date === null ? null : urgencyOf(date, asOf, warningDays));
/** R-PLN-67: everything late is in, then up to the horizon. */
export const isWithinHorizon = (date: IsoDate, asOf: IsoDate, horizonDays: number): boolean => day(date) - day(asOf) <= horizonDays;
/** The first day of the week of a date; weeks start on `firstWeekday` (1 = Monday … 7 = Sunday): Monday as in the Tracker, else the day the user chose. */
export const weekOf = (date: IsoDate, firstWeekday = 1): IsoDate => addDays(date, -((weekday(date) - firstWeekday + 7) % 7));
/** R-PLN-67: N weeks end on the last day of the Nth week (a Sunday when weeks start on Monday), this one counted. */
export const horizonDaysForWeeks = (asOf: IsoDate, weeks: number, firstWeekday = 1): number => (weeks <= 0 ? 0 : day(weekOf(asOf, firstWeekday)) + weeks * 7 - 1 - day(asOf));

export interface WeekBounds { min: number; max: number; default: number }
/** R-PLN-75: a stored number of weeks; blank, text or out of bounds reads as the default. */
export function weekCountOf(value: unknown, bounds: WeekBounds): number {
  const weeks = Number(clean(value));
  return clean(value) !== '' && Number.isInteger(weeks) && weeks >= bounds.min && weeks <= bounds.max ? weeks : bounds.default;
}
/** R-PLN-75, R-SMX-95, C-SMX-81: what the field of the filters accepts: blank (the default), or a whole number within the bounds. */
export function tryWeeksField(text: unknown, bounds: WeekBounds): { ok: true; weeks: number } | { ok: false } {
  if (clean(text) === '') return { ok: true, weeks: bounds.default };
  const weeks = Number(clean(text));
  return /^\d+$/.test(clean(text)) && weeks >= bounds.min && weeks <= bounds.max ? { ok: true, weeks } : { ok: false };
}

/** R-PLN-66: a follow-up date wins over the planned one, even earlier, even past. */
export const effectiveDate = (planned: IsoDate | null, postponed: IsoDate | null): IsoDate | null => postponed ?? planned;
/** R-PLN-71: a follow-up after the due date passes it. */
export const postponementPasses = (postponed: IsoDate | null, due: IsoDate | null): boolean => postponed !== null && due !== null && postponed > due;
export const bandKey = (date: IsoDate, asOf: IsoDate, firstWeekday = 1): Band => (date < asOf ? 'overdue' : weekOf(date, firstWeekday));
/** R-PLN-69: by key, then due date (the key when there is none), then id. */
export function compareKeys(keyA: number, dueA: number, idA: string, keyB: number, dueB: number, idB: string): number {
  return keyA !== keyB ? Math.sign(keyA - keyB) : dueA !== dueB ? Math.sign(dueA - dueB) : idA < idB ? -1 : idA > idB ? 1 : 0;
}

/** R-PLN-74: the questions a follow-up date raises: already past, then after the due date. None when cleared or unchanged. */
export function postponementWarnings(chosen: IsoDate | null, due: IsoDate | null, asOf: IsoDate, previous: IsoDate | null = null): { kind: 'past' | 'late'; date: IsoDate }[] {
  if (chosen === null || chosen === previous) return [];
  const out: { kind: 'past' | 'late'; date: IsoDate }[] = [];
  if (chosen < asOf) out.push({ kind: 'past', date: chosen });
  if (due !== null && chosen > due) out.push({ kind: 'late', date: due });
  return out;
}

interface Group { key: IsoDate | null; item: AgendaItem; rows: AgendaRow[]; subs: number }

function subRow(sub: AgendaSub, asOf: IsoDate, warningDays: number): AgendaRow {
  const flags: AgendaFlag[] = sub.due ? [] : ['noDate'];
  if (sub.followUp) flags.push(postponementPasses(sub.followUp, sub.due) ? 'postponedPastDue' : 'postponed');
  return {
    kind: 'sub', id: sub.id, itemId: sub.parent, label: sub.title, indent: Math.max(1, sub.depth ?? 1), blocked: sub.blocked, due: sub.due, startBy: null,
    next: sub.followUp, urgency: sub.due ? urgencyOf(sub.due, asOf, warningDays) : null, flags, band: 'overdue', drawn: sub.due !== null, comments: clean(sub.comments),
  };
}

/** R-PLN-64..73: the agenda of the open items and of their open sub-items. */
export function buildAgenda(
  items: readonly AgendaItem[], subs: readonly AgendaSub[] | null, asOf: IsoDate, warningDays: number, horizonDays: number, hasSubItems: boolean,
  firstWeekday = 1,
): AgendaResult {
  const open = new Map<string, AgendaSub[]>();
  for (const sub of subs ?? []) {
    if (sub.closed) continue;
    const key = sub.parent.toUpperCase();
    open.set(key, [...(open.get(key) ?? []), sub]);
  }
  const groups: Group[] = [];
  let unscheduled = 0;
  let undated = 0;
  for (const item of items) {
    if (item.closed) continue;
    const mine = open.get(item.id.toUpperCase()) ?? [];
    const start = item.due ? startBefore(item.due, item.lead, item.defaultLead) : null;
    // R-PLN-66: the group is ranked on the earliest of the next action of the item and of its dated sub-items.
    let key = effectiveDate(start?.date ?? null, item.followUp);
    const ranked = mine.map((sub, index) => ({ sub, index, rank: effectiveDate(sub.due, sub.followUp) }));
    for (const entry of ranked) if (entry.rank) key = key ? earlierOf(key, entry.rank) : entry.rank;
    if (key === null) {
      // R-PLN-73: nothing dates it: counted with its sub-items, never drawn.
      unscheduled++;
      undated += 1 + mine.length;
      continue;
    }
    if (!isWithinHorizon(key, asOf, horizonDays)) continue;
    const flags: AgendaFlag[] = item.due ? (start!.hasLead ? [] : ['noLead']) : ['noDate'];
    if (hasSubItems && mine.length === 0) flags.push('noSub');
    if (item.followUp) flags.push(postponementPasses(item.followUp, item.due) ? 'postponedPastDue' : 'postponed');
    const head: AgendaRow = {
      kind: 'item', id: item.id, itemId: item.id, label: item.label, indent: 0, blocked: item.blocked, due: item.due, startBy: start?.date ?? null,
      next: item.due ? key : null, urgency: item.due ? urgencyOf(key, asOf, warningDays) : null, flags, band: bandKey(key, asOf, firstWeekday), drawn: true, comments: clean(item.comments),
    };
    // Sub-items by the date they are ranked on, the received order kept among equals, the undated last.
    ranked.sort((a, b) => (a.rank && b.rank ? (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.index - b.index) : a.rank ? -1 : b.rank ? 1 : a.index - b.index));
    const rows = [head, ...ranked.map((entry) => ({ ...subRow(entry.sub, asOf, warningDays), band: head.band }))];
    undated += rows.filter((row) => row.due === null).length;
    groups.push({ key, item, rows, subs: mine.length });
  }
  groups.sort((a, b) => compareKeys(day(a.key!), day(a.item.due ?? a.key!), a.item.id, day(b.key!), day(b.item.due ?? b.key!), b.item.id));
  const late = groups.filter((group) => group.key! < asOf);
  return {
    rows: groups.flatMap((group) => group.rows), groups: groups.length, unscheduled, undated,
    overdue: late.length, blocked: late.filter((group) => group.rows.some((row) => row.blocked)).length,
    horizonDays, warningDays, asOf, hasSubItems,
  };
}
