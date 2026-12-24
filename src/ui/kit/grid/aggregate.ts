// Aggregates of a set of cells: the status bar of a selection and the
// subtotals of a group (architecture § 8 bis B). Sum, average, count,
// minimum and maximum of the numbers; an empty cell counts for nothing.
import type { FieldKind } from '../../../domain/model/schema';
import { formatCents } from '../../../domain/util/money';
import { numberText } from '../../../domain/util/numbers';

export type AggregateKind = 'sum' | 'average' | 'count' | 'min' | 'max';
export const AGGREGATE_KINDS: readonly AggregateKind[] = ['sum', 'average', 'count', 'min', 'max'];

export interface Aggregates {
  /** Cells that hold something. */
  count: number;
  /** Cells that hold a number. */
  numbers: number;
  sum: number;
  min: number | null;
  max: number | null;
  average: number | null;
}

export interface Accumulator {
  add(value: unknown): void;
  result(): Aggregates;
}

/** Fifteen significant digits, as a spreadsheet: 0.1 + 0.2 reads 0.3, not 0.30000000000000004. Whole numbers stay exact. */
function tidy(value: number): number {
  return Number.isInteger(value) ? value : Number(value.toPrecision(15));
}

export function createAccumulator(): Accumulator {
  let count = 0;
  let numbers = 0;
  let sum = 0;
  let min: number | null = null;
  let max: number | null = null;
  return {
    add(value) {
      if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return;
      count += 1;
      if (typeof value !== 'number' || !Number.isFinite(value)) return;
      numbers += 1;
      sum += value;
      if (min === null || value < min) min = value;
      if (max === null || value > max) max = value;
    },
    result: () => ({ count, numbers, sum: tidy(sum), min, max, average: numbers > 0 ? tidy(sum / numbers) : null }),
  };
}

export function aggregatesOf(values: Iterable<unknown>): Aggregates {
  const accumulator = createAccumulator();
  for (const value of values) accumulator.add(value);
  return accumulator.result();
}

/** One aggregate out of the five; null when there is no number to compute it from (count aside). */
export function pickAggregate(aggregates: Aggregates, kind: AggregateKind): number | null {
  switch (kind) {
    case 'count': return aggregates.count;
    case 'sum': return aggregates.numbers > 0 ? aggregates.sum : null;
    case 'average': return aggregates.average;
    case 'min': return aggregates.min;
    case 'max': return aggregates.max;
  }
}

/** The aggregate a column shows in a group row unless told otherwise: the sum of amounts and numbers. */
export function defaultAggregate(kind: FieldKind): AggregateKind | null {
  return kind === 'money' || kind === 'number' || kind === 'integer' ? 'sum' : null;
}

const AVERAGE_DECIMALS = 2;

/** An aggregate as the text shown: amounts as amounts (cents), a count as a whole number, the rest rounded. */
export function aggregateText(value: number | null, kind: FieldKind, aggregate: AggregateKind, group = ' '): string {
  if (value === null) return '';
  if (aggregate === 'count') return String(value);
  if (kind === 'money') return formatCents(Math.round(value), { group });
  const factor = 10 ** AVERAGE_DECIMALS;
  const text = numberText(Math.round(value * factor) / factor);
  return kind === 'percent' ? `${text} %` : text;
}
