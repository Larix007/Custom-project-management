// What a work item costs the budget (Tracker Dom_Forecast): the amount
// retained, the window it is spread over, the amounts by month for each mode,
// the part left without a date, and the conversion into another currency.
// Whole cents throughout; a rate is an exact fraction, never a float.
import { convertCents, type Factor } from '../util/decimal';
import { addDays, monthKey, parseDate, type IsoDate, type MonthKey } from '../util/dates';
import { roundPartsHalfAway, roundCents, type Cents } from '../util/money';
import { numberToParts, parseDecimalParts, type DecimalParts } from '../util/numbers';
import { isBlank } from '../util/text';
import { balancedParts, modeMonths, shares, weightedShares, type SpreadKind, type SpreadWindow } from './spread';

/** The first day of the calendar of the original: a window never starts before it. */
const CALENDAR_FLOOR: IsoDate = '1900-01-01';

function partsOfValue(v: unknown): DecimalParts | null {
  if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'object') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? numberToParts(v) : null;
  if (isBlank(v)) return null;
  return parseDecimalParts(String(v).trim());
}

/** An amount typed or stored in units (12.5, "1,5"), to the cent; null when it does not read. */
export function readAmount(v: unknown): Cents | null {
  const parts = partsOfValue(v);
  return parts ? roundCents(parts) : null;
}

/** R-BUD-27, R-DAT-59 (V-234): the amount retained is the cost of the item alone (0 is an amount); null: none. */
export const retainedAmount = (cost: Cents | null | undefined): Cents | null => (cost === null || cost === undefined ? null : cost);

/** R-BUD-27 (V-231): what the budget counts: a negative cost counts 0, as no cost. */
export function countedAmount(cost: Cents | null | undefined): Cents | null {
  const retained = retainedAmount(cost);
  return retained === null || retained < 0 ? null : retained;
}

/** R-DAT-59: a negative cost typed is refused, but a stored negative one left as it is. */
export function isRefusedCost(typed: Cents | null, stored: Cents | null | undefined): boolean {
  if (typed === null || typed >= 0) return false;
  return !(stored !== null && stored !== undefined && stored === typed);
}

/** R-BUD-27: the cost an item starts from: its estimate to the cent, never below 0. */
export function initialCost(estimate: Cents | null | undefined): Cents {
  return estimate === null || estimate === undefined || estimate < 0 ? 0 : estimate;
}

/** R-BUD-27: a cost never changed by hand follows a new estimate. */
export function followsEstimate(cost: Cents | null | undefined, previousEstimate: Cents | null | undefined): boolean {
  return cost === null || cost === undefined || cost === initialCost(previousEstimate);
}

/** A form writes 0 for a blank cost. */
export const costToWrite = (cost: Cents | null | undefined): Cents => cost ?? 0;

/** 0 and blank are no amount (the currency of the item then stays the one of its project). */
export const holdsAmount = (cost: Cents | null | undefined): boolean => cost !== null && cost !== undefined && cost !== 0;

/** The gap the item form shows: the counted cost minus the estimate; null without an estimate. */
export function costGap(cost: Cents | null | undefined, estimate: Cents | null | undefined): Cents | null {
  if (estimate === null || estimate === undefined) return null;
  return (countedAmount(cost) ?? 0) - estimate;
}

/**
 * R-BUD-29: what a form writes for a choice that has a default (category, type, mode):
 * nothing while the field is blank and the choice is the default; a stored
 * value follows the choice. Undefined: nothing to write.
 */
export function choiceToWrite(stored: unknown, chosen: string, defaultValue: string): string | undefined {
  const wanted = chosen.trim();
  if (wanted === '') return undefined;
  if (isBlank(stored)) return wanted.toUpperCase() === defaultValue.trim().toUpperCase() ? undefined : wanted;
  return String(stored).trim() === wanted ? undefined : wanted;
}

/** R-BUD-30, R-DAT-62: the window of an item: it ends on its date and starts its lead time before (0 without one). */
export function windowOf(end: unknown, leadDays: number | null): SpreadWindow | null {
  const endDay = parseDate(end);
  if (!endDay) return null;
  const days = leadDays !== null && leadDays > 0 ? leadDays : 0;
  let start: IsoDate;
  try { start = addDays(endDay, -days); } catch { start = CALENDAR_FLOOR; }
  if (start < CALENDAR_FLOOR) start = CALENDAR_FLOOR;
  return { start, end: endDay };
}

/** A line of a manual spread: a month and an amount, or a percentage of the cost. */
export interface ManualLine {
  month: MonthKey | null;
  /** Cents for an amount; the percentage (33.3, "12,5") otherwise. */
  value: unknown;
  percent: boolean;
}

export interface MonthAmount {
  month: MonthKey;
  amount: Cents;
}

export interface SpreadResult {
  months: MonthAmount[];
  /** What the months leave of the cost: shown "not dated", never below 0. */
  notDated: Cents;
  /** The cost as counted: to the cent, 0 below 0. */
  target: Cents;
}

const centsOfLine = (value: unknown): Cents | null => (typeof value === 'number' && Number.isInteger(value) ? value : readAmount(value));

function percentCents(target: Cents, percent: DecimalParts): Cents {
  const product = BigInt(target) * BigInt(percent.digits) * (percent.negative ? -1n : 1n);
  return Number(roundPartsHalfAway({ negative: product < 0n, digits: (product < 0n ? -product : product).toString(), scale: percent.scale + 2 }, 0));
}

/** R-BUD-35 (V-231): a manual line as counted; null when it has no month, does not read or is negative. */
export function manualLineAmount(line: ManualLine, target: Cents): MonthAmount | null {
  if (!line.month) return null;
  if (line.percent) {
    const percent = partsOfValue(line.value);
    if (!percent || (percent.negative && BigInt(percent.digits) !== 0n)) return null;
    return { month: line.month, amount: percentCents(target, percent) };
  }
  const amount = centsOfLine(line.value);
  return amount === null || amount < 0 ? null : { month: line.month, amount };
}

function sumPercents(percents: DecimalParts[]): DecimalParts {
  const scale = percents.reduce((max, p) => Math.max(max, p.scale), 0);
  let total = 0n;
  for (const p of percents) total += BigInt(p.digits) * 10n ** BigInt(scale - p.scale) * (p.negative ? -1n : 1n);
  return { negative: total < 0n, digits: (total < 0n ? -total : total).toString(), scale };
}

export interface SpreadInput {
  target: Cents | null;
  kind: SpreadKind;
  /** No window: nothing is dated (but the months of a manual spread). */
  span: SpreadWindow | null;
  /** False spreads an even mode over whole months (the days of the window unknown). */
  weighted?: boolean;
  countsRemainingDays?: boolean;
  lines?: readonly ManualLine[];
}

/**
 * R-BUD-31..36, R-DAT-63: the amounts by month of a cost. START / END / EVEN: the months
 * of the window, those at 0 left out, the rest not dated. MANUAL: every month
 * as typed (lines of a month add up; the cents of the percentages are put back
 * on the months that carry one), and what they leave of the cost not dated —
 * nothing when they go beyond it.
 */
export function spreadAmounts(input: SpreadInput): SpreadResult {
  const target = Math.max(0, input.target ?? 0);
  if (input.kind !== 'manual') {
    const months: MonthAmount[] = [];
    let total = 0;
    if (input.span) {
      const first = monthKey(input.span.start);
      const last = monthKey(input.span.end);
      const keys = modeMonths(first, last, input.kind);
      let parts = input.kind === 'even' && input.weighted !== false
        ? weightedShares(target, input.span.start, input.span.end, input.countsRemainingDays ?? true)
        : shares(target, keys.length);
      if (parts.length !== keys.length) parts = shares(target, keys.length);
      keys.forEach((month, i) => {
        const amount = parts[i]!;
        total += amount;
        if (amount !== 0) months.push({ month, amount });
      });
    }
    return { months, notDated: target - total, target };
  }
  const byMonth = new Map<MonthKey, Cents>();
  const percentMonths = new Set<MonthKey>();
  const percents: DecimalParts[] = [];
  let percentGiven = 0;
  for (const line of input.lines ?? []) {
    const counted = manualLineAmount(line, target);
    if (!counted) continue;
    byMonth.set(counted.month, (byMonth.get(counted.month) ?? 0) + counted.amount);
    if (line.percent) {
      percents.push(partsOfValue(line.value)!);
      percentGiven += counted.amount;
      percentMonths.add(counted.month);
    }
  }
  if (percentMonths.size > 0) {
    const gap = percentCents(target, sumPercents(percents)) - percentGiven;
    if (gap !== 0) {
      const keys = [...percentMonths].sort();
      const parts = keys.map((key) => byMonth.get(key)!);
      const balanced = balancedParts(parts, parts.reduce((a, b) => a + b, 0) + gap);
      keys.forEach((key, i) => byMonth.set(key, balanced[i]!));
    }
  }
  const months: MonthAmount[] = [];
  let total = 0;
  for (const month of [...byMonth.keys()].sort()) {
    const amount = byMonth.get(month)!;
    total += amount;
    if (amount !== 0) months.push({ month, amount });
  }
  const rest = target - total;
  return { months, notDated: target > 0 && rest > 0 ? rest : 0, target };
}

export interface ItemCostInput {
  /** False for a cancelled or a deleted item: out of the budget. */
  counts: boolean;
  cost: Cents | null | undefined;
  kind: SpreadKind;
  end: unknown;
  leadDays: number | null;
  lines?: readonly ManualLine[];
  countsRemainingDays?: boolean;
}

/** R-BUD-28, R-DAT-58: true when the item brings anything to the budget (a manual spread is always read). */
export function hasBudgetAmount(counts: boolean, cost: Cents | null | undefined, kind?: SpreadKind): boolean {
  if (!counts) return false;
  if (kind === 'manual') return true;
  return (countedAmount(cost) ?? 0) !== 0;
}

/** R-BUD-27..36: what an item costs, by month. */
export function itemAmounts(input: ItemCostInput): SpreadResult {
  const nothing: SpreadResult = { months: [], notDated: 0, target: 0 };
  if (!input.counts) return nothing;
  const counted = countedAmount(input.cost);
  if (counted === null && input.kind !== 'manual') return nothing;
  return spreadAmounts({
    target: counted ?? 0, kind: input.kind, span: windowOf(input.end, input.leadDays), lines: input.lines, countsRemainingDays: input.countsRemainingDays,
  });
}

export const monthsTotal = (months: readonly MonthAmount[]): Cents => months.reduce((total, item) => total + item.amount, 0);

export interface ConvertedSpread extends SpreadResult {
  /** The cost converted, for information (a manual spread may go beyond it). */
  convertedTarget: Cents;
}

/**
 * R-BUD-37, R-DAT-64 (V-219): each month and the not dated converted to the cent, the
 * cents of the rounding put back from the last month, so that they make the
 * total converted exactly.
 */
export function convertedAmounts(spread: SpreadResult, factor: Factor): ConvertedSpread {
  const convertedTotal = convertCents(monthsTotal(spread.months) + spread.notDated, factor);
  const parts = [convertCents(spread.notDated, factor), ...spread.months.map((item) => convertCents(item.amount, factor))];
  const balanced = balancedParts(parts, convertedTotal);
  return {
    months: spread.months.map((item, i) => ({ month: item.month, amount: balanced[i + 1]! })),
    notDated: balanced[0]!,
    target: spread.target,
    convertedTarget: convertCents(spread.target, factor),
  };
}

/** Items left out for want of a rate, named (15 at most), and where to set the rate. */
export function cappedNames(labels: readonly string[], max = 15): { shown: string; others: number } {
  return { shown: labels.slice(0, max).join('; '), others: Math.max(0, labels.length - max) };
}
