// The calendar of the months of the one-month scenario (the actuals): a month
// is OPEN, CLOSED or still to come (Tracker Dom_BudgetPeriod, R-BUD-21..24).
// Two months at most stay open; a closed month asks for a reason to change.
import { addMonthsToKey, isMonthKey, monthKey, parseDate, partsOf, type IsoDate, type MonthKey } from '../util/dates';

export type MonthState = 'open' | 'closed' | 'future';

export interface PeriodRules {
  /** How many months stay open at most: the current one and those before (2). */
  openMonthsMax: number;
  /** From which day of the month closing the previous one is offered (20). */
  offerFromDay: number;
}

export const DEFAULT_PERIOD_RULES: PeriodRules = { openMonthsMax: 2, offerFromDay: 20 };

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Oct 2026": how a month is named in the messages. */
export function monthLabel(month: MonthKey | null | undefined, names: readonly string[] = SHORT_MONTHS): string {
  if (!month || !isMonthKey(month)) return '';
  return `${names[Number(month.slice(5, 7)) - 1] ?? month.slice(5, 7)} ${month.slice(0, 4)}`;
}

/** The stored "closed through" as a month: a month key, or any date of the month; null when it does not read. */
export function storedMonth(stored: unknown): MonthKey | null {
  if (isMonthKey(stored)) return stored;
  const date = parseDate(stored);
  return date ? monthKey(date) : null;
}

/** The last month that can never be open again: the current one minus the open months. */
export const floorMonth = (current: MonthKey, rules: PeriodRules = DEFAULT_PERIOD_RULES): MonthKey => addMonthsToKey(current, -rules.openMonthsMax);

/** R-BUD-21: the months are closed through the stored month, at least the floor, at most the month before the current one. */
export function closedThrough(stored: unknown, current: MonthKey, rules: PeriodRules = DEFAULT_PERIOD_RULES): MonthKey {
  let closed = floorMonth(current, rules);
  const held = storedMonth(stored);
  if (held && held > closed) closed = held;
  const lastPast = addMonthsToKey(current, -1);
  return closed > lastPast ? lastPast : closed;
}

/** R-BUD-21: a month to come is FUTURE, a month up to the closed one CLOSED, the others OPEN. */
export function monthState(month: MonthKey, stored: unknown, current: MonthKey, rules: PeriodRules = DEFAULT_PERIOD_RULES): MonthState {
  if (month > current) return 'future';
  return month <= closedThrough(stored, current, rules) ? 'closed' : 'open';
}

/** R-BUD-22: the month Close Month would close, or null when nothing can be (the oldest open month has not ended). */
export function monthToClose(stored: unknown, current: MonthKey, rules: PeriodRules = DEFAULT_PERIOD_RULES): { month: MonthKey | null; oldestOpen: MonthKey } {
  const oldestOpen = addMonthsToKey(closedThrough(stored, current, rules), 1);
  return { month: oldestOpen >= current ? null : oldestOpen, oldestOpen };
}

/** R-BUD-23: the month Reopen Month would reopen, or null when the closed one is the floor. */
export function monthToReopen(stored: unknown, current: MonthKey, rules: PeriodRules = DEFAULT_PERIOD_RULES): { month: MonthKey | null; closed: MonthKey } {
  const closed = closedThrough(stored, current, rules);
  return { month: closed <= floorMonth(current, rules) ? null : closed, closed };
}

/** R-BUD-24: from the 20th, the previous month still open is offered for closing. */
export function monthToOffer(stored: unknown, today: IsoDate, rules: PeriodRules = DEFAULT_PERIOD_RULES): MonthKey | null {
  if (partsOf(today).d < rules.offerFromDay) return null;
  const current = monthKey(today);
  const previous = addMonthsToKey(current, -1);
  return monthState(previous, stored, current, rules) === 'open' ? previous : null;
}

/** The closed months among those a gesture touches, oldest first, each once. */
export function closedMonths(months: Iterable<MonthKey>, stored: unknown, current: MonthKey, rules: PeriodRules = DEFAULT_PERIOD_RULES): MonthKey[] {
  const found = new Set<MonthKey>();
  for (const month of months) if (isMonthKey(month) && monthState(month, stored, current, rules) === 'closed') found.add(month);
  return [...found].sort();
}
