// The three dates of a work item: it is dated by its END; its start is the end
// minus its lead time while it is open, and a start typed sets the lead time
// or the end, never itself (the "G2" arbitration). Port of Dom_StartDate: the
// same functions serve the form (live and at save), the grid, the paste, the
// import and the conversions. Values are read as typed: a date or a text.
import { addDays, diffDays, parseDate, type IsoDate } from '../util/dates';
import { parseNumber } from '../util/numbers';
import { clean, isBlank } from '../util/text';
import { MAX_LEAD_TIME_DAYS } from './options';

/** The refusals of the arbitration; their wording comes from the texts (`refusal.<code>`). */
export const DATE_PROBLEM = {
  startAfterEnd: 'WORK_START_AFTER_END',
  startTooEarly: 'WORK_START_TOO_EARLY',
  endOutOfRange: 'WORK_END_OUT_OF_RANGE',
  endNotADate: 'WORK_END_NOT_A_DATE',
  leadNotDays: 'WORK_LEAD_NOT_DAYS',
  disagree: 'WORK_DATES_DISAGREE',
} as const;
export type DateProblem = typeof DATE_PROBLEM[keyof typeof DATE_PROBLEM] | '';

/** The last day a date can be (the calendar of the original stops there). */
const LAST_DAY: IsoDate = '9999-12-31';

const dateOf = (v: unknown): IsoDate | null => (isBlank(v) ? null : parseDate(v));

/** R-SCH-07: a lead time is a whole number of calendar days, 0 to 36500; anything else does not read. */
export function parseLeadTime(v: unknown, max: number = MAX_LEAD_TIME_DAYS): number | null {
  if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'object') return null;
  const number = typeof v === 'number' ? v : isBlank(v) ? null : parseNumber(v);
  if (number === null || !Number.isFinite(number) || number < 0 || number > max || number !== Math.floor(number)) return null;
  return number;
}

/** R-SCH-24: the item's own lead time when it reads, else the default of its type; null when none reads. */
export function effectiveLead(own: unknown, fallback: unknown): number | null {
  return parseLeadTime(own) ?? parseLeadTime(fallback);
}

/** A lead time typed that is not a number of days (kept as it is, never replaced in silence). */
export function hasTextLead(lead: unknown): boolean {
  return !isBlank(lead) && parseLeadTime(lead) === null;
}

/** R-SCH-24: start = end - lead time (calendar days, no +1); no end, no start. */
export function derivedStart(end: unknown, lead: unknown, defaultLead: unknown): IsoDate | null {
  const endDate = dateOf(end);
  if (!endDate) return null;
  return addDays(endDate, -(effectiveLead(lead, defaultLead) ?? 0));
}

/** R-SCH-25: the lead time a start typed gives with a fixed end. */
export function leadFromStart(start: IsoDate, end: IsoDate): { days: number; problem: DateProblem } {
  const gap = diffDays(start, end);
  if (gap < 0) return { days: 0, problem: DATE_PROBLEM.startAfterEnd };
  if (parseLeadTime(gap) === null) return { days: 0, problem: DATE_PROBLEM.startTooEarly };
  return { days: gap, problem: '' };
}

/** R-SCH-25: the end a start typed gives when no end is fixed; `zeroLead` when no lead time reads (0 is written). */
export function endFromStart(start: IsoDate, lead: unknown, defaultLead: unknown): { end: IsoDate | null; zeroLead: boolean; problem: DateProblem } {
  const days = effectiveLead(lead, defaultLead);
  const zeroLead = days === null;
  // Counted in days: a date after the last one has a year of five digits, which as text would sort before it.
  if ((days ?? 0) > diffDays(start, LAST_DAY)) return { end: null, zeroLead, problem: DATE_PROBLEM.endOutOfRange };
  return { end: addDays(start, days ?? 0), zeroLead, problem: '' };
}

export function sameDate(a: unknown, b: unknown): boolean {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  const x = dateOf(a);
  const y = dateOf(b);
  return x && y ? x === y : clean(a).toLowerCase() === clean(b).toLowerCase();
}

export function sameLead(a: unknown, b: unknown): boolean {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  const x = parseLeadTime(a);
  const y = parseLeadTime(b);
  return x !== null && y !== null ? x === y : clean(a).toLowerCase() === clean(b).toLowerCase();
}

/** A field counts as given when the user typed in it AND left it different from what it showed at opening. */
export function isGiven(typed: boolean, value: unknown, atOpening: unknown, isDate: boolean): boolean {
  if (!typed) return false;
  return isDate ? !sameDate(value, atOpening) : !sameLead(value, atOpening);
}

/** The lead time written for a gap: blank when it equals the default (it keeps following its type). */
function leadToWrite(gap: number, lead: unknown, defaultLead: unknown): number | null {
  return isBlank(lead) && parseLeadTime(defaultLead) === gap ? null : gap;
}

/**
 * R-SCH-26: a new end typed alone keeps the start shown, the lead time follows. Returns the lead
 * time to write (null = blank), or undefined when nothing has to be written.
 */
export function leadKeepingStart(startShown: unknown, newEnd: IsoDate, lead: unknown, defaultLead: unknown): number | null | undefined {
  if (hasTextLead(lead)) return undefined;
  const start = dateOf(startShown);
  if (!start) return undefined;
  const raw = diffDays(start, newEnd);
  if (raw > MAX_LEAD_TIME_DAYS) return undefined;
  const days = Math.max(0, raw);
  // A blank lead time already gives 0 when no default reads: nothing to write.
  if (isBlank(lead) && parseLeadTime(defaultLead) === null && days === 0) return undefined;
  const out = leadToWrite(days, lead, defaultLead);
  return sameLead(out, lead) ? undefined : out;
}

export interface EntryInput {
  startGiven: boolean;
  endGiven: boolean;
  leadGiven: boolean;
  start: unknown;
  end: unknown;
  lead: unknown;
  /** The end the form showed at opening: an end the form computed itself is not "fixed". */
  endAtOpening: unknown;
  defaultLead: unknown;
  closed: boolean;
  /** The start shown at opening; given, an end typed alone keeps it (R-SCH-26). */
  startAtOpening?: unknown;
  /** The user typed in the lead time, even to leave it as it was. */
  leadTyped?: boolean;
}

export interface EntryResult {
  problem: DateProblem;
  end: IsoDate | null;
  /** null = blank (follows the type). */
  lead: number | null;
  start: IsoDate | null;
  /** Only a closed item stores the start typed (R-SCH-27). */
  writeStart: boolean;
}

function fixedEnd(end: IsoDate | null, endGiven: boolean, endValue: unknown, endAtOpening: unknown): boolean {
  return end !== null && (endGiven || sameDate(endValue, endAtOpening));
}

/** R-SCH-27: what is written of the three fields at save, or the refusal. */
export function resolveEntry(input: EntryInput): EntryResult {
  const start = dateOf(input.start);
  const end = dateOf(input.end);
  const out: EntryResult = { problem: '', end, lead: parseLeadTime(input.lead), start: null, writeStart: false };
  if (input.closed) {
    // History: a closed item keeps the start typed, even after its end.
    if (input.startGiven) { out.writeStart = true; out.start = start; }
    return out;
  }
  if (!input.startGiven && input.endGiven && !input.leadGiven && !input.leadTyped && end && input.startAtOpening !== undefined) {
    const kept = leadKeepingStart(input.startAtOpening, end, input.lead, input.defaultLead);
    if (kept !== undefined) out.lead = kept;
    return out;
  }
  if (!input.startGiven || !start) return out; // the start follows
  let problem: DateProblem = !end && !isBlank(input.end) ? DATE_PROBLEM.endNotADate : '';
  if (problem === '' && end && fixedEnd(end, input.endGiven, input.end, input.endAtOpening)) {
    const gap = leadFromStart(start, end);
    problem = gap.problem;
    if (problem === '' && input.leadGiven) {
      if ((effectiveLead(input.lead, input.defaultLead) ?? 0) !== gap.days) problem = DATE_PROBLEM.disagree;
    } else if (problem === '') {
      out.lead = leadToWrite(gap.days, input.lead, input.defaultLead);
    }
  } else if (problem === '') {
    const computed = endFromStart(start, input.lead, input.defaultLead);
    problem = computed.problem;
    if (problem === '' && computed.zeroLead && !isBlank(input.lead)) problem = DATE_PROBLEM.leadNotDays;
    if (problem === '') {
      out.end = computed.end;
      if (computed.zeroLead) out.lead = 0;
    }
  }
  if (problem !== '') return { problem, end: null, lead: null, start: null, writeStart: false };
  return out;
}

export interface ShownInput {
  changed: 'start' | 'end' | 'lead';
  startTyped: boolean;
  endTyped: boolean;
  leadTyped?: boolean;
  startAtOpening: unknown;
  endAtOpening: unknown;
  defaultLead: unknown;
  start: string;
  end: string;
  lead: string;
}

const iso = (date: IsoDate | null): string => date ?? '';

/** F-SCH-14: what the three fields of the form show after one of them changed (nothing is refused here). */
export function shownDates(input: ShownInput): { start: string; end: string; lead: string } {
  const out = { start: input.start, end: input.end, lead: input.lead };
  const start = dateOf(input.start);
  const end = dateOf(input.end);
  if ((!start && !isBlank(input.start)) || (!end && !isBlank(input.end))) return out;
  const given = start !== null && isGiven(input.startTyped, input.start, input.startAtOpening, true);
  const fixed = fixedEnd(end, input.endTyped, input.end, input.endAtOpening);
  if (given && start && (input.changed === 'start' || input.changed === 'end' || !fixed)) {
    if (fixed && end) {
      const gap = leadFromStart(start, end);
      if (gap.problem === '') { const lead = leadToWrite(gap.days, input.lead, input.defaultLead); out.lead = lead === null ? '' : String(lead); }
    } else {
      const computed = endFromStart(start, input.lead, input.defaultLead);
      if (computed.problem === '') { out.end = iso(computed.end); if (computed.zeroLead) out.lead = '0'; }
    }
    return out;
  }
  if (input.endTyped && !given && input.leadTyped === false && end) {
    const kept = leadKeepingStart(input.startAtOpening, end, input.lead, input.defaultLead);
    if (kept !== undefined) out.lead = kept === null ? '' : String(kept);
  }
  // R-SCH-28: without an end, the start the item held stays.
  out.start = end ? iso(derivedStart(out.end, out.lead, input.defaultLead)) : iso(dateOf(input.startAtOpening));
  return out;
}

export type Conversion = 'none' | 'same' | 'lead' | 'end' | 'refused' | 'conflict' | 'noEnd' | 'text';

export interface ConversionSettings {
  /** (a) an open item without end gets one: end = start + lead time. Delivered false (C-SCH-14). */
  createsEnds: boolean;
  /** (b) a lead time typed that disagrees is replaced. Delivered false. */
  replacesLeads: boolean;
}

/** R-SCH-30: what becomes of a start typed before starts were derived (old workspaces, old archives). */
export function convertRow(
  open: boolean, startValue: unknown, endValue: unknown, leadValue: unknown, defaultLead: unknown, settings: ConversionSettings,
): { verdict: Conversion; end: IsoDate | null; lead: number | null } {
  const none = (verdict: Conversion) => ({ verdict, end: null, lead: null });
  if (!open || isBlank(startValue)) return none('none');
  const own = parseLeadTime(leadValue);
  const end = dateOf(endValue);
  const start = dateOf(startValue);
  if ((own === null && !isBlank(leadValue)) || (!end && !isBlank(endValue))) return none('text');
  if (!start) return none(settings.createsEnds || !isBlank(endValue) ? 'refused' : 'noEnd');
  if (end) {
    if (derivedStart(end, leadValue, defaultLead) === start) return none('same');
    const gap = leadFromStart(start, end);
    if (gap.problem !== '') return none('refused');
    if (own !== null && !settings.replacesLeads) return none('conflict');
    return { verdict: 'lead', end: null, lead: gap.days };
  }
  if (!settings.createsEnds) return none('noEnd');
  const computed = endFromStart(start, leadValue, defaultLead);
  if (computed.problem !== '') return none('refused');
  return { verdict: 'end', end: computed.end, lead: computed.zeroLead ? 0 : null };
}

/**
 * R-SCH-29: the start stored for an open item is its derived start; returns the value to store,
 * or undefined when the stored one is already right. Without an end the stored start stays (R-SCH-28).
 */
export function storedStart(open: boolean, stored: unknown, end: unknown, lead: unknown, defaultLead: unknown): IsoDate | null | undefined {
  if (!open || hasTextLead(lead)) return undefined;
  const start = derivedStart(end, lead, defaultLead);
  if (!start) return undefined;
  return dateOf(stored) === start ? undefined : start;
}

/**
 * R-SCH-31: an import "closes" a step when the file brings a completion date that differs from
 * the one stored (a step reopened with the same date is not closed again; no date, nothing).
 */
export function importClosesStep(completedStored: unknown, completedFile: unknown): boolean {
  if (isBlank(completedFile)) return false;
  return !sameDate(completedStored, completedFile);
}

/**
 * R-SCH-31: a start an import brings is stored on a closed item, on one the import closes now, or
 * on an open one without end that keeps the start it holds (setting (a): `createsEnds` false).
 * On an open item with an end the start is derived: the import writes nothing, never a lead time nor an end.
 */
export function importStoresStart(open: boolean, closesNow: boolean, end: unknown, settings: Pick<ConversionSettings, 'createsEnds'> = { createsEnds: false }): boolean {
  if (!open || closesNow) return true;
  return isBlank(end) ? !settings.createsEnds : false;
}
