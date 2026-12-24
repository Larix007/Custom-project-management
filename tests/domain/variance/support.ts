// The fixtures the variance oracles share: an entry as the VBA tests build it
// (Tst_Variance.Entry), where an activity is `PART/TYPE` and a PN Level its
// part. Ids stand for the text keys of the original.
import type { MonthKey } from '../../../src/domain/util/dates';
import type { Slot, VarEntry } from '../../../src/domain/variance/entries';
import { knownFirst, sortedValues, type TreeConfig } from '../../../src/domain/variance/lines';
import type { OrderInput } from '../../../src/domain/variance/orders';

export const TYPES = ['MANAGED', 'CAPITAL', 'UNKNOWN'];
export const LEVELS = ['MANAGED', 'CAPITAL'];

/** An activity of a part: `act('A100', 'FAI')`; of the project itself: `act('', 'ECE')`. */
export const act = (part: string, type: string): string => `${part}/${type}`;
const partOf = (item: string): string => item.slice(0, item.indexOf('/'));

/** Tst_Variance.Entry: an entry on an activity OR on a PN Level (its part), amounts in units. */
export function entry(slot: Slot, type: string, category: string, item: string, line: string, amount: number, order = '', month: MonthKey | null = null): VarEntry {
  return {
    slot, dims: { type, category, line, item }, line: line !== '' ? line : item !== '' ? partOf(item) : '', item, onItem: item !== '' && line === '',
    month, amount: Math.round(amount * 100), order: order.trim().toUpperCase(),
  };
}

/** The tree of the Tracker: PN Level > Budget Type > Expense Category > activity; `schedule`: the PN Levels in the order of their table. */
export function tree(schedule: readonly string[] = []): TreeConfig {
  return {
    levels: ['line', 'type', 'category', 'item'],
    gate: { dimension: 'type', known: TYPES },
    adjustment: { dimension: 'category', values: ['ADJUSTMENT'], by: 'type' },
    order(level, values) {
      if (level === 'line') return [...values.filter((value) => value === ''), ...knownFirst(values.filter((value) => value !== ''), schedule)];
      return level === 'type' ? knownFirst(values, TYPES) : sortedValues(values);
    },
  };
}

export function order(number: string, supplier: string, currency: string, open: boolean, amount: number, lines: [string, number][] = []): OrderInput {
  return {
    id: `id-${number}`, number, key: number.trim().toUpperCase(), supplier, currency: currency.trim().toUpperCase() || 'USD', open, amount: Math.round(amount * 100),
    lines: lines.map(([line, lineAmount]) => ({ line, amount: Math.round(lineAmount * 100) })),
  };
}
